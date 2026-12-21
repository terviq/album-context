# CD-01 · 역할 간 호출과 상태 전이

[공통 계약](../common.md) · [데이터 소유권](../db/common.md) · [교환 형식](../models/common-v1.schema.json) · [예시](../../samples/common-v1.json) · [접근 권한](../../policies/access.md)

검토용 HTTP 매핑이다. 모듈 내부 호출도 같은 입력과 실패 조건을 사용한다. URL과 DTO 이름은 확정 전이다. 예시 JSON은 한 건의 여러 단계 결과를 합친 테스트 자료다. 이를 한 API로 노출하지 않는다.

## 공통 규약

- 서버에서 인증한 사용자·역할·담당 범위와 저장된 대상의 관계를 확인한다. 요청 본문이 보낸 대표사·지사·원, 동의 상태, 권한, 승인 ID만으로 허용하지 않는다. 목록·단건·파일·비동기 재시도에 같은 기준을 적용한다.
- 대상의 소속은 저장된 원의 현재 배정으로 정한다. 지사 부여는 대상 원의 현재 지사가 같을 때만 맞는다. 지사 행위자는 대표사가 같아도 지사가 다르면 존재하지 않는 대상과 같은 응답을 받는다.
- 대리 접속 중에는 실제 행위자 자신의 권한으로만 판정하고 행위자와 접속 대상을 따로 기록한다([미결 2](../../policies/access.md#미결-질문)).
- 변경 요청은 `Idempotency-Key`를 사용한다. 인증 주체·대표사·작업·대상·키가 같으면 권한 재확인 후 같은 본문에만 최초 결과를 반환한다. 다른 본문은 409다. 처리 중이면 기존 작업의 상태를 반환한다. 키가 같아도 철회된 권한이나 만료된 다운로드 링크를 복원하지 않는다.
- JSON Schema의 각 정의는 해당 단계의 필수 필드만 가진다. ID는 대소문자를 구분하고 날짜·시간은 UTC로 표시한다. 누락과 null을 바꿔 쓰지 않는다. HTTP 오류의 traceId는 서버가 발급한다.

## 호출 목록

| 주체와 목적 | 경로 후보 | 입력 → 성공 결과 | 거부 또는 복구 |
| --- | --- | --- | --- |
| A · 담당 명부 조회 | GET /v1/classes/{classId}/students/{studentId} | 세션과 경로 → 200 Scope | 담당 밖이거나 등록 해제 시 범위 정보 비노출 |
| B · 업로드 준비 | POST /v1/students/{studentId}/uploads | classId, sha256, bytes → 201 uploadId 또는 200 기존 photoId | 동의와 소속을 중복 검사보다 먼저 확인. 저장 후 해시·크기 재검사 |
| B · 사진 연결 조회 | GET /v1/students/{studentId}/photos/{photoId} | 등록 관계 → 200 PhotoLink와 Photo | 처리 중이면 202와 상태만 반환. 실패·잘못된 연결은 배치 금지 |
| C · 저장·복원 | PUT 또는 GET /v1/spreads/{spreadId} | PUT은 expectedVersion, document → 200 Spread. GET은 현재 Spread | 충돌 시 로컬 사본 유지 후 최신본 비교. 승인본에는 쓰기 거절 |
| A · 검수 | POST /v1/spreads/{spreadId}/reviews | expectedVersion, expectedState, action, 검수 건의 reviewId, 필요 시 reason → 201 이벤트. 승인 시 Review | action별 주체와 원의 현재 지사·상태·버전 재검사. 수정 요청과 해제에 사유 필수 |
| B · 보호자 조회 | GET /v1/viewer/students/{studentId}/photos | 유효한 보호자 세션 → 200 허용된 사진별 photoId, previewId | 본인 자녀 연결·열람 기간·개별 사진 권한 확인. 편집 상태·원본 경로 제외 |
| C · 인쇄 | POST /v1/orders/{orderId}/outputs | 서버가 전체 대상 확정 → 202 jobId, outputVersion. 완료 시 Output과 Manifest | 빈 대상·일부 미승인·생성 제한은 시작 금지 |
| A · 전송 승인 | POST /v1/orders/{orderId}/permits | outputVersion, manifestSha256 → 201 Permit | 최종 PDF 확인과 승인자 권한 검사. 파일 변경 시 재확인 |
| B · 전송 | POST /v1/orders/{orderId}/transfers | permitId → 202 transferId, attempt | 실행 직전에도 유효한 허가와 출력, 전송 제한 확인 |
| B · 수신 대조 | POST /v1/transfers/{transferId}/receipts | 주문 범위로 인증한 수신자의 Receipt → 200 대조 결과 | 최초 처리만 상태 변경. 누락·변조·다른 주문·지연 회신은 완료 금지 |

### 저장 예시

`PUT /v1/spreads/demo-spread`에서 아래 입력을 사용한다. 서버가 저장한 Spread는 [합성 예시](../../samples/common-v1.json)의 spread와 같다. 동시 요청은 서로 다른 키를 사용한다.

```json
{
  "expectedVersion": 1,
  "document": {
    "schemaVersion": 1,
    "templateId": "demo-template",
    "templateVersion": 1,
    "placements": [{
      "photoId": "demo-photo",
      "cropPx": {"x": 300, "y": 200, "width": 1800, "height": 1200},
      "frameMm": {"x": 10, "y": 10, "width": 152.4, "height": 101.6}
    }],
    "caption": "우리 반의 즐거운 하루",
    "fontAssetId": "demo-font-v1"
  }
}
```

성공 시 `version`은 2다. 같은 1로 다른 저장을 시도하면 다음 409를 반환한다. 현재 버전은 조회가 허용된 사용자에게만 제공한다.

```json
{"code":"VERSION_CONFLICT","traceId":"demo-trace","retryable":false,"currentVersion":2}
```

## 상태 전이 제안

| 대상 | 허용 전이 | 조건과 부수 효과 |
| --- | --- | --- |
| 동의·사진 | UNKNOWN → GRANTED 또는 DENIED. GRANTED → REVOKED. 사진은 PROCESSING → READY 또는 FAILED | 동의 확인 없이 업로드를 발급하지 않는다. 처리 중 철회는 공개·배치를 보류하고 담당 확인. 새 동의는 새 이력 |
| 펼침면 | EDITING → REQUESTED → REVIEWED → APPROVED | 담당 반 교사 요청, 담당 원 지사의 검수 통과, 지사(담당 원) 또는 대표사(산하)의 승인. 지사 검수를 거치지 않은 승인은 거부([미결 6](../../policies/access.md#미결-질문)). 검수 중 수동·자동 저장 보류 제안. 승인 시 approvalId 발급 |
| 수정·해제 | REQUESTED → CHANGES_REQUESTED → EDITING. APPROVED → EDITING | 지사가 수정 사유를 기록하고 수정 후 교사가 재요청. 승인 해제는 대표사(산하) 또는 슈퍼어드민만 사유와 함께 실행. 지사·일반 운영 담당자의 해제는 거부 |
| 인쇄 | QUEUED → RUNNING → READY 또는 FAILED. 승인 무효 시 STALE | READY는 대상 전부와 파일 해시 확정 후에만 가능. FAILED 재시도는 동일 작업. 새 출력은 새 전송 승인 필요 |
| 전송 | PENDING → SENDING → AWAITING_RECEIPT → VERIFIED. 오류 시 FAILED | 업로드 성공만으로 완료하지 않는다. 재전송은 허가 재검사 후 시도 번호 증가. 이미 완료된 결과를 지연 실패로 되돌리지 않는다 |

검수 action은 순서대로 REQUEST, REVIEW, APPROVE이며 예외는 REQUEST_CHANGES, RESUME, UNLOCK이다. 저장과 검수에 같은 버전 조건을 적용한다. 먼저 저장되면 이전 버전 요청은 실패하고 먼저 검수가 시작되면 늦은 자동 저장은 보류한다. REQUEST에서 서버가 reviewId를 새로 발급한다. 나머지 전이는 기대 상태와 해당 reviewId도 함께 비교한다. 예전 검수 요청의 지연 응답이 같은 버전의 새 검수 건을 변경할 수 없다.

### 계산과 파일 대조

- 원내 중복 검사는 업로드 모드 적용 후 실제 저장할 바이트의 SHA-256을 후보로 삼는다. 중복 사진을 찾더라도 새 원생 연결을 자동 승인하지 않는다.
- Photo의 크기는 방향 보정 후 편집과 인쇄에 실제 사용하는 자산의 픽셀 수다. cropPx는 그 이미지의 왼쪽 위가 원점인 반개구간이다. frameMm은 재단 기준 펼침면 왼쪽 위에서 오른쪽·아래로 잰다. 도련과 화면 배율은 별도 변환이다. 이번 샘플은 회전 없는 직사각형과 한글 캡션으로 한정한다.
- 유효 DPI는 두 축의 `cropPx 길이 × 25.4 / frameMm 길이` 중 작은 값이다. 반올림 전에 판정한다. 샘플은 두 축 모두 300이다. 300 미만은 미리보기 확인을 유도하며 승인 권한을 바꾸지 않는다. 크기가 없으면 계산 불가로 표시한다.
- Output은 내부 승인 참조와 파일 목록 해시를 가진다. Manifest는 주문·출력 버전과 책별 파일 ID·바이트 수·SHA-256만 담는다. 파일명은 별도 합의한다. 목록 해시는 확정한 UTF-8 파일 원본에서 구한다. 해시 자체를 Manifest에 넣거나 수신 시 JSON을 다시 직렬화하지 않는다.
- Permit은 출력 하나와 목록 해시에 결합한다. Receipt는 수신 측이 직접 계산한 목록 해시와 파일별 결과다. 파일 ID 순서는 무관하다. 중복·누락·추가·크기 차이·해시 차이 중 하나라도 있으면 실패한다. 같은 receiptId에 상충하는 결과는 덮어쓰지 않는다.

## 공통 오류와 재시도

| HTTP | code | 소비자 동작 |
| --- | --- | --- |
| 401 / 403 / 404 | UNAUTHENTICATED / FORBIDDEN / NOT_FOUND | 재인증 또는 권한 확인. 범위 밖 리소스의 존재는 숨긴다 |
| 403 | CONSENT_REQUIRED, VIEWER_EXPIRED, OPERATION_RESTRICTED | 동의·기한·제한 원인 확인. 연체에 따른 제한은 PDF 생성과 전송에 국한 |
| 409 | VERSION_CONFLICT, REVIEW_LOCKED, IDEMPOTENCY_CONFLICT | 최신 상태를 비교하고 다시 결정. 자동 덮어쓰기 금지 |
| 409 | PHOTO_NOT_READY, APPROVAL_STALE, OUTPUT_INCOMPLETE | 상태 재조회 또는 재검수. 이전 허가 재사용 금지 |
| 422 | INVALID_DOCUMENT, INTEGRITY_MISMATCH | 잘못된 값 수정 또는 파일 재대조. 성공 처리 금지 |
| 503 | TEMPORARILY_UNAVAILABLE | retryable이 true인 경우에만 동일 키로 지연 재시도. 한도 초과 시 수동 복구 |

전송 시간 초과처럼 결과가 불명확한 경우 먼저 기존 작업을 조회한다. 재시도 횟수와 수신 대기 시간은 운영 합의 대상으로 남긴다.

## 런타임 인수 조건

샘플 검사로 확인할 수 없어 개발 저장소의 API·워커 테스트로 검증한다.

| 사건 | 기대 결과 |
| --- | --- |
| 원의 지사 이동 뒤 이전 지사 사용자의 같은 Idempotency-Key 재시도 | 최초 결과를 반환하지 않고 현재 배정으로 다시 판정해 거부 |
| 이전 지사의 부여로 등록한 PDF 생성·전송 작업이 실행 직전에 도달 | 실행 직전 재확인에서 거부 |
| 담당 해제·이관 뒤 다운로드 링크 재요청 | 현재 권한으로 다시 판정해 새 링크 발급 거부 |
| 승인 해제 뒤 대기 중인 인쇄 작업 | STALE 처리, 새 출력에는 새 승인과 새 전송 허가 필요 |
| 같은 대표사의 다른 지사가 원 ID를 직접 지정한 조회·검수·승인·출력 확인·전송 승인 | 존재하지 않는 대상과 구분할 수 없는 거부 |
| 대리 접속 중 검수·승인 | 실제 행위자의 권한으로 판정하고 행위자와 접속 대상을 분리 기록 |
