# LifeRoad17 Web

WebGL과 Three.js를 기반으로 제작할 LifeRoad17 3D 웹 게임 프로젝트입니다.

- [게임 명세 목차](docs/README.md)에서 제품 범위와 기능·장면별 명세 양식을 확인합니다.
- [웹 개발 기준](docs/web/README.md)에서 제품 근거, 런타임 계약, 검증 절차를 확인합니다.
- [개발 지침](AGENTS.md)에서 작업 규칙과 프로젝트 스킬을 확인합니다.
- [참조 자료](reference/)에는 LifeRoad17 소개 자료와 HTML 시제품이 있습니다.

## 실행 방법

현재 앱은 M0 단계의 빈 화면입니다. 임시 양파밭 장면을 보여 주고, 렌더러를 만들 수 없으면 대체 안내를 표시합니다. 도구 선택 근거는 [결정 0001](docs/decisions/0001-web-app-toolchain.md)에 있습니다.

| 항목 | 버전 |
|---|---|
| Node.js | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0`(권장: 24 LTS, `.nvmrc`) |
| npm | Node에 포함된 npm. 잠금 파일 `package-lock.json` |
| 런타임 | three 0.187.0(r187, `WebGLRenderer`) |
| 개발 도구 | typescript 7.0.2, vite 8.4.4, vitest 5.1.2, @types/three 0.187.0 |
| 최소 브라우저 가정 | ES2023을 지원하고 ES 모듈 스크립트를 실행하며 WebGL 2를 쓸 수 있는 브라우저. 빌드 문법 대상은 Vite 8 기본값(Chrome·Edge 111, Firefox 114, Safari 16.4)이고 ES2023 API는 보충하지 않습니다. 확인한 브라우저는 Windows의 Chrome·Edge 159입니다. |

```sh
npm ci                # 잠금 파일 그대로 설치
npm run dev           # 개발 서버(이 PC 전용). 기본 주소 http://localhost:5173/
npm run typecheck     # TypeScript 타입 검사(tsc, 파일 출력 없음)
npm test              # Vitest 단위 테스트
npm run build         # 타입 검사 후 dist/에 정적 빌드
npm run preview       # dist/ 미리보기. 기본 주소 http://localhost:4173/
npm run check         # typecheck → test → build
npm run story:02      # 02 원고와 검토용 HTML 데이터 대조, 고정 경로 재계산
```

- 태블릿·다른 PC에서 같은 네트워크로 시험할 때는 `npm run build` 뒤 `npm run preview -- --host`를 씁니다. `npm run dev -- --host`는 쓰지 않습니다. 개발 서버는 저장소 전체를 제공하므로 네트워크에 열지 않습니다. `vite.config.ts`의 `server.fs.deny`가 `reference/`와 PDF를 막지만 그 밖의 문서·도구 파일은 그대로 열립니다.
- 모듈 번들을 실행하지 못하는 브라우저에서는 `index.html`의 시작 안내가 그대로 남습니다. 앱이 시작되면 이 안내를 지웁니다.
- 빌드는 상대 경로(`base: './'`)를 써서 GitHub Pages 하위 경로에서도 같은 파일로 동작합니다.
- 시험 배포: https://nnn-games.github.io/life-road17-play/adventure.html (어드벤처 1장), 같은 주소의 루트는 본편입니다. 이 저장소는 비공개이고 무료 요금제에서는 비공개 저장소에 Pages를 켤 수 없어서, `dist/`만 공개 저장소 `nnn-games/life-road17-play`의 `main` 루트에 올립니다(`.nojekyll` 포함). 배포 자동화는 아직 없습니다. 갱신 절차는 `npm run check` → `dist/` 내용을 그 저장소에 복사·커밋·푸시입니다.
- `dist/`에는 `index.html`에서 가져오는 코드만 들어갑니다. `reference/`, `tools/`, 제작 원본, MCP 설정은 포함되지 않습니다.
- `npm run story:02`는 `reference/`의 검토용 HTML을 로컬에서만 읽습니다. 불일치가 있으면 종료 코드 1을 돌려줍니다.
- Windows에서는 개발·미리보기 서버를 끈 뒤 `npm ci`를 실행합니다. 실행 중인 Vite가 `node_modules`의 네이티브 파일을 잠가 `EPERM`으로 실패합니다.

[외부 Web 3D 스킬 조사](docs/web/third-party-skills.md)에서 추가 스킬의 용도, 선정 기준과 고정 버전을 확인할 수 있습니다.
