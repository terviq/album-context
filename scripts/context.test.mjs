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
