# 02 체험판 앱 구조

2026-12-16 · M1 규칙·데이터·저장 구현, 1회차 통합(앱·화면·무대·소리·놀이 연결) · [1회차 기록](../verification/2026-12-16-02-round-1.md) · [제작 방향](../product/stage-02-3d.md) · [MVP 계획](../product/mvp-02.md) · [공통 규칙](../features/play/README.md) · [장기 진행·저장](../features/progress/README.md) · [화면 흐름](../ui/flow.md) · [웹 개발 기준](README.md)

규칙·이야기 데이터·저장은 순수 TypeScript 모듈이 소유한다. DOM과 Three.js는 앱이 만든 읽기 전용 보기(GameView)를 그리고, 바꾸고 싶은 것은 의도(Intent)로만 보낸다. 모듈 사이의 약속은 [`src/app/contracts.ts`](../../src/app/contracts.ts)에 타입으로 둔다. 이 문서의 ‘구현’은 코드와 자동 검사가 있는 항목, ‘계약’은 타입만 정한 항목이다.

## 모듈

| 경로 | 역할 | 상태 |
|---|---|---|
| `src/data/story02.ts` | 02 원고의 사건·선택·수치·결말·후일담·소포·현실 이야기. 원고에 없는 인물 카드 문구, 사건별 표정(EVMOOD), 일·쉼 세부, 인터뷰·K-SDGs는 검토용 HTML에서 옮겼다. | 구현. 인터뷰·K-SDGs는 공개 전 검수 필요 |
| `src/data/story02-traces.ts` | 확정한 선택이 무대에 남길 흔적 ID와 설명. [연출 명세 5절](../scenes/02-staging.md#5-흔적-표)이 같은 ID를 쓴다. | 구현(신규 설계) |
| `src/data/index.ts` | 이야기 등록, 사건 조회, 선택 대상 ID(`e01.a`~`e10.c`) | 구현 |
| `src/game/` | 난수(`rng`), 한 판 생성·미리보기·확정·진입 효과·결말(`rules`), 일·쉼 보상(`windows`), 예감(`hints`), 흔적(`traces`), 화면·무대용 보기(`view`) | 구현. DOM·Three.js·저장소를 가져오지 않음 |
| `src/save/` | 저장소 어댑터, 진행 중인 판 검사, 누적 기록, 설정, 단일 저장 소유자(`createSaveStore`) | 구현 |
| `src/app/contracts.ts` | 앱 단계, 입력 의도, GameView, 무대·소리·놀이 인터페이스 | 계약(타입만). 1회차에 `AmbienceId` `'intro'`를 더했다. |
| `src/app/app.ts` | 상태 기계(`createApp`), 의도 큐, 저장 호출, 무대 감시 | 구현. `app.test.ts` 41개 |
| `src/app/start.ts`, `src/main.ts` | 브라우저 조립(`startGame`): WebGL2 확인, 화면·소리·놀이·무대 생성, 루프 소유, 해제 | 구현. 무대 묶음은 동적 import(`src/render/boot.ts`) |
| `src/app/lazy-stage.ts` | 무대 묶음이 오기 전 무대 호출을 모았다가 순서대로 다시 부르는 대리 무대 | 구현. `lazy-stage.test.ts` 5개 |
| `src/app/dev-hooks.ts` | 개발 빌드 시험 손잡이 `window.__lr17`(보기·상태 해시·의도·고정 새 판·무대 진단·성능 표본). URL `?seed=&events=&draws=` | 구현. `import.meta.env.DEV` 안에서만 동적 import(배포물 0건) |
| `src/ui/` | 타이틀·소개·사건·결과·일·쉼·결말·현실 이야기, 겹친 창, 자막, 글 진행 대체 화면, 대체 모형 안내 | 구현. 단위 시험 3개 파일 |
| `src/render/` | `StageDirector`: 직교 디오라마, 환경·카메라 프리셋, 로더·대체 도형, 사건 12·흔적·소형 무대 7·일·쉼·결말 연출. 작성 규칙은 [무대 작성 안내](02-render.md) | 구현. 단위 시험 6개 파일 |
| `src/audio/` | `AudioDirector`: 첫 입력 뒤 시작, 채널·덕킹·반복·구간 신호, 장면 소리, 자막 통지, 숨김·멈춤 | 구현. 음원 83개와 `manifest.json` 연결 |
| `src/minigames/` | 양파 고르기, 원두막의 밤(시작 카드·조작 그림 포함), 무대 반응 통지 | 구현. 단위 시험 3개 파일 |
| `tools/story02/` | 원고 파서, HTML 추출, 원고·HTML 대조, 고정 입력, 경로 재생, 앱 데이터 투영 | 구현. 가져오기만으로는 실행되지 않음 |

## 데이터 흐름

입력(DOM·키보드·3D 선택) → `Intent` → 앱 상태 기계 → 규칙(`src/game`) → 저장(`src/save`) → `GameView` → UI·무대·소리 → 렌더링

| 프레임 순서 | 담당 | 내용 |
|---|---|---|
| 1. 입력 수집 | UI, `StageDirector.onPick`, 키보드 | 이벤트 처리기는 의도를 큐에 넣기만 한다. 키 반복(`repeat`)은 버린다. |
| 2. 규칙 | 앱 → `src/game` | 현재 단계가 받는 의도만 처리한다. 규칙 함수는 새 상태와 결과를 돌려주고 입력 상태를 바꾸지 않는다. |
| 3. 저장 | 앱 → `SaveStore` | 아래 복구 지점에서만 쓴다. 미리보기는 저장하지 않는다. |
| 4. 보기 | 앱 | `buildRunView(state, { hints })`와 단계로 `GameView`를 만들고 구독자에게 알린다. |
| 5. 무대·소리 | `StageDirector`, `AudioDirector` | 바뀐 보기만 반영한다. 연출이 끝나면 Promise로 알린다. |
| 6. 렌더링 | 앱 루프 | `director.update(dt)` 뒤 `renderer.render`. `dt`는 0.1초로 자른다. |

## 확정 한 번의 처리

`confirmChoice(state, index, { minigames })`가 [공통 규칙](../features/play/README.md#한-번의-확정이-처리되는-순서)의 순서를 그대로 따른다. 원작 `choose`·`afterChoose`와 같은 결과인지 `npm run story:02`가 무작위 경로 3,000개로 다시 비교한다.

| 순서 | 처리 | 결과에 남는 값 |
|---|---|---|
| 1 | 판이 끝났거나 일·쉼 창이 대기 중이면 거절(`ended`, `pending-window`) | `{ ok: false, reason }` |
| 2 | `choiceView`로 후보 구성. 이전 표시가 `alt.if`와 맞으면 문구·변화량·결과만 덮는다. | `view`(미리보기와 같은 값) |
| 3 | 확률 선택이면 시드의 다음 난수 1회. 값 < p면 성공 | `risk`(`roll`, `success`), `rngCalls + 1` |
| 4 | 변화량 → 0~100 제한 → 원 선택의 `set` 기록 → 선택 번호 증가 | `raw`, `applied`, `afterChoice`, `flagSet` |
| 5 | 한계 전이고 10번째가 아니면 다음 사건 `enter`를 순서대로 1회씩 | `enter[]`(직전 비용과 분리) |
| 6 | 결말: 10 이하 → 멈춤, 10번 뒤 땅의 내일 49 이상·모두 25 이상 → 희망(`pumasi`·`young`이면 숨은 결말), 나머지 → 버팀 | `ending`(후일담 앞 3개, 소포) |
| 7 | 결말이 아니면 일·쉼 창 대기 | `windows`, `restDeferred` |

새 판은 `newRun(seed)`가 시작값을 복사하고 4번·6번 묶음을 칸 순서대로 균등 추첨한다. 난수는 원작 `lrRng`와 같고, 상태에는 시드와 호출 수만 둔다. 복원한 판은 같은 위치의 난수를 다시 뽑는다.

## 일·쉼 창의 위치

HTML v13의 `decoratePlay`·`afterChoose`를 읽어 정했다.

| 창 | 원작 동작 | 웹 구현 |
|---|---|---|
| 양파 고르기 | 6번 확정 결과 뒤 7번 사건(선별장 회의)을 그릴 때 연다. 7번 선택 전이다. 한 판에 한 번 | 6번 확정의 `windows`에 `work`를 넣는다. 끝내야 7번을 확정할 수 있다. [제작 방향](../product/stage-02-3d.md#화면과-흐름)과 [연출 명세](../scenes/02-staging.md#양파-고르기)도 이 순서다. |
| 원두막의 밤 | 확정마다 결말이 아니고 쉼 표시 2회, 또는 1회 이상이며 몸과 일손 ≤ 35면 한 번 연다. | 같은 조건으로 `rest`를 넣고 `rest.offered`를 켠다. M5 예시(서리·우박, 고르기 건너뛰기, B A A A A A C C B)는 9번 뒤 11/35/59/73에서 열린다. |
| 둘이 겹칠 때 | 일이 먼저 열리고 쉼표는 취소된 뒤 다음 확정 때 다시 판정한다. | 같다(`restDeferred`). 02의 실제 경로에서는 6번까지 겹치지 않음을 전 경로 검사로 확인했다. |
| 보상 | 일: 성취율 0.999 이상 +5, 나머지 반올림(×4), 건너뛰기 0. 쉼: 3 + 반올림(×5), 건너뛰기 0.4, 만점이면 가장 낮은 다른 자원 +2 | `resolveWork`, `resolveRest`. 미니게임을 끄면 창과 보상이 없다. |

**원작과 다른 점**

- 대기 중인 창을 판과 함께 저장한다. 원작은 쉼표를 여는 순간 완료로 저장해 새로고침하면 쉼표를 잃고, 일은 다시 연다. 웹에서는 둘 다 같은 창으로 복귀한다.
- 원작은 돌발 배정에 저장하지 않는 별도 난수를 썼다. 웹은 한 시드가 배정과 확률 판정을 모두 정한다. 사건 ID도 함께 저장한다.
- 미니게임을 다시 켜면 아직 하지 않은 양파 고르기를 다시 대기시킨다(`setMinigamesEnabled`). 원작은 메뉴가 열린 동안이라 다시 열리지 않는다.
- 우체부 답장(+2, 세 사람 이상)과 받은 소포(+4)는 MVP에서 생기지 않는다. 02 한 편만 있고 02는 소포를 받지 않는다.
- 원작은 단추를 누르면 바로 확정한다. 웹은 미리보기 뒤 확정하는 단계를 더한다([화면 흐름](../ui/flow.md)).

## 앱 단계와 전이

단계는 `AppPhase` 하나이고 메뉴·설정·지난 이야기·확인 창은 그 위의 `Overlay`다.

| 단계 | 받는 의도 | 다음 단계와 호출 |
|---|---|---|
| `boot` | 없음 | 설정·기록·판을 읽고 `title`. 손상이면 `notices`에 이유를 남긴다. |
| `title` | `title/new`, `title/resume` | 새 판: 진행 중인 판이 있으면 `confirm-new-run` 확인 → `newRun` → `saveRun` → `intro`. 이어 하기: `setMinigamesEnabled(run, 설정)` → 대기 창이 있으면 `work`·`rest`, 없으면 `event-read` |
| `intro` | `intro/begin` | `event-read`(1번) |
| `event-read` | `choice/preview`, `choice/pick`, `choice/step`, `text/complete` | `preview` |
| `preview` | 위 의도, `choice/confirm`, `choice/cancel` | 다른 후보는 `preview` 유지, 취소는 `event-read`, 확정은 `resolving` |
| `resolving` | 없음(모두 무시) | `confirmChoice` → `saveRun` → `playConfirm` 완료 → `result` |
| `result` | `result/continue` | 결말이면 `ending`, 대기 창이 있으면 `work`·`rest`, 아니면 다음 `event-read` |
| `work`·`rest` | `work/finish`·`rest/finish`, 보상 확인 뒤 `window/continue` | `resolveWork`·`resolveRest` → `saveRun` → 다음 대기 창 또는 `event-read` |
| `ending` | `ending/reality`, `run/restart`, `nav/title` | 진입 때 한 번 `applyEnding` → `saveRecords` → `clearRun`. 다시 열어도 새 기록은 없다. |
| `reality` | `reality/back`, `run/restart`, `nav/title` | 조기 종료에도 연다. |

## 입력 잠금

- `inputLocked`가 참이면 UI 단추는 `aria-disabled`로 두고 무대는 `setInteractive(false)`다. `resolving`, 사건 진입 연출(`setEvent` 완료 전), 일·쉼 창이 열린 동안이 해당한다.
- 확정은 `preview`에서 받은 첫 `choice/confirm` 하나만 처리한다. 같은 프레임의 두 번째 확정, 키 반복, 연타는 단계가 이미 `resolving`이라 버려진다. 규칙 함수는 같은 상태에 같은 결과를 돌려주므로 앱이 이전 상태로 다시 확정하지 않는 한 중복 반영이 없다.
- `resolving` 중 Esc와 메뉴 열기는 무시한다. 연출을 기다리지 않도록 움직임 줄이기에서는 `playConfirm`이 바로 끝난다.
- 미리보기와 가리키기는 강조만 한다. 상태·난수·저장을 건드리지 않는다(P1 테스트).

## 저장

| 키 | 내용 | 버전 |
|---|---|---|
| `lr17web.s02.run` | 진행 중인 판(`RunState`): 시드, 난수 호출 수, 사건 열 개, 위치, 자원, 표시, 기록, 쉼 횟수, 일 결과, 대기 창 | `v: 1` |
| `lr17web.s02.records` | 본 결말 집합, 희망, 숨은 결말, 마지막 결말, 소포 발송, 완료 횟수 | `v: 1` |
| `lr17web.settings` | 글자 크기, 글 속도, 소리(전체·음악·환경·효과), 움직임, 미니게임, 예감 | `v: 1` |

- 복구 지점은 새 판 시작, 확정(진입 효과 포함), 일·쉼 보상, 결말이다. 결말에 닿은 판은 저장하지 않고 기록 반영 뒤 지운다.
- 읽을 때 버전·인물·사건 ID와 칸·범위를 검사하고, 기록과 자원 합계·표시·난수 호출 수·쉼 횟수의 일관성을 확인한다. 어긋나면 이유를 돌려주고 키를 지우지 않는다. 같은 키에 새로 쓸 때만 원본을 `<키>.corrupt`에 한 부 남긴다. 설정은 잘못된 항목만 기본값으로 되돌린다.
- 저장소 접근이 막히거나(SecurityError) 용량이 차면(QuotaExceededError) 임시 진행으로 바꾸고 같은 세션의 메모리에 계속 기록한다. `retry()`가 성공하면 메모리 내용을 저장소로 옮긴다.
- 시제품 키(`lr17-*`)와 다른 키는 읽거나 쓰지 않는다. 시제품 기록 이행은 아직 없다.

## 파일 소유(병렬 구현)

| 경로 | 담당 | 다른 작업에서의 사용 |
|---|---|---|
| `src/data/**`, `src/game/**`, `src/save/**` | 규칙·데이터·저장 | 가져오기만 한다. 수치·판정 변경은 원고와 `npm run story:02`를 먼저 맞춘다. |
| `src/app/contracts.ts` | 계약 | 바꿀 때 소비하는 쪽(UI·무대·소리·놀이)과 함께 고친다. |
| `src/app/app.ts`, `src/main.ts` | 앱 통합 | 상태 기계, 의도 큐, 저장 호출, 루프 소유 |
| `src/ui/**`, `src/styles.css`, `index.html` | 화면 | `GameView`를 그리고 `Intent`만 보낸다. |
| `src/render/**` | 무대 | `StageDirector` 구현. 흔적은 `TraceView.id`로 그린다. |
| `src/audio/**` | 소리 | `AudioDirector` 구현 |
| `src/minigames/**` | 놀이 | `MinigameFactory` 구현. 결과는 성취율 또는 건너뛰기만 돌려준다. |
| `tools/story02/**`, `tools/story-02-baseline.mjs` | 데이터 대조 | 검토용 HTML은 이 도구만 로컬에서 읽는다. |
| `public/**` | 에셋 | 배포용 GLB·이미지·소리만 둔다. |

## 계약 보완(2026-12-16 반영)

문서 대조에서 [연출 명세](../scenes/02-staging.md)·[소리 명세](../assets/02-audio.md)·[평가 지침](../verification/02-evaluation-rubric.md)이 요구했지만 계약에 없던 항목을 1회차 구현 시작 전에 `contracts.ts`와 진입점 스텁에 반영했다. 구현 담당은 아래 결정을 따른다.

| 위치 | 반영한 계약 | 근거 |
|---|---|---|
| `AudioCue` | 평가성 신호(`stat-up`·`stat-down`·`risk-ok`·`risk-fail`·`work-good`·`work-bad`)를 빼고 결과와 무관한 중립음 `stat-change`·`risk-reveal`로 바꿨다. | 소리 명세 1절 |
| `AmbienceId`·`StageSoundSink` | 앱은 단계 기본 환경·음악(`setAmbience`)만 정한다. 소형 무대·우박 같은 장면 전용 환경음·음악·효과와 원샷은 무대·놀이가 `StageSoundSink`(`signal`·`sceneAmbience`·`sceneMusic`·`sceneEffect`·`clearScene`)로 보낸다. ID는 소리 명세 4절. | 소리 명세 2·3·4·6절 |
| `AudioDirector` | `StageSoundSink`를 포함하고 `setPaused`(메뉴·지난 이야기), `onCaption`(`CaptionKey` 자막 통지)을 더했다. 불러오기 묶음은 소리 모듈 내부 일이다. | 소리 명세 6·7절 |
| `StageEventView` | `run`(판 전체 보기: 표시·최근 기록의 진입 효과·일 기록 등), `previous`(직전 사건·창), `resumed`(복원 진입)를 더했다. | 연출 명세 1·2·5절 |
| `Intent`·`StageDirector` | `staging/skip` 의도와 `skipStaging()`(진행 중 연출을 끝 상태로)을 더했다. | 연출 명세 1절, 평가 지침 GD3 |
| 놀이와 무대 | 판정은 놀이 모듈(DOM), 3D 반응은 무대가 그린다. `MinigameHost.feedback(WindowFeedback)` → 앱 진입점이 무대 `windowFeedback`에 잇고, 놀이는 `getAnchors()`(무대 `getWindowAnchors`: 자루·상자·선별대·하늘 영역, 뷰포트 px)에 맞춰 항목·별을 그린다. | 연출 명세 3절 |
| `TargetScreenPosition` | 투영 경계 상자 `width`·`height`와 가림 비율 `occluded`를 더했다. | 평가 지침 AR2·E7 |
| 화면 진입점 | `src/ui/index.ts`의 `mountUi(root, app, { webgl, webglFailure, onInsets, getTargetScreenPositions, onCaption })`. `webgl: false`면 무대 없이 같은 판을 글과 단추로 진행한다. | 평가 지침 PG6·K10 |

## 1회차 통합 결정(2026-12-16)

각 담당 구현을 잇는 과정에서 정했거나 위 표와 달라진 동작이다. 앞 절의 표가 원칙이고, 아래는 구현이 실제로 하는 일이다.

| 항목 | 구현 |
|---|---|
| 결말 기록 | 결말 진입이 아니라 결말 화면의 마지막 확정(현실 속 이야기·다시 하기·처음으로) 직전에 한 번 반영한다. 결말 연출 중 새로고침해도 기록이 빠지지 않는다. 다시 열어도 새 기록은 없다. |
| 다시 하기 | `run/restart`는 새 판을 만들고 인물 소개 없이 1번으로 간다(평가 지침 GD3의 20초). `title/new`와 `__lr17.newRun`은 소개를 거친다. |
| 겹친 창 | 메뉴 → 설정 → Esc는 메뉴로 돌아간다. 메뉴나 지난 이야기가 열린 동안 소리를 멈추고 무대 시간을 멈춘다(`stage.update(0)`). 메뉴는 놀이가 실제로 도는 동안만 막는다. |
| 짧은 보호 시간 | 결과·보상 화면의 '다음'은 열린 뒤 0.25초 동안 무시한다(확정 연타가 결과를 넘기지 않게). 확정 연출 건너뛰기는 확정 0.3초 뒤부터 받는다. `inputLocked`에는 드러나지 않는다. |
| 무대 감시 | 무대 시간 기준 진입 25초, 확정 10초, 결말 40초가 넘으면 `skipStaging`, 그 뒤 1.5초에도 끝나지 않으면 다음 단계로 넘긴다(K1). |
| 놀이 | 창이 열리면 화면이 곧바로 놀이 영역을 열고, 놀이 모듈의 시작 카드(규칙 한 줄·조작 그림·'시작'·'건너뛰기')가 뜬다. 화면 자체의 시작 카드는 쓰지 않는다(카드 중복 제거). 놀이의 시작·끝 카드가 떠 있는 동안 화면의 '놀이 건너뛰기'는 숨긴다(끝난 결과가 건너뛰기로 바뀌지 않게). 놀이를 열지 못하면 건너뛰기로 처리한다. |
| 저장 경고 | 첫 쓰기 실패에서 저장 경고 창을 한 번 열고, 다시 시도가 성공하면 다시 경고할 수 있게 한다. |
| 보기 | `GameView.run`은 title·intro에서 null이다. resolving·result에서는 이미 확정 뒤 상태이며 `phase.n`·`lastOutcome`이 확정한 사건을 가리킨다. |
| 무대 호출 | `stage.load()`는 부팅 때 한 번 부르고 기다리지 않는다. 이어 하기 뒤 첫 `setEvent`는 `resumed: true`, `previous.eventId: null`이다. 창은 열 때 `showWindow(window)`, 다음 `setEvent` 전에 `showWindow(null)`. 현실 속 이야기에서는 무대 갱신·그리기를 멈추고 크기가 바뀔 때만 다시 그린다. |
| 무대 묶음 지연 로드 | 초기 JS 예산(타이틀 조작 가능까지 JS ≤ 250 kB) 때문에 three.js와 연출을 `src/render/boot.ts` 동적 묶음으로 뺐다. 앱은 대리 무대(`lazy-stage.ts`)를 무대로 받는다. 묶음·렌더러 생성에 실패하면 화면을 `webgl: false`로 다시 열어 같은 판을 글로 잇는다. |
| WebGL 확인 | three를 부르기 전에 같은 캔버스에서 WebGL2 컨텍스트를 만들어 본다(속성은 `GAME_CONTEXT_ATTRIBUTES`). 실패하면 무대 묶음을 받지 않으므로 three의 콘솔 오류가 없다. |
| 필수 모형 대체 | 무대가 대체 도형을 쓰면(`getDebugState().fallbacks`) 화면이 안내와 '다시 시도'(페이지 다시 열기 → 이어 하기)를 한 번 보인다. 같은 선택 ID의 도형으로 판은 그대로 이어진다. |
| 소리 일정 | `setAmbience`: 타이틀 `title`, 인물 소개 `intro`(amb.farm.dusk −6 dB, 음악 없음), 사건 진입은 사건 fx, 쉼 `night`, 결말 `ending-hope`(숨은 결말 포함)·`ending-survive`·`ending-broken`, 현실 `silence`. `cue`: 미리보기 변경 `preview`, 취소·창 닫기 `cancel`, 메뉴·설정·지난 이야기 `focus`, 받은 확정 `confirm`, 결과 진입 `risk-reveal`·`stat-change`·`enter-cost`, 8번 진입 `crisis`, 일·쉼 결과 `reward`, 결말 `ending`(숨은 결말은 `secret` 더함), 무대가 없을 때만 `postman`·`parcel`. 메뉴·지난 이야기 동안 `setPaused(true)`, 탭 숨김은 `setHidden`. 첫 입력마다 `unlock`을 true가 될 때까지 다시 시도한다. |
| 양파 고르기·원두막의 밤 | 고르기는 12개를 좋은 것 7·나쁜 것 5로 고정 구성(여섯 종류 모두, 같은 쪽 최대 3연속, 놀이 전용 난수). 원두막의 밤은 시간 제한이 없고 별은 고정 좌표다. 판정 반경 44 px(쉬움 60 px), 끌기 통과는 반경 × 0.7. |

## 검증

### 1회차 통합(2026-12-16)

결과 요약만 적는다. 명령 출력·스크린샷·측정값과 실패·미확인 항목은 [1회차 기록](../verification/2026-12-16-02-round-1.md)에 있다.

| 확인 | 결과 |
|---|---|
| `npm run check` | 타입 검사 통과, 24개 파일 391개 시험 통과, 빌드 통과 |
| `npm run story:02` | 불일치 0건 |
| 고정 경로 브라우저 완주(T02-FH·FB·DH·DB, 미니게임 끔, 실제 입력) | 네 경로의 결말·최종 네 자원이 고정 입력과 같고 현실 속 이야기에 닿았다. 콘솔 오류 0 |
| 입력 방식 | 소품 클릭·DOM 단추·키·터치가 같은 상태 해시를 낸다. 키보드만·터치만으로 결말까지 갔다(미니게임 끔·일반 각각). |
| 일·쉼 | 양파 고르기 12/12(보상 +5)와 원두막의 밤(쉼표 조건 11/35/59/73, 보상 8)을 실제 입력으로 진행했다. |
| 화면 크기 | 768×1024·390×844에서 사건마다 세 대상이 화면 안에 보인다. 1280×720 기준 14개 대상이 투영 최소 변 48 px 미만이다. |
| 성능 1차 | 드로 콜·삼각형·초기 전송량·첫 조작 시간은 목표 안이다. 확정 연출에서 셰이더 컴파일로 0.3~1.1초 프레임이 생기고 밭 CPU p95가 6 ms를 넘는다. |
| 대체 경로 | WebGL 끔, 무대 묶음 실패, 필수 GLB 404·10초 지연, 하늘 그림 404, 음원 404, 자동 재생 차단, 컨텍스트 손실·복구에서 진행 가능 |
| 배포물 | 하위 경로 제공에서 요청 264건 모두 200, 시험 손잡이 없음, 금지 문자열 실제 일치 0. Tripo GLB의 AI 생성 표시는 남기고 작업 ID(`ProduceID`·`PropagateID`)는 통합 뒤 사용자 결정으로 지움(2026-12-16) |

### M1(2026-12-16)

2026-12-16 Windows 작업 PC, Node 24.24.0.

| 명령 | 결과 |
|---|---|
| `npm run typecheck` | 통과 |
| `npm test` | 7개 파일, 120개 테스트 통과. 원고·데이터 대조, 파서 형식 오류 검출, P1~P4, T02 고정 입력 4개와 재현표 02 네 행, 진입 효과, M5 쉼표 예시, 일·쉼 보상표, 저장 왕복·손상·저장소 예외 |
| `npm run story:02` | 불일치 0건. 원고와 HTML, 고정 입력, 재현표 결과는 리팩터링 전과 같은 출력이다. 앱 데이터의 원고·HTML 전용 항목, 난수·돌발 배정(시드 500개), 판정(무작위 경로 3,000개)도 일치 |
| `npm run build` | 통과. `src/app/app.ts`가 아직 규칙·저장 모듈을 가져오지 않아 번들에는 들어가지 않는다. |

M1 당시에는 브라우저 플레이 검증이 없었다. 1회차 통합에서 실제 입력으로 확인했다(위 절).
