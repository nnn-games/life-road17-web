# 02 무대 렌더러(StageDirector) 구현 안내

이 문서는 `src/render/`의 3D 무대 엔진 구조와 사건·흔적 연출 모듈을 쓰는 법을 정리한다. 연출 요구사항은 [02 연출 명세](../scenes/02-staging.md)에, 앱과의 계약은 [02 아키텍처](02-architecture.md)와 `src/app/contracts.ts`에 있다. 이 문서는 구현 상태와 검증 결과를 함께 적되, 둘을 구분한다.

- 담당: render-core(엔진·1번 사건 `plant`·실험실). 2~10번 사건과 소형 무대, 일·쉼 창 모듈은 render-events가 이 틀 위에 더한다.
- 기준일: 2026-12-16(1차)

## 1. 현재 상태

| 항목 | 구현 | 검증(1차) |
|---|---|---|
| 엔진: 직교 디오라마, 카메라·환경 프리셋, 그림자·sRGB·톤 매핑, 크기·인셋 맞춤, 컨텍스트 손실·복구, dispose | 구현 | 실험실·index.html·배포 빌드에서 화면 확인. 컨텍스트 손실·복구는 실험실에서 재현 |
| 로더: GLTFLoader+Meshopt, 캐시, SkeletonUtils 복제, 묶음 L0~L10·rest, 실패·10 s 대체, 키트 재질 교체 | 구현 | 없는 키트(`kit-villagers`·`kit-market`·`kit-farm-life`)가 기본 도형으로 바뀌고 `getDebugState().fallbacks`에 남는 것을 확인 |
| 선택: 넉넉한 터치 영역, 마우스 올림·미리보기 강조, `setInteractive(false)`, `getTargetScreenPositions` | 구현 | 1280×720 마우스, 390×844 터치로 A·B·C 선택 확인 |
| 연출 틀: 자동 등록, 사건·흔적·무대·창·결말·타이틀·도입 모듈, 시간표(건너뛰기·움직임 줄이기·dispose), 무대 전환 | 구현 | 단위 시험(등록·시간표·흔적 복원)과 실험실 |
| 주 무대: 02-staging 좌표의 밭·건물·소품, 실제 GLB 자동 교체 | 구현 | 실제 GLB 11종이 쓰이는 화면 확인 |
| 흔적: 자동 등록, 진입 때 전부 다시 그림, 1번 흔적 4종 | 구현 | 단위 시험 + 확정 후 화면 |
| 연출: 타이틀, 도입, 1번 `plant` 전체, 기본 결말, 창 열림 때 정지·흐림 | 구현 | 타이틀·도입·1번·기본 결말 3종·창 정지·흐림을 실험실 화면으로 확인 |
| 성능 | — | 그리기 74회, 삼각형 113,980개. 프레임 간격 판정은 헤드리스 한계로 미확인(7절) |

## 2. 파일 구조

| 파일 | 하는 일 |
|---|---|
| `index.ts` | 공개 진입점. `createStageDirector(host)`와 `StageDirector` 계약 타입 |
| `director.ts` | `StageDirectorImpl`. 장면 구성, 사건 진입·미리보기·확정·창·결말 흐름, 연출 도구(`StageContext`) 구현, 입력, 디버그 상태 |
| `api.ts` | 연출 모듈 인터페이스와 `StageContext`, `define*` 도우미, `EVENT_STAGE`(사건 → 무대) |
| `registry.ts` | `events/`·`traces/`·`stages/`·`windows/` 자동 등록(`import.meta.glob`, `*.test.ts` 제외) |
| `timeline.ts` | `Timeline`·`Run`. 모든 연출 시간은 앱 루프의 `update(dt)`로만 흐른다 |
| `framing.ts` | 안전 영역과 직교 절두체 계산(순수 함수) |
| `camera.ts` | 카메라 프리셋 보간, 화면 투영, 흔들림 |
| `presets.ts` | 카메라·환경 프리셋 값(02-staging 표 그대로), `CAMERA_DISTANCE` |
| `env.ts` | 주광·반구광·안개·노출·하늘·입자·흙 재질 묶음 보간, 무대 전등 |
| `sky.ts` | 화면 공간 하늘 그림(지평선을 무대 뒤 가장자리에 맞춤)과 종이색 막(전환·로드 대기) |
| `loader.ts` | GLB·그림 로더, 캐시, 묶음, 대체 기록, 시험용 실패·지연 주입(DEV 전용 옵션) |
| `assets.ts` | ID → 물체(단일 GLB → 키트 노드 → 기본 도형) |
| `fallbacks.ts` | 에셋이 없을 때 쓰는 기본 도형 |
| `materials.ts` | 공용 재질(`pal.vc`·`pal.vc-alpha`·`pal.glow`), `tex.kit-paint` 붓결 곱하기, 키트 재질 교체 |
| `geom.ts` | `PartsBuilder`(상자·원기둥 조합으로 작은 소품 만들기, 키트와 같은 UV 인코딩) |
| `farm.ts` | 주 무대(판·이랑 8개·건물·소품·모종 상자·값 종이·풀·흙 상태·창) |
| `onions.ts` | 양파 포기·보리 덮개(인스턴싱), 상태 전환 `sweep` |
| `park.ts` | 박경작(실제 리그 `ch.park` 또는 대체 인형), 클립·자세·걷기·소켓 |
| `particles.ts` | 입자 풀(그리기 1회)과 환경 입자 |
| `bubbles.ts` | 머리 위 말풍선 기호(글자 없음) |
| `targets.ts` | 선택 대상 등록, 선택 영역, 외곽선·땅 틀 강조, 화면 위치·가림 측정 |
| `outline.ts` | 강조 외곽선 재질 |
| `price-sheet.ts` | 창고 벽 값 종이(캔버스 그림, 글자 없음) |
| `baseline.ts` | 사건별 주 무대 기본 상태와 칸별 흔적 규칙(보리·퇴비·창) |
| `trace-keys.ts` | 흔적 키·새 흔적 판정·목록 합치기(순수 함수) |
| `generic.ts` | 모듈이 없는 사건·무대의 기본 연출(자리표시 상자 3개, 둥근 판) |
| `events/plant.ts` | 1번 사건 연출 |
| `traces/plant.ts` | 1번 흔적 4종 |
| `lab/lab.ts`, 저장소 루트 `lab.html` | 개발 전용 무대 실험실(8절) |
| `renderer.ts`, `viewport.ts` | WebGL 2 렌더러 생성·픽셀 비율·dt 제한(앱이 사용) |
| `assets/park-rig.ts` | 박경작 리그 정보(assets-integrate 소유, 읽기만 한다) |

## 3. 엔진

### 3.1 프레임과 수명

- 앱 루프가 `update(dt)` → `render()` 순서로 부른다. 연출 시간은 `update(dt)`로만 흐르므로 메뉴·탭 숨김에서 앱이 dt를 멈추면 연출도 멈춘다. 창이 열리면(`showWindow`) 무대는 `frozen`이 되어 dt 0으로 흐른다.
- 렌더러: `outputColorSpace = SRGB`, `NeutralToneMapping`, 노출은 환경 프리셋의 `exposure`, 그림자는 `PCFShadowMap`(주광 하나, 지도 1024, `radius 3`). 주 무대 그림자 범위는 8.5 m, 소형 무대는 4.6 m.
- 공개 메서드가 돌려주는 Promise는 reject하지 않는다. 앞선 흐름이 새 요청에 밀리면 순번(`seq`)과 `disposed` 경합으로 곧바로 resolve한다. `dispose()`는 진행 중 Run을 모두 끝 상태로 넘기고(`Timeline.skipAll`) 모든 Promise를 resolve한 뒤 GPU 자원과 입력 수신기를 해제한다.
- `webglcontextlost`에서 기본 동작을 막고 그리기를 멈추며 `contextLost`를 디버그 상태에 표시한다. `webglcontextrestored`에서 그리기를 다시 시작한다. GL 상태는 three.js 렌더러가 다시 만들고, 질감·형상·셰이더는 다음 그리기에서 다시 올라간다. 대상 화면 위치 캐시는 비운다.

### 3.2 카메라와 화면 맞춤(K6)

- 모두 직교 카메라다. 카메라는 대상점에서 `CAMERA_DISTANCE = 14` m 떨어져 있다. 직교라 거리는 화면 크기를 바꾸지 않고 안개만 바꾼다. 14에서는 `cam.farm.field`의 판 앞끝이 약 9 m, 뒤끝이 약 19 m라 02-staging 안개 범위(10~34 m)가 뒤쪽 건물부터 옅게 덮고 밭 대상은 흐려지지 않는다. 16에서는 `env.rain`·`env.frost-night`에서 밭이 묻혔다.
- `setInsets({top,right,bottom,left})`를 받으면 화면에서 인셋을 뺀 안전 영역에 프리셋 범위(폭 × 높이 m)가 다 들어오게 절두체를 비대칭으로 잡는다(`framing.ts`, `setViewOffset`과 같은 효과). 범위는 줄이지 않고 중심만 옮긴다.
- 인셋이 화면 대부분을 덮으면 안전 영역을 최소 가로 50%·세로 34%까지는 확보한다(`MIN_SAFE_FRACTION`). 이때 그만큼 패널 뒤로 들어간다.
- 프리셋 사이 이동은 `cameraTo(id, seconds)`로 보간한다. 사건 모듈이 카메라를 바꿔도 진입 끝에 사건 선택 구도로 돌아간다.

### 3.3 환경과 하늘

- `env.*` 프리셋 값(주광 색·세기·방위·고도, 반구광, 안개, 노출, 입자, 흙 재질, 전등)은 02-staging 3절 표 그대로다(`presets.ts`). 바꿀 때는 1.0 s 동안 함께 보간한다.
- 하늘은 화면 전체 사각형 하나에 그린다. 그림의 지평선(아래에서 42%)을 현재 무대의 뒤 가장자리(주 무대 z −4.0, 소형 무대는 모듈의 `backEdge`, 기본 −2.6)의 화면 높이에 맞추고 가로는 화면을 덮게 늘린다. 세로 화면에서 그림이 모자라면 위는 그림을 거울로 이어 붙인 뒤 아주 흐린 밉맵 색으로 녹이고, 판 아래는 따뜻하고 어두운 색으로 가라앉힌다. 가장자리 줄을 늘인 세로 줄무늬는 생기지 않는다.
- 무대 전등: 점광원 하나를 늘 장면에 두고 세기만 `lamps × 4.5`로 바꾼다. 빛 개수가 바뀌면 모든 재질 셰이더를 다시 만들기 때문이다. 주 무대는 창고 처마 밑 (−3.9, 2.3, −1.45), 소형 무대는 `defineStage({ lamp: [x,y,z] })`에 위치를 주면 켜진다. `env.frost-night`의 '창고 전등'이 이 빛이다.

### 3.4 로더와 재질

- `GLTFLoader` + `MeshoptDecoder`. 같은 ID는 한 번만 받고 `SkeletonUtils.clone`으로 복제한다. 경로는 `assets/models/<ID>.glb`, `assets/images/<종류>/<ID>.webp`(앱 `base` 기준 상대 경로).
- 묶음: L0(`sky.dusk`) → L1(주 무대·박경작) → 사건을 고르는 동안 다음 묶음을 미리 받는다(`prefetchBundleFor(slot)`). 사건 모듈의 `assets`도 진입 전에 받는다. 350 ms 넘게 걸리면 종이 막을 덮고 기다린다.
- 실패하거나 10 s 안에 오지 않으면 기본 도형으로 대체하고 `getDebugState().fallbacks`에 ID를 남긴다. 개발 서버는 없는 GLB 요청에 index.html을 200으로 돌려주므로 콘솔에는 404 대신 `Unexpected token '<'` 경고가 찍힌다.
- 키트 재질 이름이 `pal.*`이면 공용 재질로 바꾼다. 꼭짓점 색(COLOR_0) × `tex.kit-paint` 붓결이다. 키트 UV는 `uv' = 0.5 + uv/16`으로 구워져 있어 런타임 반복은 `KIT_UV_REPEAT = 16`이다. `PartsBuilder`로 만든 형상도 같은 인코딩을 쓰므로 같은 재질을 그대로 쓴다. `pal.*`이 아닌 재질(Tripo 모델)은 거칠기만 0.9로 맞춘다.
- 단일 GLB 창고 `bld.shed`(Tripo)는 앞벽에 빈 게시 종이가 그려져 있다. 값 종이 `sign.price-sheet`를 그 자리에 1.25배로 덮어 종이가 두 장으로 보이지 않게 한다(`farm.ts` `SHED_NOTICE_FIT`). 앞벽 깊이는 광선으로 찾는다.

### 3.5 선택과 화면 위치

- 포인터 이벤트를 캔버스에서 받는다. 마우스는 올림 강조, 터치는 올림 없음. 누른 뒤 손을 뗄 때 이동이 마우스 10 px·터치 22 px 이하면 선택이다. 선택 영역은 대상 경계에 마우스 4 px·터치 18 px를 더한 화면 사각형이다(작은 대상도 44 px 이상).
- `setInteractive(false)`면 선택과 올림을 받지 않는다. 진입·확정 연출 중에는 무대가 스스로 끈다. 키보드 선택은 앱이 맡는다.
- `onPick(targetId)`·`onHover(targetId|null)` 수신기를 등록한다. 미리보기 대상은 금색 외곽선, 올림은 옅은 외곽선, 이랑처럼 외곽선이 어울리지 않는 대상은 땅 위 사각 틀(`frame`)로 강조한다.
- `getTargetScreenPositions()`는 대상마다 `{targetId, x, y, width, height, rect, visible, occluded}`를 CSS px로 준다. `x,y`는 표식 점이다. `occluded`는 안전 영역 밖 비율, 화면 밖 비율, 큰 물체(창고·저온 창고·옆집·원두막·감나무)에 가린 비율 중 가장 큰 값이다. 가림은 3×3 표본 광선으로 재는데, 경계 상자에 걸리면 실제 삼각형으로 다시 본다. 0.5 이상이면 `visible: false`. 250 ms 동안 캐시하며 새로 재는 비용은 1.6~2.1 ms였다.

## 4. 연출 틀

### 4.1 자동 등록

`src/render/events/*.ts`, `traces/*.ts`, `stages/*.ts`, `windows/*.ts`의 **기본 내보내기**(모듈 하나 또는 배열)를 `registry.ts`가 모은다. 공용 파일을 고치지 않고 파일만 더하면 된다. `*.test.ts`는 제외된다. 기본 내보내기가 없는 도우미 파일은 조용히 넘어가고, 같은 ID가 두 번 나오면 경로 순서상 앞의 것을 쓰며 콘솔에 `[stage]` 경고를 남긴다. Vite와 Vitest 모두 `import.meta.glob`을 빌드 때 펼친다(`registry.test.ts`가 Vitest에서 확인한다).

| 종류 | 만들기 | 위치 | 키 |
|---|---|---|---|
| 사건 | `defineEvent({...})` | `events/<사건 ID>.ts` | `id`(원고 사건 ID) |
| 흔적 | `defineTraces({ ids, apply })` | `traces/<출처 사건>.ts` | `ids`의 흔적 ID |
| 소형 무대 | `defineStage({ id, assets, build, backEdge?, release?, lamp? })` | `stages/<무대>.ts` | `id`(`stage.market` 등) |
| 일·쉼 창 | `defineWindow({ window, open, close, feedback?, anchors? })` | `windows/<창>.ts` | `'work'` 또는 `'rest'` |
| 결말 | `defineEnding({ play })` | `events/ending.ts` | 하나 |
| 타이틀·도입 | `defineShow('title' \| 'intro', show)` | `events/` | 하나씩 |

모듈이 없는 사건은 `generic.ts`가 자리표시 대상 3개로 대체하고, 없는 소형 무대는 둥근 판으로 대체한다. 그래도 게임은 끝까지 진행된다.

### 4.2 사건 진입 순서(`setEvent`)

1. 사건 모듈의 `assets`와 무대 에셋을 받는다(350 ms 넘으면 종이 막).
2. 진입 Run을 시작한다. `instant`(이어하기·움직임 줄이기)면 바로 건너뛴다.
3. 앞 사건을 정리하고(`exit`, 사건 층 비우기) 무대를 붙인다. 전환 종류: `cut`·`continue`·`season`·`revisit`·`stage-in`·`stage-swap`·`none`.
4. 주 무대면 `baseline.ts`의 사건별 기본 상태로 되돌리고(`farm.reset` + 계절·포기·풀·흙·모종 상자), 박경작을 시작 자리 `mark.home`(0, 1.0, 방위 20°)에 둔다. 소형 무대는 (−0.2, 1.1, 20°).
5. `setup(ctx, view)` → A·B·C 대상 명세. 빠진 칸은 자리표시 대상으로 채운다.
6. 흔적을 **전부** 다시 그린다(7절). 이번 진입에서 처음 보이는 흔적만 `isNew`다.
7. 대상 등록, 전환 연출, 그림자 범위, 선택 영역 갱신.
8. `enter(ctx, view)`. 끝나면 사건 선택 구도로 맞추고 다음 묶음을 미리 받는다.

미리보기는 `preview(ctx, targetId, index)`가 미리보기 층에 그린다. 다른 대상을 고르면 박경작을 0.15 s에 시작 자리로 되돌리고 미리보기 층을 비운 뒤 다시 부른다. 확정은 `confirm(ctx, presentation, index)` 뒤에 새 흔적의 `apply`를 `isNew: true`로 부른다.

### 4.3 시간 규칙(건너뛰기·움직임 줄이기·dispose)

- 연출 코드는 `ctx.wait`·`ctx.tween`·`ctx.parallel`과 `ctx.park.*`(Run을 받는 것)만 기다린다. `setTimeout`·`requestAnimationFrame`·`performance.now`를 쓰지 않는다.
- 건너뛰면 남은 대기·보간이 끝 상태(`apply(1)`)로 즉시 끝나고 코드가 이어서 끝까지 진행된다. 그래서 **끝 상태는 연출 코드의 마지막 줄이 정한다.** 건너뛰기용 분기를 따로 만들지 않는다.
- `ctx.instant`가 참이면 소리(`ctx.signal`)와 입자(`ctx.emit`)는 자동으로 무시된다. 끝 상태에 필요한 일(물체 숨기기, 상태 바꾸기)은 `instant`와 상관없이 실행되게 둔다.
- 움직임 줄이기에서는 진입·확정이 즉시 끝 상태가 되고 카메라 흔들림이 꺼진다. 실험실 측정에서 진입 54 ms, 확정 48 ms였다.

## 5. 사건 모듈 쓰는 법

### 5.1 인터페이스

```ts
// src/render/events/<사건 ID>.ts
import { defineEvent } from '../api.ts';

export default defineEvent({
  id: 'frost',                 // 원고 사건 ID
  stage: 'main-farm',          // EVENT_STAGE와 같아야 한다(registry.test.ts가 확인)
  camera: 'cam.farm.night',    // 선택 구도(생략 시 주 무대 cam.farm.field, 소형 무대 cam.stage.round)
  env: 'env.frost-night',      // 또는 (view) => …
  assets: ['prop.fleece-roll'],// 진입 전에 받을 에셋
  setup(ctx, view) { /* 즉시 배치, [A, B, C] 대상 명세 반환 */ return []; },
  async enter(ctx, view) { /* 진입 연출 ≤ 8.5 s(전환 제외) */ },
  async preview(ctx, targetId, index) { /* ≤ 0.6 s, null이면 해제 */ },
  async confirm(ctx, presentation, index) { /* ≤ 4.6 s */ },
  exit(ctx) { /* 선택 사항. 층은 자동으로 비운다 */ },
});
```

| 단계 | 규칙 |
|---|---|
| `setup` | 기다리지 않는다(애니메이션 금지). 같은 입력이면 같은 결과. 흔적보다 먼저 불리므로 흔적이 덮어쓸 상태를 여기서 정하지 않는다. 기본 상태(`baseline.ts`)와 다른 것만 바꾼다 |
| 대상 명세 | `object`(보이는 물체), `extra`(함께 강조할 물체), `hit`(선택 영역 직접 지정, 무대 좌표 중심·크기), `label`(표식 위치), `frame`(땅 위 사각 틀), `focus`(박경작이 바라볼 점). 세 대상의 선택 영역이 겹치지 않게 한다 |
| `enter` | `view.previous`·`ctx.from`으로 앞 장면을 보고 이어 붙인다. 끝나면 박경작이 시작 자리 근처에 서 있게 한다 |
| `preview` | 미리보기 층(`ctx.layer`)에만 물체를 더한다. 박경작은 다가가거나 바라보기만 한다(0.4 m 이내). 다음 미리보기 전에 층이 비워진다 |
| `confirm` | 끝 상태가 흔적 모듈이 그리는 상태와 같아야 한다. 확정 연출에서 놓은 물체가 흔적과 겹치면 숨긴다(1번 B의 퇴비 더미 예) |
| 소리 | `ctx.signal('sfx.…', { pan: ctx.panOf(점), gainDb })`. ID는 [02 소리](../assets/02-audio.md)를 따른다 |
| 좌표 | 무대 좌표(m). 주 무대는 판 중심이 원점이고 +z가 화면 앞쪽, 이랑 n의 z는 `rowZ(n)`이다 |

### 5.2 `StageContext` 도구

| 분류 | 도구 |
|---|---|
| 시간 | `run`, `instant`, `reducedMotion`, `wait(s)`, `tween(s, k => …, ease?)`, `parallel(...)` |
| 소리 | `signal(id, opts)`, `sound`(원래 통로: 환경음·음악·효과), `panOf(점)` |
| 장면 | `scene`, `camera3`, `stageId`, `stageRoot`, `layer`(지금 단계의 층), `traceLayer`, `farm`(주 무대일 때 `FarmStage`), `park`, `view`, `from`, `traces`, `hasTrace(id)` |
| 에셋 | `materials`(공용 재질), `instance(id)`, `add(id \| 물체, at?, { rotY°, scale, parent })`, `node(id)`, `target(targetId)`, `focusOf(targetId)`, `setVariant(물체 \| id, 상태)`, `own(자원)` |
| 카메라·환경 | `cameraTo(id, s?, overrides?)`, `envTo(id, s?)`, `skyTo(skyId, color, s?)`, `sunScale(k, s?)`, `shake(amount, s)` |
| 움직임 | `moveTo`, `scaleTo`, `rotateTo(°)`, `settle`(0.3 s 내려앉기), `popIn`, `popOut`, `bob` |
| 효과 | `particles`, `emit(n, (i, p) => …)`(위치·속도·수명·크기·색·투명도·중력), `bubble(kind, 물체 \| 점, s)`(`phone`·`question`·`sigh`·`photo`·`pain`·`note`) |

자주 쓰는 하위 도구는 다음과 같다.

- `ctx.park`: `place(x, z, 방위°)`, `face(점 \| 방위°, run, s)`, `walk([점…], run, { duration \| speed, facing, sound })`, `stepToward(점, m, run, s)`, `pose('stand' \| 'crouch' \| 'sit' \| 'lie' \| 'carry', run, s)`, `play('idle' \| 'walk' \| 'work' \| 'lift' \| 'call' \| 'sit' \| 'bow', fade, { loop, timeScale })`, `gesture(clip, run, s)`, `socket('hand.r' \| 'hand.l' \| 'head' \| 'back')`(손에 쥐기: `ctx.add(물체, [0,0,0], { parent: park.socket('hand.r') })`). 걸음은 클립 접지 속도(0.99 m/s)에 맞춰 재생 속도를 바꾸므로 발이 미끄러지지 않는다.
- `ctx.farm`: `onions.set({행: 상태})`·`setAll`·`sweep(상태들, run, s)`(왼쪽부터 물결 전환)·`setShape(상태, 모양)`·`setWeeds(0~1)`·`removeRange(행, xMin, xMax)`, `setSoil({행: 'bare' \| 'rich' \| 'buried' \| 'wet' \| 'cracked'})`, `setEnvSoil`, `setSeason`, `setWindowClosed(닫힘, run, s)`, `priceSheet.set({ thisYear, nextLine, glow })`, `seedlingTrays`, `node('row.3')` 등. 포기 상태는 `none`·`seedling`·`young`·`frost-tip`·`tip-scar`·`dry-yellow`·`hail-torn`·`trimmed`·`blight`·`grown`·`ripe`·`barley`.
- 작은 소품은 `new PartsBuilder()`로 상자·원기둥을 조합해 `ctx.materials.kit`로 그린다(키트와 같은 붓결). 만든 형상은 `ctx.own(geometry)`로 해제 목록에 넣는다.

### 5.3 1번 사건 예(`events/plant.ts`)

```ts
export default defineEvent({
  id: 'plant',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.dusk',
  assets: ['prop.fertilizer', 'prop.compost'],

  setup(ctx) {
    const fert = ctx.add('prop.fertilizer', [-4.6, 0, -1.2], { rotY: 18 });
    const compost = ctx.add('prop.compost', [1.2, 0, -2.6], { rotY: -10, scale: 0.7 });
    const basket = ctx.add('prop.barley-basket', [3.05, 0, 0.02], { rotY: 10 });
    const rows = [1, 2, 3].map((r) => ctx.farm?.node(`row.${r}`)).filter(Boolean);
    const midZ = (rowZ(1) + rowZ(3)) / 2;
    return [
      { object: fert, label: [-4.6, 1.25, -1.2], focus: [-4.6, 0, -1.2] },
      { object: compost, label: [1.2, 1.05, -2.6], focus: [1.2, 0, -2.6] },
      { object: basket, extra: rows, hit: { center: [0.15, 0.14, midZ + 0.12], size: [7.2, 0.4, 1.8] },
        frame: { center: [0, 0, midZ], width: 6.95, depth: 1.42 }, focus: [1.6, 0, midZ] },
    ];
  },

  async enter(ctx) {
    if (ctx.from === 'intro' && ctx.farm) {           // 도입에서 이어짐: 값 종이의 빈 올해 칸
      await ctx.cameraTo('cam.farm.shed', 0.9);
      await ctx.tween(1.2, (k) => ctx.farm!.priceSheet.set({ glow: Math.sin(Math.PI * k) * 0.9 }));
      await ctx.cameraTo('cam.farm.field', 0.9);
    }
    await ctx.park.pose('crouch', ctx.run, 0.35);    // 고랑에 쪼그려 흙 한 줌(1.2 s)
    // … 손 소켓에 흙덩이 popIn → 0.35 s → popOut
    await ctx.park.pose('stand', ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {              // 0.6 s 이내, 미리보기 층에만 그림
    const focus = ctx.focusOf(targetId!);
    if (index === 0) { /* 0.4 m 다가감 + 포대 들썩 + 흰 가루 */ }
    else if (index === 1) { /* 다가감 + 김 */ }
    else { /* 그쪽을 봄 + 세 이랑 위 옅은 초록 물결 0.8 s */ }
  },

  async confirm(ctx, _p, index) {
    // A 4.4 s: 걸어감 1.0 → 포대 4단계 줄어듦 + 알갱이 → 모종 물결 1.0 → env.dusk-deep 0.4
    // B 4.6 s: 걸어감 1.2 → 쇠스랑 1.4(김) → 이웃 창가 0.6 → 창 닫힘 0.5 → 검은 흙 → 모종 0.7
    // C 4.2 s: 걸어감 1.4 → 씨 뿌리는 궤적 + 1~3번 보리 덮개 1.5 → 4~8번 모종 1.0
    // 모종을 심은 뒤에는 둑의 모종 상자를 'empty'로 바꾼다(흔적 복원 때는 다음 사건 기본 상태가 정한다).
  },
});
```

전체 코드는 `src/render/events/plant.ts`에 있다. 1번은 진입 → 미리보기 → 확정 → 흔적의 모든 단계를 쓰는 참고 구현이다.

## 6. 주 무대 기본 상태(`baseline.ts`)

진입 때 `setup`보다 먼저 적용된다. 사건 모듈은 다른 것만 바꾼다. 결말은 마지막 사건의 계절을 유지한다.

| 사건 | 계절 | 포기 | 풀 | 흙 | 모종 상자 |
|---|---|---|---|---|---|
| plant | 가을 | 없음 | 0 | 보통 | 가득 |
| hands | 겨울 | young | 1 | 보통 | 숨김 |
| frost | 봄 | young | 0.3 | 보통 | 숨김 |
| drought | 봄 | dry-yellow | 0.2 | 갈라짐 | 숨김 |
| hail | 여름 | grown | 0.2 | 보통 | 숨김 |
| blight | 여름 | grown, 5·6번 blight | 0.3 | 젖음 | 숨김 |
| harvest | 여름 | ripe | 0.1 | 보통 | 숨김 |
| seed | 가을 | 없음 | 0 | 보통 | 빈 상자 |

칸별 도우미: `seasonOfSlot(slot)`, `barleyStageOfSlot(slot)`(≤3 `short` 0.15 m → 4·5 `tall` 0.25 m → 6·7 `ears` → 8 이상 `straw`), `compostScaleOfSlot(slot)`(1·2 → 1.0, 3 → 0.85 … 8 → 0.6), `neighborWindowClosed(slot, 품앗이)`(5번까지 닫힘, 품앗이 흔적이 있으면 열림).

## 7. 흔적 모듈 쓰는 법

```ts
// src/render/traces/<출처 사건>.ts
import { defineTraces } from '../api.ts';

export default defineTraces({
  ids: ['trace.fleece-own-field', 'trace.frost-bitten-tips', 'trace.fleece-four-fields'],
  async apply(ctx, trace, info) {
    // info: { slot(1~10, 결말 11), eventId, ending, isNew, all, stageId }
  },
});
```

- **멱등**: 무대는 진입마다 흔적 층을 비우고 저장된 선택 기록의 흔적을 전부 다시 그린다. 같은 `trace`·`info`면 같은 상태여야 한다. 누적되는 조작(예: `scale *= 0.9`)을 하지 않고 칸(`info.slot`)에서 상태를 계산한다.
- **물체는 `ctx.add`로 흔적 층에** 둔다. 농장 상태(`farm.setSoil`·`onions.set`)는 사건 기본 상태 다음, `setup` 다음에 적용된다.
- **새 흔적만 움직인다**: `info.isNew`가 참이면 이번 진입·확정에서 처음 보이는 흔적이다. 확정 연출이 직접 보여 준 흔적(`info.eventId === trace.eventId`)은 다시 움직이지 않고, 나중 사건에서 처음 보이면 `ctx.settle(물체)`(0.3 s)로 내려앉힌다. 이어하기로 들어오면 `isNew`는 모두 거짓이다.
- **다른 무대**: 주 무대 흔적은 `ctx.farm`이 null이면(소형 무대) 그리지 않는다. 소형 무대에서 회상할 흔적은 그 사건 모듈이 `ctx.hasTrace(id)`로 보고 그린다.
- **결말**: `info.ending`이 있으면 결말 모습(예: 1C 보리 이랑 → 갈아엎은 검은 흙)으로 그린다.
- 시험: `src/render/traces.test.ts`처럼 가짜 `ctx`로 칸별 상태와 멱등성을 확인한다.

## 8. 무대 실험실(`lab.html`, 개발 전용)

`npx vite --port <포트>`로 개발 서버를 띄운 뒤 `http://127.0.0.1:<포트>/lab.html`을 연다. 앱 없이 무대를 가짜 화면 정보로 몬다(실제 규칙 `newRun`·`confirmChoice`로 앞 사건 선택을 재현한다). `vite build` 입력은 `index.html`뿐이라 배포 결과에 실험실 파일과 `window.__lab`이 없다(9절에서 확인).

| URL 인자 | 뜻 |
|---|---|
| `event=plant` | 사건 ID |
| `choices=0,2,1` | 앞 사건 선택(칸 순서) |
| `random=frost,hail` | 무작위 칸에서 고를 사건 |
| `seed=7` | 판 씨앗 |
| `insets=none\|desktop\|mobile` | UI 인셋 흉내(desktop {top 56, right 400, bottom 24}, mobile {top 48, bottom 360}) |
| `rm=1` | 움직임 줄이기 |
| `auto=title\|intro\|event`, `instant=1` | 열자마자 실행 |
| `markers=0` | DOM A·B·C 표식 숨김 |
| `fail=kit-farm,sky.dusk` | 에셋 실패 주입(대체 확인) |
| `delay=ch.park:3000` | 에셋 지연 주입(로드 대기 막 확인) |

패널에는 타이틀·도입·진입·복원 진입·다음, 미리보기 A/B/C/해제, 확정 A/B/C·건너뛰기, 일·쉼 창, 결말 4종, 환경·카메라 선택, 여백·움직임 줄이기가 있다. 캔버스에서 직접 누르면 실제 선택 입력 경로(`onPick`)로 미리보기가 된다. 소리는 가짜 수신기가 `sounds` 목록에 기록한다.

콘솔 `window.__lab`(개발 빌드만): `go(사건, 선택, opts)`, `preview(i \| null)`, `confirm(i)`, `next()`, `title()`, `intro()`, `window('work' \| 'rest' \| null)`, `ending(kind)`, `skip()`, `env(env, cam)`, `reduced(bool)`, `insets(key)`, `hidePanel()`, `seed(n)`, `debug()`, `targets()`, `info()`(그리기 수·삼각형·자원 수), `perf(프레임)`, `sounds`, `picks()`, `stage`(무대 객체).

브라우저 검증 스크립트(저장소 밖 `C:\Users\hsoh\Tools\browser-verify\r1\render-core\`): `flow.mjs <w> <h> <태그> <확정 칸> [insets]`(타이틀 → 도입 → 1번 진입 → 실제 클릭·탭 미리보기 → 확정 → 흔적), `envs.mjs`(환경 7종 같은 구도), `app1.mjs`(index.html 실제 흐름), `prod.mjs`(배포 빌드), `rm.mjs`(움직임 줄이기), `leak.mjs`(반복 진입 자원), `occ.mjs`(가림), `perf.mjs`·`raf.mjs`(성능·빈 페이지 기준), `ctx.mjs`(컨텍스트 손실·복구), `endwin.mjs`(창·결말).

## 9. 검증 결과(1차, 2026-12-16)

환경: Windows 10, Chrome 헤드리스(`channel: 'chrome'`), ANGLE Direct3D11, GeForce GTX 960. 스크린숏은 `C:\Users\hsoh\LifeRoad17-Art\02\_verify\r1\render-core\`.

| 확인 | 결과 | 근거 |
|---|---|---|
| 타입 검사 `npx tsc --noEmit` | 통과 | 저장소 전체 오류 0(마지막 실행). 작업 중에는 다른 담당의 작업 중 시험 파일(`src/ui/format.test.ts`, `src/audio/cues.test.ts`) 오류가 잠시 있었다 |
| 단위 시험 `npx vitest run` | 통과 | 전체 21 파일 356개 통과·1개 건너뜀. render는 6 파일 66개(`framing`·`timeline`·`registry`·`traces`·`renderer`·`viewport`) |
| 저장소 밖 배포 빌드 | 통과 | `npx tsc && npx vite build --outDir …/_verify/r1/render-core/dist`. 결과에 `lab.html`·`lab.ts`·`window.__lab`·`window.__lr17`·`URLSearchParams`·`reference/` 없음 |
| 배포 빌드 실제 흐름 | 통과 | `vite preview`에서 `__lr17`·`__lab` 정의 안 됨. 새 이야기 → 첫 사건으로 → 캔버스 클릭으로 B 미리보기(금색 외곽선·김) → 이걸로 선택하기 → 결과 패널. 404 없음 |
| 실험실 1280×720·768×1024·390×844 | 통과 | 타이틀·도입(별·걷기)·도입에서 이어진 진입(창고 값 종이 → 밭 → 쪼그려 흙 한 줌)·A/B/C 미리보기(실제 마우스·터치)·확정 A/B/C·흔적 |
| index.html 1번(1280×720 마우스, 390×844 터치) | 통과 | 앱 인셋 적용 상태에서 A·B·C 모두 상단 막대와 아래 패널 사이에 보이고, 캔버스 클릭·탭이 앱 미리보기 카드로 이어짐. 확정 B·C 뒤 흔적 표시 |
| K6 대상 가림(1280×720·390×844) | 통과 | A 0, B 0, C 0.2(이랑 오른쪽 끝이 원두막 지붕 아래), 모두 `visible` |
| 환경 7종 같은 구도(3개 화면 크기) | 통과 | dusk·cold·frost-night·dry·rain·warm·bright. frost-night은 창고 전등 빛 웅덩이와 옆집 창 불빛으로 읽힌다 |
| 움직임 줄이기 | 통과 | 진입 54 ms, 미리보기 9 ms, 확정 48 ms에 끝 상태 |
| 반복 진입 자원 | 통과 | 6회 진입·확정에서 형상 49·텍스처 12·셰이더 12로 고정, 진행 중 Run 1 |
| 콘솔 | 경고 3종만 | 없는 키트 `kit-villagers`·`kit-market`·`kit-farm-life`의 대체 경고. 오류·페이지 예외 없음 |
| 성능: 그리기·삼각형 | 통과 | 1번 선택 대기 중 그리기 74회(≤120), 삼각형 113,980개(≤250k), 셰이더 11~12 |
| 성능: 프레임 간격 p95 ≤ 17.5 ms | 미확인 | 헤드리스 Chrome은 빈 페이지에서도 rAF 간격 p50 17.9·p95 18.1 ms(약 56 Hz)라 판정할 수 없다. 같은 조건에서 무대는 간격 p95 19.3 ms, CPU 그리기 시간 p95 5.9 ms |
| 컨텍스트 손실·복구 | 통과 | 실험실에서 `WEBGL_lose_context.loseContext()` → `contextLost: true`, 손실 중에도 미리보기·확정 흐름이 4.7 s에 끝남 → `restoreContext()` 뒤 `contextLost: false`, 하늘·그림자·질감·흔적이 다시 그려짐(`ctx-restored.png`) |
| 결말·일/쉼 창 기본 연출 | 통과(기본 동작) | 창 열림: `blur(3px) saturate(0.85)`·어둡게·선택 꺼짐, 닫으면 복원. 기본 결말 hope(모종 물결) 2.5 s·survive(빈 모종 상자·나르기) 3.8 s·broken(풀 자람·둑 끝에 앉음) 3.1 s에 끝나고 흔적은 결말 모습(`endwin-sheet.png`). 결말·창 전용 모듈은 다음 차수 담당 |

## 10. 02-staging과 다른 점

| 항목 | 명세 | 구현 | 이유 |
|---|---|---|---|
| `prop.barley-basket` 위치 | (3.55, 0, −0.75) | (3.05, 0, 0.02) | 명세 자리는 원두막 지붕에 가려 C 대상이 보이지 않는다(K6) |
| `ch.park.poses` | L1 묶음 | 받지 않음 | assets-integrate가 만들지 않기로 했다. 자세는 `ch.park` 클립의 정지 시각(`assets/park-rig.ts`) |
| 값 종이 위치·크기 | 앞벽 (−3.5, 1.45, −1.98), 0.42 × 0.6 | 단일 GLB 창고일 때 (−3.69, 1.19, 앞벽+2 cm), 1.25배 | Tripo 창고의 앞벽에 그려진 빈 게시 종이를 덮는다 |
| 1C 보리 첫 모습 | 0.15 → 0.25 → 이삭 → 짚 | 확정 직후부터 0.15 m | 명세 순서 그대로. 0.06 m 싹 단계를 없애 1번 직후에도 흔적이 읽히게 했다 |
| 카메라 거리 | 정하지 않음 | 14 m | 3.2절 |
| 창고 전등 | `env.frost-night` 문구 | 점광원(lamps × 4.5) | 3.3절 |

## 11. 알려진 문제와 다음 할 일

- `kit-villagers`·`kit-market`·`kit-farm-life`가 아직 없어 이웃 인형·시장 소품·밭 생활 소품(보리 씨 바구니 등)이 기본 도형이다.
- 타이틀 화면에서 제목 카드는 왼쪽 52 px에 떠 있어 UI가 왼쪽 인셋으로 보지 않고 아래 인셋 578 px를 보낸다. 무대는 최소 세로 34%를 확보해 위쪽 띠에 작게 그린다. 제목 카드를 왼쪽 인셋으로 보내면 판이 오른쪽 넓은 자리에 크게 놓인다.
- 프레임 간격 판정은 GPU가 있는 일반(헤드풀) 브라우저에서 다시 재야 한다.
