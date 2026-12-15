# 외부 Web 3D 스킬 조사

2026-12-16에 GitHub API에서 확인했다. 저장소 스타 1,000개 이상, 대상 스킬 경로의 최근 90일 내 변경, 재배포 라이선스 확인을 기준으로 삼았다. 스타는 저장소 전체의 관심도를 나타낸다. 개별 스킬의 설치 수와 LifeRoad17에서의 실행 검증은 별도 항목이다.

| 후보 | 스타 | 대상 스킬의 마지막 변경 | 선정 근거 |
|---|---:|---|---|
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | 5,278 | 2026-10-18~19 | MIT. Three.js r186 대상의 입력·애니메이션·모델 처리·성능 지침을 도입 |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | 15,500 | 2026-12-14 | Apache-2.0. Three.js r187 기준의 장면 초기화와 WebGL 복구 검증 예제를 도입 |
| [OpenAI Game Studio](https://github.com/openai/plugins/tree/main/plugins/game-studio) | 9,111 | 2026-04-21 | `three-webgl-game` 경로 기준. 저장소와 플러그인에서 재배포 라이선스를 확인하지 못해 보류 |
| [Microsoft Playwright CLI](https://github.com/microsoft/playwright-cli) | 16,043 | — | 범용 브라우저 자동화 후보. 현 단계의 Three.js 기술 스킬 설치에서 제외하고 기존 플레이 검증 절차 사용 |

## 도입한 스킬과 고정 버전

Codex의 `.agents/skills/`와 Claude Code의 `.claude/skills/`에 같은 원본을 두었다. MIT 라이선스와 Apache 라이선스·NOTICE를 해당 스킬 옆에 포함했다.

| 도입한 스킬 | 적용 범위 | 고정 원본 |
|---|---|---|
| `threejs-scene-setup` | 장면·카메라·렌더 루프·리사이즈와 자원 정리 | [5e8c07b](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/5e8c07b9b0298fc565b7336cc5f6e4f2fe655509/skills/web-engines/threejs-scene-setup) |
| `threejs-asset-pipeline` | GLB 및 텍스처 최적화와 검수 | [0e18186](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills/threejs-asset-pipeline) |
| `threejs-loaders` | glTF 로딩, 디코더, 로드 상태, 공유 자원 | [0e18186](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills/threejs-loaders) |
| `threejs-interaction` | 포인터 좌표, 레이캐스팅, 카메라 조작 | [0e18186](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills/threejs-interaction) |
| `threejs-animation` | 캐릭터·소품 클립과 상태 전환 | [0e18186](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills/threejs-animation) |
| `threejs-performance` | 프레임 시간, 드로 콜, 메모리 진단 | [0e18186](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills/threejs-performance) |

[프로젝트 지침](../../AGENTS.md)의 작업별 스킬 표를 진입점으로 사용한다. 원본의 `See Also`와 `Related skills`에는 상류 저장소의 추가 스킬도 소개되어 있다. 예제의 API와 명령은 실제 채택한 Three.js 버전과 프로젝트 도구에 맞춰 적용한다. 현재 설치 범위는 Markdown 지침과 라이선스이며, 예제 실행 검증은 Three.js 앱이 준비된 뒤 해당 기능에서 수행한다.
