import { checkCommonContract, checkCommonSample, checkCommonSchema, checkReceivedFiles, fromLegacyScope } from './common.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateIndex, validateSample, selectPlan } from './context.mjs';

const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const sample = json('samples/spread.json');
const { features } = json('context.json');

test('기본 색인과 가상 샘플', () => {
  validateIndex(features);
  validateSample(sample);
});
for (const [title, change] of [
  ['다른 원', s => s.photo.tenantId = 'demo-other'],
  ['타 원생 사진', s => s.photo.studentId = 'demo-other'],
  ['타 원생 문서', s => s.spread.studentId = 'demo-other'],
  ['썸네일 참조', s => s.spread.photoId = s.photo.thumbnailId],
  ['잘못된 크기', s => s.photo.widthPx = 0],
  ['음수 좌표', s => s.spread.cropPx.x = -1],
  ['크롭 초과', s => s.spread.cropPx.width = s.photo.widthPx],
]) {
  test(title + ' 거부', () => {
    const next = structuredClone(sample);
    change(next);
    assert.throws(() => validateSample(next), assert.AssertionError);
  });
}
test('누락, 역할 중복, 승인 근거 누락 검출', () => {
  const next = structuredClone(features);
  const f = next['F-01'];
  f.collaborators.push(f.owner);
  assert.throws(() => validateIndex(next), /담당 오류/);
  f.collaborators.pop();
  f.status = 'approved';
  f.approval = null;
  assert.throws(() => validateIndex(next), /승인 PR/);
  delete next['F-01'];
  assert.throws(() => validateIndex(next), /기능 누락/);
});
test('요청한 스프린트와 역할의 작업만 선택', () => {
  const plan = {sprints:[{id:'S0', A:'one', B:'two', C:'three'}]};
  assert.equal(selectPlan(plan, 'S0', 'B', features).task, 'two');
  assert.throws(() => selectPlan(plan, 'S1', 'B', features));
  assert.throws(() => selectPlan(plan, 'S0', 'D', features));
});

const common = json('samples/common-v1.json');
const manifest = readFileSync(new URL('../samples/manifest.json', import.meta.url));

test('CD-01 · 색인과 정상 흐름, 승인 근거 검사', () => {
  const index = json('context.json');
  checkCommonContract(index);
  index.contracts['CD-01'].status = 'approved';
  index.contracts['CD-01'].approval = null;
  assert.throws(() => checkCommonContract(index), assert.AssertionError);
});

test('CD-01 · 문서의 PUT 예시와 저장 결과가 일치한다', () => {
  const api = readFileSync(new URL('../contracts/api/common.md', import.meta.url), 'utf8');
  const [save, conflict] = [...api.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]));
  assert.deepEqual(save.document, common.spread.document);
  assert.equal(save.expectedVersion + 1, common.spread.version);
  assert.equal(conflict.currentVersion, common.spread.version);
  assert.equal(conflict.retryable, false);
});

for (const [title, change, reason] of [
  ['타 대표사', s => s.photo.partnerId = 'demo-other', /다른 대표사/],
  ['같은 대표사의 타 원', s => s.photo.schoolId = 'demo-other', /다른 원/],
  ['같은 대표사·원, 사진의 지사만 다름', s => s.photo.branchId = 'demo-branch-2', /다른 지사/],
  ['같은 대표사·원, 사진 연결의 지사만 다름', s => s.photoLink.scope.branchId = 'demo-branch-2', /사진 연결 범위/],
  ['같은 대표사·원, 편집의 지사만 다름', s => s.spread.scope.branchId = 'demo-branch-2', /편집 범위/],
  ['같은 대표사·원, 동의의 지사만 다름', s => s.consent.scope.branchId = 'demo-branch-2', /동의 범위/],
  ['명부의 지사 누락', s => delete s.scope.branchId, /명부 범위/],
  ['원 배정과 다른 지사의 명부', s => s.scope.branchId = 'demo-branch-2', /명부 범위/],
  ['다른 대표사의 지사', s => s.branch.partnerId = 'demo-other', /원 배정의 지사 불일치/],
  ['같은 대표사의 다른 지사에 배정', s => s.branch.branchId = 'demo-branch-2', /원 배정의 지사 불일치/],
  ['다른 원의 배정', s => s.school.schoolId = 'demo-other', /명부 범위/],
  ['명부에 없는 반·원생 조합', s => {
    for (const t of [s.scope, s.consent.scope, s.photoLink.scope, s.spread.scope]) t.classId = 'demo-other';
  }, /명부 범위/],
  ['타 반', s => s.photoLink.scope.classId = 'demo-other', /사진 연결 범위/],
  ['타 원생', s => s.spread.scope.studentId = 'demo-other', /편집 범위/],
  ['다른 원생의 동의', s => s.consent.scope.studentId = 'demo-other', /동의 범위/],
  ['동의 철회', s => s.consent.state = 'REVOKED', /동의 미확인/],
  ['처리 중', s => s.photo.state = 'PROCESSING', /사진 미완료/],
  ['썸네일 혼용', s => s.spread.document.placements[0].photoId = s.photo.thumbnailId, /편집용 사진/],
  ['크롭 초과', s => s.spread.document.placements[0].cropPx.x = 601, /크롭 범위/],
  ['너비 0', s => s.spread.document.placements[0].frameMm.width = 0, /인쇄 크기/],
  ['미지원 문서', s => s.spread.document.schemaVersion++, /지원하지 않는 문서/],
  ['검수만 통과', s => s.review.state = 'REVIEWED', /미승인/],
  ['저장 뒤 이전 버전 승인', s => s.spread.version++, /검수 버전/],
  ['같은 버전 재승인', s => s.review.approvalId = 'demo-new', /출력 승인 참조/],
  ['대상 누락', s => s.output.sources = [], /출력 승인 참조/],
  ['재생성 전 허가', s => s.permit.outputVersion++, /출력 버전/],
  ['허가 대상 교체', s => s.permit.manifestSha256 = '0'.repeat(64), /허가 해시/],
  ['다른 허가로 전송', s => s.transfer.permitId = 'demo-other', /전송 허가/],
  ['타 주문 수신', s => s.receipt.orderId = 'demo-other', /주문 불일치/],
  ['이전 시도 회신', s => s.transfer.attempt++, /지연 회신/],
  ['수신 누락', s => s.receipt.files = [], /수신 누락/],
  ['수신 중복', s => s.receipt.files.push(s.receipt.files[0]), /중복 수신/],
  ['파일 변조', s => s.receipt.files[0].sha256 = '0'.repeat(64), /수신 파일 불일치/],
]) {
  test('CD-01 거부 · ' + title, () => {
    const next = structuredClone(common);
    change(next);
    assert.throws(() => checkCommonSample(next, manifest, sample), reason);
  });
}

test('CD-01 · 지사 이전의 Scope는 원의 현재 배정으로만 변환', () => {
  const { branchId, ...old } = common.scope;
  assert.deepEqual(fromLegacyScope(old, common.school), common.scope);
  assert.deepEqual(fromLegacyScope(common.scope, common.school), common.scope);
  assert.throws(() => fromLegacyScope(old, undefined), /원 소속 확인 필요/);
  const { branchId: _, ...unassigned } = common.school;
  assert.throws(() => fromLegacyScope(old, unassigned), /원 소속 확인 필요/);
  const { branchId: __, ...oldPhoto } = common.photo;
  assert.deepEqual(fromLegacyScope(oldPhoto, common.school), common.photo);
  assert.throws(() => fromLegacyScope({ ...old, partnerId: 'demo-other' }, common.school), /원 소속 확인 필요/);
  assert.throws(() => fromLegacyScope({ ...old, schoolId: 'demo-other' }, common.school), /원 소속 확인 필요/);
  assert.throws(() => fromLegacyScope({ ...old, branchId: 'demo-branch-2' }, common.school), /다른 지사/);
});

for (const [title, change, reason] of [
  ['Scope', s => s.$defs.Scope.required = s.$defs.Scope.required.filter(k => k !== 'branchId'), /Scope 소속/],
  ['School', s => s.$defs.School.required = s.$defs.School.required.filter(k => k !== 'branchId'), /School 소속/],
  ['Photo', s => s.$defs.Photo.required = s.$defs.Photo.required.filter(k => k !== 'branchId'), /Photo 소속/],
  ['원 배정', s => s.required = s.required.filter(k => k !== 'school'), /소속 배정 누락/],
]) {
  test('CD-01 · 스키마의 ' + title + ' 지사 필수값 누락 검출', () => {
    const schema = json(json('context.json').contracts['CD-01'].schema);
    checkCommonSchema(schema);
    change(schema);
    assert.throws(() => checkCommonSchema(schema), reason);
  });
}

test('CD-01 · 공백만 바뀌어도 원본 파일 목록과 구분', () => {
  assert.throws(() => checkCommonSample(common, manifest + ' ', sample), /파일 목록 해시/);
});

test('CD-01 · 두 권의 수신 순서와 부분 누락', () => {
  const [a] = common.receipt.files;
  const b = {...a, fileId:'demo-second'};
  checkReceivedFiles([a,b], [b,a]);
  assert.throws(() => checkReceivedFiles([a,b], [b]), /수신 누락/);
  assert.throws(() => checkReceivedFiles([a,a], [a,b]), /목록 중복/);
});
