import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => readFileSync(new URL('../' + path, import.meta.url));

// CD-01의 단일 원생 표본에 대한 문서 간 검사다. 실제 권한 판정은 서버가 담당한다.
export function checkCommonSample(sample, manifestBytes, legacy) {
  const { scope, consent, photoLink, photo, spread, review, output, permit, transfer, receipt } = sample;
  const { roster } = legacy;
  assert.deepEqual(scope, {
    partnerId: 'demo-partner', schoolId: roster.tenantId,
    classId: roster.classId, studentId: roster.studentId,
  }, 'S0 명부 범위');
  assert.deepEqual(consent.scope, scope, '동의 범위');
  assert.equal(consent.state, 'GRANTED', '동의 미확인');
  assert.deepEqual(photoLink.scope, scope, '사진 연결 범위');
  assert.deepEqual(spread.scope, scope, '편집 범위');
  assert.equal(photo.partnerId, scope.partnerId, '다른 업체');
  assert.equal(photo.schoolId, scope.schoolId, '다른 원');
  assert.equal(photo.state, 'READY', '사진 미완료');
  assert.equal(photoLink.photoId, photo.photoId, '사진 연결');
  for (const key of ['photoId', 'widthPx', 'heightPx', 'thumbnailId']) {
    assert.equal(photo[key], legacy.photo[key], 'S0 사진 ' + key);
  }

  const doc = spread.document;
  assert.equal(doc.schemaVersion, 1, '지원하지 않는 문서');
  assert(doc.placements.length > 0, '배치 누락');
  for (const { photoId, cropPx: crop, frameMm: frame } of doc.placements) {
    assert.equal(photoId, photo.photoId, '편집용 사진 참조');
    assert([crop.x, crop.y, crop.width, crop.height].every(Number.isSafeInteger)
      && crop.x >= 0 && crop.y >= 0 && crop.width > 0 && crop.height > 0
      && crop.x + crop.width <= photo.widthPx && crop.y + crop.height <= photo.heightPx,
    '원본 크롭 범위');
    assert([frame.x, frame.y, frame.width, frame.height].every(Number.isFinite)
      && frame.width > 0 && frame.height > 0, '인쇄 크기');
  }

  assert(Number.isSafeInteger(spread.version) && spread.version > 0, '문서 버전');
  assert.equal(review.state, 'APPROVED', '미승인');
  assert.equal(review.spreadId, spread.spreadId, '검수 대상');
  assert.equal(review.version, spread.version, '검수 버전');
  assert.deepEqual(output.sources, [{
    bookId: spread.bookId, spreadId: spread.spreadId,
    version: spread.version, approvalId: review.approvalId,
  }], '출력 승인 참조');

  const manifest = JSON.parse(manifestBytes);
  assert.equal(output.manifestSha256, digest(manifestBytes), '파일 목록 해시');
  for (const target of [manifest, permit, receipt]) {
    assert.equal(target.orderId, output.orderId, '주문 불일치');
    assert.equal(target.outputVersion, output.outputVersion, '출력 버전');
  }
  assert(permit.permitId && transfer.transferId && receipt.receiptId, '전송 식별자');
  assert.equal(permit.manifestSha256, output.manifestSha256, '허가 해시');
  assert.equal(transfer.permitId, permit.permitId, '전송 허가');
  assert.equal(receipt.transferId, transfer.transferId, '수신 대상');
  assert.equal(receipt.attempt, transfer.attempt, '지연 회신');
  assert.equal(receipt.manifestSha256, output.manifestSha256, '수신 목록 해시');
  assert.deepEqual(manifest.files.map(f => f.bookId), [spread.bookId], '대상 책');
  // 실제 PDF가 아닌 고정된 시험 바이트를 수신한 것으로 가정한다.
  const payload = Buffer.from('demo-book-bytes');
  assert.equal(manifest.files[0].bytes, payload.length, '파일 크기');
  assert.equal(manifest.files[0].sha256, digest(payload), '파일 해시');
  checkReceivedFiles(manifest.files, receipt.files);
}

export function checkReceivedFiles(expected, actual) {
  assert(expected.length > 0, '빈 목록');
  const remaining = new Map(expected.map(({ bookId, ...file }) => [file.fileId, file]));
  assert.equal(remaining.size, expected.length, '목록 중복');
  for (const file of actual) {
    assert(remaining.has(file.fileId), '추가 또는 중복 수신');
    assert.deepEqual(file, remaining.get(file.fileId), '수신 파일 불일치');
    remaining.delete(file.fileId);
  }
  assert.equal(remaining.size, 0, '수신 누락');
}

export function checkCommonContract(index) {
  const contract = index.contracts['CD-01'];
  assert.deepEqual(contract.features, Object.keys(index.features).sort(), 'CD-01 적용 기능');
  assert.deepEqual(contract.roles, ['A','B','C']);
  assert(['draft','review','approved'].includes(contract.status));
  if (contract.status === 'approved') {
    assert.match(contract.approval ?? '', /^https:\/\/github\.com\/terviq\/album-context\/pull\/[1-9]\d*$/);
  }
  assert(read(contract.path).toString().startsWith('# CD-01 · '));
  const schema = JSON.parse(read(contract.schema));
  assert.equal(schema.$defs.Document.properties.schemaVersion.const, 1);
  checkCommonSample(JSON.parse(read(contract.sample)), read(contract.manifest), JSON.parse(read('samples/spread.json')));
}
