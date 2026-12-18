import { checkCommonContract } from './common.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const root = dirname(dirname(script));
const read = path => readFileSync(join(root, path), 'utf8');
const json = path => JSON.parse(read(path));
const roles = ['A', 'B', 'C'];
const repository = 'https://github.com/terviq/album-context';

export function validateSample({roster, photo, spread}) {
  for (const key of ['tenantId', 'classId', 'studentId']) {
    assert.match(roster[key], /^demo-[a-z0-9-]+$/, key);
  }
  assert.equal(roster.tenantId, photo.tenantId, '원 불일치');
  assert.equal(roster.studentId, photo.studentId, '명부와 사진의 원생 불일치');
  assert.equal(roster.studentId, spread.studentId, '명부와 문서의 원생 불일치');
  assert.match(photo.photoId, /^demo-[a-z0-9-]+$/);
  assert.match(photo.thumbnailId, /^demo-[a-z0-9-]+$/);
  assert.notEqual(photo.photoId, photo.thumbnailId, '원본과 썸네일 구별');
  assert.equal(photo.photoId, spread.photoId, '사진 참조 불일치');
  const { x, y, width, height } = spread.cropPx;
  for (const n of [width, height, photo.widthPx, photo.heightPx, spread.version]) {
    assert(Number.isSafeInteger(n) && n > 0, '크기·버전은 양의 정수');
  }
  assert([x, y].every(n => Number.isSafeInteger(n) && n >= 0), '크롭 시작점 오류');
  assert(x + width <= photo.widthPx && y + height <= photo.heightPx, '크롭 범위 초과');
  assert.match(spread.caption, /[가-힣]/, '한글 표본 누락');
}

export function validateIndex(features) {
  for (let i = 1; i <= 9; i++) assert(features['F-0' + i], '기능 누락 F-0' + i);
  for (const [id, f] of Object.entries(features)) {
    assert.match(id, /^F-\d{2}$/);
    assert.equal(f.path, 'features/' + id + '.md');
    assert(Array.isArray(f.collaborators), id);
    const team = [f.owner, ...f.collaborators];
    assert(team.every(r => roles.includes(r)) && new Set(team).size === team.length, id + ' 담당 오류');
    assert(['draft', 'review', 'approved'].includes(f.status), id + ' 상태 오류');
    if (f.status === 'approved') {
      assert.match(f.approval ?? '', /^https:\/\/github\.com\/terviq\/album-context\/pull\/[1-9]\d*$/, id + ' 승인 PR 링크 필요');
    }
    assert(f.title && read(f.path).startsWith('# ' + id + ' · ' + f.title + '\n'), id + ' 제목 불일치');
  }
  for (const path of readdirSync(join(root, 'features'))) {
    if (/^F-\d+\.md$/.test(path)) assert(features[path.slice(0,-3)], path + ' 색인 누락');
  }
}

function links(directory) {
  for (const entry of readdirSync(directory, {withFileTypes:true})) {
    if (['.git', 'node_modules', 'private', '.local'].includes(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) links(path);
    if (!entry.isFile() || !path.endsWith('.md')) continue;
    for (const [, target] of readFileSync(path, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|#)/.test(target)) continue;
      const dest = resolve(directory, target.split('#')[0]);
      assert(!relative(root, dest).startsWith('..') && statSync(dest, {throwIfNoEntry:false}),
        relative(root, path) + ' 링크 오류 ' + target);
    }
  }
}

export function selectPlan(plan, sprint, role, features) {
  assert(roles.includes(role), '담당 역할은 A, B, C 중 하나');
  const row = plan.sprints.find(item => item.id === sprint);
  assert(row?.[role], '계획에 없는 스프린트 또는 역할');
  const references = Object.entries(features).filter(([, f]) =>
    f.owner === role || f.collaborators.includes(role));
  return {task: row[role], demo: row.demo, references};
}

function run([command, id, role, ...extra]) {
  const index = json('context.json');
  const { features, contracts } = index;
  validateIndex(features);
  if (command === 'check' && !id) {
    links(root);
    checkCommonContract(index);
    validateSample(json('samples/spread.json'));
    console.log('OK · 기능 ' + Object.keys(features).length + '개, 문서 링크, S0 샘플, CD-01 연결');
  } else if (command === 'plan' && id && role && !extra.length) {
    const plan = json('../album-platform/planning/sprints.json');
    const result = selectPlan(plan, id, role, features);
    console.log('현재 ' + plan.active + ' / 조회 ' + id + '-' + role);
    console.log('데모 목표', result.demo);
    console.log('이번 범위', result.task);
    if (id === 'S0') console.log('실험 자료 experiments/S0.md · samples/spread.json');
    for (const [key, item] of Object.entries(contracts)) {
      if (item.roles.includes(role)) console.log('공유 계약', key, item.status, item.path);
    }
    console.log('역할별 참고 문서 (전체 기간)');
    for (const [key, f] of result.references) {
      console.log(f.owner === role ? '주 담당' : '협업', key, f.title, f.status, f.path);
    }
  } else if (command === 'show' && id && !role) {
    assert(Object.hasOwn(features, id), '색인에 없는 기능');
    const f = features[id];
    console.log(f.status, '주 담당', f.owner, '협업', f.collaborators.join(', '));
    console.log(read(f.path));
    if (f.status !== 'approved') console.log('검토용 문서 · 구현 기준으로 사용하지 마세요.');
    else console.log('승인 근거 확인 필요', f.approval);
    const git = (...args) => execFileSync('git', args, {cwd:root, encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
    try {
      if (git('status', '--porcelain')) return console.log('로컬 변경이 있어 고정 링크를 생략합니다.');
      console.log(repository + '/blob/' + git('rev-parse','HEAD') + '/' + f.path);
    } catch {
      console.log('Git 커밋을 확인할 수 없어 고정 링크를 생략합니다.');
    }
  } else throw Error('사용법 node scripts/context.mjs check | show F-03 | plan S0 B');
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  try { run(process.argv.slice(2)); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
