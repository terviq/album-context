# 기술 결정 기록

S0에서 비교할 대상은 캔버스와 PDF 렌더 경로, 공통 문서 모델이다. [실험 절차](../experiments/S0.md)를 먼저 확인한다. 웹·서버 경계는 [ADR 0001](0001-application-boundaries.md)에서 승인했다. [S0 1차 결과](../experiments/S0-results.md)는 후보 비교용이다.

| 결정 | 상태 |
| --- | --- |
| [ADR 0001 · 웹과 API의 기능 경계](0001-application-boundaries.md) | 승인 |
| [ADR 0002 · 편집 캔버스 SDK](0002-canvas-sdk.md) | 제안 · React-Konva |
| [ADR 0003 · 실행 가능한 계약의 정본](0003-executable-contracts.md) | 제안 · album-platform의 `packages/contracts` |
| [ADR 0004 · ORM과 마이그레이션](0004-orm-and-migrations.md) | 제안 · Drizzle |

미결: 두 저장소의 공개 여부와 조직 요금제는 발주 계약의 소스 공개 조건을 확인한 뒤 정한다. 그때까지 정산 단가와 비공개 계약 조건을 명세에 적지 않는다. UI 키트, 인쇄 엔진, 영구 문서 형식도 미정이다.

## ADR 작성 양식

한 결정당 `NNNN-short-title.md` 파일 하나를 추가한다.

1. 상태와 날짜, 관련 기능·계약과 결정에 참여한 역할
2. 해결할 문제, 유지해야 할 요구사항, 비교할 대안
3. 동일한 입력으로 측정한 결과와 재현 방법, 검증하지 못한 부분
4. 선택과 이유, 포기한 장점, 이전 버전과 호환성, 되돌리는 방법
5. 검토 근거와 후속 개발 이슈, 대체한 결정의 링크

새 결정으로 기존 선택이 바뀌면 이전 기록에서 새 결정으로 연결한다.
