# 02 박경작 3D 에셋 목록

2026-12-16 · 제작 명세, 실측 기록 전 · [제작 방향](../product/stage-02-3d.md) · [연출 명세](../scenes/02-staging.md) · [제작 기준](production.md) · [MCP 절차](../web/asset-mcp.md) · [평가 지침](../verification/02-evaluation-rubric.md)

「양파밭의 한 해」 3D 체험판의 모델·그림·질감에 대해 도구, 크기, 예산과 합격 기준을 정한다. 물체 ID·치수·위치는 [연출 명세](../scenes/02-staging.md)의 배치표와 6절 목록을 따른다. 이 문서가 더하는 ID는 부품·상태 노드(`<ID>.<부품>`), 인스턴스 원형, 표에 적은 보조 소품뿐이다. 생성·가공·게임 카메라 확인 결과는 기록 표에 따로 적고, 적기 전에는 미확인이다. 입자·말풍선·캔버스 글씨는 코드가 그린다. 소리는 소리 명세가 맡는다.

## 1. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 단위·축 | m, glTF +Y 위. 정면은 +Z다(연출 명세의 방위 0°가 +z를 본다). Blender에서 정면을 −Y로 두고 기본 +Y Up으로 반출하면 +Z가 된다. |
| 원점 | 바닥 중앙. 도는 문·덧창·뚜껑은 경첩 축, 미끄러지는 부품은 닫힌 자리. 받침·지형·고정 건물은 연출 명세 좌표에 두고, 옮겨 쓰는 소품은 원점에 두어 코드가 배치한다. |
| 이름 | 노드 이름과 glTF `extras.id`(Blender 사용자 속성 `id`, `export_extras=True`)에 같은 안정 ID를 쓴다. `GLTFLoader`는 노드 이름의 `.`·`:`·`/`·`[]`를 지우므로(`bld.shed.door` → `bldsheddoor`) 코드는 `userData.id`로 찾는다. |
| 재질 | 모델당 3개 이하. `metallicFactor` 0, `roughnessFactor` 0.85~0.95. 예외는 금속 도구(금속 0.3·거칠기 0.6)와 명함(0·0.3)이다. 법선·거칠기 지도는 쓰지 않는다. 글자·숫자·로고를 텍스처에 굽지 않는다. |
| 선택 영역 | `hit`·`label`은 런타임이 경계 상자에서 계산한다. 충돌용 메시를 따로 넣지 않는다. `mark.*`·`spot.*`·`yard.*` 좌표는 코드 데이터다. |
| 런타임 경로 | 모델 `public/assets/models/<id>.glb`, 그림 `public/assets/images/<묶음>/<id>.webp`. 앱은 `import.meta.env.BASE_URL` 기준으로 읽어 하위 경로 배포를 지킨다. |
| 압축 | `EXT_meshopt_compression`·`KHR_mesh_quantization`·`EXT_texture_webp`. 로더에 `MeshoptDecoder`를 건다. GPU 압축(KTX2)은 [미정](#미정)이다. |
| 원본 | 컨셉아트·Tripo 원본·작업 GLB는 저장소 밖에 둔다([6절](#6-출처와-사용-범위)). 저장소에는 빌드 스크립트와 합격한 런타임 파일만 들어간다. |

### 가공 흐름

**Tripo 품목**

1. 원본 `source\<item>-tripo-v01.glb`를 보존하고 크기·SHA-256·작업 ID를 `tripo-v01.json`에 남긴다. URL·토큰은 쓰지 않는다.
2. `gltf-io.mjs plain`으로 meshopt·양자화를 풀어 Blender에 넘긴다.
3. `tools/blender/process_tripo.py`: 빈 장면에 가져오기 → 균일 축척 → 바닥 중앙 원점 → ID 이름 → 대상만 반출(`use_selection`, `use_active_scene`, `export_yup`) → 검수 렌더. 품목별 부품 분리·연결점도 이 단계에서 더한다.
4. `gltf-io.mjs ship <입력> <출력> <텍스처>`: dedup·prune → WebP 품질 86 → meshopt medium.
5. `gltf-io.mjs info`와 glTF 검증기로 [합격 기준](#합격-기준)을 확인하고 `public/assets/models/`에 복사한다.

`gltf-io.mjs`는 저장소 밖 `C:\Users\hsoh\Tools\asset-pipeline`(@gltf-transform 4.5.1, meshoptimizer, sharp, gltf-validator)에 있다. CLI의 `gltf-transform resize`·`webp`·`meshopt`를 차례로 적용한 것과 같다.

**Blender 키트** · `blender --factory-startup -b --python tools/blender/<kit>.py -- --out <임시>.glb` 뒤 `ship`의 meshopt만 거쳐 `public/assets/models/<kit>.glb`에 둔다. 스크립트가 원본이므로 `.blend`는 남기지 않는다.

## 2. Tripo 품목

[제작 방향](../product/stage-02-3d.md)의 7개만 만든다. 품목당 컨셉아트 한 장을 검수한 뒤 한 번 생성한다.

- 컨셉아트: `C:\Users\hsoh\LifeRoad17-Art\02\<item>\concept\<item>-v01.png`. 1:1, 회색(#d9d9d9) 배경, 단일 물체, 글자·로고 없음, 20 MiB 미만이다. 7장 모두 작성해 Tripo 입력으로 썼다(2026-12-16).
- 생성: `tripo_image_to_model` · `family=hd` · `model_version=v3.5-20261108` · `texture=true` · `texture_quality=standard`(2K) · `pbr=false` · `geometry_quality=standard` · `face_limit`는 아래 표.
- 반출: `tripo_export_model`(`format=glb`, 텍스처 2048, 기본 바닥 중앙 피벗) → `tripo_get_model_export`. 크레딧은 없고 플랜 다운로드 횟수가 줄어든다.
- 중복 방지: 제출 전 `tripo_get_model_task_by_idempotency_key`로 같은 키를 찾고, 있으면 그 작업을 이어 쓴다. 다시 만들 때는 새 키(`-v02`)와 별도 비용 승인을 받는다.

| ID | `<item>` | 사건·용도 | `face_limit` | `idempotency_key` | 예상 크레딧 |
|---|---|---|---:|---|---:|
| `ch.park` | park | 모든 사건의 주인공, 결말, 소포 발송 | 20,000 | `s02-park-v01` | 40 |
| `ch.postman` | postman | 3번 고지서·쪽지, 소포 발송, 숨은 결말 첫 상자 | 16,000 | `s02-postman-v01` | 40 |
| `ch.youth` | youth | 5번, 7번 회상, 9번 C, 흔적 5A·5C, 숨은 결말 | 16,000 | `s02-youth-v01` | 40 |
| `prop.onion-sack` | onion-sack | 2번 시장 더미, 양파 고르기 끝, 8번 트럭 짐, 소포 | 6,000 | `s02-onion-sack-v01` | 40 |
| `bld.shed` | shed | 주 무대 기준 건물, 값 종이, 멈춘 길의 문 | 10,000(실제 요청 12,000) | `s02-shed-v01` | 40 |
| `prop.compost` | compost | 1번 B, `trace.compost-heap`, 5번 회상의 더미(축척 0.6) | 8,000 | `s02-compost-v01` | 40 |
| `prop.fertilizer` | fertilizer | 도입, 1번 A | 8,000 | `s02-fertilizer-v01` | 40 |
| `npc.neighbor` | neighbor | 어드벤처 1장의 옆집 농부(대화·창 닫힘). 2026-12-17 사용자 승인으로 추가한 8번째 품목 | 기본값 | `s02-neighbor-v01` | 40 + 리깅 20 + 동작 3 × 10 |

모델 크레딧은 HD v3.5 30 + 2K 텍스처 10이다. 박경작의 리깅 20과 동작 7개 70(각 10)을 더하면 추정 합계는 약 370이다(계획은 동작 3개, 합계 약 330). 실제 청구는 Studio의 Usage History로 확인해 [기록 표](#생성-기록)에 적는다. 2026-12-16 현재 Usage History 값은 확인하지 않았다.

### 박경작 리깅과 동작

1. `tripo_rig_model` 1회. 이족 보행, 플랫폼 프리셋과 호환되는 Tripo 기본 골격, 키 `s02-park-rig-v01`.
2. 동작은 `tripo_list_motion_presets`가 돌려준 `biped` 프리셋에서 고른다. `tripo_retarget_model`(`motion_source=preset`)을 동작마다 1회 요청한다. 계획은 서 있기·걷기·작업 3개였고, 실제로는 아래 7개를 만들었다(2026-12-16, 모두 성공).

| 런타임 클립 | 프리셋 | 키 | 길이(s) | 반복 | 쓰임·주의 |
|---|---|---|---:|---|---|
| `anim.park.idle` | `preset:biped:idle` | `s02-park-anim-idle-v01` | 15.333 | 반복(이음 0.4°) | 선택 대기. 0~4.5 s 구간(`calm`)은 발 이동 ≤ 1.3 cm. 5~8.5 s에 옆걸음(발 17 cm 이동)이 있어 정지 장면은 `calm` 구간을 쓴다 |
| `anim.park.walk` | `preset:biped:walk` | `s02-park-anim-walk-v01` | 2.333 | 반복(0.9°) | 제자리 걸음(원본 수평 이동 1.377 단위/주기를 선형 제거). 발 접촉 속도 0.90~0.99 m/s → 코드 이동 0.99 m/s × `timeScale` |
| `anim.park.work` | `preset:biped:dig` | `s02-park-anim-dig-v01` | 16.4 | 반복(2.9°) | 무릎 꿇고 손으로 흙 파기(쇠스랑질이 아니다). 무릎·손이 바닥 아래 최대 2.9 cm |
| `anim.park.lift` | `preset:biped:lift_heavy` | `s02-park-anim-lift_heavy-v01` | 19.5 | 1회 | 쪼그려 앉기 → 들어 올림 → 들고 걷기(제자리, 0.41 m/s) → 내려놓기. 원본이 옆으로 걸어 루트 −86° 회전 보정 |
| `anim.park.call` | `preset:biped:make_a_call_01` | `s02-park-anim-make_a_call_01-v01` | 17.6 | 반복(1.1°) | 앉아서 전화. 앉는 면 0.40 m, 루트 y −0.02 보정 |
| `anim.park.sit` | `preset:biped:sit` | `s02-park-anim-sit-v01` | 7.167 | 반복 | 앉기(0~2 s 곧게, 2.6~6.2 s 턱 괴기). 앉는 면 0.36 m |
| `anim.park.bow` | `preset:biped:bow` | `s02-park-anim-bow-v01` | 6.0 | 1회 | 인사(숙임 1.8~2.6 s, 멈춤 ~3.2 s, 일어남 ~4.2 s) |

3. 반출은 리깅 모델에 성공한 동작 7개를 `animations`로 넣어 한 번만 했다(`s02-park-export-v01`).
4. 클립 이름을 위 표로 바꿨다. 걷기와 `lift`는 루트 수평 이동을 지운 제자리 클립이고 이동은 코드가 맡는다.
5. 리깅 GLB는 Blender로 다시 반출하지 않았다. 저장소 밖 `asset-pipeline\park.mjs`(gltf-transform 4.5.1)가 키 1.68 m(모자 포함)가 되는 축척을 위치·역결합 행렬·뼈 이동·이동 키에 구워 넣는다(루트 축척 1, 뼈 국소 오프셋이 미터 단위). Tripo 골격이 +X를 보던 것을 루트 −90° Y 회전으로 +Z에 맞췄다. WebP 2048(품질 86), meshopt medium, `extras.id`를 넣는다. Tripo의 `asset.extras.AIGC` 생성형 AI 표시는 남기되 작업 ID(`ProduceID`·`PropagateID`)는 빈 값으로 둔다(아래 출처 절).
6. 한 프레임 자세와 고개 끄덕임은 별도 `ch.park.poses.glb`를 만들지 않고 클립 + 시각으로 `src/render/assets/park-rig.ts`의 `PARK_POSES`·`PARK_NOD`에 적었다. `crouch` = `lift` 0 s, `sit` = `sit` 1.0 s(앉는 면 0.36), `carry` = `lift` 9.5 s(상자 중심 (0.048, 0.736, 0.167), 손 사이 0.48 m), `lie` = `idle` 0 s + 루트 X −90°·y +0.163 + 머리 30° 숙임, 끄덕임 = `Head` 뼈 국소 축 15°·0.5 s.
7. 연결점 `socket.hand.r`·`hand.l`·`head`·`back`은 three r187로 결합 자세를 계산해 잰 뼈 이름·국소 오프셋·회전을 `park-rig.ts`의 `PARK_SOCKETS`(사원수)와 `PARK_RIG.sockets`(Euler XYZ, `src/render/park.ts`가 읽는 모양)에 둔다. 손 = 손바닥 중심(`R_Hand`·`L_Hand`), 머리 = 입 앞(`Head`, 손전등), 등 = 등 위쪽 표면(`Spine02`, 분무기). 부속 `acc.park.hand-wrap`·`gloves`는 `kit-farm-life`에 두고 손 뼈에 붙인다.
8. 클립별 바닥 접촉(스킨 최저점)은 `PARK_CLIP_FLOOR`에 있다. 서기·걷기는 관통 ≤ 4 mm, `work` −2.9 cm, `lift` −2.5 cm, `sit` −1.7 cm, `call`은 1.7~2.2 cm 뜬다.

### Blender 가공 목표

삼각형이 목표를 넘으면 Decimate(Collapse, UV 경계 보존)로 목표의 95%까지 줄인다. 리깅 모델은 줄이지 않는다. 축척은 균일하게만 바꾼다. 재질은 Metallic 0, Roughness 0.9, sRGB, 불투명이다. 법선은 뒤집힌 면만 고친다.

| ID | 크기 목표(m) | 런타임 삼각형 | 텍스처 | 부품·연결점 | GLB 목표 |
|---|---|---:|---|---|---:|
| `ch.park` | 키 1.68(모자 포함) | ≤ 20,000 | 2048 | 클립 7, 자세는 클립 + 시각(`park-rig.ts`), 연결점 4 | ≤ 1.5 MB |
| `ch.postman` | 헬멧 꼭대기 1.50, 차체 길이 약 1.3 | ≤ 16,000 | 1024 | `socket.rack`(짐칸 윗면 빈 노드) | ≤ 0.6 MB |
| `ch.youth` | 1.60 | ≤ 16,000 | 1024 | `socket.youth.notebook`(왼손 수첩 자리) | ≤ 0.5 MB |
| `prop.onion-sack` | 0.55 | ≤ 6,000 | 1024 | `prop.onion-sack.lod1`(≤ 1,000, 같은 텍스처) | ≤ 0.3 MB |
| `bld.shed` | 높이 2.6, 앞면 폭 3.0, 깊이 2.0~2.2 | ≤ 10,000 | 1024 | `bld.shed.door`(왼쪽 문짝, 경첩 축 원점), `bld.shed.sheet-anchor`(구운 빈 종이 중심) | ≤ 0.5 MB |
| `prop.compost` | 더미 폭 1.3, 쇠스랑 포함 높이 1.25 | ≤ 8,000 | 1024 | 깨끗이 떨어지면 `prop.compost.fork` | ≤ 0.35 MB |
| `prop.fertilizer` | 높이 0.8, 바닥 ≤ 1.2 × 0.9 | ≤ 8,000 | 1024 | 층 노드 `.tier1`(맨 위)·`.tier2`·`.tier3`·`.pallet` | ≤ 0.35 MB |

- `prop.fertilizer` 층 노드는 1번 A에서 더미가 네 번에 줄어드는 연출에 쓴다. `prop.compost`는 런타임 축척 0.6~1.0으로 재료 더미·흔적을 겸한다. 쇠스랑이 깨끗이 떨어지지 않으면 꽂힌 채 둔다.
- `prop.onion-sack.lod1`은 시장 더미 40개와 트럭 짐의 `InstancedMesh`용이다.
- 창고에 구운 빈 종이는 `sign.price-sheet` 캔버스 평면(`kit-farm`)이 2 cm 앞에서 덮는다. 두 중심의 차이를 기록한다.
- 청년의 수첩 장면은 `prop.youth-notebook`을 `socket.youth.notebook`에 겹친다. 5번 손 클로즈업에서 뭉개지면 텍스처를 2048로 올린다.

**실제 가공(r1, 2026-12-16)** · 원본 `source\<item>-tripo-v01.glb` → `gltf-io.mjs plain` → `tools/blender/process_tripo.py --spec tools/blender/tripo_parts.json`(회전·키·부품·연결점, 품목별 값은 JSON) → 저장소 밖 `asset-pipeline\ship-tripo.mjs`(dedup, 빈 노드·`extras`를 지키는 prune, WebP 품질 86, meshopt medium, 원본 `asset.extras` 복사) → glTF 검증기·three r187 확인 → `public/assets/models/<id>.glb`. 실행은 `asset-pipeline\run-tripo-r1.sh <item> <id>`다. `gltf-io.mjs ship`의 기본 prune은 자식 없는 빈 노드(연결점·경첩)를 지우므로 부품 노드가 있는 품목에 쓰지 않는다.

| 노드 규약 | 내용 |
|---|---|
| 뿌리 | 빈 노드 `<id>`(`extras.id`), 축척 1. 회전은 박경작만 −90° Y. 몸체 메시는 `<id>.body` |
| 도는·숨기는 부품 | 빈 노드 `<id>.<부품>`(경첩·층 바닥 중앙 원점) 아래 메시 `<id>.<부품>.mesh`. 양자화 보정 행렬은 메시 노드에만 걸린다 |
| 연결점 | 빈 노드 `socket.rack`·`socket.youth.notebook`·`bld.shed.sheet-anchor` |
| LOD | `prop.onion-sack.lod0`(`extras.lod=0`, `default=true`)과 `prop.onion-sack.lod1`(`extras.lod=1`). 둘 다 보이는 채로 반출되므로 런타임이 `lod ≥ 1`을 숨겨야 한다 |
| 창고 문 | 왼쪽 문짝 사각형(x −0.932~−0.328, y 0.135~1.62)의 앞면만 사각형 경계로 잘라 `bld.shed.door.mesh`로 떼고, 뒤에 어두운 판(z 1.023)을 몸체에 더했다. 경첩 (−0.932, 0.135, 1.173), 바깥으로 열기는 Y 음의 각 |
| 비료 층 | 높이 0.106·0.36·0.565에서 잘라 단면을 막고, 단면은 바로 안쪽 표면(포대 윗면·팔레트 판)의 중앙값 색 한 점으로 칠했다 |

### 합격 기준

| 구분 | 기준 |
|---|---|
| 치수 | 높이 오차 ±2%, 바닥 오차 1 cm 이하, 원점은 바닥 중앙 또는 경첩, 정면 +Z. 박경작 옆에 창고·포대·자루·우체부를 세운 축척 비교 렌더 한 장 |
| 예산 | 위 표의 삼각형·텍스처·GLB 목표 이하, 재질 3개 이하. [평가 지침](../verification/02-evaluation-rubric.md) AR5 상한(인물 30,000·4 MB, 소품 15,000·1 MB)의 70% 이하 |
| 파일 | glTF 검증기 오류 0, Three.js r187 `GLTFLoader` + `MeshoptDecoder` 파싱 성공, `extras.id` 존재 |
| 화면 | `cam.farm.field`·`cam.farm.close`·`cam.stage.round`에서 깜박이는 면·뒤집힌 법선·텍스처 이음매·글자 0. 흑백 스크린샷에서 실루엣이 구분된다. |
| 박경작 | 원작 전신 그림과 나란히 놓고 밀짚모자·크림색 체크 셔츠·초록 작업 바지·장화·예순 후반 얼굴을 확인한다. 8방향 회전 시트, 세 클립 전환 튐·발 미끄러짐·땅 관통 0 |
| 판정 | 불합격이면 Blender 수정으로 해결되는지 재생성이 필요한지 나눠 적는다. |

### 합격 결과(r1, 2026-12-16)

측정: three r187 `GLTFLoader` + `MeshoptDecoder`(Chrome 헤드리스, ANGLE D3D11 GTX 960)로 읽은 크기·삼각형, glTF 검증기 2.0.0-dev.3.10(배포 파일과 meshopt를 푼 사본 둘 다). 크기는 x(폭) × y(높이) × z(깊이) m, 박경작은 결합 자세(팔 벌림). 렌더와 측정 자료는 `C:\Users\hsoh\LifeRoad17-Art\02\_verify\r1\assets-integrate\`에 있다.

| ID | 삼각형(목표) | 재질 | 텍스처 | GLB(목표) | 크기 | 높이 오차 | 바닥 | 정면 | 검증기 오류·경고 | 판정 |
|---|---:|---:|---|---:|---|---:|---:|---|---|---|
| `ch.park` | 19,360(20,000) | 1 | WebP 2048 | 954,072 B(1.5 MB) | 1.130 × 1.680 × 0.539 | 0% | 0 | +Z(눈·발끝 +Z) | 0·1(`NODE_SKINNED_MESH_NON_ROOT`, Tripo 원본에도 있음) | 합격. 클립 7·스킨 유지 |
| `ch.postman` | 15,898(16,000) | 1 | WebP 1024 | 338,568 B(0.6 MB) | 0.640 × 1.500 × 1.477 | 0% | 0 | +Z | 0·0 | 높이 합격. 차체 길이 1.48(목표 약 1.3, +13%) |
| `ch.youth` | 15,954(16,000) | 1 | WebP 1024 | 264,764 B(0.5 MB) | 0.473 × 1.600 × 0.459 | 0% | 0 | +Z(원본 +X, −90° 회전) | 0·0 | 합격 |
| `prop.onion-sack` | 5,932 + `lod1` 953(6,000·1,000) | 1 | WebP 1024(공유) | 189,768 B(0.3 MB) | 0.336 × 0.550 × 0.360 | 0% | 0 | +Z | 0·0 | 합격 |
| `bld.shed` | 9,786(10,000) | 1 | WebP 1024 | 390,220 B(0.5 MB) | 2.915 × 2.600 × 3.000 | 0% | 0 | +Z(원본 +X, −90° 회전) | 0·0 | 높이·예산 합격. 앞면 폭(지붕·곁채 포함) 2.92, 벽체 약 2.3 × 2.2. 깊이 3.0은 지붕 처마·바닥판 포함 → 배치 조정 |
| `prop.compost` | 7,874(8,000) | 1 | WebP 1024 | 221,600 B(0.35 MB) | 1.327 × 1.250 × 1.300 | +0.01% | 0 | +Z(−90° 회전, 쇠스랑 날이 정면) | 0·0 | 합격. 쇠스랑 날이 더미에 묻혀 `prop.compost.fork`는 분리하지 않음 |
| `prop.fertilizer` | 7,688(8,000) | 1 | WebP 1024 | 232,492 B(0.35 MB) | 0.885 × 0.800 × 0.580 | −0.05% | 0.0003 | +Z(90° 회전, 4-2-1 옆면이 정면) | 0·0 | 합격. 층 삼각형 팔레트 1,664·`tier3` 3,284·`tier2` 1,810·`tier1` 930 |

- AR5 70% 선(인물 21,000·2.8 MB, 소품 10,500·0.7 MB)을 모두 넘지 않는다. Tripo 7개 합계 2,591,988 B(약 2.47 MiB).
- 부품·연결점(모델 공간 m): `socket.rack` (−0.097, 1.002, −0.516) 짐칸 윗면 · `socket.youth.notebook` (0.053, 1.117, 0.139) · `bld.shed.door` 경첩 (−0.932, 0.135, 1.173), 문짝 x −0.932~−0.328, y 0.135~1.62 · `bld.shed.sheet-anchor` (0.61, 1.18, 1.1145), 구운 종이 약 0.52 × 0.6 · 창고 앞벽 z 1.12(문 앞면 1.17).
- 값 종이: `src/render/farm.ts`의 `PRICE_SHEET_POS` (−3.5, 1.45)를 창고 배치 (−4.3, 0, −3.05) 기준으로 옮기면 (0.80, 1.45)이고, 구운 종이 중심 (0.61, 1.18)과 (+0.19, +0.27) m 어긋난다. 앵커의 월드 좌표는 (−3.69, 1.18, −1.9355)다.
- 박경작: 8방향 시트와 원작 전신 그림 비교에서 밀짚모자·크림색 체크 셔츠·초록 작업 바지·장화·회색 귀밑머리의 60대 얼굴이 맞다. 장화는 원작의 남색보다 어두운 회색이다. 제자리 걷기의 발 접촉 속도는 0.90~0.99 m/s여서 코드 이동 0.99 m/s일 때 접촉 중 미끄러짐은 최대 약 0.09 m/s다. 클립 사이 전환 튐은 게임 화면에서 확인하지 않았다.
- 화면: 축척 비교(정면 정사영·3/4), 흑백 실루엣, 창고 문 0°·바깥 12°·안 12°, 비료 층 숨김 4단계, 자루 LOD와 `lod1` 40개 인스턴스, 연결점 표시, 자세 5개, 누운 자세 머리 0°·30°를 three r187로 렌더해 눈으로 확인했다. 게임 개발 서버에서 `ch.park` 실모델이 쓰이고(`park.real = true`, `anim.park.walk` → `anim.park.idle.calm`) 창고·비료·퇴비 GLB가 200으로 받아진 것을 확인했다. `cam.farm.field`·`cam.farm.close`·`cam.stage.round`별 깜박임·이음매 검사는 하지 않았다.

| 렌더 | 경로(`...\_verify\r1\assets-integrate\`) |
|---|---|
| 축척 비교 | `three\lineup.png`(정사영, 눈금 막대) · `three\lineup-34.png` · `three\gray-silhouette.png` |
| 박경작 | `park-turntable-8.png` · `park-clips.png`(7클립 × 6프레임) · `park-vs-fullbody_02.png` · `three\park-face.png` · `three\park-face-full.png` · `three\poses.png` · `three\lie-close.png` · `three\sockets.png` · `three\sockets-back.png` |
| 정적 품목 | `three\door-closed.png`·`door-out12.png`·`door-in12.png` · `three\tiers.png` · `three\sack-lod.png` · 품목별 Blender 렌더 `C:\Users\hsoh\LifeRoad17-Art\02\<item>\review\<item>-r1.png` · 정사영 치수 `ortho\*_grid.png` |
| 게임 | `game\game-first.png` · `game\game-zoom-0.png`~`3.png` |

`public/assets/models/` 교체 전후(전 파일은 `...\_verify\r1\assets-integrate\public-before\`에 보관):

| 파일 | 전: 크기 · 삼각형 · 높이 | 후: 크기 · 삼각형 · 높이 | 바뀐 점 |
|---|---|---|---|
| `ch.park.glb` | 없음 | 954,072 B · 19,360 · 1.68 | 신규 |
| `ch.postman.glb` | 338,168 B · 15,898 · 1.35 | 338,568 B · 15,898 · 1.50 | 키 1.50, `socket.rack`, `extras.id` |
| `ch.youth.glb` | 264,292 B · 15,954 · 1.60 | 264,764 B · 15,954 · 1.60 | 정면 +X → +Z, `socket.youth.notebook`, `extras.id` |
| `prop.onion-sack.glb` | 171,560 B · 5,932 · 0.55 | 189,768 B · 5,932 + 953 · 0.55 | `lod0`·`lod1`, `extras.id` |
| `bld.shed.glb` | 297,360 B · 10,290 · 2.60 | 390,220 B · 9,786 · 2.60 | 정면 +X → +Z, 문짝·뒤판·종이 앵커, `extras.id` |
| `prop.compost.glb` | 221,268 B · 7,874 · 1.25 | 221,600 B · 7,874 · 1.25 | −90° 회전, `extras.id` |
| `prop.fertilizer.glb` | 187,864 B · 7,514 · 1.05 | 232,492 B · 7,688 · 0.80 | 키 0.80, 층 노드 4, `extras.id` |

### 생성 기록

크레딧은 Usage History 값, 날짜는 작업 완료일이다. 내보내기는 크레딧 대신 다운로드 횟수를 쓴다. 작업 ID는 문서에 적지 않는다. 호출 기록은 로컬 `C:\Users\hsoh\LifeRoad17-Art\02\_logs\tripo\tool-call-summary.json`에 있다. 2026-12-16 현재 Usage History를 확인하지 않아 크레딧은 추정값(모델 30 + 텍스처 10, 리깅 20, 동작 각 10)만 적는다.

| 키 | 작업 기록 | 크레딧 | 날짜 | 상태 |
|---|---|---:|---|---|
| `s02-park-v01` | 로컬 기록 `_logs/tripo/tool-call-summary.json` | Usage History 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-park-rig-v01` | 위와 같음 | 확인 필요(추정 20) | 2026-12-16 | 성공 |
| `s02-park-anim-idle-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-walk-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-dig-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-lift_heavy-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-make_a_call_01-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-sit-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-anim-bow-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-16 | 성공 |
| `s02-park-export-v01` | 위와 같음 | 다운로드 1회 | 2026-12-16 | 성공 |
| `s02-postman-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-youth-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-onion-sack-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-shed-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-compost-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |
| `s02-fertilizer-v01` | 위와 같음 | 확인 필요(추정 40) | 2026-12-16 | 성공 |

| `s02-neighbor-v01` | 로컬 기록 `neighbor/source/tripo-v01.json` | 확인 필요(추정 40) | 2026-12-17 | 성공 |
| `s02-neighbor-rig-v01` | 위와 같음 | 확인 필요(추정 20) | 2026-12-17 | 성공 |
| `s02-neighbor-anim-idle-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-17 | 성공 |
| `s02-neighbor-anim-complain_01-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-17 | 성공 |
| `s02-neighbor-anim-wave_goodbye_01-v01` | 위와 같음 | 확인 필요(추정 10) | 2026-12-17 | 성공 |

추정 합계 370(모델 7 × 40 + 리깅 20 + 동작 7 × 10). 정적 품목 6개의 내보내기도 품목마다 다운로드 1회다. 옆집 농부를 더하면 추정 약 460(+90)이다. 작업 응답의 크레딧 값이 비어 있어 실제 청구는 Usage History에서 확인해야 한다(미확인).

### 옆집 농부 `npc.neighbor`(어드벤처 1장)

- 컨셉아트: `neighbor/concept/neighbor-v01.png`(1254², 회색 배경, A자세). 붉은 벽돌색 햇빛 모자와 목 가리개, 꽃무늬 블라우스, 갈색 누빔 조끼, 팔토시, 꽃무늬 몸뻬를 입은 나이 든 농촌 여성. 검수 뒤 HD v3.5로 한 번 생성했다.
- 리깅·동작: 사람형 리깅 뒤 `idle`, `complain_01`, `wave_goodbye_01` 세 동작. 반출 스크립트 `C:\Users\hsoh\Tools\asset-pipeline\neighbor.mjs`가 클립 이름을 `anim.neighbor.idle`·`anim.neighbor.talk`·`anim.neighbor.wave`로 바꾸고 키 1.55 m로 맞춘다.
- 결과: `public/assets/models/npc.neighbor.glb` 615,896 B, 삼각형 15,440, 재질 1, WebP 2048, 뼈 78, 클립 idle 15.333 s·talk 6.3 s·wave 6.6 s, 정면 +Z. glTF 검증 오류 0, 경고 1(`NODE_SKINNED_MESH_NON_ROOT`, `ch.park`와 같음). AIGC `ProduceID`·`PropagateID`는 빈 값, AI 표시는 남겼다.
- 런타임: `src/adventure/actor.ts`의 `NpcActor`. idle은 발을 옮기지 않는 0~4.5 s 구간만 쓴다(6.5~14 s에 옆걸음이 있다). 모델이 없으면 `kit-villagers`의 `npc.neighbor-1`로 대신한다.
- 확인: 개발 서버에서 `neighborReal = true`, 대체 에셋 0개로 세 길을 끝까지 진행했다(2026-12-17, 헤드리스 Chrome).

## 3. Blender 스크립트 키트

Tripo 7개를 뺀 B 품목을 키트 GLB로 묶는다. 스크립트는 `tools/blender/<kit>.py`, 공용 함수는 `tools/blender/kitlib.py`에 둔다. 난수 씨앗은 노드 ID의 해시로 고정해 같은 스크립트·Blender 5.3이면 같은 결과가 나오게 한다.

- 두 무대 이상에서 쓰는 소품은 상주 키트(`kit-farm`, `kit-farm-life`)에 둔다. 소형 무대 키트는 그 무대 전용 물건만 담고 무대를 떠나면 해제한다.
- 상태 변형은 `<ID>.<상태>` 자식 노드로 둔다. 한 묶음에서 하나만 보이며 기본 상태에 `extras.default=true`를 단다. 런타임은 `visible`만 바꾸고 메시를 새로 만들지 않는다.
- 상태가 바뀌지 않고 선택 대상도 아닌 부품은 키트마다 `<kit>.static` 하나로 병합한다.
- 키트 GLB에는 텍스처를 넣지 않는다. 런타임이 재질 이름(`pal.*`)에 공용 질감을 연결해 같은 그림을 키트마다 다시 받거나 올리지 않는다.

### 스타일 규칙

Tripo 모델의 손으로 칠한 피규어 느낌에 맞춘다.

- **형태** · 모서리에 Bevel 1.5~3 cm(2단, 각도 30°). 큰 덩어리 위주로 만들고 얇은 물체는 두껍게 한다(종이 3 mm, 말뚝·끈 4 cm 이상).
- **불규칙** · 꼭짓점을 크기의 0.5~1.5% 흔들고 판자·말뚝을 1~2° 기울인다. 반복 물체는 크기 ±5%.
- **색** · 팔레트에 꼭짓점 색(`COLOR_0`)을 곱한다. 면마다 명도 ±4%·색상 ±2°를 흩고, 오목한 곳은 AO를 구워 10~20% 어둡게 한다.
- **붓결** · 상자 투영 UV(1 m = 0.5 반복)를 만들고 런타임이 `tex.kit-paint`를 곱한다. Tripo 텍스처와 텍셀 밀도 차이를 2배 이내로 맞추는 장치다.
- **재질** · 기본은 `pal.vc`(불투명) 하나, 필요할 때만 `pal.vc-alpha`(비닐·유리)와 `pal.glow`(전등·창)를 더한다. 거칠기 0.9, 금속 0, 광택·법선 지도 없음.
- **글자** · 계약서·장부·칠판·게시판·명함은 빈 면이다. 획과 글씨는 캔버스나 DOM이 쓴다.

### 공용 팔레트

원작 s02 장면의 따뜻한 갈색·황혼 색과 Tripo 컨셉아트의 색을 표본으로 정했다. 강조 외곽선 금빛 #f2c14e는 재질에 쓰지 않는다.

| 이름 | 색 | 쓰임 |
|---|---|---|
| `pal.soil` · `soil-dark` · `soil-rich` · `soil-dry` | #6d4d46 · #493735 · #3e2a22 · #a88964 | 이랑과 받침 윗면 · 고랑과 젖은 흙 · 퇴비 흙 · 가뭄 흙 |
| `pal.wood` · `wood-dark` · `wood-light` | #8e6a5b · #583c2b · #c39a74 | 판자·받침 옆면 · 기둥·자루 · 새 나무·상자 |
| `pal.rust` · `tin` · `metal` | #945f47 · #9aa3a8 · #7d7f80 | 함석 녹 · 저장고 벽 · 도구 쇠(금속 0.3) |
| `pal.straw` · `paper` · `sack` · `onion` | #d8b073 · #f3e3c4 · #e5743f · #b3622f | 짚·바구니 · 종이 바탕 · 양파 망 · 양파 껍질 |
| `pal.leaf` · `leaf-dark` · `leaf-dry` | #6f8f3f · #3f5f2e · #c9b45a | 잎 기본 · 짙은 잎 · 마른 잎끝 |
| `pal.crate` · `concrete` · `chalk` · `navy` | #d9a63e · #9a948a · #2f4a3e · #2f3b55 | 플라스틱 상자 · 바닥 · 칠판 · 양복 |
| `pal.peg` · `neighbor-1` · `neighbor-2` · `neighbor-3` | #d9bf98 · #b8553a · #3f6f8f · #6f7f3a | 나무 인형 몸 · 이웃 셋의 모자·장화(장화 자국 색과 같다) |
| `pal.vinyl` · `glow` | #e6eef0(α 0.35) · #ffd9a8 | 비닐 틀 · 창과 전등 발광 |

### 키트 목록

크기는 폭 × 깊이 × 높이(m)다. 노드당 삼각형은 3,000 이하다.

| 키트 | 로드 | 노드 | 삼각형 | GLB |
|---|---|---|---:|---:|
| `kit-farm` | L1 필수 | `board.farm`(12 × 8 × 0.4), `terrain.rows`(자식 `row.1`~`row.8`, 6.6 × 0.34 × 0.12), `terrain.neighbor-rows`, `terrain.bank`(높이 0.18), `path.edge`, `bld.cold-store`(1.8 × 1.6 × 2.0, `.door`), `bld.neighbor`(2.4 × 1.8 × 2.4, `.window`, `.shutter`), `bld.wondumak`(1.6 × 1.6, 마루 0.9, 지붕 2.7), `prop.shed-bench`, `prop.ledger`(`.page`), `prop.address-book`(`.thin`·`.thick`), `prop.path-post`(걸이 1.0), `prop.seedling-tray`(`.full`·`.empty`), `prop.barley-basket`, `prop.mailbox`, `sign.price-sheet`(0.42 × 0.6 평면), `trace.fertilizer-empty-sacks`(빈 포대 묶음) | 16,000 | ≤ 300 KB |
| `kit-farm-deco` | L1 선택 | `deco.persimmon`(높이 2.8, `.autumn`·`.bare`·`.bud`·`.summer`), `deco.grass-edge` | 7,000 | ≤ 150 KB |
| `kit-onion-plants` | L1 필수 | `onion.plant-proto`(잎 5장, 높이 1로 정규화, ≤ 48), `onion.bulb`(지름 0.08), `weed.clump`, `barley.tuft` | 400 | ≤ 20 KB |
| `kit-villagers` | L1 필수 | `npc.peg`(원기둥 몸·구 머리 1.6, `.arm-l`·`.arm-r` 어깨 원점), `npc.neighbor-1`~`3`, `npc.worker`(`.a`·`.b`), `npc.merchant`, `npc.farmer`(`.a`~`.c`), `npc.agent`. 변형마다 모자·조끼·앞치마 부품 포함 | 8,000 | ≤ 120 KB |
| `kit-farm-life` | L2 | `prop.homi`, `prop.van`(4.2 × 1.7 × 1.9, `.door`), `prop.bill`, `prop.postman-note`, `prop.box-kit`(`.flat`·`.folded`·`.string`), `prop.name-stake`(`.ribbon`), `prop.youth-notebook`(`.closed`·`.open`), `prop.onion-box`(0.5 × 0.35 × 0.3, `.lid`), `prop.truck`(4.5 × 1.8 × 2.0), `prop.tractor`(2.6 × 1.4 × 1.8), `prop.cauldron-pair`(1.4 × 0.7 × 0.8, `.lid-l`·`.lid-r`), `prop.jar`, `prop.boundary-stake`(0.05 × 1.0), `prop.notice-note`, `prop.seed-envelopes`(`.1`~`.6`, `.stalk`), `prop.seed-company-box`, `prop.clinic-card`, `prop.lend-string`, `prop.timesheet`, `prop.parcel-box`, `prop.coop-band`, `trace.meeting-board`(열두 집 명단 종이), `acc.park.hand-wrap`, `acc.park.gloves` | 22,000 | ≤ 400 KB |
| `kit-weather` | L4 | `prop.fleece-roll`(지름 0.25 × 1.2, `.tail`), `prop.fleece-folded`, `prop.thermometer`(`.needle`), `prop.flashlight`(`.lens` 발광), `prop.well-rig`(1.2 × 1.2 × 3.0, `.mast`), `prop.well-pump`, `prop.drip-reel`(`.coil`), `prop.water-roster`, `prop.shears`, `prop.leaf-pile`, `prop.claim-form`(`.corner`), `prop.neighbor-map`(0.6 × 0.45, `.pin`·`.photos`), `prop.sprayer`, `prop.pesticide-bottle`, `prop.collect-sack`(`.folded`·`.full`), `prop.harvest-calendar`(`.page`) | 18,000 | ≤ 300 KB |
| `kit-stage` | L2 | `stage.disc`(지름 5.2, 테두리 0.3), `stage.wall`(5.2 × 2.6 판, `.plain`·`.window`·`.door`·`.open-bay`) | 2,500 | ≤ 50 KB |
| `kit-market` | L2 | `stage.market.set`(차양 기둥·팔레트), `prop.contract`(0.21 × 0.3, `.flap`), `prop.contract-box`(0.6), `prop.dojang`, `prop.price-board`(1.2 × 1.6, 막대는 코드) | 6,000 | ≤ 120 KB |
| `kit-nursery` | L5 | `bld.vinyl-frame`(폭 4.0, 높이 2.2, `pal.vc-alpha`), `prop.nursery-shelf`(1.6 × 0.5 × 1.4), `prop.potting-table`(1.4 × 0.6 × 0.8), `prop.wage-envelope`(`.flap`) | 9,000 | ≤ 160 KB |
| `kit-meeting` | L7 | `prop.meeting-table`(2.4 × 0.9 × 0.75), `prop.stool`, `prop.paper-cup`, `prop.chalkboard`(1.6 × 1.0, `.surface` 캔버스 평면), `prop.sorter`(1.8 × 0.8 × 1.2, `.roller`, `.lamp`), `prop.coin-jar` | 10,000 | ≤ 180 KB |
| `kit-sort` | L7, 놀이 켬 | `prop.sort-table`(1.6 × 0.7 × 0.9, `.chute`), `prop.onion-sack-open`(높이 0.55, `.fill`), `prop.reject-crate`(0.5 × 0.35 × 0.3), `prop.invoice`, `stage.sort.wall`(조합 선별장 벽, 옆 선별대 포함), `item.firm`·`fine-skin`·`heavy`(1.2배)·`soft`(눌린 자국)·`sprouted`(싹 0.04)·`stone`(각진 회색). 항목은 지름 0.08 안팎, 각 ≤ 300 | 5,000 | ≤ 100 KB |
| `kit-counsel` | L9 | `prop.counsel-desk`(1.4 × 0.7 × 0.75, 의자 포함), `prop.stake-model`(0.5 × 0.35, `.stakes`), `prop.bizcard`(0.09 × 0.055), `prop.notice-board`(1.2 × 0.9), 복도 판 | 6,000 | ≤ 120 KB |
| `kit-office` | L9 | `prop.office-desk`(1.4 × 0.7 × 0.75, 의자 포함), `stage.office.window`(빛줄기 기준), 선반, 벽 값 종이 평면(`sign.price-sheet` 캔버스 공유) | 7,000 | ≤ 130 KB |
| `kit-processing` | L10 | `bld.processing-room`(3.0 × 2.0 × 2.6, `.door`, `.window-light`), 이름표 탁자(1.2 × 0.6 × 0.75) | 7,000 | ≤ 130 KB |

- `onion.*` 포기 상태 10개(캔 양파 `onion.bulb` 제외), `barley.cover`, `weed.clump`는 원형 메시를 상태마다 `InstancedMesh` 하나로 그린다. 높이·꺾임·색은 인스턴스 값과 UV v(뿌리 0, 잎끝 1)로 바꾼다. 8줄 × 74포기 = 592개를 원형 48삼각형으로 그리면 약 28,000이다.
- `prop.onion-sack-open`은 Tripo 자루와 같은 `pal.sack` 망 무늬로 만든다. 놀이가 끝나면 Tripo `prop.onion-sack`으로 바뀐다.
- 흔적 ID는 `src/data/story02-traces.ts`를 따르고 [연출 명세 5절](../scenes/02-staging.md#5-흔적-표)의 모습으로 위 노드의 상태나 배치를 바꿔 그린다. 노드 이름이 `trace.*`인 것은 그 흔적 전용 메시다. 장화 자국·바퀴 자국·갈라진 흙은 질감 데칼이다.

### 키트 빌드와 런타임 규약

`node tools/blender/build-kit.mjs <kit> [...]`가 스크립트 실행(Blender 5.3 `--factory-startup -b`) → 원시 GLB → 반출 정리·압축 → 검사 → `public/assets/models/<kit>.glb` 복사를 한 번에 한다. 공용 함수와 사용법은 `tools/blender/kitlib.py` 머리 주석에 있다. 원시 GLB·로그·검사 보고(`<kit>.report.json`)는 `C:\Users\hsoh\LifeRoad17-Art\02\kits\<kit>\work\`, 리뷰 렌더는 `...\review\`에 둔다.

| 항목 | 규약 |
|---|---|
| 노드 구조 | 메시가 있는 ID 노드는 메시를 이름 없는 자식(홀더)에 둔다. 위치 양자화 보정 행렬이 홀더에만 걸려 ID 노드의 위치·회전(경첩 원점, 배치)은 스크립트 값 그대로다. 코드는 `userData.id`로 노드를 찾고 `traverse`로 메시를 얻는다. 재질이 둘인 노드(`stage.wall.window`)는 홀더가 `Group`이고 재질별 `Mesh`가 그 아래에 있다. three `GLTFLoader`는 노드 이름에서 `.`을 지우므로(`bldcold-storedoor`) 이름으로 찾지 않는다. |
| 상태 변형 | `<ID>.<상태>` 자식, `extras.state`=상태 이름, 기본 상태만 `extras.default=true`. 기본이 아닌 변형은 `visible=false`로 시작한다. |
| 부품 | `<ID>.<부품>`(문·덧창·쪽·유리). 문·쪽은 경첩 축이 원점이다. 미끄러지는 부품은 기본 자리(덧창은 열림)에 두고 `extras.openX`·`closedX`(부모 로컬 x, m)와 `closedOffset`을 단다. 덧창을 닫을 때 숨길 발광 유리는 `bld.neighbor.window.glass`처럼 따로 둔다. |
| 정적 병합 | `<kit>.static`(`extras.static=true`) 하나. 변하지 않고 선택 대상도 아닌 부품만 담는다. |
| 배치 | 받침·지형·고정 건물과 주 무대 소품은 연출 명세 좌표에 놓는다(메시 원점은 바닥 중앙). 코드가 `position`을 덮어써 옮긴다. 소형 무대용 판·벽은 원점에 둔다. |
| 재질 | `pal.vc`(불투명)·`pal.vc-alpha`(BLEND, α 0.35, 양면)·`pal.glow`(발광 #ffd9a8). 기본색 흰색, 금속 0, 거칠기 0.9, 텍스처 없음. 색은 `COLOR_0`(선형, 팔레트 × 도형별 명도 ±4%·색상 ±2° × 위치 노이즈 ±2% × 오목 AO 최대 20%) |
| UV | 상자 투영(노드 로컬, 1 m = 0.5 반복)을 배포 파일에서 `uv' = 0.5 + uv/16`으로 옮겨 12비트로 양자화한다. 런타임은 `tex.kit-paint`에 `repeat` 16(장면 `extras.uvRepeat`)을 주면 1 m = 0.5 반복이 된다. 캔버스 판처럼 `extras.uv='unit'`인 노드는 앞면 0..1(glTF 규약, v 0이 위)이다. |
| 압축 | `EXT_meshopt_compression` + `KHR_mesh_quantization`(위치 14비트, UV 12비트, 색 8비트, 법선 8비트 팔면체 필터). 인스턴스 원형 키트(`kit-onion-plants`, `kit-sort`)는 위치·법선을 float로 둬 `InstancedMesh`에 바로 쓴다. `gltf-io.mjs ship`은 텍스처 없는 재질의 UV를 지우므로 키트에 쓰지 않는다. |
| 검사 | glTF 검증기 오류 0, 노드당 삼각형 ≤ 3,000, 키트 삼각형·용량 예산, 이름 있는 모든 노드의 `extras.id`, three r187 `GLTFLoader` + `MeshoptDecoder` 파싱(색·UV 확인). 하나라도 어기면 복사하지 않는다. |
| 재현 | 같은 스크립트·Blender 5.3.1이면 원시·배포 GLB가 바이트 단위로 같다(2026-12-16, 네 키트를 두 번 빌드해 MD5 일치). Blender의 `mathutils.noise.noise_vector`와 bmesh 생성 연산의 면 순서는 실행마다 달라지므로 `kitlib`은 `noise.noise`만 쓰고 면을 정렬한다. |

### 키트 제작 결과

검증 열은 `build-kit.mjs` 검사 결과다. 화면 열은 리뷰 렌더를 눈으로 확인한 결과이고 게임 카메라 확인은 따로 적는다. 용량은 압축 후 바이트 ÷ 1000이다.

| 키트 | 날짜 | 노드 | 삼각형(예산) | GLB KB(예산) | 검증기 | three r187 파싱 | 리뷰 렌더(`C:\Users\hsoh\LifeRoad17-Art\02\kits\<kit>\review\`) | 화면 |
|---|---|---:|---:|---:|---|---|---|---|
| `kit-farm` | 2026-12-16 | 36 | 13,754(16,000) | 180.3(300) | 오류 0·경고 0 | 통과(메시 34, 색·UV 34) | `kit-farm-34`·`front`·`right`·`shed`·`props`·`buildings`·`compare-field`·`compare-close`·`context`·`context-close` | 리뷰 렌더 확인(청년 1.6 m·`bld.shed` 비교, 양파 592포기 배치 맥락). 게임 카메라 미확인. 아래 미결 참고 |
| `kit-farm-deco` | 2026-12-16 | 6 | 6,138(7,000) | 73.0(150) | 오류 0·경고 0 | 통과(메시 5) | `kit-farm-deco-34`·`tree`·`seasons`·`context`·`context-close` | 리뷰 렌더 확인(감나무 4계절, 둑·가장자리 풀). 게임 카메라 미확인 |
| `kit-onion-plants` | 2026-12-16 | 4 | 320(400) | 14.9(20) | 오류 0·경고 0 | 통과(위치·법선 float, `onion.plant-proto` 45삼각형, UV v 뿌리 0 → 잎끝 1) | `kit-onion-plants-34`·`front` | 리뷰 렌더 확인. 인스턴스 배치 모습은 `kit-farm-context`로만 확인. 게임 카메라 미확인 |
| `kit-stage` | 2026-12-16 | 6 | 2,490(2,500) | 36.9(50) | 오류 0·경고 0 | 통과(메시 6) | `kit-stage-34`·`front`·`walls` | 리뷰 렌더 확인(벽 4종). 게임 카메라 미확인 |
| `kit-market` | 2026-12-16 | 8 | 4,710(6,000) | 77.1(120) | 오류 0·경고 0 | 통과(메시 9, 색·UV 9) | `kit-market-34`·`front`·`props`·`stage-round`·`stage-wide`·`stage-close` | 리뷰 렌더 확인(`stage.disc` 위, 뒤 (0, −1.3)에 `prop.onion-sack` 40개, `npc.merchant`, 박경작 자리에 청년 비교 모델). 게임 카메라 미확인 |
| `kit-nursery` | 2026-12-16 | 8 | 7,850(9,000) | 101.7(160) | 오류 0·경고 0 | 통과(메시 8, 색·UV 8) | `kit-nursery-34`·`front`·`props`·`stage-round`·`stage-wide`·`stage-close` | 리뷰 렌더 확인(비닐 틀·육묘 선반 둘·작업대, 청년·박경작·`prop.compost` 비교). 게임 카메라 미확인 |
| `kit-meeting` | 2026-12-16 | 13 | 9,462(10,000) | 122.1(180) | 오류 0·경고 0 | 통과(메시 15, 색·UV 15) | `kit-meeting-34`·`front`·`props`·`sorter`·`stage-round`·`stage-wide`·`stage-left` | 리뷰 렌더 확인(의자 뒤 농가 인형 6·박경작·청년, 선별기 등 `.off` 기본 상태). 칠판·선별기 x는 아래 미결 참고. 게임 카메라 미확인 |
| `kit-sort` | 2026-12-16 | 13 | 3,896(5,000) | 99.0(100) | 오류 0·경고 0 | 통과(위치·법선 float, 메시 14, 색·UV 14) | `kit-sort-34`·`front`·`props`·`items`·`sort-cam`·`sort-cam-portrait`·`stage-round`·`stage-wide` | 리뷰 렌더 확인(`cam.stage.sort` 가로·세로 구도, 박경작 (0, 0, −0.5)·옆 선별대 농가 인형 둘, 항목 6종 줄 세움). 용량이 예산에 붙어 있다. 게임 카메라·놀이 동작 미확인 |
| `kit-counsel` | 2026-12-16 | 8 | 3,940(6,000) | 69.5(120) | 오류 0·경고 0 | 통과(메시 10, 색·UV 10) | `kit-counsel-34`·`front`·`props`·`stage-round`·`stage-wide`·`stage-close` | 리뷰 렌더 확인(책상 뒤 `npc.agent`, 박경작, 복도 게시판 앞 청년 (1.6, 0, 0.4)). 명함 광택은 런타임 몫이라 렌더에 없다. 게임 카메라 미확인 |
| `kit-office` | 2026-12-16 | 6 | 4,356(7,000) | 68.2(130) | 오류 0·경고 0 | 통과(메시 8, 색·UV 8) | `kit-office-34`·`front`·`props`·`stage-round`·`stage-wide`·`stage-close` | 리뷰 렌더 확인(박경작 책상 자리, 문간 농가 인형, `kit-farm-life` 씨앗 봉투·씨앗 회사 상자·진료 예약표를 연출 좌표에 놓은 맥락). 빛줄기는 `extras.shaft`만 있다. 게임 카메라 미확인 |
| `kit-processing` | 2026-12-16 | 15 | 3,404(7,000) | 60.0(130) | 오류 0·경고 0 | 통과(메시 14, 색·UV 14) | `kit-processing-34`·`front`·`props`·`stage-round`·`stage-wide`·`stage-close` | 리뷰 렌더 확인(기본 = 문 닫힘·창 꺼짐, 맥락 = 문 열림·창 켬, 문간 박경작·청년·우체부·이웃 둘). 게임 카메라 미확인 |
| `kit-villagers` | 2026-12-16 | 29 | 7,304(8,000) | 116.8(120) | 오류 0·경고 0 | 통과(메시 29, 색·UV 29) | `kit-villagers-34`·`front`·`back`·`top`·`arms`·`variants`·`compare` | 리뷰 렌더 확인(나무 인형 8종, 어깨 피벗 팔, `npc.worker` `.a`·`.b`·`npc.farmer` `.a`~`.c` 변형, 청년·`bld.shed` 비교). 저장소 밖 three r187 시험 장면에서 키를 쟀다(박경작 1.679 m, 인형 1.601~1.645 m). 게임 화면 미확인 |
| `kit-farm-life` | 2026-12-16 | 50 | 13,792(22,000) | 203.1(400) | 오류 0·경고 0 | 통과(메시 46, 색·UV 46) | `kit-farm-life-overview`·`states`·`vehicles`·`props`·`small`·`paper`·`parts`·`context`·`context-close` | 리뷰 렌더 확인(승합차 문 열림·뚜껑 열림·숨긴 부분 표시는 `parts`, `kit-farm`·박경작·양파 자루·인형을 연출 좌표에 놓은 맥락). three r187 시험 장면에서 `cam.farm.intro`·`field`·`close` 구도와 박경작 손 부속(`socket.hand.r`·`.l`, 대기·걷기·들기·작업 동작)을 확인했다. 게임 화면 미확인. 아래 미결 참고 |
| `kit-weather` | 2026-12-16 | 34 | 8,634(18,000) | 166.1(300) | 오류 0·경고 0 | 통과(메시 32, 색·UV 32) | `kit-weather-overview`·`states`·`big`·`ground`·`small`·`parts`·`context`·`context-bank` | 리뷰 렌더 확인(관정 장비 돛대 들림·온도계 바늘·달력 넘김 등 `parts`, 이랑 둑 맥락). three r187 시험 장면에서 `cam.farm.night` 구도, `socket.back` 분무기·`socket.head` 손전등과 빛 방향(작업 동작)을 확인했다. 게임 화면 미확인 |

키트 제작 미결(2026-12-16 기준):

- `bld.shed`(Tripo)는 문과 종이 박공이 +x를 보고 바닥이 3.0 × 2.9 m다. 연출 좌표 (−4.3, −3.0)에 두면 앞면이 z ≈ −1.54까지 나와 `sign.price-sheet`(z −1.98)가 창고 안에 묻히고(`kit-farm-compare-close`에서 보이지 않음) `prop.shed-bench`(z −1.6)는 창고 기초에 붙는다. 비교 렌더는 창고를 회전 없이 그 좌표에 놓고 그렸다. 현재 런타임(`src/render/farm.ts`)은 값 종이를 창고 앞벽 광선 검사로 붙이고 키트 `sign.price-sheet` 좌표는 쓰지 않는다. 창고 회전·배치나 의자 좌표는 정해야 한다. `bld.shed`에는 `extras.id`·`.door`·`.sheet-anchor` 노드가 없고 양자화 변환이 루트 노드에 걸려 있다.
- 옮겨 쓰는 소품(`prop.*`, `sign.price-sheet`, `trace.*`)도 연출 명세 1절 좌표에 두었다. 명세 1절 "원점에 두어 코드가 배치한다"와 다르다. 현재 런타임 `assets.kitNode`는 최상위 노드에 좌표가 있으면 `baked`로 보고 그 자리를 그대로 쓰며, 모판 상자처럼 여러 벌 쓰는 소품은 `farm.ts`가 `position`을 덮어쓴다.
- 이랑(`row.*`)은 흙덩이 노이즈를 넣었지만 맨 이랑만 보이는 장면에서는 매끈해 보일 수 있다. 게임 카메라에서 확인한다.
- 소형 무대 키트 7종(`kit-market`~`kit-processing`)도 소품을 연출 명세 1절 좌표에 구웠다(노드 위치 = 배치). 공용 부품과 리뷰 맥락 렌더는 `tools/blender/stagekit.py`에 있다. 실내 무대(meeting·sort·counsel·office)는 원판 안에 맞춘 자기 벽 판을 정적 노드에 갖고 `kit-stage`의 `stage.wall`은 쓰지 않는다.
- 좌표 조정: `prop.chalkboard`는 뒷벽이 원판 안에 들도록 x 0.95(명세 1.2), `prop.sorter`는 왼벽 트인 칸에 걸치도록 x −1.7(명세 −1.6)에 두었다. `kit-sort`의 선별대 다리는 x ±0.58로 들여 양옆 자루 (−0.9, 0.5)·상자 (0.9, 0.5)와 겹치지 않게 했다.
- 명세 목록에 없던 노드: `kit-sort`의 `stage.sort.wall`·`item.*` 6종, `kit-counsel`의 `prop.notice-board.pins`·`.surface`, `kit-office`의 `prop.office-shelf`·`prop.office-coat`·`stage.office.price-sheet`(주 무대 `sign.price-sheet`와 같은 캔버스를 쓰되 ID를 달리했다), `kit-processing`의 `prop.label-table`(`.jars`, 숨긴 `.tag-1`~`.tag-6`)·`prop.first-parcel`.
- 런타임이 맡을 일: `prop.bizcard` 광택 재질(`extras.gloss`), `tex.cork`·`tex.chalkboard`를 각 `.surface` 판에 입히기, `stage.office.window`의 `extras.shaft`로 빛줄기 만들기, 상태 노드(`prop.sorter.lamp.on`, `bld.processing-room.window-light.on`) 전환, `extras`의 자리·경로(`seats`·`cups`·`workers`·`bench`·`doorway`·`watch`·`carryPath`·`postmanExit`·`jars`) 사용.
- `kit-villagers`·`kit-farm-life`·`kit-weather`는 모든 최상위 노드를 원점에 두었다(명세 1절 "원점에 두어 코드가 배치한다"). 기본이 아닌 상태 노드(`extras.state`)와 처음에 숨길 부분(`extras.hidden: true`, 예: `prop.van.lights`·`prop.jar.label`·`prop.seed-envelopes.2`~`.6`·`prop.flashlight.lens`·`prop.neighbor-map.photos`·`prop.fleece-roll.tail`)은 GLB에 보이는 채로 들어 있다. 현재 런타임은 둘 다 숨기지 않고 `farm.ts`의 `VARIANT_GROUPS`에 `npc.worker`(`a`·`b`)·`npc.farmer`(`a`·`b`·`c`)가 없다.
- 박경작 손 부속(`acc.park.hand-wrap`, `acc.park.gloves.r`·`.l`)은 `extras.socket`에 단위 변환으로 붙이는 볼록 껍질이다. 작업 0.6·들기 0.6 시점에는 손끝이 장갑 밖으로 조금 나온다(뼈에 고정한 강체 부속의 한계). 분무기는 `socket.back`에 위치 `−extras.backAnchor`, 손전등은 `socket.head`에 단위 변환으로 붙이고 빛은 `beamOrigin`·`beamDir`·`beamAngle`·`beamRange`를 쓴다.
- 경첩 값(`openDeg`·`liftDeg`·`flipDeg`·`stepDeg`)은 각 노드의 로컬 축 회전이다. `prop.claim-form.corner`는 노드가 y 45° 돌아 있으므로 로컬 `rotation.x`로 돌린다. 열림 각은 음수가 여는 쪽이다(게임 `rotation.x` 양수는 +z가 −y로 내려간다).
- 연출 명세 좌표에 놓으면 `prop.van`(−4.4, 3.6, y 90°)의 앞뒤가 x −6.5까지 나와 `kit-farm` 판 왼쪽 가장자리를 넘는다(`cam.farm.intro`·`field` 시험 장면). `prop.well-rig`(−4.9, 1.9)는 `cam.farm.night` 왼쪽 끝에 걸린다. 배치 좌표는 연출 담당이 정한다.

## 4. ChatGPT 그림

Codex `image_generation`으로 만든다. 원본은 `C:\Users\hsoh\LifeRoad17-Art\02\<묶음>\concept\<이름>-v01.png`에 두고 지시문 파일을 `_logs\`에 남긴다. 런타임 파일은 WebP(sRGB)로 바꿔 둔다.

### 하늘 배경

판 뒤에 서는 2:1 띠다. 생성기의 가로 최대 크기(1536 × 1024, 3:2)로 만들고 위아래를 잘라 1536 × 768로 만든다. 지평선은 자른 그림의 위에서 55~60%다. 해·달이 화면에서 놓인 쪽은 환경 설정값의 주광 방향과 맞추고, 반대면 좌우를 뒤집어 저장한다. 런타임 `public/assets/images/sky/<id>.webp`, 품질 80, 장당 250 KB 이하다. v01 7장(`backdrops\concept\bg-*-v01.png`)은 이 공통문 이전 판으로 만들었다. 거기에는 `sky.dry`의 저수지와 `sky.hut-night`가 없다.

공통문:

```text
You are painting sky-and-landscape BACKDROPS for a Korean educational 3D diorama game about an onion farmer. Attached references are the original game's painted scenes (s02_field_dusk, s02_field_morning, s02_field_wet, s02_sorting). Match their painterly anime-inspired background style, palette and Korean countryside geography (layered forested mountains, a distant small village with low houses, faint greenhouses, power poles).
The backdrop is placed BEHIND a 3D diorama board and will be cropped to a 2:1 band: the bottom 45% must be only distant land (far fields and village fading into haze, very low detail, no foreground objects, no trees or fences close to the viewer, no people, no animals, no vehicles, no text). The upper 55% is sky. Horizon line at about 55% from the top. Keep important content inside the central 2:1 band. Wide landscape 3:2 format (largest landscape size available). No text, no watermark.
Use your built-in image generation tool once per backdrop (do not write code to draw images) and save it as ./concept/<name>-v01.png.
```

| ID · 원본 이름 | 환경 설정값 | 추가 지시 |
|---|---|---|
| `sky.dusk` · bg-dusk | `env.dusk`, 시장·육묘장·가공실 | `autumn dusk: low sun near the mountain ridge, golden-orange to violet sky with soft clouds, warm rim light on mountains.` |
| `sky.cold-morning` · bg-cold | `env.cold` | `early spring morning: pale cold blue sky, thin mist in the valleys, weak low sun, frost-cool palette.` |
| `sky.frost-night` · bg-frost-night | `env.frost-night` | `clear freezing April night: deep navy sky with many soft stars, a thin moon, faint bluish mountain silhouettes, a couple of tiny warm house windows far away.` |
| `sky.dry` · bg-dry | `env.dry` | `drought late afternoon: hazy dusty yellow-ochre sky, no clouds, faded mountains, dry bleached far fields, heat haze, and a small distant village reservoir whose water has shrunk, exposing a pale cracked bed.` |
| `sky.hail-cloud` · bg-hail | `env.rain` | `sudden storm: towering dark grey-blue clouds rolling over the mountains, a streak of hail/rain curtain in the distance, cold desaturated light with one pale break.` |
| `sky.humid` · bg-humid | `env.warm` | `humid overcast early summer after rain: heavy warm grey-green cloud layer, muggy haze, wet dark green far fields.` |
| `sky.noon` · bg-bright | `env.bright` | `clear bright early-summer midday: high blue sky with a few white cumulus clouds, vivid green mountains, crisp light.` |
| `sky.hut-night` · bg-hut-night | `env.hut-night` | `quiet early-summer night: deep blue-violet sky, a faint Milky Way haze, only tiny dim stars and no bright star anywhere in the upper 60% of the image (the game draws seven interactive stars there), no moon, soft dark mountain silhouettes, two or three tiny warm house windows far away, no fireflies.` |

### 표정 그림

본문 옆 DOM에 쓰는 박경작 가슴 위 그림 다섯 장이다. 3D 컨셉(`park\concept\park-v01.png`)을 첨부해 모자·셔츠·얼굴을 맞추고, 원작 `expr_02_*`는 감정 참고로만 쓴다. 원본 `portraits\concept\portrait-<표정>-v01.png`(1254², 알파)를 512 × 512 WebP(알파, 품질 85, 장당 60 KB 이하)로 줄여 `public/assets/images/portraits/<id>.webp`에 둔다.

| ID | 표정 | 원작 EVMOOD 사건 |
|---|---|---|
| `face.park.neutral` | 평상 | 01 `plant`, 09 `solar` |
| `face.park.worried` | 걱정 | 02 `price`, 03 `hands`, 04 `frost`, 04 `drought`, 06 `blight` |
| `face.park.sad` | 낙담 | 06 `hail` |
| `face.park.determined` | 결심 | 07 `sorting`, 10 `seed` |
| `face.park.hopeful` | 희망 | 05 `young`, 08 `harvest` |

위 표는 사건별 기본값이다. 화면에 쓰는 표정은 원작 `stageMood()`의 덮어쓰기(낮은 자원·직전 결과·결말)를 옮긴 `RunView.mood`(`src/game/view.ts`의 `moodFor`)다([M0 기록](../verification/2026-12-16-m0-baseline.md#3-데이터-누락과-승인-대기-에셋)의 미정 항목을 코드로 정했다). 지시문은 `_logs\prompt-portraits.txt`다. 가슴 위 3/4 측면, 투명 배경, 다섯 장의 얼굴·모자·셔츠 일치, 절제된 표정(희화화·과장 금지)이 필수 조건이다.

### 종이·바닥·UI 질감

모두 글자·숫자·선 없이 만든다. 생성 결과가 이어지지 않으면 반 칸 밀기와 경계 섞기로 이음매를 없앤 뒤 쓴다. 원본은 `textures\concept\`, 런타임은 `public/assets/images/textures/<id>.webp`(UI는 `ui/`)이고 품질 80이다.

지시는 각 행의 문구 뒤에 `seamless tileable, painterly hand-painted game texture, even lighting, no text, no lines, no logos, square 1:1`을 붙인다.

| ID | 크기 · 반복 | 쓰임 | 지시 |
|---|---|---|---|
| `tex.soil` | 1024² · 4 m | 받침 윗면·이랑 | `top-down dark brown tilled farm soil, small clods, faint straw bits` |
| `tex.soil-cracked` | 1024² · 4 m | `mat.soil.cracked` | `top-down pale dry ochre soil split by irregular cracks` |
| `tex.kit-paint` | 512² · 2 m | 키트 붓결 | `greyscale soft brush-stroke grain, mid-grey average, low contrast` |
| `tex.paper` | 512² · 한 장 | 값 종이·장부·쪽지·서류 | `blank warm cream paper, faint fibres, light age stains` |
| `tex.chalkboard` | 1024 × 512 · 한 장 | 칠판 | `blank dark green chalkboard, faint eraser smudges` |
| `tex.cork` | 512² · 1 m | 회관 게시판 | `blank warm brown cork board` |
| `tex.boot-print` | 256² · 한 쌍 | `trace.pumasi-boot-prints`. 알파만 쓰고 색은 `pal.neighbor-*` | `top-down pair of rubber boot sole prints, white on transparent background` |
| `tex.tire-track` | 256 × 1024 · 세로 | `trace.weeded-rows`의 승합차 바퀴 자국, `trace.plowed-under-rows`의 트랙터 바퀴 골 | `top-down vertical tyre tread strip, white on transparent background` |
| `ui.paper-panel` | 512² · 화면 | 하단 읽기 패널. 본문 대비 4.5:1 유지 | `very subtle warm off-white paper, extremely low contrast` |

## 5. 예산

[평가 지침](../verification/02-evaluation-rubric.md#성능-예산)의 상한보다 낮게 목표를 둔다. 크기는 압축 후 전송량이며 소리는 뺀 값이다.

### 로드 묶음

다음 묶음은 앞 사건의 선택 중에 미리 받는다. 필수 묶음이 늦으면 전환 막을 유지하고, 선택 묶음은 실패하면 생략한다. 떠난 소형 무대 키트와 쓰지 않을 하늘 그림은 전환 뒤 해제한다.

| 묶음 | 받는 때 | 내용 | 목표 |
|---|---|---|---:|
| L0 | 시작 | 앱 JS·CSS, `sky.dusk` | ≤ 0.6 MB(JS ≤ 250 kB) |
| L1 | 타이틀 뒤 | `kit-farm`, `kit-onion-plants`, `kit-villagers`, `ch.park`(+자세), `bld.shed`, `prop.fertilizer`, `prop.compost`, 표정 5, `tex.soil`·`kit-paint`·`paper`, `ui.paper-panel`. 선택: `kit-farm-deco` | ≤ 3.4 MB |
| L2 | 1번 선택 중 | `kit-stage`, `kit-market`, `kit-farm-life`, `prop.onion-sack` | ≤ 1.0 MB |
| L3 | 2번 선택 중 | `ch.postman`, `sky.cold-morning`, `tex.boot-print`·`tire-track` | ≤ 1.0 MB |
| L4 | 3번 선택 중 | `kit-weather`, 배정된 돌발에 따라 `sky.frost-night` 또는 `sky.dry`+`tex.soil-cracked` | ≤ 0.8 MB |
| L5 | 4번 선택 중 | `kit-nursery`, `ch.youth` | ≤ 0.7 MB |
| L6 | 5번 선택 중 | 우박이면 `sky.noon`+`sky.hail-cloud`, 병해면 `sky.humid` | ≤ 0.5 MB |
| L7 | 6번 선택 중 | `kit-meeting`, `tex.chalkboard`, 놀이를 켰으면 `kit-sort` | ≤ 0.45 MB |
| L8 | 7번 중 | `sky.noon`(없으면) | ≤ 0.25 MB |
| L9 | 8·9번 선택 중 | `kit-counsel`+`tex.cork`, 이어서 `kit-office` | ≤ 0.35 MB |
| L10 | 10번 선택 중 | 숨은 결말 조건이 남았으면 `kit-processing` | ≤ 0.15 MB |
| 쉼 | 쉼표를 열기로 정해진 결과 확인 중 | `sky.hut-night` | ≤ 0.25 MB |

1번 입력 가능까지 누적 4.0 MB 이하(평가 상한 8 MB), 02 모델·그림 전체 12 MB 이하(`dist/` 상한 30 MB)를 목표로 한다.

### GPU 메모리

WebP는 GPU에서 RGBA8로 풀린다. 밉맵을 포함하면 2048²은 약 21 MB, 1024²은 5.6 MB, 1536 × 768은 6.3 MB, 512²은 1.4 MB다. 주 무대가 가장 무거운 8번·결말에서 Tripo 7개 약 55 MB, 하늘 두 장(교차 중) 13 MB, 공용 질감·데칼 약 16 MB, 캔버스(값 종이·장부·칠판) 약 6 MB, 그림자 지도 4 MB로 약 94 MB다. 목표 100 MB, 상한 128 MB다. 넘거나 학교 기기에서 컨텍스트 손실이 나면 `ch.park`를 1024로 낮추거나 KTX2를 채택한다.

### 드로 콜과 삼각형

| 무대 | 드로 콜 목표 | 삼각형 목표 | 근거 |
|---|---:|---:|---|
| 주 무대 | ≤ 90(상한 120) | ≤ 160,000(상한 250,000) | 키트 정적 병합 약 6, 건물·문 약 8, Tripo 모델 3~7, 포기 상태 2~3, 인형 ≤ 8, 소품·흔적 ≤ 25, 입자 ≤ 4, 하늘 1, 그림자 패스 ≤ 25 |
| 소형 무대 | ≤ 60(상한 80) | ≤ 100,000 | 원판·벽 2~4, 세트 소품 ≤ 25, 인물 2~3. 시장 더미는 `lod1` 인스턴스 하나(40 × 1,000) |
| 놀이 | ≤ 40(상한 60) | ≤ 60,000 | 선별대·자루·상자, 항목 6종 인스턴스, 박경작 |

그림자는 인물·건물·차량·큰 소품만 드리우고 작은 소품·포기·흔적은 받기만 한다. 그림자 패스의 호출과 삼각형도 `renderer.info.render`에 더해진다.

## 6. 출처와 사용 범위

원본은 저장소 밖 `C:\Users\hsoh\LifeRoad17-Art\02\`에만 둔다. 품목 폴더 `<item>\{concept,source,work,export,review}`, 그림 `backdrops\`·`portraits\`·`textures\`, 기준 그림 `_ref\`, 지시문과 실행 기록 `_logs\`로 나눈다.

| 대상 | 도구 | 지시문 | 입력·기준 그림 | 사용 범위 | 검수 |
|---|---|---|---|---|---|
| 컨셉아트 7 | ChatGPT(Codex `image_generation`), 원작 장면 기반 | `_logs\prompt-<item>.txt` | `_ref`의 s02 장면, `fullbody_02`·`expr_02_neutral`(박경작) | 출처 `<item>\concept\<item>-v01.png`(park·postman·youth·onion-sack·shed·compost·fertilizer). Tripo 입력 전용, 배포하지 않음 | Tripo 입력으로 사용(2026-12-16) |
| Tripo 모델 7, 박경작 리깅·동작 7 | Tripo Studio MCP, HD v3.5 `image_to_model`(`v3.5-20261108`, 텍스처 standard, PBR 끔), `rig_model`(biped), `retarget_model`(preset 7) | `_logs\tripo\prompt-<item>.txt` | 컨셉아트 v01 한 장 | 원본 `<item>\source\*-tripo-v01.glb` → Blender 5.3 가공(`tools/blender/process_tripo.py` + `tripo_parts.json`, 박경작은 gltf-transform `asset-pipeline\park.mjs`) → `public/assets/models/<id>.glb`, 클립 7 | [r1 합격 결과](#합격-결과r1-2026-12-16). 게임 카메라별 검수 전 |
| 하늘 배경 8 | ChatGPT, 원작 장면 기반 | `_logs\prompt-backdrops.txt`(`sky.dry`는 `prompt-backdrops-v02.txt`), 4절 공통문 | s02_field_dusk·morning·wet·sorting | 출처 `backdrops\concept\bg-{bright,cold,dusk,frost-night,hail,humid,hut-night}-v01.png`, `bg-dry-v02.png` → `public/assets/images/sky/sky.{noon,cold-morning,dusk,frost-night,hail-cloud,humid,hut-night,dry}.webp` | 런타임 반영. 화면 검수 기록 없음 |
| 표정 5 | ChatGPT, 원작 표정 기반 | `_logs\prompt-portraits.txt` | `park-v01.png`, `expr_02_*` | 출처 `portraits\concept\portrait-{neutral,worried,sad,determined,hopeful}-v01.png` → `public/assets/images/portraits/face.park.<표정>.webp` | 런타임 반영. 화면 검수 기록 없음 |
| 고르기 항목 6 | ChatGPT | `_logs\prompt-sort-items.txt` | `sort-items\concept\ref-onion-sack.png`(채택한 자루 그림) | 출처 `sort-items\concept\{good-firm,good-smooth,good-heavy,bad-soft,bad-sprouted,bad-stone}-v01.png` → `public/assets/images/sort/sort.<항목>.webp` | 런타임 반영. 화면 검수 기록 없음 |
| 질감 9 | ChatGPT | 4절 표 → `_logs\prompt-textures.txt` | 없음(글로만 지시) | 출처 `textures\concept\tex-*-v01.png`·`ui-paper-panel-v01.png` → `public/assets/images/textures/tex.*.webp`(8), `public/assets/images/ui/ui.paper-panel.webp` | 런타임 반영. 화면 검수 기록 없음 |
| 키트 14 | Blender 5.3 스크립트 | `tools/blender/<kit>.py` | 연출 명세 치수 | 런타임 GLB | 미제작 |

- `_ref\`는 검토용 HTML에서 뽑은 사본이다. `reference/`와 함께 저장소·배포물·런타임에 넣지 않는다. 외부 전송은 [제작 방향](../product/stage-02-3d.md)이 정한 ChatGPT 기준 그림 첨부뿐이고, Tripo에는 컨셉아트 한 장만 올린다.
- 실행 기록(`*.jsonl`, `*.err`)은 계정·자산 정보가 있을 수 있어 저장소에 옮기지 않는다.
- Tripo 원본 GLB의 `asset.extras.AIGC`(생성형 AI 암묵 표시: `Label`, `ContentProducer`, `ProduceID`, `ContentPropagator`, `PropagateID`, 예약 칸)는 런타임 GLB 7개에 남기되, Tripo 작업 ID와 같은 `ProduceID`·`PropagateID`는 빈 값으로 지웠다(2026-12-16 사용자 결정). AI 생성 표시(`Label`)와 생성·전파 주체 칸은 그대로다. JSON 청크의 두 값만 비웠고 BIN 청크(형상·텍스처·클립)는 바이트 단위로 같다. glTF 검증 결과(오류 0)도 지우기 전과 같다. 지우기 전 파일은 저장소 밖 `LifeRoad17-Art\02\_backup\glb-before-taskid-strip-20261216\`에 있다. 다시 반출할 때도 ID가 들어가지 않도록 저장소 밖 `asset-pipeline\ship-tripo.mjs`·`park.mjs`가 두 칸을 비운다. 이미 만든 파일은 `LifeRoad17-Art\02\_logs\tools\strip_task_ids.py`로 비운다.
- 검수 상태는 검수 전 → 채택·재생성·폐기로 바꾸고 날짜와 확인 화면을 적는다. 채택은 [합격 기준](#합격-기준)과 게임 카메라 확인을 거친 것만이다.
- 공개 전에 생성 도구의 이용 조건과 원작 그림에서 파생한 그림의 사용 범위를 확인한다. `dist/`에 원본 이름(`-tripo-`, `concept`, `.blend`, `_ref`)이 없는지 검사한다(평가 지침 K9).

## 소리

음원 83/83(음악 7, 환경 18, 효과음·UI 57, 보정 1), 배포 합계 6.06 MB. 제작 절차·검사 결과는 [소리 명세 제작 기록](02-audio.md#제작-기록)에 있다. 1회차 통합에서 앱에 연결했다([1회차 기록](../verification/2026-12-16-02-round-1.md)).

## 미정

| 항목 | 결정 시점 |
|---|---|
| GPU 텍스처 압축(KTX2 ETC1S·UASTC)과 `KTX2Loader` 채택. 평가 지침 AR5 10점 조건이다. | 학교 기기 메모리·디코드 시간 측정 후 |
| `ch.park` 텍스처 2048 유지 | 위와 같음 |
| 작업 동작 `dig`와 `shovel` 중 선택, 작업 동작을 뺄지 | 리깅 후 1번 B 미리보기 화면에서 |
| 생성 결과와 배치표 치수가 다를 때(예: 창고 깊이) 배치 조정과 재생성 중 선택 | 품목별 합격 판정 때. 재생성은 새 키·비용 승인 뒤 |
| 질감 9종을 ChatGPT로 만들지, 일부를 코드 생성으로 바꿀지 | 첫 키트 화면 검수 때 |
