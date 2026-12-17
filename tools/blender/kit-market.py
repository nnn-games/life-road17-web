"""kit-market: 2번 사건 도매시장 소형 무대 stage.market (L2).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-market), docs/scenes/02-staging.md 1절 소형 무대·2절 02 `price`.
원판(kit-stage stage.disc, 지름 5.2) 중심이 원점, 윗면 y 0. 고정물과 무대 소품은 연출 명세 좌표에 둔다(노드 위치 = 배치).

노드
  stage.market.set     차양(기둥 둘·처마·전등)과 양파 망 더미 받침 팔레트, 콘크리트 바닥과 바닥 선. 정적(extras.static)
                       extras.pile = 망 더미 바닥 중앙(코드가 prop.onion-sack 40개를 인스턴스로 쌓는다), pileSize = 폭·깊이·높이
                       extras.lamps = 처마 전등 발광 위치(x, y, z) × 2
  kit-market.static    곁 소품: 양파 나무 상자 더미, 초록 상자, 손수레(핸드 파레트), 배수 덮개
  prop.contract-box    계약서 놓인 상자(뒤집은 나무 상자 + 기울인 받침판 + 인주). 상인 책상 대용. 받침판 앞끝 높이 0.55
  prop.contract        계약서 0.21 × 0.3(두께 3 mm), 받침판 위 20° 기울임. 앞면 UV 0..1(캔버스, 글씨 없음)
    .flap              먼 쪽 끝 0.08 m. 원점 = 접는 선(로컬 x축 경첩). 바람에 들린다(extras.lift 권장 각)
  prop.dojang          도장(나무 몸통 + 붉은 인면). 원점 바닥 중앙
  prop.price-board     시세판 1.2 × 1.6(다리 둘 + 틀 + 머리띠). 숫자·글씨 없음
    .face              판면(칠판색, 앞면 UV 0..1). 막대는 코드가 그린다. extras.canvas = 폭·높이
실행: node tools/blender/build-kit.mjs kit-market
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-market')

HAZARD = 'crate'
POST = K.mix('metal', 'rust', 0.25)
ROOF = K.mix('tin', 'rust', 0.18)

# ---------------------------------------------------------------------------
# stage.market.set  차양·팔레트·바닥
# ---------------------------------------------------------------------------
PILE = (0.0, 0.14, -1.3)
mset = kit.part('stage.market.set', extras={'static': True, 'pile': list(PILE), 'pileSize': [2.2, 1.0, 1.6],
                                            'lamps': [-0.85, 1.83, -0.78, 0.85, 1.83, -0.78]})


def pad_col(x, z):
    # 망 더미 앞 작업 구역은 조금 밝고 가장자리는 젖은 듯 어둡다
    r = math.hypot(x, z)
    if r > 2.2:
        return K.shade('concrete', 0.86)
    return K.mix('concrete', 'soil-dry', 0.12)


S.floor_disc(mset, 'concrete', r=2.46, n=30, rings=4, var=0.06, colfn=pad_col)
# 짐 내리는 자리 노란 선(ㄷ자)과 정지선
for (x, z, w, d) in ((0.0, -0.66, 2.5, 0.05), (-1.25, -1.2, 0.05, 1.1), (1.25, -1.2, 0.05, 1.1)):
    mset.box(w, d, 0.006, at=(x, 0.004, z), color=HAZARD, shade=0.92, bevel=0, jitter=0.0, ao=False)
# 팔레트 두 장(망 더미 받침)
S.pallet(mset, (-0.575, 0.0, -1.3), yaw=0, w=1.1, d=1.0)
S.pallet(mset, (0.575, 0.0, -1.3), yaw=0, w=1.1, d=1.0, color=K.shade('wood', 0.93))
# 차양 기둥 둘: 아래는 노랑·검정 띠
for sx in (-1, 1):
    x, z = sx * 2.02, -1.05
    mset.box(0.12, 0.12, 2.22, at=(x, 0.0, z), color=POST, bevel=0.015, segs=1, tilt=0.4)
    mset.box(0.22, 0.22, 0.05, at=(x, 0.0, z), color='concrete', shade=0.8, bevel=0.01, segs=1)
    for k in range(4):
        mset.box(0.13, 0.13, 0.11, at=(x, 0.06 + k * 0.22, z), color=HAZARD if k % 2 == 0 else 'wood-dark',
                 shade=1.0 if k % 2 == 0 else 0.6, bevel=0, jitter=0.0)
    # 처마를 받치는 까치발
    mset.box(0.06, 0.47, 0.06, at=(x, 1.88, -0.87), rot=(-41.5, 0, 0), color=POST, bevel=0, jitter=0.0)
# 처마 보(앞), 뒤 보, 지붕 골판
mset.box(4.3, 0.1, 0.14, at=(0, 2.06, -0.66), color=POST, shade=0.9, bevel=0.015, segs=1)
mset.box(4.3, 0.08, 0.1, at=(0, 2.2, -1.62), color=POST, shade=0.8, bevel=0.012, segs=1)
mset.box(4.42, 1.12, 0.035, at=(0, 2.22, -1.14), rot=(5, 0, 0), color=ROOF, bevel=0.01, segs=1)
for k in range(13):
    x = -2.1 + k * 0.35
    mset.box(0.05, 1.1, 0.025, at=(x, 2.25, -1.14), rot=(5, 0, 0), color=ROOF, shade=1.12 if k % 2 else 0.9,
             bevel=0, jitter=0.0)
mset.box(4.44, 0.03, 0.06, at=(0, 2.19, -0.59), color='rust', shade=0.9, bevel=0, jitter=0.0)
# 처마 전등 둘(갓 + 발광 전구)
for sx in (-1, 1):
    x = sx * 0.85
    mset.cyl(0.008, 0.16, at=(x, 1.92, -0.78), n=4, color='metal', shade=0.5, bevel=0, jitter=0.0)
    mset.lathe([(0.03, 0.12), (0.06, 0.1), (0.13, 0.03), (0.15, 0.0), (0.13, 0.0), (0.05, 0.08), (0.0, 0.09)],
               at=(x, 1.82, -0.78), n=10, color=K.mix('leaf-dark', 'metal', 0.4), bevel=0)
    mset.sphere(0.05, at=(x, 1.83, -0.78), n=8, rings=5, color='glow', mat='glow', jitter=0.0, ao=False, ao_cast=False)

# ---------------------------------------------------------------------------
# kit-market.static  곁 소품
# ---------------------------------------------------------------------------
st = kit.static
# 왼쪽 뒤: 양파 담은 나무 상자 두 단 + 위 상자
S.crate_wood(st, (-1.98, 0.0, -0.98), yaw=14, w=0.6, d=0.42, h=0.36)
S.crate_wood(st, (-1.98, 0.36, -0.98), yaw=9, w=0.6, d=0.42, h=0.36, fill='onion')
# 왼쪽: 양파 초록 상자(길을 막지 않게 상인 뒤 옆)
S.crate_plastic(st, (-2.1, 0.0, 0.28), yaw=-18, fill='onion')
# 오른쪽 앞: 노란 핸드 파레트(손수레)
JACK = (1.5, 0.0, 1.0)
JY = -32
for sx in (-1, 1):
    st.box(0.16, 1.05, 0.06, at=S.place(JACK, JY, sx * 0.2, 0.025, -0.2), rot=(0, JY, 0), color=HAZARD,
           bevel=0.01, segs=1)
    st.cyl(0.035, 0.04, at=S.place(JACK, JY, sx * 0.2, 0.035, -0.68), axis='x', rot=(0, JY, 0), n=8, color='metal',
           shade=0.5, bevel=0, jitter=0.0)
st.box(0.56, 0.24, 0.22, at=S.place(JACK, JY, 0, 0.02, 0.38), rot=(0, JY, 0), color=HAZARD, shade=0.95, bevel=0.02)
st.cyl(0.07, 0.12, at=S.place(JACK, JY, 0, 0.06, 0.46), axis='x', rot=(0, JY, 0), n=10, color='metal', shade=0.45,
       bevel=0, jitter=0.0)
st.box(0.05, 0.05, 1.0, at=S.place(JACK, JY, 0, 0.24, 0.44), rot=(22, JY, 0), color=HAZARD, shade=0.9, bevel=0,
       jitter=0.0)
st.box(0.34, 0.05, 0.05, at=S.place(JACK, JY, 0, 1.15, 0.8), rot=(0, JY, 0), color='wood-dark', bevel=0.01, segs=1)
# 오른쪽 가장자리 배수 덮개(쇠창살)
for k in range(9):
    st.box(0.26, 0.025, 0.012, at=(2.05, 0.004, 0.12 + k * 0.1), color='metal', shade=0.55, bevel=0, jitter=0.0,
           ao=False)
st.box(0.3, 0.92, 0.006, at=(2.05, 0.002, 0.52), color='soil-dark', shade=0.7, bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# prop.contract-box  계약서 놓인 상자 (-1.4, 0, 0.4)
# ---------------------------------------------------------------------------
BOX_AT = (-1.4, 0.0, 0.4)
cb = kit.part('prop.contract-box', at=BOX_AT, yaw=-6, extras={'top': 0.5, 'slopeDeg': 18})
# 뒤집은 나무 상자(가로 판자 3단)
S.crate_wood(cb, (0.0, 0.0, 0.0), w=0.6, d=0.42, h=0.46, color='wood-light')
cb.box(0.62, 0.44, 0.04, at=(0, 0.46, 0), color='wood-light', shade=0.92, bevel=0.01, segs=1, tilt=0.6)
# 기울인 받침판(쐐기): 앞끝 0.5 → 뒤끝 0.61
cb.prism([(-0.17, 0.0), (0.17, 0.0), (0.17, 0.11)], 0.34, at=(0.0, 0.5, 0.0), rot=(0, 90, 0),
         color='wood-dark', shade=1.05, bevel=0.008, segs=1)
cb.box(0.3, 0.36, 0.012, at=(0.0, 0.552, 0.0), rot=(18, 0, 0), color=K.mix('wood-dark', 'navy', 0.35), bevel=0.004,
       segs=1)
cb.box(0.08, 0.03, 0.02, at=(0.0, 0.6, -0.15), rot=(18, 0, 0), color='metal', bevel=0, jitter=0.0)
# 인주(둥근 통), 볼펜
cb.cyl(0.04, 0.022, at=(0.235, 0.5, 0.1), n=12, color='neighbor-1', shade=0.8, bevel=0.006)
cb.cyl(0.033, 0.006, at=(0.235, 0.52, 0.1), n=10, color='neighbor-1', shade=1.05, bevel=0, jitter=0.0)
cb.cyl(0.006, 0.14, at=(0.24, 0.508, -0.07), axis='z', rot=(0, 18, 0), n=6, color='navy', bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# prop.contract  계약서(받침판 위, 20° 기울임). 원점 = 가까운 끝 가운데
# ---------------------------------------------------------------------------
CW, CH, FL = 0.21, 0.30, 0.08
TILT = 18.0
ux = (0.0, math.sin(math.radians(TILT)), -math.cos(math.radians(TILT)))   # 판 아래 → 위 방향(게임 좌표)
# 받침판 앞끝(상자 로컬 z +0.165, y 0.505) 바로 위
c_at = (BOX_AT[0] + math.sin(math.radians(-6)) * 0.15, 0.513, BOX_AT[2] + math.cos(math.radians(-6)) * 0.15)
contract = kit.part('prop.contract', at=c_at, yaw=-6,
                    extras={'canvas': [CW, CH], 'flapFrom': round((CH - FL) / CH, 4), 'tiltDeg': TILT})
contract.ground_ao = False
S.sheet(contract, CW, CH - FL, at=(0, 0, 0), rot=(-(90 - TILT), 0, 0), color='paper', v=((FL / CH), 1.0), ao=False)
flap = contract.part('flap', at=(0.0, (CH - FL) * ux[1], (CH - FL) * ux[2]),
                     extras={'hinge': 'x', 'lift': 38, 'canvasV': [0.0, round(FL / CH, 4)]})
flap.ground_ao = False
S.sheet(flap, CW, FL, at=(0, 0, 0), rot=(-(90 - TILT), 0, 0), color='paper', v=(0.0, FL / CH), shade=0.98, ao=False)

# ---------------------------------------------------------------------------
# prop.dojang  도장 (인주 옆)
# ---------------------------------------------------------------------------
dj = kit.part('prop.dojang', at=(BOX_AT[0] + 0.235, 0.5, BOX_AT[2] - 0.035))
dj.ground_ao = False
dj.lathe([(0.0, 0.0), (0.019, 0.0), (0.019, 0.012), (0.017, 0.016), (0.016, 0.055), (0.02, 0.064), (0.02, 0.074),
          (0.012, 0.082), (0.0, 0.084)], n=10, color='wood-light', shade=0.95,
         ring_colors=['neighbor-1', 'neighbor-1', 'neighbor-1', 'wood-light', 'wood-light', 'wood', 'wood', 'wood',
                      'wood'])

# ---------------------------------------------------------------------------
# prop.price-board  시세판 (1.7, 0, -0.4), 1.2 × 1.6
# ---------------------------------------------------------------------------
PB_AT = (1.7, 0.0, -0.4)
PB_YAW = -8
FACE_W, FACE_H, FACE_Y = 1.06, 0.64, 0.8
pb = kit.part('prop.price-board', at=PB_AT, yaw=PB_YAW, extras={'size': [1.2, 1.6], 'face': [FACE_W, FACE_H, FACE_Y]})
FRAME = K.mix('metal', 'leaf-dark', 0.3)
for sx in (-1, 1):
    pb.box(0.05, 0.05, 1.58, at=(sx * 0.57, 0.02, -0.03), color=FRAME, bevel=0.01, segs=1)
    pb.box(0.07, 0.46, 0.04, at=(sx * 0.57, 0.0, -0.03), color=FRAME, shade=0.8, bevel=0.01, segs=1)
    pb.cyl(0.025, 0.02, at=(sx * 0.57, 0.0, 0.17), n=6, color='metal', shade=0.4, bevel=0, jitter=0.0)
    pb.cyl(0.025, 0.02, at=(sx * 0.57, 0.0, -0.23), n=6, color='metal', shade=0.4, bevel=0, jitter=0.0)
# 판 뒷면·틀
pb.box(FACE_W + 0.04, 0.03, FACE_H + 0.04, at=(0, FACE_Y - 0.02, -0.035), color=FRAME, shade=0.85, bevel=0.008,
       segs=1)
for (x, y, w, h) in ((0, FACE_Y - 0.045, FACE_W + 0.12, 0.045), (0, FACE_Y + FACE_H, FACE_W + 0.12, 0.045)):
    pb.box(w, 0.06, h, at=(x, y, -0.01), color='wood', bevel=0.01, segs=1)
for sx in (-1, 1):
    pb.box(0.045, 0.06, FACE_H, at=(sx * (FACE_W / 2 + 0.0225), FACE_Y, -0.01), color='wood', bevel=0.01, segs=1)
# 분필 받침, 머리띠(빈 색 띠)
pb.box(FACE_W, 0.07, 0.025, at=(0, FACE_Y - 0.07, 0.03), color='wood', shade=0.9, bevel=0.006, segs=1)
pb.box(0.06, 0.012, 0.012, at=(-0.3, FACE_Y - 0.045, 0.04), color='paper', bevel=0, jitter=0.0)
pb.box(FACE_W + 0.12, 0.05, 0.115, at=(0, FACE_Y + FACE_H + 0.045, -0.015), color='neighbor-2', shade=0.95,
       bevel=0.012, segs=1)
pbf = pb.part('face', at=(0.0, FACE_Y, 0.0), extras={'canvas': [FACE_W, FACE_H]})
pbf.ground_ao = False
pbf.plate(FACE_W, FACE_H, at=(0, 0, -0.02), color='chalk', thick=0.003, ao=False)


# ---------------------------------------------------------------------------
# 리뷰: kit-stage 원판 위에 망 더미(prop.onion-sack 40)·청년(사람 크기 기준)·상인 자리와 함께
# ---------------------------------------------------------------------------
def sack_spots():
    out = []
    k = 0
    for layer, (nx, nz) in enumerate(((6, 3), (5, 2), (4, 2))):
        for i in range(nx):
            for j in range(nz):
                if len(out) >= 40:
                    break
                x = (i - (nx - 1) / 2) * 0.36
                z = PILE[2] + (j - (nz - 1) / 2) * 0.34
                out.append(((x, PILE[1] + layer * 0.5, z), (k * 37) % 50 - 25))
                k += 1
    return out


def review(k):
    S.stage_context(k, chars=[('prop.onion-sack', sack_spots()), ('ch.youth', (-0.2, 0.0, 1.1), 20)],
                    kit_glbs=[('kit-villagers', {'npc.merchant': ((-1.5, 0.0, -0.3), 25)})],
                    views=S.round_views('stage') + [
                        K.View('stage-close', 25, 30, target=(-1.2, 0.6, 0.3), span=(2.6, 1.62))])


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.contract-box', 'prop.contract', 'prop.dojang', 'prop.price-board'])],
           after_review=review)
