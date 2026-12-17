# 02 박경작 3D 연출 명세

2026-12-16 · 연출 설계, 미구현 · [제작 방향](../product/stage-02-3d.md) · [02 원고](../features/stories/02.md) · [장면 기획](diorama.md) · [화면과 조작](../ui/flow.md) · [한 판의 규칙](../features/play/README.md)

「양파밭의 한 해」의 사건 12개, 일·쉼, 네 결말을 3D 무대에서 어떻게 보여 줄지 정한다. 원고의 문장·수치·조건은 바꾸지 않는다. 배치·시간·연출은 신규 설계이며 브라우저 검증 전이다. 판정과 저장은 `src/game/`·`src/save/`가 소유하고, `src/render/`·`src/minigames/`는 확정된 상태를 그린다. 여기의 ID는 [에셋 목록](../assets/02-asset-list.md)과 [소리 명세](../assets/02-audio.md)가 그대로 쓴다. 선택 대상 ID는 `src/data/index.ts`의 `choiceTargetId`, 흔적 ID는 `src/data/story02-traces.ts`의 구현값을 따른다.

- 장면 ID: `scene.02.farm`(주 무대), 소형 무대 `stage.market`·`nursery`·`meeting`·`sort`·`counsel`·`office`·`processing`
- 진입은 인물 소개 뒤 주 무대의 도입이다. 퇴장은 결말 뒤 현실 속 이야기(DOM)다.

## 1. 공통 규칙

### 좌표와 축척

- 오른손 좌표계, Y가 위, 단위는 m다. 주 무대 받침은 12 × 8 m(x −6~6, z −4~4)다. 윗면이 y 0, 나무 받침 두께는 0.4 m다. +x는 화면 오른쪽, −z는 화면 안쪽이다.
- 인물은 실제 크기다. 박경작 1.68 m(모자 포함), 나무 인형 1.6 m, 이륜차 탄 우체부 1.5 m다. 밭은 축약한 무대다.
- 방위각은 y축 기준이며 0°가 +z(카메라 쪽)를 본다.
- 소형 무대는 지름 5.2 m 원판(테두리 높이 0.3 m)이고 원판 중심이 원점이다. 기본 박경작 자리는 (0, 0, 1.1)이다.
- 선택 영역 `hit`은 물체 경계에 0.15 m를 더한 상자이고 최소 0.6 m 정육면체다. 표식 위치 `label`은 물체 꼭대기 위 0.3 m다.

### 주 무대 배치

| ID | 물체 | 중심(x, z) · 크기(m) | 비고 |
|---|---|---|---|
| `bld.shed` | 판자 창고 | (−4.3, −3.0) · 3.0 × 2.0 × 2.6 | 앞벽 z −2.0, 문 x −4.6. 문짝 `bld.shed.door`는 별도 노드 |
| `sign.price-sheet` | 양파 값 종이 | 앞벽 (−3.5, 1.45, −1.98) · 0.42 × 0.6 | 해마다 칸, 올해 칸은 비어 있다 |
| `prop.shed-bench` | 창고 앞 의자 | (−3.3, −1.6) | 장부 `prop.ledger`와 공책류 흔적 자리 |
| `bld.cold-store` | 저온 저장고 | (−1.5, −3.1) · 1.8 × 1.6 × 2.0 | 문 z −2.3 |
| `spot.compost` | 퇴비 자리 | (1.2, −2.6) · 반지름 0.7 | 1번 B와 흔적 |
| `deco.persimmon` | 감나무 | (2.8, −3.3) | 계절 표시: 주황 감, 빈 가지, 새잎, 짙은 잎 |
| `bld.neighbor` | 이웃집 | (4.7, −3.1) · 2.4 × 1.8 × 2.4 | 창 `bld.neighbor.window` (4.2, 1.35, −2.18), 덧창이 미끄러져 닫힌다 |
| `terrain.neighbor-rows` | 이웃 밭 두 이랑 | x 3.7~5.8, z −1.7 · −1.2 | 이웃 피해·덮기를 보여 주는 자리 |
| `terrain.rows` | 박경작의 이랑 8줄 | x −3.3~3.3, `row.1`~`row.8`은 z −1.25부터 0.5 간격 | 두둑 폭 0.34·높이 0.12, 한 줄 2열 × 37포기 |
| `bld.wondumak` | 원두막 | (4.8, 0.1) · 1.6 × 1.6, 마루 0.9, 지붕 2.7 | 앞 왼쪽 기둥 (4.05, 0.9)이 게시 자리 |
| `yard.left` · `yard.right` | 왼쪽·오른쪽 마당 | x −6~−3.5, z −1.6~2.4 · x 3.6~6, z 1.1~2.4 | 사건 소품 자리 |
| `terrain.bank` | 둑 | z 2.55~3.15, 높이 0.18 | 모종 상자 6개 x −3.6~−0.6. 가운데 `spot.bank` (0.6, 2.85) |
| `path.edge` | 가장자리 길 | z 3.25~4.0 | 우체부·차량은 x 6.8 밖에서 들어온다 |
| `prop.path-post` | 길가 말뚝 | (3.8, 2.85), 걸이 높이 1.0 | 손전등·물 순서표 자리 |

박경작의 사건 시작 자리 `mark.home`은 5·6번 이랑 사이 고랑 (0.0, 1.0), 방위 20°다. 대상은 화면 왼쪽부터 A·B·C로 두는 것이 기본이고 공간의 의미가 우선한다. 방향키는 항상 A→B→C 순서로 옮긴다.

### 소형 무대

| ID | 사건 | 구성 | 배경 |
|---|---|---|---|
| `stage.market` | 2 | 양파 망 더미(뒤 (0, −1.3), 높이 1.6, `prop.onion-sack` 40개 인스턴스), 계약서 상자, 시세판, 상인 | `sky.dusk` |
| `stage.nursery` | 5 | 반 터널 비닐 틀, 육묘 선반 2, 작업대 (0, 0.3), 청년 | `sky.dusk` |
| `stage.meeting` | 7 | 뒷벽·왼벽, 긴 탁자 (0, −0.2), 의자 8, 종이컵, 뒷벽 칠판, 왼쪽 열린 칸의 선별기 | 실내 |
| `stage.sort` | 양파 고르기(7번 선택 전) | 선별대 (0, 0.1), 투입구, 빈 자루, 골라낸 상자 | 조합 선별장 벽 |
| `stage.counsel` | 9 | 책상 (0, 0), 업체 사람, 경계 말뚝 모형, 오른쪽 열린 칸의 회관 복도 게시판 | 실내 |
| `stage.office` | 10 | 창고 안 사무 칸, 책상, 창, 값 종이, 선반 | 실내 |
| `stage.processing` | 숨은 결말 | 선별장 벽과 가공실, 이름표 탁자, 병, 상자 | `sky.dusk` |

실내 무대는 앞벽과 천장이 없다. 다음 무대는 현재 사건의 선택 중에 미리 불러온다. 떠난 소형 무대는 전환이 끝난 뒤 해제하고, 주 무대는 숨겨 두었다가 재사용한다.

### 카메라 프리셋

모두 직교 카메라다. 맞출 범위는 하단 읽기 패널을 뺀 안전 영역 안에 들어가도록 폭과 높이 중 큰 쪽에 맞춘다. 좁은 화면에서는 범위를 줄이지 않고 `setViewOffset`으로 중심을 패널 위로 올린다. 방위는 대상점에서 +z로부터 +x 쪽으로 돈 각이다.

| ID | 대상점 | 방위 · 고도 | 맞출 범위(m) | 용도 |
|---|---|---|---|---|
| `cam.farm.intro` | (0, 0, 0) | 25° · 32° | 13.0 × 8.6 | 도입, 결말, 소포 |
| `cam.farm.field` | (0, 0, −0.2) | 25° · 35° | 10.6 × 6.4 | 1·3·4·6·8번 선택 |
| `cam.farm.night` | (0.4, 0, −0.4) | 25° · 45° | 11.0 × 6.8 | 서리 밤 |
| `cam.farm.close` | 박경작 + (0, 0.8, 0) | 25° · 30° | 4.2 × 2.6 | 확정 중 손·포기 |
| `cam.farm.shed` | (−3.5, 1.3, −1.8) | 15° · 18° | 3.4 × 2.2 | 값 종이, 장부 |
| `cam.hut.sky` | (4.8, 2.4, 0.1) | 25° · 8° | 7.0 × 4.4 | 원두막의 밤. 아래 1/3이 원두막 |
| `cam.stage.round` | (0, 0.7, 0) | 25° · 30° | 6.0 × 3.8 | 소형 무대 선택 |
| `cam.stage.sort` | (0, 0.9, 0.2) | 0° · 50° | 3.8 × 2.4 | 양파 고르기. 좌우가 화면과 같다 |

카메라는 진입·확정·전환에서만 0.6~1.0 s 보간(ease-in-out)으로 움직인다. 미리보기와 가리키기로는 움직이지 않는다. 흔들림은 우박 첫 0.4 s의 0.03 m뿐이다.

### 환경 프리셋

원고 fx마다 조명·안개·하늘 그림·입자·흙 재질을 한 묶음으로 1.0 s 보간한다. 그림자는 주광 하나만 드리운다(그림자 지도 1024).

| ID | fx | 주광 색 · 세기 · 고도 | 반구광 하늘/땅 · 세기 | 안개 색 · 범위(m) | 하늘 | 입자·재질 |
|---|---|---|---|---|---|---|
| `env.dusk` | dusk | #ffb46b · 2.4 · 서쪽 14° | #f3c58f/#3a2a1c · 0.9 | 없음 | `sky.dusk` | 먼지 40, 긴 그림자 |
| `env.cold` | cold | #cfe0ff · 1.6 · 동쪽 18° | #a8c4e6/#3d3a36 · 1.0 | #c9d6e2 · 14~30 | `sky.cold-morning` | 입김 2.5 s마다, 젖은 흙 |
| `env.frost-night` | cold 밤 | #7f95d6 · 0.5 · 달 40° | #1a2440/#0b0d14 · 0.35 | #141c33 · 10~26 | `sky.frost-night` | 잎끝 서리 반짝임, 입김, 창고 전등 |
| `env.dry` | dry | #fff0c2 · 2.8 · 50° | #e8d9a8/#8a6a3c · 1.1 | #e7d4a0 · 16~34 | `sky.dry` | `mat.soil.cracked`, 걸음 흙먼지 |
| `env.rain` | rain | #9aa3ad · 1.0 · 60° | #6b7480/#2a2c2e · 0.8 | #8d96a0 · 10~24 | `sky.hail-cloud` | `fx.hail`, `fx.hail-cover`, 젖은 흙 |
| `env.warm` | warm | #e6dca0 · 1.6 · 45° | #b7c29a/#4b4a32 · 1.0 | #b9bf98 · 12~28 | `sky.humid` | 포자 가루, 날벌레 |
| `env.bright` | bright | #fffaf0 · 3.0 · 65° | #dbeeff/#6a5a3a · 1.2 | 없음 | `sky.noon` | 짧은 그림자 |
| `env.interior-warm` | warm 실내 | 창빛 #ffd9a8 · 1.8 · 옆 25° | #f2dcc0/#3b2d22 · 0.7 | 없음 | 실내 벽 | 빛줄기 `fx.light-shaft`, 먼지 |
| `env.interior-dusk` | dusk 실내 | 창빛 #ff9f5a · 1.4 · 옆 10° | #e7c3a0/#2e2420 · 0.6 | 없음 | 실내 벽 | 형광등 #e8f0ff 0.4 |
| `env.hut-night` | 쉼 | #9fb0e8 · 0.4 · 달 50° | #1c2747/#0d0f18 · 0.3 | #121a30 · 14~30 | `sky.hut-night` | 반딧불 12 |

### 양파 포기와 밭 상태

상태마다 `InstancedMesh` 하나를 쓰고 이랑 단위로 상태를 정한다(8줄 × 74포기 = 592). 상태가 바뀌면 왼쪽에서 오른쪽으로 1.0 s 동안 크기 0→1로 교체한다.

| ID | 상태 | 형태 |
|---|---|---|
| `onion.seedling` | 모종 | 잎 3, 높이 0.12 |
| `onion.young` | 겨울 난 포기 | 잎 5, 0.3, 곧게 섬 |
| `onion.frost-tip` · `onion.tip-scar` | 잎끝 언 포기 · 언 자국 | 위 30%가 흰 회색 · 갈색 |
| `onion.dry-yellow` | 마른 포기 | 위 40% 누런색, 15° 처짐 |
| `onion.hail-torn` · `onion.trimmed` | 찢긴 포기 · 정리한 포기 | 잎 중간이 꺾이고 일부 누움 · 짧고 가지런함 |
| `onion.blight` | 병든 포기 | 잿빛 얼룩, 끝이 처짐 |
| `onion.grown` · `onion.ripe` | 자란 포기 · 수확기 포기 | 잎 0.45, 구 윗부분 · 잎이 쓰러지고 구가 드러남 |
| `onion.bulb` | 캔 양파 | 지름 0.08, 이랑 위에 누움 |
| `weed.clump` | 풀 | 고랑, 0.1~0.32 |
| `barley.cover` | 보리 덮개 | 계절마다 높이·색 변화 |
| `soil.bare` · `soil.rich` · `soil.buried` | 빈 흙 · 퇴비 흙 · 갈아엎은 흙 | 재질과 높이 차이 |

### 전환

| ID | 쓰임 | 동작 | 시간 |
|---|---|---|---|
| `tr.stage-in` | 밭 → 소형 무대 | 주 무대가 카메라 왼쪽으로 14 m 밀려나고 소형 무대가 오른쪽에서 들어온다. 하늘 그림 교차 | 1.2 s |
| `tr.stage-out` | 소형 무대 → 밭 | 반대 방향 | 1.2 s |
| `tr.stage-swap` | 소형 무대끼리 | 같은 방식 | 1.2 s |
| `tr.season` | 같은 밭의 계절 넘김 | 환경 보간, 감나무, 이랑 상태, 흔적 놓기 | 1.5 s |
| `tr.revisit` | 소형 무대 뒤 밭 재방문 | `tr.stage-out` → `cam.farm.intro`에서 0.8 s → 사건 구도로 이동하며 `tr.season` | 3.0 s |
| `tr.nightfall` | 해 지기 | 밤으로 보간, 불빛 켜짐 | 2.0 s |
| `tr.insert` | 소형 무대 결정이 밭에 남길 때 | 밭을 비춘 뒤 다음 전환으로 잇는다 | 2.4 s |

흔적은 `tr.season`·`tr.revisit` 중에 0.3 s 내려앉으며 놓인다. 저장된 선택 목록에서 매번 다시 구성하며 자원을 바꾸지 않는다.

### 연출 순서와 입력 잠금

| 단계 | 연출 | 입력 |
|---|---|---|
| 진입 | 전환 → 환경 → 진입 효과 → 회상 → 우체부 → 고비 멈춤 | 선택 잠금. 건너뛰기(Space·Enter·클릭)는 남은 진입 연출을 끝 상태로 넘긴다. Esc 메뉴 가능 |
| 선택 | 세 대상에 A·B·C 표식, 박경작 서 있기 | 소품·단추·A/B/C·1/2/3·방향키 |
| 미리보기 | 박경작이 돌아보거나 0.4 m 다가서고 대상의 예감 동작. 0.6 s 이내 | 다른 후보는 0.15 s에 되돌린 뒤 바꾼다. Esc는 후보를 닫는다. 난수·저장 없음 |
| 확정 | 규칙 처리·저장이 먼저 끝난 뒤 시작. 핵심 순간에 결과 문장과 자원 막대(0.8 s) | 선택 잠금, 키 반복·Esc·메뉴 무시. 0.3 s 뒤 건너뛰기 가능 |
| 끝 | '다음' 단추 초점 | Enter로 진행 |

- 확정 연출은 4.6 s, 전환을 뺀 진입 연출은 합계 8.5 s(6번 우박은 날씨 포함 10 s)를 넘지 않는다. 연출 중 새로고침하면 저장된 다음 지점의 정지 상태로 복구하고 다시 재생하지 않는다.
- 진입 연출 중 메뉴·지난 이야기를 열거나 탭이 숨으면 연출 시간과 소리를 멈추고 닫으면 이어 간다. 확정 연출 중에는 탭 숨김만 멈춘다. 크기가 바뀌면 현재 프리셋에 즉시 다시 맞춘다.
- 인물·세 대상·무대가 준비되기 전에는 전환 막을 유지한다. 필수 모델이 실패하면 같은 대상 ID의 기본 도형으로 바꿔 막을 걷고 안내·재시도를 둔다(`StageDirector.load`). 장식과 입자는 늦게 와도 0.3 s 페이드로 들어오고 실패하면 생략한다.
- 일·쉼 창을 거친 뒤에는 원래 무대에서 다음 사건 무대로 가는 전환(`tr.season`·`tr.stage-in`·`tr.stage-swap`·`tr.stage-out`)을 새로 고른다.
- 확률 결과는 확정 처리에서 정해진 뒤 연출을 고른다. 미리보기는 성공·실패를 암시하지 않는다.

### 표식과 강조

- A·B·C 표식은 `label` 지점에 붙는 DOM 원형 단추(지름 36 px, 터치 대상 44 px)이고 `data-choice`에 대상 ID를 쓴다. 메시의 `userData.choice`도 같은 ID다.
- 가리키기는 흰 외곽선 1 px, 미리보기는 금빛(#f2c14e) 외곽선 2 px와 표식 1.15배다. 결과의 좋고 나쁨을 색으로 암시하지 않는다.
- 머리 위 말풍선 `fx.bubble.*`(전화·물음·한숨·사진·아픔·쪽지)는 코드로 그린 기호이고 글자를 넣지 않는다. 대사와 회상은 하단 DOM에 쓴다.
- 대상 ID는 칸 번호와 선택 칸으로 정한다(`e01.a`~`e10.c`, 30개). 돌발 칸의 두 사건은 같은 ID(`e04.*`, `e06.*`)를 쓰고 무대는 현재 사건 ID(`frost`·`drought`, `hail`·`blight`)로 소품을 고른다. 조건부 대체도 같은 ID를 쓰며 연출 변형만 `e04.c+pumasi`처럼 표시를 붙여 구분한다.
- 본문 옆 표정 그림은 `RunView.mood`(원작 EVMOOD에 stageMood의 낮은 자원·직전 결과·결말 덮어쓰기를 더한 값)를 따른다. 아래 사건 머리의 표정은 EVMOOD 기본값이다.

### 움직임 줄이기

| 항목 | 기본 | 움직임 줄이기 |
|---|---|---|
| 전환 | 미끄러짐·보간 | 종이색 막 0.3 s 뒤 즉시 배치 |
| 진입·확정 연출 | 단계별 재생 | 끝 상태로 바로 놓고 결과 문장·자원 막대만 보인다. 한 번 1.0 s 이내(`playConfirm` 즉시 완료) |
| 카메라 | 보간, 우박 흔들림 | 즉시 전환, 흔들림 없음 |
| 인물 이동 | 걷기 | 0.2 s 사라진 뒤 목적지에 나타남. 돌아보기는 즉시 |
| 상태 교체 | 이랑 쓸기, 내려앉기 | 즉시 교체 후 외곽선 한 번(0.3 s) |
| 입자 | 기본 수 | 15%, 번쩍임·반짝임 없음 |
| 시간 경과 | 하늘 빠른 순환 | 시작과 끝 두 상태만 |
| 놀이 | 굴러옴·포물선·깜빡임 | 즉시 나타남·이동, 남은 시간은 숫자 |

## 2. 사건별 연출

위치는 (x, y, z) m, 시간은 확정 연출 길이다. 진입 효과의 자원 변화는 DOM이 직전 비용과 구분해 쓴다.

### 도입

`cam.farm.intro` · `env.dusk` · 가을. 하늘 그림 위쪽 끝에서 별 하나가 2.0 s 동안 떠오른다. 빈 이랑(`soil.bare`), 둑의 모종 상자 6개, 비료 포대 더미, 퇴비 재료 더미가 보인다. 박경작이 창고 문에서 `mark.home`까지 걷는다(3.5 s). `cam.farm.shed`로 다가가 값 종이의 빈 올해 칸을 1.2 s 보여 준 뒤 `cam.farm.field`로 돌아간다. 결말이 이 구도를 반복한다. 도입은 한 번의 입력으로 끝 상태까지 건너뛸 수 있다.

### 01 · 모종 심는 가을 `plant`

주 무대 · `cam.farm.field` · `env.dusk` · 평상. 진입 때 박경작이 고랑에 쪼그려(`pose.crouch`) 흙을 한 줌 쥐었다 일어난다(1.2 s).

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e01.a` | `prop.fertilizer` 포대 더미 (−4.6, 0, −1.2) | 돌아보고 한 걸음. 맨 위 포대가 들썩이고 흰 가루 | 4.0 s. 걸어감 1.0 → 더미가 네 번에 줄고 흰 알갱이가 이랑을 쓸어 감 1.6 → 모종 일제히 심김 1.0 → 저녁빛이 진해짐 | `trace.fertilizer-empty-sacks` |
| `e01.b` | `prop.compost` 재료 더미(크기 0.7) `spot.compost` | 돌아보고 한 걸음. 더미에서 김 두 줄 | 4.4 s. 걸어감 1.2 → 쇠스랑질(`anim.park.work`) 1.4, 더미가 1.0으로 자라고 김 → 이웃 인형이 창가에 0.6 s 보였다가 덧창이 닫힘 0.5 → 모종 심김 | `trace.compost-heap`, `trace.neighbor-window-closed`, `soil.rich` |
| `e01.c` | `row.1`~`row.3` 선택 상자와 보리 씨 바구니 `prop.barley-basket` (3.55, 0, −0.75) | 그쪽을 본다. 세 이랑 위로 옅은 초록 물결 0.8 s | 4.2 s. 걸어감 1.4 → 씨 뿌리는 궤적 입자 → 세 이랑이 `barley.cover`로 1.5 s → 4~8번에 모종. 장부 칸은 결과 문장으로 | `trace.barley-rows` |

위 표는 카드 흐름(`index.html`)의 확정 연출이다. 어드벤처 1장(`adventure.html`, [제작 방향](../product/stage-02-3d.md#어드벤처-1장-모종-심는-가을))은 같은 흔적에 다음 순서로 닿는다. 좌표는 `src/adventure/chapter.ts`의 상수다.

| 단계 | 장면·입력 | 끝 상태 |
|---|---|---|
| 도입 | 별이 떠오름(`sfx.star.rise`) → `intro.cine` 내레이션 → 박경작·밭·값 종이를 차례로 비추며 `intro.text` 다섯 문장 → 장부 첫 장 → 장 제목 카드 → 사건 본문 1·2문장(밭 전경, 둑의 모종 상자) | 목표 ‘밭의 흙을 만져 본다’ |
| 흙 | 밭 가운데에서 쪼그려 앉아 흙을 쥠, 본문 3·4문장 → 일어서며 5문장 → 세 물건을 한 번씩 비추며 선택 칸 문구(A·B·C)를 같은 크기 말풍선으로 | 고르기 단계 |
| 미리보기 | 포대(−4.4, −0.65)·쇠스랑(1.1, −1.9)·바구니(2.9, 0.15)를 들어 봄. 손에 든 것과 예감을 오른쪽 아래에 보임. 처음 들 때 한 번 생각을 말함 | 내려놓기 Q·목록 |
| 확정 | 처음 밭에 손대는 행동에서 묻기(원고 선택 칸, 예감) → ‘그렇게 한다’면 `sfx.ui.confirm`, 판정·저장 | 되돌릴 수 없음 |
| A 비료 | 네 자리 뿌리기(꾹 0.6 s). 자리마다 흙 `buried`·흰 알갱이, 포대 더미 높이가 0.8 → 0.2로 줄고 마지막에 빈 포대 묶음(−4.6, 0, −1.2, 18°) | `trace.fertilizer-empty-sacks` |
| B 퇴비 | 쇠스랑으로 볏짚·깻묵 섞기(꾹 1.8 s, 쇠스랑 소리 세 번) → 더미 0.8 → 1.25. 지게로 두 번 져 날라 네 자리에 냄(꾹 1.2 s). 자리마다 흙 `rich`·짚 부스러기, 더미 1.25 → 1.0. 셋째 자리에서 이웃이 ‘아이고, 냄새야…’ 하고 집으로 들어가 덧창을 닫음(자막 ‘[옆집 덧창이 닫힌다]’) | `trace.compost-heap`(1.0), `trace.neighbor-window-closed` |
| C 보리 | 창고 쪽 1~3이랑에 보리를 뿌림(꾹 1.0 s). 이랑마다 짚 덮개·보리 싹·흙 `wet` | `trace.barley-rows` |
| 심기 | 둑의 모종 상자를 들고(둑 상자 셋이 빔) 두 자리에 심음(꾹 1.0 s). 보리 길은 4·5, 6~8이랑 | 모종 |
| 편지 | 저녁이 깊어짐(`env.dusk-deep`), 우체부가 도착(`postman` 신호, 자막) → 편지를 받고 온 길로 떠남 | 장부 단계 |
| 장부 | 창고 앞 장부에 적음(`sfx.pen#long`) → 일기: 선택 칸, 결과 문장, 네 자원 전·후·변화, 희망 자원 안내, 다른 저녁과 견주기, 다음 이야기 예고 | 기록 저장 |

움직임 줄이기에서는 카메라를 컷으로 바꾸고 인물 이동·더미 크기·우체부 등장 보간을 끝 상태로 바로 놓는다.

### 02 · 작년의 양파 값 `price`

`tr.stage-in` → `stage.market` · `cam.stage.round` · `env.dusk` · 걱정. 박경작이 왼쪽에서 걸어 들어와 (−0.2, 0, 1.1)에 선다. 상인 `npc.merchant`는 (−1.5, 0, −0.3)에 있다. 계약서 끝이 3 s마다 바람에 들린다. 시세판은 숫자 없이 막대로 그리며 작년 막대가 재작년의 절반이다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e02.a` | 상자 위 계약서 `prop.contract` (−1.4, 0.55, 0.4) | 상인 쪽으로 돈다. 상인이 팔을 내밀고 종이가 펄럭 | 3.4 s. 다가섬 0.8 → 도장 `prop.dojang`, 붉은 자국 0.2 → 상인 절 0.4 → 종이를 접어 상인 주머니로 | `trace.ledger-contract-stamp` |
| `e02.b` | 상자 묶음과 끈 `prop.box-kit` (0.3, 0, 1.6) | 상자 하나가 반쯤 펼쳐짐 | 3.6 s. 쪼그려 주소 공책에 적음 1.4 → 상자 3개가 하나씩 접혀 쌓이고 끈이 감김 1.2 | `trace.ledger-customer-addresses`(상자 더미와 주소 공책) |
| `e02.c` | 시세판 `prop.price-board` (1.7, 0, −0.4) | 시세판을 본다. 작년 막대가 한 번 흐려짐 | 3.0 s. 계약서를 상인에게 돌려줌 0.6 → 상인이 돌아섬 → 시세판의 빈 올해 막대를 본다 1.2 | `trace.ledger-blank-price` |

### 03 · 일손이 없는 봄 `hands`

`tr.revisit` → 주 무대 · `cam.farm.field` · `env.cold` · 걱정. 감나무는 빈 가지, 포기는 `onion.young`, 고랑의 `weed.clump`가 포기보다 높다(0.32). 이웃 두 이랑에서 허리 굽은 이웃 인형(20° 기울임)이 김을 맨다. 박경작이 창고에서 호미를 들고 나와(2.0 s) `mark.home` 옆에 꽂는다.

- 회상 `box` · 전화 말풍선이 두 번 울린다(1.6 s).
- 우체부 · 빨간 이륜차가 오른쪽 길 밖에서 (2.8, 0, 3.6)까지 2.0 s 들어와 선다(상하 0.02 m 흔들림). 고지서 `prop.bill`이 박경작 손으로 0.6 s 포물선 이동한다. `cam.farm.close`로 풀 덮인 이랑과 박경작의 손을 1.2 s 비춘 뒤 돌아온다. 우체부는 선택 끝까지 머문다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e03.a` | 승합차 `prop.van` 길 왼쪽 (−4.4, 0, 3.6) | 승합차로 돈다. 전조등 두 번, 문 0.1 m | 4.2 s. 문 열림 → 일꾼 `npc.worker` 6명이 0.15 s 간격으로 내려 흩어짐 → 풀이 1.6 s에 사라지고 흙먼지 → 박경작은 원두막 마루에 누움(`pose.lie`) | `trace.weeded-rows`(말끔한 고랑과 바퀴 자국) |
| `e03.b` | 호미 `prop.homi` (0.4, 0, 1.0) | 호미를 내려다본다. 입김이 커짐 | 4.4 s. 쪼그려 고랑을 따라 2 m 나아가며 풀 제거 → 하늘이 새벽·낮·밤으로 2.0 s 순환 → `cam.farm.close` 0.8 s, 오른손에 천 | `trace.blistered-hands`(`acc.park.hand-wrap`) |
| `e03.c` | 우체부 손의 쪽지 `prop.postman-note` (2.8, 1.0, 3.6) | 우체부 쪽으로 돈다. 쪽지 펄럭, 쪽지 말풍선 | 4.6 s. 쪽지가 가방으로 → 이륜차가 오른쪽으로 떠남 1.2 → 이웃 `npc.neighbor-1~3`이 길에서 들어와 함께 김맴 1.6 → 장화 자국이 찍히고 모두 이웃 밭 쪽으로 나감. 닫힌 창이 있으면 열림 | `trace.pumasi-boot-prints` 1겹 |

### 04 · 늦게 온 서리 `frost` · 돌발

`tr.season` → `env.cold` 저녁 → `tr.nightfall` → `env.frost-night` · `cam.farm.night` · 걱정. 감나무에 새잎, 포기는 곧게 선 `onion.young`(0.32)이다. 창고 옆 (−2.6, 0, −1.6)의 부직포 두루마리 4개가 창고 전등 아래 보이고 박경작 입김이 피어오른다.

- `pumasi`이면 진입 때 이웃 3명이 손전등(원뿔 빛 4 m, 25°)을 들고 오른쪽 마당 (4.2~5.4, 0, 1.6~2.2)에 이미 서 있다. C 대상이 이 무리로 바뀐다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e04.a` | `prop.fleece-roll` 4 (−2.6, 0, −1.6) | 맨 위 두루마리가 0.3 m 풀렸다 감김 | 4.4 s. 손전등을 입에 묾(`socket.head`, 앞으로 빛) → 양파 이랑마다 흰 천 `fx.fleece-cover`가 0.25 s씩 덮임 → 새벽빛 1.0 → 허리를 펴고 선다 | `trace.fleece-own-field` |
| `e04.b` | 둑 온도계 `prop.thermometer` `spot.bank` | 바늘이 한 칸 내려가고 잎끝 반짝임이 짙어짐 | 3.8 s. 아침으로 1.5 → `row.5`~`row.7`이 `onion.frost-tip` → 이웃 인형이 다가옴 → 박경작이 좌우로 두 번 몸을 돌림(±20°) → 이웃이 돌아감 | `trace.frost-bitten-tips`(`onion.tip-scar` 세 줄) |
| `e04.c` | 길가 말뚝의 손전등 `prop.flashlight` (3.8, 1.0, 2.85) | 손전등이 한 번 켜졌다 꺼짐 | 4.6 s. 손전등을 듦 → 이웃 3명이 0.4 s 간격으로 옴 → 불빛 넷이 오른쪽 밖으로 나가 하늘 그림 아래 점으로 1.5 s → 이웃 두 이랑 덮임 → 박경작 이랑이 맨 마지막에 1.2 s → 새벽 | `trace.fleece-four-fields`, 장화 자국 +1겹 |
| `e04.c+pumasi` | 손전등 든 이웃 무리 (4.8, 0, 1.9) | 손전등 빛이 박경작 쪽을 한 번 훑음 | 3.8 s. 이웃들이 곧장 흩어짐 → 이웃 이랑과 박경작 이랑이 함께 1.0 s에 덮임 → 불빛이 밖으로 0.8 → 별이 남은 남색 새벽 | 같음 |

### 04 · 비 없는 봄 `drought` · 돌발

`tr.season` → `env.dry` · `cam.farm.field` · 걱정. 흙은 `mat.soil.cracked`, 포기는 `onion.dry-yellow`다. 하늘 그림 먼 곳에 바닥 드러난 저수지가 있다. `compost`이면 퇴비 흙 이랑의 갈라짐 무늬가 50%로 옅다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e04.a` | 관정 기계 `prop.well-rig` (−4.9, 0, 1.9) | 기둥이 10° 들리고 먼 쿵 소리 | 4.4 s. 드릴 회전과 흙먼지 2.0 → 펌프 `prop.well-pump`와 관 → 물줄기, 포기가 `onion.young`으로 1.2 s → 먼 길 위 이웃 실루엣에 한숨 말풍선 | `trace.well-pump` |
| `e04.b` | 호스 감개 `prop.drip-reel` `spot.bank` | 8번 이랑에 호스가 0.4 m 풀리고 물방울 반짝 | 4.0 s. 둑을 따라 걸으며 가는 호스 `fx.drip-line`이 이랑마다 0.25 s → 뿌리 곁 물방울 → 포기 회복 | `trace.drip-hose-full`(8줄) |
| `e04.b+compost` | 같은 감개 | 같음 | 3.4 s. `row.5`~`row.8` 네 줄만 1.0 s → 1~4번 이랑은 짙은 젖은 흙, 갈라짐 사라짐 → 감개에 호스 절반이 남음 | `trace.drip-hose-half`(4줄) |
| `e04.c` | 길가 말뚝의 물 순서표 `prop.water-roster` (3.8, 1.0, 2.85) | 순서표가 펄럭 | 4.2 s. 오른쪽 길로 나감 → 짧은 해 지기와 먼 회관 불빛 1.0 → 날이 다섯 번 바뀜 1.6 → 고랑에 물이 차고 포기 회복, `row.1`·`row.2` 잎끝은 누렇게 남음 | `trace.water-schedule` |

### 05 · 청년의 제안 `young`

`tr.stage-in` → `stage.nursery` · `cam.stage.round` · `env.dusk` · 희망. 작업대(1.4 × 0.6, 높이 0.8) 뒤 (0.3, 0, −0.5)에 청년 `ch.youth`가 선다. 정지 모델이므로 기울이기와 돌기만 한다. 진입 때 청년의 수첩 쥔 손을 0.8 s 가까이 잡는다.

- 회상 `compost` · 작업대 옆 (−1.2, 0, 0.9)에 박경작이 가져온 퇴비 더미 `prop.compost`(축척 0.6). 청년이 더미 쪽으로 돌아 15° 숙였다가(0.6 s) 물음 말풍선을 띄운다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e05.a` | 모판의 이름표 둘 `prop.name-stake` (−0.5, 0.8, 0.3) | 이름표가 0.05 m 솟고 청년이 앞으로 기울어짐 | 4.2 s. 이름표가 청년에게 0.6 → 파란 띠가 생김 → `tr.insert`: 밭 `row.7`·`row.8` 서쪽 끝 (−3.45, 0, 1.75 · 2.25)에 꽂히고 청년이 두 이랑 사이에 선다 | `trace.youth-nametags` |
| `e05.b` | 청년 수첩 `prop.youth-notebook` (0.0, 0.8, 0.3) | 수첩이 덮이며 청년 쪽으로 밀림 | 3.2 s. 수첩을 밀어 돌려줌 → 청년이 20° 숙임 → 돌아서서 오른쪽 밖으로 1.2 | 없음 |
| `e05.c` | 품삯 봉투 `prop.wage-envelope` (0.5, 0.8, 0.3) | 덮개가 들리고 동전이 반짝 | 3.6 s. 봉투가 청년에게 → 청년이 수첩을 덮음 → 시간 칸 줄이 그어지는 말풍선 | `trace.wage-envelope`(수첩 든 청년과 작업 시간표) |

### 06 · 오후의 우박 `hail` · 돌발

`tr.revisit` → `env.bright` 1.0 s → 1.5 s 만에 `env.rain` · `cam.farm.field` · 낙담. 감나무와 포기는 짙은 초록이다. `fx.hail`(콩알 크기를 지름 0.03 m로 과장, 600개, 9 m/s, 튕김)이 5 s 쏟아진다. 포기는 맞는 순서대로 `onion.hail-torn`, 땅은 `fx.hail-cover`로 하얘진다. 지붕 소리가 멎으면 환경음이 1.5 s 거의 무음이다.

- 진입 효과 `contract` · 먹먹한 무음 속에서 전화 말풍선이 두 번 울리고 하단에 거절 전화 문장과 −4/0/0/0이 나온다. 장부 도장 쪽이 0.5 s 어두워진다. 2.0 s.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e06.a` | `row.6`의 찢긴 포기 무리 (−1.6, 0, 1.25)와 가위 `prop.shears` | 찢긴 잎이 떨리고 가위가 반짝 | 4.4 s. 다가가 쪼그림 → `row.4`~`row.8`이 `onion.trimmed`로 2.0 s → 하늘 사흘 순환 → 이랑 끝 (−3.4, 0, 1.0)에 잘라 낸 잎 더미 | `trace.trimmed-leaves` |
| `e06.b` | 빈 모판 위 서류판 `prop.claim-form` `spot.bank` | 서류 모서리가 들리고 사진 말풍선 | 4.0 s. 셔터음 → 둑에 앉아(`pose.sit`) 칸 채움 1.2 → 왼쪽 길로 나감 → 이웃 둘이 이웃 두 이랑을 살핌 → 박경작 돌아옴 | `trace.claim-papers` |
| `e06.c` | 원두막 기둥의 마을 지도 `prop.neighbor-map` (4.05, 1.2, 0.9) | 빨간 핀이 한 번 커짐 | 4.6 s. 지도를 들고 이웃 둘과 오른쪽 길로 → 이웃 이랑 앞에서 사진 말풍선 → 돌아와 사진 조각을 붙이고 박경작 밭 사진을 맨 아래에 | `trace.damage-map`, 장화 자국 +1겹 |

### 06 · 잎에 번진 병 `blight` · 돌발

`tr.revisit` → `env.warm` · `cam.farm.field` · 걱정. `row.5`·`row.6`과 가장자리가 `onion.blight`, 나머지는 `onion.grown`이다. 포자 가루와 날벌레가 떠 있고 개구리 소리가 들린다. 진입 때 박경작이 얼룩진 잎을 문지르고(1.0 s) 손끝에서 잿빛 가루가 인다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e06.a` | 등짐 분무기 `prop.sprayer` (−3.0, 0, −1.5) | 노즐에서 안개 한 번 | 4.2 s. 분무기를 메고(`socket.back`) 밭 가장자리를 빠르게 세 바퀴 2.4, 안개 자취 세 겹 → 얼룩이 멈추고 `onion.grown` → 개구리 소리 1.0 s에 끊김 | `trace.sprayer` |
| `e06.b` | 접힌 수거 자루 `prop.collect-sack` `spot.bank` | 맨 위 자루가 열림 | 4.4 s. 쪼그려 병든 포기를 뽑음(인스턴스 제거) → 찬 자루가 길가 (3.6~5.4, 0, 3.55)에 0.25 s 간격으로 7개 | `trace.blight-sacks-seven` |
| `e06.b+compost` | 같음 | 같음 | 3.4 s. 병든 범위가 `row.6` 절반뿐 → 자루 3개 | `trace.blight-sacks-three` |
| `e06.c` | 원두막 기둥의 수확 달력 `prop.harvest-calendar` (4.05, 1.2, 0.9) | 한 장 넘어갔다 돌아옴 | 3.8 s. 붉은 동그라미가 보름 앞당겨짐 → 남은 얼룩이 이웃 두 이랑으로 1.0 s 번짐 → 이웃 인형의 한숨 말풍선 | `trace.early-harvest` |

### 07 · 선별장 회의 `sorting` · 일

`tr.stage-in`(양파 고르기를 거쳤으면 `tr.stage-swap`) → `stage.meeting` · `cam.stage.round` · `env.interior-warm` · 결심. 긴 탁자에 농가 인형 `npc.farmer` 6명과 박경작(`pose.sit`, (0, 0, 0.6))이 앉는다. 종이컵 8개의 김이 30 s에 걸쳐 사라진다.

- `pumasi`이면 3번의 이웃 셋이 탁자 왼쪽에 함께 앉는다. 모자·장화 색으로 알아볼 수 있다.
- 회상 `young` · 청년이 맨 뒤 (−0.4, 0, −1.5)에 서서 수첩을 편다(0.4 s).

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e07.a` | 선별기 `prop.sorter` (−1.6, 0, −0.6)와 분담금 통 `prop.coin-jar` | 롤러가 0.6 s 돌고 멈춤 | 4.0 s. 농가 인형이 0.3 s 간격으로 팔을 듦 → 박경작이 통에 돈을 넣음 → 선별기 불이 켜짐 → 칠판에 큰 분필 글씨가 1.2 s 동안 그려짐(손글씨 무늬, DOM 설명은 '마을 이름') | `trace.coop-sorter` |
| `e07.a+pumasi` | 같음 | 품앗이 이웃 셋이 손을 반쯤 듦 | 3.4 s. 품앗이 이웃 셋이 먼저 → 다른 농가 → 박경작 | 같음 |
| `e07.b` | 박경작 발치의 개인 상자 `prop.onion-box` (0.3, 0, 1.4) | 뚜껑이 들썩 | 3.6 s. 상자를 들고 무대 앞으로 걸어 나감 → 남은 인형들이 돌아봄 → 자리가 빔 | `trace.private-crates` |
| `e07.c` | 뒷벽 칠판 `prop.chalkboard` (1.2, 1.3, −1.9) | 분필이 빛나고 분필 소리 | 4.2 s. 칠판에 열두 줄을 0.1 s씩 그음 → 조명이 밤으로 → 전화 말풍선이 0.4 s 간격으로 세 번 | `trace.meeting-board` |

양파 고르기는 7번 선택 전에 끝난다([3절](#양파-고르기)). 확정 뒤 `tr.revisit`로 8번에 들어간다.

### 08 · 갈아엎으라는 밭 `harvest` · 고비

`tr.revisit` → `env.bright` · `cam.farm.field` · 희망. 초여름 정오, 포기는 `onion.ripe`다. 진입 연출은 아래 순서로 한 번씩 재생한다.

1. 계절 넘김과 흔적 놓기 1.5 s.
2. 진입 효과 `contract` · 상인 트럭 `prop.truck`이 왼쪽 길 (−4.0, 0, 3.6)에 선다. 상인이 양파 이랑 앞쪽 절반을 자루 6개로 실어 가고 그 이랑은 `soil.bare`가 된다. 하단에 +6/0/0/−2. 3.0 s.
3. 회상 `young` · 사진 말풍선 0.8 s. 회상 `pumasi` · 이웃 셋이 둑을 따라 밭을 한 바퀴 돌아 오른쪽 마당에 선다 2.0 s. 선택 동안 머문다.
4. 고비 · 환경음이 낮아지고 `mus.crisis`. 박경작이 1.2 s 멈춘 뒤 장갑 `acc.park.gloves`를 벗었다 낀다(0.4 s × 2).

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e08.a` | 트랙터 `prop.tractor` (−4.6, 0, 0.3), 방위 90° | 배기 연기 한 번 | 4.4 s. 트랙터가 이랑을 왕복 2.4, 지나간 이랑은 `soil.buried` → 박경작이 창고 의자 장부 쪽을 봄 | `trace.plowed-under-rows`(묻힌 이랑과 바퀴 골) |
| `e08.b` 성공 | 저장고 문 (−1.5, 1.0, −2.3) | 손잡이 반짝, 냉각기 소리 | 4.6 s. 자루가 저장고로 1.2 → 가을로 1.0 → 문이 열리며 옅은 노란 냄새 입자가 쏟아짐 | `trace.storage-opened` |
| `e08.b` 실패 | 같음 | 같음 | 4.4 s. 자루가 들어감 → 가을 → 문 앞 우편함에 고지서가 세 장 쌓임 → 문은 닫힌 채 냉각기만 웅웅 | `trace.storage-power-bills` |
| `e08.c` | 오른쪽 마당의 솥 두 개 `prop.cauldron-pair` (4.6, 0, 1.8) | 솥뚜껑이 달그락 | 4.4 s. 걸어가 솥을 걸고 불을 붙임(불·김 입자) → 탁자 위 병 6개에 이름표가 0.2 s씩 | `trace.processing-pots` |
| `e08.c+box` | 같음 | 같음 | 4.4 s. 시작 때 전화 말풍선 세 번(단골 주문) → 같은 연출 → 병 옆에 꾸러미 상자 3개 | `trace.processing-pots`. `trace.ledger-customer-addresses`가 있으면 꾸러미를 더 놓는다 |

### 09 · 밭을 빌려 달라는 말 `solar`

`tr.stage-in` → `stage.counsel` · `cam.stage.round` · `env.interior-dusk` · 평상. 책상 뒤에 업체 사람 `npc.agent`(짙은 양복 인형)가 앉는다. 명함은 광택 재질이다. 오른쪽 열린 칸은 상담실 문밖 회관 복도이며 게시판이 걸려 있다.

- 회상 `contract` · 업체 사람이 명함을 미는 팔 동작이 2번 상인과 같고 상인 실루엣이 0.8 s 겹쳤다 사라진다(움직임 줄이기에서는 생략).
- `young`이면 청년이 진입 때부터 게시판 앞 (1.6, 0, 0.4)에 수첩을 들고 서 있다. C 대상이 게시판에서 청년 수첩으로 바뀐다.

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e09.a` | 경계 말뚝 모형 `prop.stake-model` (−1.0, 0.8, 0.0) | 모형 절반에 작은 말뚝이 솟음 | 3.8 s. 서류가 박경작에게 → 고개를 끄덕임(머리 뼈 회전) → `tr.insert`: 밭 동쪽 절반 경계(x −0.2~3.3)에 말뚝 `prop.boundary-stake` 10개가 0.15 s 간격으로 박힘 | `trace.boundary-stakes` |
| `e09.b` | 명함 `prop.bizcard` (0.1, 0.8, 0.2) | 명함 위로 광택이 지나감 | 3.6 s. 명함을 밀어 돌려줌 → `tr.insert`: 해 진 밭 `mark.home`에 박경작이 혼자 2.0 s 서 있고 하늘이 밤으로 | `trace.returned-card`(무대에 그리지 않고 설명만 쓴다) |
| `e09.c` | 회관 게시판 `prop.notice-board` (1.9, 1.3, −0.6) | 압정이 반짝 | 3.6 s. 게시판에 쪽지 `prop.notice-note`를 붙임 → 울리지 않는 전화 말풍선이 잠시 떠 있다 사라짐 | `trace.notice-board-note` |
| `e09.c+young` | 청년 수첩 `prop.youth-notebook` (1.6, 1.1, 0.4) | 수첩이 반쯤 열림 | 3.8 s. 청년이 수첩을 펼침 → 박경작이 옆에 앉음 → 수첩 쪽에 줄이 1.6 s 차오름 | `trace.youth-notebook` |

### 10 · 다음 해의 씨앗 `seed`

`tr.stage-swap` → `stage.office` · `cam.stage.round` · `env.interior-warm` · 결심. 농장 사무실은 창고 안 한 칸이고 벽의 값 종이는 주 무대의 `sign.price-sheet`와 상태를 공유한다. 창으로 빛줄기가 비스듬히 든다. 진입 때 박경작이 책상에 앉아 올해 칸에 볼펜 획을 긋는다(1.2 s). 펜 끝이 0.8 s 멈췄다 다시 움직인다.

- 회상 `coop` · 문간에서 농가 인형 둘이 씨앗 봉투를 주고받는다(0.6 s).

| 대상 | 물체 · 위치 | 미리보기 | 확정 연출 | 흔적 |
|---|---|---|---|---|
| `e10.a` | 씨앗 봉투와 꽃대 `prop.seed-envelopes` (−1.0, 0.8, 0.1) | 봉투 하나가 흔들리며 씨앗 소리 | 3.6 s. 봉투가 1→6개로 놓이고 봉투마다 날짜 획 | `trace.seed-envelopes` |
| `e10.b` | 씨앗 회사 상자 `prop.seed-company-box` (0.4, 0, 1.0) | 덮개가 들리고 광택 봉투가 보임 | 3.2 s. 전화 말풍선 → 상자가 1→4개로 쌓임 | `trace.seed-company-boxes` |
| `e10.c` | 진료 예약표 `prop.clinic-card` (1.8, 1.3, −0.5) | 박경작 머리 위 아픔 말풍선 | 3.8 s. 문간에 이웃 인형이 옴 → 이랑 표식 끈 세 개가 이웃에게 → 박경작이 외투를 걸치고 나감 | `trace.entrusted-rows` |

마지막 확정 뒤에는 '다음' 없이 결말로 넘어간다.

## 3. 일과 쉼

판정·보상·건너뛰기·끄기는 [한 판의 규칙](../features/play/README.md#손으로-하는-일과-쉼표)을 따른다. 두 놀이 모두 시작 카드(규칙 한 줄, 조작 그림, '시작'·'건너뛰기')로 열고 Esc는 일시정지 메뉴다. 한 번에 창 하나만 연다. 같은 확정에서 일과 쉼이 겹치면 일을 열고 쉼표는 다음 확정 때 다시 판정한다(규칙 모듈의 `restDeferred`). 놀이가 열린 동안 뒤의 장면은 입력을 받지 않는다. 미니게임을 끄면 두 창 모두 열리지 않는다.

### 양파 고르기

- 열림: 6번 결과 확인 뒤, 7번 사건을 읽기 전에 한 번 연다(원작과 같은 ‘다음 사건의 일’, 앱 단계 `result` → `work` → `event-read`). `tr.stage-in` → `stage.sort` · `cam.stage.sort` · `env.interior-warm`. 배경은 조합 선별장 벽 `stage.sort.wall`이고 농가 인형 둘이 옆 선별대에서 일한다. 7번 결정 전이므로 공동 선별 참여 여부를 암시하지 않는다.
- 배치: 내려놓는 점 (0, 0.95, 0.1). 화면 왼쪽 바닥 (−0.9, 0, 0.5)에 입을 벌린 빈 자루 `prop.onion-sack-open`, 오른쪽 (0.9, 0, 0.5)에 골라낸 상자 `prop.reject-crate`. 박경작은 선별대 뒤 (0, 0, −0.5)에서 카메라를 본다.
- 항목 12개: 좋은 것 `item.firm` 단단한 양파 · `item.fine-skin` 껍질 고운 양파 · `item.heavy` 묵직한 양파(1.2배, 무거운 소리). 나쁜 것 `item.soft` 무른 양파(눌린 자국, 내려앉으면 출렁) · `item.sprouted` 싹 난 양파(초록 싹 0.04) · `item.stone` 섞여 든 돌(각진 회색). 모양과 함께 이름을 DOM 꼬리표로 쓰고 화면 읽기에 알린다. 순서는 놀이 모듈이 정하며 본편 난수에 영향을 주지 않는다.
- 한 항목: 투입구에서 0.35 s 굴러옴 → 제한 시간 2.2 s(쉬움 3.0 s)를 아래 고리로 표시 → 입력하면 자루나 상자로 0.3 s 포물선. 시간이 지나면 선별대 끝으로 밀려나고 틀린 것으로 센다.
- 조작: 키보드 ←/→ 또는 A/D. 마우스는 자루·상자 또는 하단 '← 자루에'·'옆으로 →' 단추. 터치는 같은 단추, 화면 좌우 절반 누르기, 가로 40 px 이상 밀기.
- 반응: 맞으면 ✓와 `sfx.sort.ok`, 틀리면 ✕와 낮은 `sfx.sort.miss`. 박경작이 고른 쪽으로 상체를 8° 기울인다. 맞게 넣은 수만큼 자루 안 양파가 차오른다.
- 끝: 빈 자루가 묶은 `prop.onion-sack`으로 바뀌고 송장 `prop.invoice`가 밀려 나온다. 송장 DOM에 맞힌 수 ÷ 12와 농가 소득 보상 이유를 쓴다. 건너뛰면 보상 0과 끝 장면 0.8 s만 보인다. 이어서 `tr.stage-swap`으로 7번 `stage.meeting`에 들어간다.

### 원두막의 밤

- 열림: 쉼표 조건을 충족한 결과 확인 직후, 다음 사건 진입 전. 장소와 무관하게 주 무대의 현재 계절 상태로 간다. 필요하면 `tr.stage-out` → `tr.nightfall` → `env.hut-night` · `cam.hut.sky`.
- 무대: 박경작이 원두막으로 걸어가 마루에 눕는다(`pose.lie`). 반딧불 12개, 풀벌레 소리.
- 별 7개: 원두막 위 하늘 안전 영역의 정규 좌표(u 오른쪽, v 위)에 양파 모양으로 놓는다. 1 (0.50, 0.90) · 2 (0.40, 0.68) · 3 (0.28, 0.46) · 4 (0.36, 0.22) · 5 (0.64, 0.22) · 6 (0.72, 0.46) · 7 (0.60, 0.68). 번호는 런타임 글자로 쓴다. 다음 차례 별은 천천히 밝아졌다 어두워진다(움직임 줄이기에서는 고정 밝기와 테두리).
- 조작: 마우스·터치는 다음 별을 누르거나 앞 별에서 끌어 놓는다(판정 반지름 44 px 이상). 키보드는 방향키·Tab으로 별 사이 초점을 옮기고 Enter·Space로 잇는다. N은 다음 차례 별로 초점을 옮긴다.
- 반응: 맞으면 금빛 선이 0.25 s에 그려지고 `sfx.star.link`가 번호마다 한 음씩 오른다. 틀리면 그 별이 0.2 s 흐려지고 선은 없다. 성취율은 max(0.5, 1 − 틀린 횟수 × 0.1)이고(`starsAccuracy`) 진행과 함께 놀이 모듈 값을 그린다.
- 끝: 일곱 별이 함께 빛나고 별똥별 하나가 지나간다(움직임 줄이기에서는 생략). 박경작이 일어나 앉고 회복 결과가 하단에 나온다. 다음 사건 전환으로 잇는다.

## 4. 결말

### 공통 순서

1. 환경음을 낮추고 필요하면 `tr.stage-out` → 다음 가을 해 질 녘으로 `tr.season` 1.5 s. 감나무에 주황 감이 다시 달린다.
2. `cam.farm.intro`로 도입과 같은 구도를 1.0 s 잡는다.
3. 결말별 장면 6~8 s. 아래 흔적 표의 결말 열을 모두 놓는다.
4. 결말 문장, 후일담(최대 3개), 지나온 길을 하단 DOM에 차례로 보여 준다.
5. `pumasi`이면 소포 발송.
6. 종이색 막 0.8 s → 현실 속 이야기(DOM). 3D 루프는 멈추고 마지막 화면을 흐리게 남긴다. 다시 하기는 주 무대를 재사용하고 흔적을 모두 비운다.

멈춘 길은 몇 번째에 닿았든(진입 효과로 닿은 경우 포함) 그때까지의 흔적으로 같은 순서를 밟는다. 계절은 그 사건의 계절을 유지하고 바람 부는 해 질 녘으로 바꾼다. `trace.boundary-stakes`가 있으면 결말의 동쪽 절반은 말뚝만 선 빈 흙이다. `trace.entrusted-rows` 세 줄은 이웃 끈이 달린 채 심겨 있다.

| 결말 | 밭 | 창고와 값 종이 | 박경작 | 소리 |
|---|---|---|---|---|
| 희망의 길 | 모든 이랑에 `onion.seedling`이 줄지어 섬(1.5 s). 둑의 장화 자국 기본 3겹, 3C·4 서리 C·6 우박 C마다 1겹 추가 | `cam.farm.shed`로 다가가 내년 칸 세로선을 1.0 s 긋는다. 새 칸이 빛나며 '별을 되찾을 때' 문구(희망의 별을 얻는 희망·숨은 결말) | 모종 상자 옆에서 밭을 본다 | `mus.ending.hope` |
| 버텨낸 길 | 거둔 뒤의 빈 이랑, 둑에 빈 모종 상자 더미 | 올해 숫자 획 1.0 s, 의자 위 장부에 빽빽한 줄 | 모종 상자를 안고(`pose.carry`) 둑으로 2.0 s | `mus.ending.survive` |
| 멈춘 길 | 고랑에 `weed.clump`가 1.5 s에 걸쳐 자람, 빈 모종 상자 | 문짝 `bld.shed.door`가 ±12°로 불규칙하게 덜컹, 마른 잎이 날림 | 둑 끝에 등을 보이고 앉음 | `amb.wind-gust`, `sfx.door.rattle`, `mus.ending.broken` |
| 숨은 결말 | 희망과 같은 모종 밭, 장화 자국 곁 청년 이름표 2.0 s → `tr.stage-in` `stage.processing` | 가공실 `bld.processing-room` 문이 열리고 창에 불. 품앗이 이웃 셋이 자루를 나르는 고리 동작, 청년이 병 6개에 이름표를 0.3 s씩, 우체부가 첫 상자를 싣고 오른쪽으로 2.0 s → `tr.stage-out` → 희망과 같은 값 종이 장면 | 가공실 문간에서 지켜봄 | `mus.ending.secret` |

### 소포 발송

`pumasi`가 있는 판은 결말 종류와 무관하게 한 번 보여 준다. `cam.farm.intro`에서 빨간 이륜차가 오른쪽 길로 들어와 (2.8, 0, 3.6)에 선다(2.0 s). 박경작이 창고 옆의 묶은 자루 `prop.onion-sack`(양파 고르기를 하지 않은 판도 같은 자리에 둔다)을 메고 걸어가(2.0 s) 짐칸 `socket.rack`에 올린다(0.4 s). 이륜차가 오른쪽으로 떠난다(2.0 s). 하단에 소포 문장과 발송 기록을 쓴다. 숨은 결말에서는 첫 상자와 자루를 같은 출발에 함께 싣고 한 번만 떠난다. MVP는 받는 장면을 만들지 않는다.

## 5. 흔적 표

흔적 ID는 `src/data/story02-traces.ts`의 `STORY02_TRACES`이고 `deriveTraces`가 저장된 선택 기록에서 확정 순서대로 다시 계산한다(`TraceView`). 무대는 ID마다 아래 모습을 그리며, 장화 자국 겹 수나 꾸러미 추가처럼 여러 흔적을 합친 모습은 렌더러가 계산한다. 열 3·4·6·8은 그 사건의 주 무대 장면이다. 결말 열은 희망·버팀·숨은 결말이며 멈춘 길은 그때까지 생긴 흔적만 보인다.

| 출처 | 흔적 ID · 모습 | 위치 | 3 | 4 | 6 | 8 | 다른 무대 | 결말 |
|---|---|---|---|---|---|---|---|---|
| 1A | `trace.fertilizer-empty-sacks` 빈 포대 묶음 | 창고 앞 (−4.6, −1.2) | ○ | ○ | ○ | ○ | | ○ |
| 1B `compost` | `trace.compost-heap` 퇴비 더미(3번 0.85 → 8번 0.6 크기)와 `soil.rich` | `spot.compost`, 이랑 | ○ | ○ | ○ | ○ | 5번 회상의 퇴비 더미 | 새 더미 |
| 1B | `trace.neighbor-window-closed` 닫힌 창. 3C 확정에서 열리고 6번부터는 늘 열림 | 이웃집 창 | ○ | ○ | | | | |
| 1C | `trace.barley-rows` 보리(0.15 → 0.25 → 이삭 → 누런 짚 덮개) | `row.1`~`row.3` | ○ | ○ | ○ | ○ | | 검은 흙 |
| 2A `contract` | `trace.ledger-contract-stamp` 붉은 도장 | 창고 의자 장부 | ○ | ○ | ○ | ○ | 10번 책상 | ○ |
| 2B `box` | `trace.ledger-customer-addresses` 접은 상자 더미와 주소 공책 | 창고 의자 옆 | ○ | ○ | ○ | ○ | 10번 책상 | 두꺼운 공책 |
| 2C | `trace.ledger-blank-price` 연필 동그라미 빈칸 | 장부 | ○ | ○ | ○ | ○ | | |
| 3A | `trace.weeded-rows` 말끔한 고랑과 승합차 바퀴 자국 | 고랑, 길 왼쪽 | | ○ | ○ | | | |
| 3B | `trace.blistered-hands` 오른손 천 `acc.park.hand-wrap` | 박경작 | | ○ | ○ | | 5·7번 | |
| 3C `pumasi` | `trace.pumasi-boot-prints` 장화 자국. 4 서리 C·6 우박 C가 있으면 1겹씩 더한다 | 둑과 고랑 | | ○ | ○ | ○ | 7번 이웃 셋 | 겹겹이 |
| 4 서리 A | `trace.fleece-own-field` 접은 부직포 | 창고 옆 (−2.6, −1.6) | | | ○ | ○ | | |
| 4 서리 B | `trace.frost-bitten-tips` 언 자국 `onion.tip-scar` | `row.5`~`row.7` | | | ○ | ○ | | |
| 4 서리 C | `trace.fleece-four-fields` 접은 부직포와 이웃 이랑 덮개 자국 | 창고 옆, 이웃 이랑 | | | ○ | ○ | | |
| 4 가뭄 A | `trace.well-pump` 관정 펌프 | (−4.9, 1.9) | | | ○ | ○ | | ○ |
| 4 가뭄 B | `trace.drip-hose-full` 8줄 / `compost`면 `trace.drip-hose-half` 5~8번 4줄 | 이랑 | | | ○ | ○ | | ○ |
| 4 가뭄 C | `trace.water-schedule` 물 순서표 | 창고 앞벽 | | | ○ | ○ | | ○ |
| 5A `young` | `trace.youth-nametags` 이름표 둘과 청년 | `row.7`·`row.8` 서쪽 끝 | | | ○ | ○ | 7번 뒷자리, 9번 C 대상 | ○ |
| 5C | `trace.wage-envelope` 수첩 든 청년, 작업 시간표 | (2.9, 2.0), 창고 벽 | | | ○ | ○ | | |
| 6 우박 A | `trace.trimmed-leaves` 잘라 낸 잎 더미, `onion.trimmed` | (−3.4, 1.0) | | | | ○ | | |
| 6 우박 B | `trace.claim-papers` 서류 사본 | 창고 앞벽 | | | | ○ | | ○ |
| 6 우박 C | `trace.damage-map` 사진 붙은 지도 | 원두막 기둥 | | | | ○ | | ○ |
| 6 병해 A | `trace.sprayer` 분무기와 빈 약병 3, 개구리 소리 없음 | 창고 앞 | | | | ○ | | |
| 6 병해 B | `trace.blight-sacks-seven` 찬 자루 7 / `compost`면 `trace.blight-sacks-three` 3, 이랑 빈자리 | 길가 | | | | ○ | | |
| 6 병해 C | `trace.early-harvest` 앞당긴 달력, 이웃 이랑 얼룩 | 원두막 기둥 | | | | ○ | | |
| 7A `coop` | `trace.coop-sorter` 자루·상자의 마을 띠 `prop.coop-band` | 자루·상자 | | | | ○ | 10번 회상 | ○ |
| 7B | `trace.private-crates` 혼자 담은 상자 | 창고 옆 | | | | ○ | | |
| 7C | `trace.meeting-board` 열두 집 명단 | 창고 의자 | | | | ○ | 10번 책상 | |
| 양파 고르기 | 흔적 ID 없음. 묶은 자루 하나(일 기록 `WorkLog`에서 그린다) | 창고 옆 (−2.9, −1.5) | | | | ○ | | 소포 |
| 8A | `trace.plowed-under-rows` 묻힌 이랑과 바퀴 골 | 이랑 | | | | | | ○ |
| 8B | `trace.storage-opened` 열린 문 / `trace.storage-power-bills` 고지서 | 저장고 | | | | | | ○ |
| 8C | `trace.processing-pots` 솥과 병 | 오른쪽 마당 | | | | | | ○ |
| 9A | `trace.boundary-stakes` 경계 말뚝 10 | 밭 동쪽 절반 | | | | | | ○ |
| 9B | `trace.returned-card` 무대 표시 없음, 지난 이야기 설명만 | | | | | | | |
| 9C | `trace.notice-board-note` / `young`이면 `trace.youth-notebook` | 창고 의자 | | | | | | ○ |
| 10A | `trace.seed-envelopes` 매단 봉투 | 창고 문간 | | | | | | ○ |
| 10B | `trace.seed-company-boxes`, 쉬던 이랑까지 모두 심김 | 창고 옆 | | | | | | ○ |
| 10C | `trace.entrusted-rows` 이웃 끈, 예약표 | `row.4`~`row.6` 끝, 의자 | | | | | | ○ |

- **S1** · 1B와 3C를 확정하면 4번 이후 모든 밭 장면에 `trace.compost-heap`과 `trace.pumasi-boot-prints`가 함께 보이며 둘 다 `cam.farm.field` 범위 안이다.
- **S2** · 5A인 판의 9번 C 대상은 `prop.youth-notebook`, 아닌 판은 `prop.notice-board`다. 대상 ID `e09.c`와 단추 문구는 같은 후보 데이터에서 나온다.
- 흔적이 선택 대상의 `hit`과 겹치면 대상이 우선이며 흔적을 0.3 m 밀어 둔다.

## 6. 필요 에셋 목록

**T** Tripo(7개, 품목당 한 번), **B** Blender 스크립트 제작 또는 가공, **C** 코드 생성(인스턴스·입자·캔버스), **G** ChatGPT 그림.

| 묶음 | ID | 구분 | 요구 사항 |
|---|---|---|---|
| 주인공 | `ch.park` | T + B | 리깅. 클립 `anim.park.idle`·`walk`, 가능하면 `work`. Blender 한 프레임 자세 `pose.crouch`·`sit`·`lie`·`carry`. 연결점 `socket.hand.r`·`hand.l`·`head`·`back`. 부속 `acc.park.hand-wrap`·`acc.park.gloves` |
| 인물 | `ch.postman` | T | 이륜차 포함 정지 모델, 짐칸 연결점 `socket.rack` |
| 인물 | `ch.youth` | T | 정지 모델, 발밑 원점. 수첩을 여닫는 장면은 B 소품 `prop.youth-notebook`을 손 위치에 겹쳐 쓴다 |
| 소품 | `prop.onion-sack` | T | 묶은 자루. 시장 더미·트럭 짐은 인스턴스 |
| 건물 | `bld.shed` | T + B | 문짝 `bld.shed.door` 분리, 값 종이 자리 평면 |
| 소품 | `prop.compost` | T | 쇠스랑 포함, 크기 0.6~1.0 |
| 소품 | `prop.fertilizer` | T | 포대 더미. 빈 포대 묶음은 B |
| 나무 인형 | `npc.peg`, `npc.neighbor-1~3`, `npc.worker`(2색), `npc.merchant`, `npc.farmer`(3색), `npc.agent` | B | 원기둥 몸·구 머리, 팔마다 회전축 하나. 모자·조끼 색으로 구분하고 이웃 장화 색이 장화 자국 색과 같다 |
| 주 무대 | `board.farm`, `terrain.rows`, `terrain.neighbor-rows`, `terrain.bank`, `path.edge` | B | 받침과 흙 재질 |
| 소형 무대 세트 | `stage.disc`, `stage.market`, `stage.nursery`, `stage.meeting`, `stage.sort`, `stage.counsel`, `stage.office`, `stage.processing` | B | 원판 공용, 세트마다 벽 판과 고정 소품을 한 GLB로 묶는다 |
| 건물 | `bld.cold-store`(문), `bld.neighbor`(창 노드 `bld.neighbor.window`와 덧창), `bld.wondumak`, `bld.vinyl-frame`, `bld.processing-room`(문·창 불빛) | B | 문·창 회전축 |
| 장식 | `deco.persimmon`(4계절), `deco.grass-edge` | B | 실패해도 진행 |
| 밭 소품 | `prop.shed-bench`, `prop.ledger`, `prop.address-book`, `prop.path-post`, `prop.seedling-tray`, `prop.barley-basket`, `prop.homi`, `prop.van`, `prop.bill`, `prop.postman-note`, `prop.fleece-roll`, `prop.fleece-folded`, `prop.thermometer`, `prop.flashlight`, `prop.well-rig`, `prop.well-pump`, `prop.drip-reel`, `prop.water-roster`, `prop.shears`, `prop.leaf-pile`, `prop.claim-form`, `prop.neighbor-map`, `prop.sprayer`, `prop.pesticide-bottle`, `prop.collect-sack`(빈·찬), `prop.harvest-calendar`, `prop.truck`, `prop.tractor`, `prop.cauldron-pair`, `prop.jar`, `prop.boundary-stake`, `prop.lend-string`, `prop.timesheet`, `prop.onion-box`, `prop.parcel-box`, `prop.mailbox` | B | 300~3,000 삼각형, 재질 1~2 |
| 소형 무대 소품 | `prop.contract`, `prop.dojang`, `prop.box-kit`, `prop.price-board`, `prop.nursery-shelf`, `prop.potting-table`, `prop.name-stake`, `prop.youth-notebook`, `prop.wage-envelope`, `prop.meeting-table`, `prop.stool`, `prop.paper-cup`, `prop.chalkboard`, `prop.sorter`, `prop.coin-jar`, `prop.sort-table`, `prop.onion-sack-open`, `prop.reject-crate`, `prop.invoice`, `prop.counsel-desk`, `prop.stake-model`, `prop.bizcard`, `prop.notice-board`, `prop.notice-note`, `prop.office-desk`, `prop.seed-envelopes`, `prop.seed-company-box`, `prop.clinic-card` | B | 같음 |
| 놀이 항목 | `item.firm`, `item.fine-skin`, `item.heavy`, `item.soft`, `item.sprouted`, `item.stone` | B | 지름 0.08 안팎, 모양으로 구분 |
| 포기·풀 | `onion.*` 포기 상태 10종, `weed.clump`, `barley.cover` | C | Blender 잎 원형 하나를 코드로 변형·채색. 캔 양파 `onion.bulb`는 B 메시 |
| 입자·빛 | `fx.hail`, `fx.hail-cover`, `fx.breath`, `fx.dust`, `fx.spore`, `fx.spray-mist`, `fx.steam`, `fx.granule`, `fx.seed-arc`, `fx.drip`, `fx.frost-glint`, `fx.firefly`, `fx.light-shaft`, `fx.flashlight`(SpotLight와 원뿔), `fx.fleece-cover`, `fx.drip-line`, `fx.star`, `fx.coin`, `fx.fire` | C | 개수 상한, 움직임 줄이기 15% |
| 그림 표식 | `fx.bubble.*`, `sign.price-sheet` 캔버스, 분필·볼펜 획, 장부 쪽, 시세판 막대, 시간 고리 | C | 글자는 DOM 또는 런타임 글꼴로 쓰고 그림에 굽지 않는다 |
| 데칼 | 장화 자국(`trace.pumasi-boot-prints`), 바퀴 자국(`trace.weeded-rows`·`trace.plowed-under-rows`), `mat.soil.cracked` | C + G | 무늬 질감 `tex.boot-print`·`tex.tire-track`·`tex.soil-cracked`는 G, 배치는 C |
| 배경 | `sky.dusk`, `sky.cold-morning`, `sky.frost-night`, `sky.dry`, `sky.hail-cloud`, `sky.humid`, `sky.noon`, `sky.hut-night` | G | 가로·세로 화면을 덮는 2:1 띠. 별 7개는 그림에 넣지 않는다 |
| 표정 | 평상·걱정·낙담·결심·희망 | G | 본문 옆 DOM |

## 7. 소리 신호

채널은 음악·환경·효과·UI이고 UI는 효과 음량을 따른다. 환경음은 환경 프리셋과 함께 1.0 s 교차하고, 소형 무대는 고유 환경음을 쓴다. 첫 사용자 입력 전에는 재생하지 않는다. 우체부 도착과 소포 발송은 같은 음형 `sfx.postman.motif`, 도입의 별과 희망의 새 칸은 `sfx.star.rise`를 쓴다. 길이·음량·합성법·덕킹은 [소리 명세](../assets/02-audio.md)가 정한다.

| 신호 ID | 쓰임 |
|---|---|
| `amb.farm.dusk` · `amb.farm.cold` · `amb.frost-night` | 저녁 새·먼 개·약한 바람 / 드문 아침 새·찬 바람 / 거의 무음·전등 웅웅 |
| `amb.dry` · `amb.hail` · `amb.after-hail` | 마른 바람 / 비·우박·함석지붕 / 1.5 s 먹먹함 뒤 물방울 |
| `amb.warm` · `amb.frogs` · `amb.bright` | 습한 공기·날벌레 / 개구리 층(병해, 8번은 낮게. 병해 A 확정에서 끊기고 `trace.sprayer`가 있으면 8번에 없음) / 정오 종다리·먼 경운기 |
| `amb.market` · `amb.nursery` · `amb.meeting` · `amb.sort-shed` · `amb.office` | 시장 웅성임 / 비닐 펄럭임 / 회의 웅성임 / 양파 고르기 선별기 웅웅 / 9·10번 방 울림과 시계 |
| `amb.hut-night` · `amb.wind-gust` | 풀벌레 밤 / 멈춘 길 돌풍 |
| `amb.spot.birds` · `amb.spot.dog` | 환경음에 흩뿌리는 새·먼 개 산발음 묶음 |
| `mus.furrow` · `mus.crisis` · `mus.rest` | 기본 주제(원작 `furrow`), 8번 고비, 쉼 |
| `mus.ending.hope` · `mus.ending.survive` · `mus.ending.broken` · `mus.ending.secret` | 네 결말 |
| `sfx.ui.preview` · `sfx.ui.confirm` · `sfx.ui.cancel` · `sfx.step.soil` · `sfx.step.wood` | 공통 |
| `sfx.sack.drop` · `sfx.granule` · `sfx.fork` · `sfx.window.shut` · `sfx.seed.sow` | 1번 |
| `sfx.paper.flutter` · `sfx.stamp` · `sfx.box.fold` · `sfx.pen` | 2·10번 |
| `sfx.phone.ring` · `sfx.postman.motif` · `sfx.bike` · `sfx.van.door` · `sfx.hoe` · `sfx.weed.pull` | 3번과 전화 말풍선 공통 |
| `sfx.fleece.unroll` · `sfx.flashlight.click` · `sfx.drill` · `sfx.water.flow` · `sfx.drip` | 4번 |
| `sfx.hail.roof` · `sfx.shutter` · `sfx.shears` · `sfx.sprayer` · `sfx.sack.fill` · `sfx.calendar.flip` | 6번 |
| `sfx.chalk` · `sfx.coin` · `sfx.sorter.start` · `sfx.chair` | 7번 |
| `sfx.truck` · `sfx.tractor` · `sfx.store.door` · `sfx.cooler.hum` · `sfx.fire.light` · `sfx.lid.rattle` · `sfx.label` | 8번 |
| `sfx.stake.hit` · `sfx.card.slide` · `sfx.pin` · `sfx.seed.rattle` | 9·10번 |
| `sfx.sort.roll` · `sfx.sort.ok` · `sfx.sort.miss` · `sfx.sort.heavy` · `sfx.sack.tie` | 양파 고르기 |
| `sfx.star.link` · `sfx.star.wrong` · `sfx.star.complete` | 원두막의 밤 |
| `sfx.star.rise` · `sfx.door.rattle` · `sfx.parcel.load` | 도입·희망 결말, 멈춘 길, 소포 |
| `sys.calibrate` | 재생하지 않는 MP3 지연 보정용 파일 |

## 검증 연결과 미정

### 1회차 구현 차이(2026-12-16)

1회차 구현이 이 명세와 다르게 둔 곳이다. 근거와 검증은 [무대 작성 안내](../web/02-render.md)와 [1회차 기록](../verification/2026-12-16-02-round-1.md)에 있다. 2회차 설계 수정 때 명세 본문에 반영할지 정한다.

| 항목 | 구현 | 이유 |
|---|---|---|
| `prop.barley-basket` | (3.05, 0, 0.02) | 명세 자리 (3.55, −0.75)는 원두막 지붕에 가린다(K6). |
| L1 묶음 | `ch.park.poses` 없음. 자세는 `ch.park` 클립(idle·walk·work·lift·call·sit·bow)에서 꺼낸다 | 에셋 담당이 자세 파일을 만들지 않기로 했다. |
| `sign.price-sheet` | Tripo 창고일 때 (−3.69, 1.19, 앞벽 + 2 cm)에 1.25배. `bld.shed.sheet-anchor`의 월드 위치와 맞춘다 | 창고 모델 앞벽에 그려진 빈 게시 종이를 덮는다. |
| 직교 카메라 거리 | 14 m | 16 m에서는 `env.rain`·`env.frost-night` 안개에 밭이 묻혔다. |
| 창고 전등 | 점광원 (−3.9, 2.3, −1.45), 세기 lamps × 4.5 | 서리 밤에 창고 앞이 읽히게 한다. |
| `bld.shed` 실측 | 경계 상자 2.915 × 2.6 × 3.0 m, 앞벽 z 1.12~1.17, 문 경첩 (−0.932, 0.135, 1.173), 종이 앵커 (0.61, 1.18, 1.1145) | Tripo 결과 치수. 주변 배치(비료·의자)는 2회차에 겹침 확인 필요 |
| 키트 소품 좌표 | kits-A 키트의 움직이는 소품(`prop.*`, `sign.price-sheet`, `trace.*`)은 연출 좌표에 구워 반출했다. 런타임은 최상위 노드가 배치 좌표를 가지면 그대로 쓴다(`src/render/assets.ts`) | 1절 '원점에 두고 코드가 배치' 규칙과 다르다. kits-B·C 노드는 원점 기준이다. |
| `prop.van`·`prop.well-rig` | 명세 좌표 (−4.4, 3.6)의 승합차는 판 왼쪽 가장자리를 넘고, 관정 장비 (−4.9, 1.9)는 `cam.farm.night` 왼쪽 끝에 걸린다 | kits-B 보고. 좌표 조정은 2회차 |
| `prop.compost.fork` | GLB에 없다(쇠스랑 날이 더미에 묻혀 분리하지 않음). 쓰는 연출은 없는 것으로 처리 | 에셋 담당 보고 |
| `anim.park.work` | Tripo `dig` 프리셋(무릎 꿇고 손으로 흙 파기). 쇠스랑질이 아니다 | 1번 B 연출과의 맞음은 아트 평가에서 본다. |

### 설계 단계 메모

구현 전 설계다. 브라우저 확인은 [MVP 계획](../product/mvp-02.md)의 M3~M5 완료 조건, [장면 기획](diorama.md)의 S1·S2, [화면과 조작](../ui/flow.md)의 U1~U3에 연결한다. 고정 시험 입력 T02-FH·FB·DH·DB([M0 기록](../verification/2026-12-16-m0-baseline.md#2-고정-시험-입력))로 네 돌발 조합과 조건부 연출 6개를 재생하고 흔적 표와 대조한다.

| 미정 | 결정 시점 |
|---|---|
| `anim.park.work` 생성 여부. 없으면 `pose.crouch`와 소품 흔들림으로 대체 | `ch.park` 리깅 후 |
| 원두막의 밤 제한 시간 유무. 성취율 식은 이야기 데이터에 구현됐다 | 놀이 모듈 구현 때 [규칙 문서](../features/play/README.md)에 기록 |
| 진입 효과·회상·우체부·일 기록을 무대가 받는 방법. 지금 `StageEventView`에는 흔적만 있다([앱 구조](../web/02-architecture.md#계약-보완2026-12-16-반영)) | M2 계약 수정 때 |
| 그림자 범위, 입자·인스턴스 수 상한 | 학교 기기 측정 후 |
