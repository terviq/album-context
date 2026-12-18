# Album Context

앨범 플랫폼에서 화면과 API가 함께 지켜야 할 동작, 역할 간 데이터 계약, 인수 조건을 관리합니다. 구현과 일정은 [album-platform](https://github.com/terviq/album-platform)에서 관리합니다.

**현재 사용할 수 있는 자료**는 [S0 실험 절차](experiments/S0.md)와 [가상 데이터](samples/spread.json)입니다. 기능별 문서는 검토용 초안입니다. [색인](context.json)의 `approved`와 승인 근거를 확인한 항목만 구현 기준으로 사용하세요.

[CD-01 공통 도메인 및 데이터 계약](contracts/common.md)은 A·B·C의 검토 대상입니다. [합성 데이터](samples/common-v1.json)로 역할 간 연결을 점검할 수 있습니다.

## 내 작업 찾기

[스프린트 계획](https://github.com/terviq/album-platform/blob/main/planning/sprints.json)에서 이번 목표를 확인하고 [담당자 설정](https://github.com/terviq/album-platform/blob/main/planning/owners.json)과 개발 이슈의 담당자를 대조합니다. 여기서 A·B·C는 명세를 관리하는 역할입니다. 실제 개발 배정은 [개발 워크플로우](https://github.com/terviq/album-platform/blob/main/docs/ai-workflow.md)를 따릅니다.

| 주 담당 | 기능별 명세 | 주고받는 데이터 |
| --- | --- | --- |
| A | [F-01 계정과 거래처](features/F-01.md) · [F-02 명부](features/F-02.md) · [F-06 검수와 승인](features/F-06.md) | 접근 범위, 원생 ID, 승인 버전 |
| B | [F-03 사진](features/F-03.md) · [F-07 뷰어](features/F-07.md) · [F-09 전송](features/F-09.md) | 사진 ID, 픽셀 크기, 수신 결과 |
| C | [F-04 편집](features/F-04.md) · [F-05 품질과 미리보기](features/F-05.md) · [F-08 인쇄](features/F-08.md) | 펼침면 버전, 출력 파일 목록과 해시 |

F-09에서 A는 전송 승인, C는 최종 PDF 확인을 담당합니다. B는 승인된 파일을 전달하고 수신 결과를 확인합니다.

## AI와 함께 조회하기

두 저장소를 같은 상위 폴더에 복제하면 Node.js 20 이상에서 패키지 설치 없이 계획과 명세를 함께 조회할 수 있습니다. 명령은 `album-context` 루트에서 실행합니다.

```sh
node scripts/context.mjs plan S0 B
node scripts/context.mjs show F-03
node scripts/context.mjs check
node --test scripts/context.test.mjs
```

`plan`은 옆 저장소의 로컬 계획을 읽습니다. 최신 상태를 먼저 확인하세요. 역할별로 보여 주는 문서는 참고 범위이며 이번 스프린트의 작업 목록은 계획의 해당 칸입니다. `show`는 이 저장소만 있어도 동작합니다.

> S0의 B 계획과 가상 샘플을 읽고 A에게 받을 값, C에게 넘길 값, 실패 시 확인할 내용을 정리해 줘. 샘플 수치를 제품 정책으로 확정하지 마.

## 공유 기준 변경하기

1. [AI 공통 지침](AGENTS.md)을 확인하고 [권한과 예외](policies/access.md), [계약 작성 기준](contracts/README.md), [화면 등록 기준](screens/README.md) 중 관련 항목을 연결합니다.
2. 기술 선택은 [결정 기록](decisions/README.md)에 근거와 영향을 남깁니다. [PR 양식](.github/pull_request_template.md)에 영향을 받는 역할과 검증 결과를 기록합니다.
3. 검토 후 확정된 버전에서 `node scripts/context.mjs show F-03`이 출력하는 커밋 고정 링크를 개발 이슈의 **근거**에 붙입니다. 기존 이슈의 버전 변경은 영향 검토 후 별도로 기록합니다.

공개 저장소입니다. 가상의 예시만 사용하고 고객 자료·개인정보·접속 정보·계약 원문·내부 문서 사본은 올리지 않습니다. 팀 문서에서는 기능 ID와 화면 ID로 출처를 찾습니다.
