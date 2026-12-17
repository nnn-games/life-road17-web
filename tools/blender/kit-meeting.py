"""kit-meeting: 7번 사건 조합 회의실 소형 무대 stage.meeting (L7).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-meeting), docs/scenes/02-staging.md 1절 소형 무대·2절 07 `sorting`.
원판 중심이 원점, 윗면 y 0. 실내는 앞벽·천장이 없다. 뒷벽(z -1.95)과 왼벽(x -1.75)은 원판 가장자리 안에 맞췄고,
왼벽은 선별장으로 트인 넓은 칸(z -1.6~0.9, 인방 높이 2.15)이다. 고정물·소품은 연출 명세 좌표에 둔다(노드 위치 = 배치).

노드
  kit-meeting.static   바닥(회의실 리놀륨, 트인 칸 바깥 선별장 콘크리트), 뒷벽(창·블라인드·시계·달력), 왼벽 인방,
                       난로, 낮은 장
  kit-meeting.furniture 둥근 의자 7(박경작 자리는 prop.stool), 트인 칸 너머 선별장 상자. 정적(노드당 3,000 제한으로 나눔)
  prop.meeting-table   긴 탁자 2.4 × 0.9 × 0.75, 중심 (0, -0.2). 탁자 위 빈 서류·양파 바구니·보온병
                       extras.seats = 의자 8자리(x, 앉는 높이, z, 방위) 평탄 목록. 0번이 박경작 자리
  prop.stool           박경작 의자(앉는 높이 0.45), (0, 0, 0.6)
  prop.paper-cup       종이컵 8개(한 노드). extras.cups = 컵 윗면 중심(x, y, z) × 8(김 입자 자리)
  prop.chalkboard      칠판 1.6 × 1.0(뒷벽, 원점 = 칠판 아래 가운데). 분필 받침·분필·지우개
    .surface           칠판 면(앞면 UV 0..1, 1.5 × 0.9). 분필 글씨·열두 줄은 캔버스가 그린다
  prop.sorter          공동 선별기 1.8 × 0.8 × 1.2(긴 축이 z, 트인 칸에 걸침). 투입 깔때기(뒤), 롤러 바닥, 모터 상자,
                       배출구(앞)와 받는 상자
    .roller            투입부 솔 롤러(원점 = 회전축 중심, 로컬 z축 회전). 미리보기에서 0.6 s 돈다
    .lamp              선별 등 갓 둘. 상태 .off(기본, 꺼진 전구)·.on(발광)
  prop.coin-jar        분담금 통(유리병 pal.vc-alpha + 동전 + 뚜껑 투입구). 탁자 왼쪽 끝
실행: node tools/blender/build-kit.mjs kit-meeting
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-meeting')

BACK_Z = -1.95
LEFT_X = -1.75
WALL_H = 2.4
BAY = (-1.6, 0.9)          # 왼벽 트인 칸 z 범위
WIN = (-1.05, 1.0, 0.0, 1.78)   # 뒷벽 창 x0, y0, x1, y1
TABLE = (0.0, 0.0, -0.2)
TW, TD, TH = 2.4, 0.9, 0.75

# 의자 8자리(x, z, 방위). 0번 = 박경작(앞 가운데, 탁자를 본다)
SEATS = [(0.0, 0.6, 180), (-0.9, -0.98, 0), (-0.3, -0.98, 0), (0.3, -0.98, 0), (0.9, -0.98, 0),
         (-0.8, 0.6, 180), (0.8, 0.6, 180), (1.58, -0.2, 270)]

# ---------------------------------------------------------------------------
# kit-meeting.static  방 껍데기와 고정 가구
# ---------------------------------------------------------------------------
st = kit.static


def floor_col(x, z):
    if x < LEFT_X + 0.05:
        return K.mix('concrete', 'soil-dry', 0.18)
    return S.LINO


S.floor_disc(st, S.LINO, r=2.46, n=30, rings=5, var=0.05, colfn=floor_col)
# 뒷벽: 창 구멍
bx0, bx1 = -S.chord(BACK_Z) + 0.02, S.chord(BACK_Z) - 0.02
yaw_b, at_b = S.wall(st, (bx0, BACK_Z), (bx1, BACK_Z), h=WALL_H, t=0.12,
                     holes=[(WIN[0] - bx0, WIN[1], WIN[2] - bx0, WIN[3])], wain=0.9, wain_color=K.mix('wood', 'navy', 0.15))
_, Lb, _, sgn_b = S.wall_yaw((bx0, BACK_Z), (bx1, BACK_Z))
S.frame_hole(st, at_b, yaw_b, WIN[0] - bx0, WIN[1], WIN[2] - bx0, WIN[3], Lb, sgn_b, color='wood')
st.box(WIN[2] - WIN[0], 0.012, WIN[3] - WIN[1], at=((WIN[0] + WIN[2]) / 2, WIN[1], BACK_Z - 0.02), color='glow',
       mat='glow', bevel=0, jitter=0.0, ao=False)
st.box(0.04, 0.05, WIN[3] - WIN[1], at=((WIN[0] + WIN[2]) / 2, WIN[1], BACK_Z), color='wood', bevel=0, jitter=0.0)
# 블라인드(위 1/3을 내린 상태)
for k in range(6):
    st.box(WIN[2] - WIN[0] - 0.02, 0.05, 0.022, at=((WIN[0] + WIN[2]) / 2, WIN[3] - 0.05 - k * 0.045, BACK_Z + 0.07),
           rot=(-25, 0, 0), color=K.mix('paper', 'tin', 0.3), bevel=0, jitter=0.0, ao=False)
st.box(WIN[2] - WIN[0] + 0.06, 0.07, 0.05, at=((WIN[0] + WIN[2]) / 2, WIN[3] - 0.01, BACK_Z + 0.07), color='tin',
       bevel=0.01, segs=1)
# 왼벽: 뒤 조각 + 트인 칸 인방 + 앞 기둥
lz0 = BACK_Z + 0.06
yaw_l, at_l = S.wall(st, (LEFT_X, lz0), (LEFT_X, BAY[0]), h=WALL_H, t=0.12, wain=0.9,
                     wain_color=K.mix('wood', 'navy', 0.15), toward=(1.0, 0.0))
st.box(0.18, BAY[1] - BAY[0] + 0.12, 0.26, at=(LEFT_X, 2.15, (BAY[0] + BAY[1]) / 2), color='wood-dark', bevel=0.02,
       segs=1)
for z in (BAY[0] + 0.06, BAY[1]):
    st.box(0.16, 0.14, 2.15, at=(LEFT_X, 0.0, z), color='wood-dark', bevel=0.02, segs=1, tilt=0.4)
# 벽시계(빈 판), 달력(빈 종이와 색 띠)
st.cyl(0.13, 0.05, at=(0.06, 1.95, BACK_Z + 0.06), axis='z', n=14, color='paper', bevel=0)
st.cyl(0.145, 0.04, at=(0.06, 1.95, BACK_Z + 0.05), axis='z', n=14, color='wood-dark', bevel=0.008, segs=1)
for (ang, L) in ((20, 0.07), (110, 0.1)):
    st.box(0.012, 0.006, L, at=(0.06, 1.95, BACK_Z + 0.09), rot=(0, 0, ang), color='navy', bevel=0, jitter=0.0, ao=False)
st.box(0.34, 0.01, 0.46, at=(-1.4, 1.05, BACK_Z + 0.07), color='paper', bevel=0, jitter=0.0)
st.box(0.34, 0.012, 0.09, at=(-1.4, 1.42, BACK_Z + 0.075), color='neighbor-1', shade=0.9, bevel=0, jitter=0.0)
# 난로(창 아래)와 낮은 장(칠판 아래)
S.heater(st, (-0.55, 0.0, BACK_Z + 0.32), yaw=0)
CAB = (0.95, 0.0, BACK_Z + 0.27)
st.box(1.3, 0.4, 0.62, at=CAB, color=K.mix('tin', 'paper', 0.35), bevel=0.02)
for k, x in enumerate((-0.33, 0.33)):
    st.box(0.6, 0.012, 0.52, at=(CAB[0] + x, 0.05, CAB[2] + 0.2), color=K.mix('tin', 'paper', 0.45), bevel=0,
           jitter=0.0)
    st.box(0.012, 0.02, 0.12, at=(CAB[0] + x * 0.12, 0.3, CAB[2] + 0.21), color='metal', shade=0.6, bevel=0, jitter=0.0)
for k in range(5):
    st.box(0.05, 0.24, 0.3, at=(CAB[0] - 0.5 + k * 0.06, 0.62, CAB[2]), color=('navy', 'neighbor-2', 'neighbor-3',
                                                                               'paper', 'neighbor-1')[k],
           shade=0.9, bevel=0.006, segs=1, tilt=1.0)
st.box(0.36, 0.26, 0.1, at=(CAB[0] + 0.35, 0.62, CAB[2]), color='paper', shade=0.95, bevel=0.006, segs=1)
# kit-meeting.furniture  둥근 의자 7(0번 자리는 prop.stool)과 트인 칸 너머 선별장 상자 (정적, 노드당 3,000 제한으로 나눔)
fu = kit.static_node('kit-meeting.furniture')
for (x, z, yaw) in SEATS[1:]:
    S.stool(fu, (x, 0.0, z), yaw=yaw)
S.crate_plastic(fu, (-2.25, 0.0, -0.15), yaw=80, fill='onion')
fu.box(0.4, 0.6, 0.012, at=(-2.25, 0.003, -1.05), color='soil-dark', shade=0.8, bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# prop.meeting-table  긴 탁자 (0, 0, -0.2)
# ---------------------------------------------------------------------------
seats_flat = []
for (x, z, yaw) in SEATS:
    seats_flat += [x, 0.45, z, yaw]
mt = kit.part('prop.meeting-table', at=TABLE, extras={'top': TH, 'size': [TW, TD, TH], 'seats': seats_flat})
mt.box(TW, TD, 0.04, at=(0, TH - 0.04, 0), color='wood-light', bevel=0.015, segs=2)
mt.box(TW - 0.06, TD - 0.06, 0.06, at=(0, TH - 0.1, 0), color='wood', shade=0.85, bevel=0.01, segs=1)
for sx in (-1, 1):
    x = sx * (TW / 2 - 0.12)
    for sz in (-1, 1):
        mt.box(0.05, 0.05, TH - 0.1, at=(x, 0, sz * (TD / 2 - 0.1)), color=S.STEEL, bevel=0.008, segs=1)
    mt.box(0.05, TD - 0.2, 0.04, at=(x, 0.12, 0), color=S.STEEL, bevel=0, jitter=0.0)
mt.box(TW - 0.3, 0.04, 0.04, at=(0, 0.12, 0), color=S.STEEL, bevel=0, jitter=0.0)
# 탁자 위: 빈 서류 묶음(자리마다), 가운데 양파 바구니, 보온병
for k, (x, z, yaw) in enumerate(SEATS):
    lx, lz = x - TABLE[0], z - TABLE[2]
    px = max(-TW / 2 + 0.18, min(TW / 2 - 0.18, lx * 0.82))
    pz = max(-TD / 2 + 0.16, min(TD / 2 - 0.16, lz * 0.45))
    if k == 7:
        px, pz = TW / 2 - 0.22, 0.0
    mt.box(0.21, 0.29, 0.006, at=(px - 0.05 * (1 if k % 2 else -1), TH, pz), rot=(0, yaw + (k * 7) % 11 - 5, 0),
           color='paper', shade=0.97 + 0.03 * (k % 2), bevel=0, jitter=0.0)
BASKET = (0.05, TH, -0.02)
mt.lathe([(0.0, 0.0), (0.12, 0.0), (0.16, 0.04), (0.18, 0.09), (0.175, 0.1), (0.15, 0.05), (0.0, 0.05)],
         at=BASKET, n=12, color='straw', ring_colors=[K.shade('straw', 0.85 if k % 2 else 1.0) for k in range(7)])
for k, (x, z) in enumerate(((-0.07, -0.04), (0.06, -0.05), (0.0, 0.07), (-0.08, 0.07), (0.09, 0.06), (0.0, -0.0))):
    S.onion_ball(mt, (BASKET[0] + x, TH + 0.045 + (0.05 if k == 5 else 0.0), BASKET[2] + z), r=0.048,
                 color=K.shade('onion', 0.92 + 0.04 * (k % 3)), n=7, rings=5)
mt.lathe([(0.0, 0.0), (0.06, 0.0), (0.065, 0.02), (0.065, 0.24), (0.05, 0.27), (0.03, 0.28), (0.03, 0.31),
          (0.0, 0.31)], at=(0.55, TH, -0.05), n=10, color='neighbor-1', shade=0.85,
         ring_colors=['neighbor-1'] * 5 + ['metal'] * 3)

# ---------------------------------------------------------------------------
# prop.stool  박경작 의자 (0, 0, 0.6)
# ---------------------------------------------------------------------------
stl = kit.part('prop.stool', at=(SEATS[0][0], 0.0, SEATS[0][1]), yaw=SEATS[0][2], extras={'seat': 0.45})
S.stool(stl, (0.0, 0.0, 0.0), yaw=0)

# ---------------------------------------------------------------------------
# prop.paper-cup  종이컵 8개(자리마다 탁자 가장자리)
# ---------------------------------------------------------------------------
cups = []
for k, (x, z, yaw) in enumerate(SEATS):
    lx, lz = x - TABLE[0], z - TABLE[2]
    cx = max(-TW / 2 + 0.1, min(TW / 2 - 0.1, lx * 0.82)) + 0.14 * (1 if k % 2 else -1)
    cz = max(-TD / 2 + 0.09, min(TD / 2 - 0.09, lz * 0.55))
    if k == 7:
        cx, cz = TW / 2 - 0.1, 0.2
    cups.append((TABLE[0] + cx, TH, TABLE[2] + cz))
CUP_H = 0.085
pc = kit.part('prop.paper-cup', at=(TABLE[0], TH, TABLE[2]),
              extras={'count': 8, 'cups': [v for c in cups for v in (round(c[0], 3), round(c[1] + CUP_H, 3), round(c[2], 3))]})
pc.ground_ao = False
for k, c in enumerate(cups):
    lx, lz = c[0] - TABLE[0], c[2] - TABLE[2]
    pc.lathe([(0.0, 0.0), (0.026, 0.0), (0.036, CUP_H), (0.039, CUP_H), (0.033, CUP_H - 0.004), (0.0, CUP_H - 0.015)],
             at=(lx, 0.0, lz), n=10, color='paper',
             ring_colors=['paper', 'paper', 'paper', K.shade('paper', 1.0), K.mix('soil-rich', 'wood', 0.4),
                          K.mix('soil-rich', 'wood', 0.4)])

# ---------------------------------------------------------------------------
# prop.chalkboard  뒷벽 칠판 1.6 × 1.0, 아래 가운데 (0.95, 0.8, -1.88)
# ---------------------------------------------------------------------------
CB_W, CB_H = 1.6, 1.0
cb = kit.part('prop.chalkboard', at=(0.95, 0.8, BACK_Z + 0.07), extras={'size': [CB_W, CB_H]})
cb.ground_ao = False
cb.box(CB_W, 0.03, CB_H, at=(0, 0, 0.0), color='wood-dark', shade=0.8, bevel=0.008, segs=1)
for (x, y, w, h) in ((0, 0.0, CB_W + 0.04, 0.05), (0, CB_H - 0.05, CB_W + 0.04, 0.05)):
    cb.box(w, 0.06, h, at=(x, y, 0.02), color='wood', bevel=0.01, segs=1)
for sx in (-1, 1):
    cb.box(0.05, 0.06, CB_H - 0.1, at=(sx * (CB_W / 2 - 0.005), 0.05, 0.02), color='wood', bevel=0.01, segs=1)
cb.box(CB_W - 0.1, 0.08, 0.025, at=(0, 0.02, 0.07), color='wood', shade=0.9, bevel=0.006, segs=1)
for k, x in enumerate((-0.35, -0.3, 0.2)):
    cb.cyl(0.008, 0.07, at=(x, 0.055, 0.08), axis='x', rot=(0, 10 * k, 0), n=6, color=('paper', 'crate', 'paper')[k],
           bevel=0, jitter=0.0)
cb.box(0.14, 0.05, 0.04, at=(0.5, 0.045, 0.08), color='navy', bevel=0.006, segs=1)
cb.box(0.13, 0.04, 0.015, at=(0.5, 0.045 + 0.04, 0.08), color='paper', shade=0.85, bevel=0, jitter=0.0)
cbs = cb.part('surface', at=(0.0, 0.05, 0.0), extras={'canvas': [CB_W - 0.1, CB_H - 0.1]})
cbs.ground_ao = False
cbs.plate(CB_W - 0.1, CB_H - 0.1, at=(0, 0, 0.016), color='chalk', thick=0.003, ao=False)

# ---------------------------------------------------------------------------
# prop.sorter  공동 선별기 (-1.7, 0, -0.6), 긴 축이 z(로컬 x). 로컬 +x = 뒤(투입), -x = 앞(배출)
# ---------------------------------------------------------------------------
SO_AT = (-1.7, 0.0, -0.6)
SL, SW, BED = 1.8, 0.7, 0.72
so = kit.part('prop.sorter', at=SO_AT, yaw=90, extras={'size': [1.8, 0.8, 1.2], 'feed': 'back', 'out': 'front'})
G = S.STEEL_GREEN
for sx in (-1, 1):
    for sz in (-1, 1):
        so.box(0.06, 0.06, BED, at=(sx * (SL / 2 - 0.12), 0, sz * (SW / 2 - 0.04)), color=G, bevel=0.01, segs=1)
    so.box(0.05, SW - 0.08, 0.04, at=(sx * (SL / 2 - 0.12), 0.18, 0), color=G, shade=0.9, bevel=0, jitter=0.0)
so.box(SL - 0.24, 0.04, 0.04, at=(0, 0.18, 0), color=G, shade=0.9, bevel=0, jitter=0.0)
# 바닥 틀(옆 판 둘)과 롤러
for sz in (-1, 1):
    so.box(SL, 0.05, 0.16, at=(0, BED, sz * (SW / 2)), color=G, bevel=0.012, segs=1)
so.box(SL - 0.04, SW - 0.04, 0.03, at=(0, BED, 0), color=K.shade(G, 0.7), bevel=0, jitter=0.0)
for k in range(12):
    x = -SL / 2 + 0.1 + k * (SL - 0.2) / 11
    if x > SL / 2 - 0.45:
        continue
    so.cyl(0.03, SW - 0.06, at=(x, BED + 0.06, 0), axis='z', n=6, caps=False, color='tin', shade=0.95 + 0.05 * (k % 2),
           bevel=0, jitter=0.0)
# 롤러 위 양파 몇 알
for k, x in enumerate((-0.55, -0.32, -0.1, 0.12, 0.3)):
    S.onion_ball(so, (x, BED + 0.08, 0.12 * math.sin(k * 2.1)), r=0.042, color=K.shade('onion', 0.9 + 0.05 * (k % 3)),
                 n=6, rings=4)
# 투입 깔때기(뒤 끝)와 모터 상자(앞 아래), 배출 판
so.prism([(-0.22, 0.0), (0.22, 0.0), (0.34, 0.38), (-0.34, 0.38)], SW + 0.1, at=(SL / 2 - 0.2, BED + 0.08, 0),
         color=G, shade=1.05, bevel=0.012, segs=1)
HOP_TOP = BED + 0.08 + 0.38     # 깔때기 윗면(속이 찬 프리즘이라 어두운 입구 판과 양파를 그 위에 얹는다)
so.box(0.6, SW - 0.02, 0.006, at=(SL / 2 - 0.2, HOP_TOP, 0), color=K.shade(G, 0.4), bevel=0, jitter=0.0, ao=False)
for k, (x, z) in enumerate(((-0.12, -0.2), (0.08, -0.12), (0.2, 0.15), (-0.05, 0.18), (-0.2, 0.05), (0.1, 0.02))):
    S.onion_ball(so, (SL / 2 - 0.2 + x, HOP_TOP - 0.012, z), r=0.045, color=K.shade('onion', 0.9 + 0.05 * (k % 3)), n=6,
                 rings=4)
so.box(0.42, 0.36, 0.42, at=(-SL / 2 + 0.35, 0.18, 0.0), color=G, shade=0.85, bevel=0.02)
so.cyl(0.1, 0.18, at=(-SL / 2 + 0.35, 0.39, 0.18), axis='z', n=10, color='metal', shade=0.7, bevel=0.01)
so.box(0.3, SW - 0.1, 0.03, at=(-SL / 2 - 0.08, BED - 0.08, 0), rot=(0, 0, 18), color='tin', bevel=0, jitter=0.0)
S.crate_plastic(so, (-SL / 2 - 0.15, 0.0, 0.0), yaw=90, w=0.5, d=0.36, h=0.28, color='crate', fill='onion')
# 등 틀(뒤쪽 기둥 둘 + 가로대 + 팔 둘)
LAMP_X = (-0.62, -0.17)
for x in (-0.8, 0.02):
    so.box(0.045, 0.045, 1.2 - BED, at=(x, BED, -SW / 2 - 0.02), color=G, bevel=0, jitter=0.0)
so.box(0.87, 0.05, 0.05, at=(-0.39, 1.16, -SW / 2 - 0.02), color=G, bevel=0, jitter=0.0)
for x in LAMP_X:
    so.box(0.04, SW / 2 + 0.04, 0.04, at=(x, 1.165, -SW / 4), color=G, bevel=0, jitter=0.0)
# .roller  투입부 솔 롤러(로컬 z축 회전)
roller = so.part('roller', at=(SL / 2 - 0.55, BED + 0.12, 0.0), extras={'axis': 'z', 'spinSeconds': 0.6})
roller.ground_ao = False
roller.cyl(0.07, SW - 0.1, at=(0, 0, 0), axis='z', n=6, color=K.mix('neighbor-1', 'rust', 0.4), bevel=0.006)
for k in range(3):
    a = k * 120
    roller.box(0.03, SW - 0.12, 0.05, at=(0.0, 0.0, 0.0), rot=(0, 0, a), color='straw', shade=0.9, bevel=0, jitter=0.0)
# .lamp  선별 등(갓 둘) + 상태 .off/.on
lamp = so.part('lamp', at=(0.0, 1.16, 0.0),
               extras={'lights': [LAMP_X[0], -0.15, 0.0, LAMP_X[1], -0.15, 0.0]})
lamp.ground_ao = False
for x in LAMP_X:
    lamp.cyl(0.006, 0.1, at=(x, -0.1, 0.0), n=4, color='metal', bevel=0, jitter=0.0)
    lamp.lathe([(0.03, 0.06), (0.06, 0.05), (0.12, 0.0), (0.105, 0.0), (0.04, 0.04), (0.0, 0.05)],
               at=(x, -0.16, 0.0), n=10, color=K.mix('tin', 'paper', 0.3))
off = lamp.state('off', default=True)
on = lamp.state('on')
for node, col, mat in ((off, K.mix('paper', 'concrete', 0.4), 'vc'), (on, 'glow', 'glow')):
    node.ground_ao = False
    for x in LAMP_X:
        node.sphere(0.04, at=(x, -0.15, 0.0), n=8, rings=5, color=col, mat=mat, jitter=0.0, ao=False, ao_cast=False)

# ---------------------------------------------------------------------------
# prop.coin-jar  분담금 통(탁자 왼쪽 끝, 선별기 쪽)
# ---------------------------------------------------------------------------
cj = kit.part('prop.coin-jar', at=(-0.98, TH, -0.12), extras={'slot': [0.0, 0.215, 0.0]})
cj.ground_ao = False
cj.lathe([(0.0, 0.0), (0.075, 0.0), (0.085, 0.02), (0.085, 0.16), (0.07, 0.185), (0.05, 0.19), (0.0, 0.19)], n=12,
         color='vinyl', mat='alpha', ao=False, ao_cast=False)
cj.lathe([(0.0, 0.0), (0.07, 0.0), (0.072, 0.03), (0.06, 0.06), (0.0, 0.07)], at=(0, 0.004, 0), n=10,
         color=K.mix('tin', 'crate', 0.35), shade=1.05, jitter=0.02)
for k in range(5):
    a = k * 1.3
    cj.cyl(0.018, 0.005, at=(0.035 * math.cos(a), 0.06 + 0.004 * k, 0.035 * math.sin(a)), rot=(20 * math.sin(a), 0, 15),
           n=8, color='crate' if k % 2 else 'tin', bevel=0, jitter=0.0)
cj.cyl(0.058, 0.03, at=(0, 0.19, 0), n=12, color='metal', shade=0.85, bevel=0.006)
cj.box(0.05, 0.01, 0.004, at=(0, 0.22, 0), color='soil-rich', bevel=0, jitter=0.0)
cj.box(0.1, 0.004, 0.05, at=(0, 0.06, 0.084), color='paper', bevel=0, jitter=0.0)


# ---------------------------------------------------------------------------
# 리뷰: 원판 위에 박경작(앉은 자리), 농가 인형 6, 청년(맨 뒤)
# ---------------------------------------------------------------------------
def review(k):
    # 농가 인형 6(서 있는 자세 그대로, 의자 뒤에 세워 크기만 본다)
    spots = []
    for (x, z, yaw) in SEATS[1:7]:
        dz = -0.18 if z < TABLE[2] else 0.18
        spots.append(((x, 0.0, z + dz), yaw))
    farmers = {'npc.farmer': spots}
    S.stage_context(k, chars=[('ch.park', (0.0, 0.0, 0.6), 180), ('ch.youth', (-0.4, 0.0, -1.5), 0)],
                    kit_glbs=[('kit-villagers', farmers)],
                    views=S.round_views('stage') + [
                        K.View('stage-left', 55, 25, target=(-1.2, 0.7, -0.6), span=(3.4, 2.1))])


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.meeting-table', 'prop.stool', 'prop.paper-cup', 'prop.chalkboard',
                               'prop.coin-jar']),
                    ('sorter', ['prop.sorter'])],
           after_review=review)
