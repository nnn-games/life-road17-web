# LifeRoad17 Web 게임 명세

WebGL과 Three.js로 제작하는 LifeRoad17의 설계와 검증 근거를 관리한다. 새 기능을 설계할 때는 [전체 게임 기획서](product/README.md)를 확인하고 [기능 명세](features/_template.md)에 플레이어가 할 일과 기대 결과를 먼저 적는다.

| 문서 | 기록할 내용 | 새 파일 위치 |
|---|---|---|
| [전체 게임 기획서](product/README.md) | 제품 목표, 참고 자료, 채택 여부 | `product/<주제>.md` |
| [기능 명세](features/_template.md) | 선택과 진행 규칙, 저장, 수용 기준 | `features/<기능>/README.md` |
| [3D 장면](scenes/_template.md) | 동선, 카메라, 조명, 상호작용, 전환 | `scenes/<장면>.md` |
| [화면과 조작](ui/_template.md) | DOM과 캔버스 배치, 입력, 접근성 | `ui/<화면>.md` |
| [에셋 명세](assets/_template.md) | 모델·텍스처·클립의 제작 및 로딩 조건 | `assets/<에셋>.md` |
| [웹 개발 기준](web/README.md) | 공통 런타임 계약과 개발 환경 | `web/<주제>.md` |
| [설계 결정](decisions/_template.md) | 선택 근거와 영향 | `decisions/NNNN-<주제>.md` |
| [플레이 검증](verification/_template.md) | 실제 입력과 관찰 결과 | `verification/YYYY-MM-DD-<기능>.md` |

## 작성과 갱신

1. 해당 폴더의 `_template.md`를 복사해 작성하고 아래 목록에 연결한다. 기능에서 관련 장면·화면·검증 기록으로 링크하고 공통 규칙은 담당 문서에서만 수정한다.
2. 기획이 확정되면 채택한 범위와 보류한 항목을 구분한다. 구현한 부분에는 코드 경로를, 확인한 부분에는 수용 기준별 검증 기록을 연결한다.
3. 시제품과 목업에서 확인한 동작은 출처를 명시한다. 실제 게임의 브라우저 검증 전에는 해당 항목을 미확인으로 둔다.

## 현재 개발 범위

- [02 박경작 MVP 단계별 개발 계획](product/mvp-02.md) · [M0 기준 고정과 빈 앱](verification/2026-12-16-m0-baseline.md). 앱 뼈대와 02 데이터 대조를 마쳤고 학교 기기 정보는 미확인이다.
- [02 3D 체험판 제작 방향](product/stage-02-3d.md) · [평가 지침](verification/02-evaluation-rubric.md) · [1회차 제작 기록](verification/2026-12-16-02-round-1.md). 1회차에서 규칙·저장·화면·3D 무대·소리·놀이를 연결해 한 판을 끝까지 할 수 있다. 고정 경로·입력 방식·대체 경로·배포물은 실제 입력으로 확인했고 1회차 채점은 전이다.
- [AI 에셋 제작 환경 설정 · Blender Lab MCP와 Tripo Studio MCP](web/asset-mcp.md) · [2026-12-16 환경 검증](verification/mcp-environment.md). Blender 제작·내보내기와 Tripo 연결은 확인했고 Tripo 유료 생성은 승인 대기다.

## 등록된 문서

- [전체 게임 기획서와 제작 범위](product/README.md) · [02 3D 체험판 제작 방향](product/stage-02-3d.md)
- [17명 이야기 지도와 인물별 시나리오](features/stories/README.md)
- [한 판의 규칙과 미니게임](features/play/README.md) · [별자리·우체부·저장](features/progress/README.md)
- [화면과 조작](ui/flow.md) · [3D 공간과 양파밭 연출](scenes/diorama.md) · [아트와 소리 제작](assets/production.md)
- [02 3D 연출 명세](scenes/02-staging.md) · [02 3D 에셋 목록](assets/02-asset-list.md) · [02 소리 명세](assets/02-audio.md)
- [수업 운영과 교실 협동](features/classroom/README.md)
- [기획 검증 현황](verification/game-plan.md) · [68개 결말 재현표](verification/story-routes.md) · [Blender·Tripo MCP 환경 검증](verification/mcp-environment.md) · [M0 기준 고정과 빈 앱](verification/2026-12-16-m0-baseline.md) · [02 3D 체험판 평가 지침](verification/02-evaluation-rubric.md) · [02 3D 체험판 1회차 제작](verification/2026-12-16-02-round-1.md)
- [웹 개발 기준](web/README.md) · [02 체험판 앱 구조](web/02-architecture.md) · [결정 0001 · 웹 앱 도구 체인](decisions/0001-web-app-toolchain.md)
- [GitHub Pages 배포와 이미지·3D 모델 제작 계획](web/README.md#배포와-에셋-제작-계획)
- [외부 Web 3D 스킬 조사](web/third-party-skills.md)
