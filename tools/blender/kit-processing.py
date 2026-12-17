"""kit-processing: 숨은 결말 가공실 소형 무대 stage.processing (L10, sky.dusk 야외).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-processing), docs/scenes/02-staging.md 1절 소형 무대·3절 숨은 결말.
원판 중심이 원점, 윗면 y 0. 뒤에 가공실 건물(3.0 × 2.0 × 2.6, 앞면 z -0.15, 문은 왼쪽, 창은 오른쪽),
왼쪽 앞에 조합 선별장 골함석 벽(열린 칸에서 품앗이 이웃이 자루를 나른다), 가운데 앞에 이름표 탁자와 병 6,
오른쪽에 소포 상자(우체부가 첫 상자를 들고 오른쪽으로 나간다). 노드 위치 = 배치.

노드
  kit-processing.static     마당 바닥(건물 앞 콘크리트, 둘레 흙), 선별장 골함석 벽(열린 칸·처마·안쪽 어둠), 양파 자루 셋,
                            소포 상자 둘(쌓음). extras.carryPath = 이웃 자루 나르기 길(선별장 칸 → 가공실 문 앞) 점 둘,
                            extras.postmanExit = 우체부 길(첫 상자 자리 → 오른쪽 밖)
  bld.processing-room       가공실 3.0 × 2.0 × 2.6(블록 허리벽, 외벽 판, 외쪽 경사 골함석 지붕, 물받이, 문 위 등, 빈 간판)
                            extras.watch = 박경작이 문간에서 지켜보는 자리(x, y, z, 방위)
    .door                   문짝(원점 = 왼쪽 경첩 아래, 닫힘이 기본). extras.hinge 'y', extras.openDeg(바깥으로 열림)
    .window-light           창 유리. 상태 .off(기본, 어두운 유리)·.on(발광). 문 안쪽 어둠 판도 함께 켠다
  prop.label-table          이름표 탁자 1.2 × 0.6 × 0.75, 중심 (0.6, 0, 0.75). 깔때기·양파 바구니
    .jars                   병 6(kit-farm-life prop.jar와 같은 꼴). extras.jars = 병 앞면 이름표 중심 6(게임 좌표)
    .tag-1 ~ .tag-6         병 앞 이름표(앞면 UV 0..1 캔버스, hidden). 청년이 0.3 s씩 붙인다
  prop.first-parcel         우체부가 들고 나가는 첫 상자 0.36 × 0.26 × 0.22, (1.45, 0, 1.0)
실행: node tools/blender/build-kit.mjs kit-processing
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-processing')

# 건물 3.0 × 2.0 × 2.6: x -1.9 ~ 1.1, z -2.15 ~ -0.15
BW, BD, BH = 3.0, 2.0, 2.6
B_CX, B_FZ = -0.4, -0.15
B_BZ = B_FZ - BD
WALL_T = 0.14
EAVE_H = 2.42                         # 앞 처마 높이(지붕 꼭대기 2.6 안팎, 뒤로 낮아진다)
DOOR = (-1.45, -0.65, 2.0)            # 문 x0, x1, 높이
WIN = (-0.15, 0.85, 1.0, 1.8)          # 창 x0, x1, y0, y1
BLOCK = K.mix('concrete', 'paper', 0.25)
SIDING = K.mix('paper', 'straw', 0.18)
ROOF = K.mix('rust', 'tin', 0.45)
KRAFT = K.mix('wood-light', 'straw', 0.4)
TAPE = K.mix('straw', 'paper', 0.45)
SHED_X = -2.05
SHED_Z = (-0.05, 1.25)
BAY = (0.2, 1.0)                       # 선별장 열린 칸 z 범위
TABLE = (0.6, 0.0, 0.75)
TW, TD, TH = 1.2, 0.6, 0.75
YOUNG = (0.6, 0.0, 0.2, 0)
FIRST = (1.45, 0.0, 1.0)

# ---------------------------------------------------------------------------
# kit-processing.static  마당·선별장 벽·자루·상자
# ---------------------------------------------------------------------------
st = kit.part('kit-processing.static',
              extras={'static': True,
                      'carryPath': [SHED_X + 0.35, 0.0, (BAY[0] + BAY[1]) / 2, (DOOR[0] + DOOR[1]) / 2, 0.0, B_FZ + 0.3],
                      'postmanExit': [FIRST[0], 0.0, FIRST[2], 3.2, 0.0, 1.3]})


def floor_col(x, z):
    if z < 0.55 and x > SHED_X + 0.1:
        return K.mix('concrete', 'soil-dry', 0.15)
    return K.mix('soil-dry', 'soil', 0.35)


S.floor_disc(st, 'soil-dry', r=2.46, n=28, rings=4, var=0.07, colfn=floor_col)
# 선별장 골함석 벽(x -2.05, 정면 +x): 열린 칸과 안쪽 어둠, 처마
SL = SHED_Z[1] - SHED_Z[0]
yaw_s, at_s = S.wall(st, (SHED_X, SHED_Z[0]), (SHED_X, SHED_Z[1]), h=2.4, t=0.06, bevel=0, color='tin',
                     holes=[(BAY[0] - SHED_Z[0], 0.0, BAY[1] - SHED_Z[0], 2.0)], wain=0, base=False, top=False,
                     toward=(0.0, 0.5))
for k in range(int(SL / 0.09)):
    z = SHED_Z[0] + 0.045 + k * 0.09
    if BAY[0] - 0.02 < z < BAY[1] + 0.02:
        st.box(0.02, 0.025, 0.4, at=(SHED_X + 0.04, 2.0, z), color='tin', shade=0.82, bevel=0, jitter=0.0, ao=False)
        continue
    st.box(0.02, 0.025, 2.4, at=(SHED_X + 0.04, 0.0, z), color='tin', shade=0.82 + 0.06 * (k % 2), bevel=0,
           jitter=0.0, ao=False)
st.box(0.1, BAY[1] - BAY[0] + 0.1, 0.08, at=(SHED_X + 0.05, 2.0, (BAY[0] + BAY[1]) / 2), color='wood-dark', bevel=0,
       jitter=0.0)
for z in BAY:
    st.box(0.1, 0.06, 2.0, at=(SHED_X + 0.05, 0.0, z), color='wood-dark', bevel=0, jitter=0.0)
# 칸 안쪽 어둠(벽 실루엣 안에 숨도록 가깝고 좁게)
st.box(0.02, BAY[1] - BAY[0] - 0.1, 1.95, at=(SHED_X - 0.12, 0.0, (BAY[0] + BAY[1]) / 2),
       color=K.mix('soil-dark', 'navy', 0.3), shade=0.6, bevel=0, jitter=0.0, ao=False)
st.box(0.45, SL + 0.1, 0.03, at=(SHED_X - 0.05, 2.4, (SHED_Z[0] + SHED_Z[1]) / 2), rot=(0, 0, -8), color=ROOF,
       shade=0.9, bevel=0, jitter=0.0)
# 선별장 칸 앞 양파 자루 셋(묶은 자루)
SACK_D = K.shade('sack', 0.62)
SACK_PROF = [(0.0, 0.0), (0.15, 0.0), (0.2, 0.06), (0.215, 0.22), (0.2, 0.38), (0.15, 0.46), (0.05, 0.5),
             (0.06, 0.56), (0.0, 0.57)]


def sack_col(k, j, r, y):
    if k >= 6:
        return K.mix('straw', 'sack', 0.3)
    return 'sack' if (k + j) % 2 == 0 else SACK_D


for k, (x, z, yaw, lean) in enumerate(((-1.72, 0.25, 10, 0), (-1.55, 0.55, -20, 0), (-1.7, 0.8, 30, 10))):
    S.lathe_vc(st, SACK_PROF, at=(x, 0.0, z), rot=(lean, yaw, 0), n=10, colfn=sack_col, sharp=70,
               dent=lambda a, y, r: r * (1.0 - 0.3 * abs(math.cos(a))), shade=0.95 + 0.05 * k)
# 소포 상자 둘(오른쪽, 쌓음)
for k, (x, y, z, yaw) in enumerate(((1.62, 0.0, 0.32, 8), (1.6, 0.22, 0.3, -4))):
    st.box(0.36, 0.26, 0.22, at=(x, y, z), rot=(0, yaw, 0), color=K.mix(KRAFT, 'wood', 0.15), bevel=0.008, segs=1,
           jitter=0.004)
    st.box(0.37, 0.05, 0.004, at=(x, y + 0.22, z), rot=(0, yaw, 0), color=TAPE, bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# bld.processing-room  가공실
# ---------------------------------------------------------------------------
WATCH = ((DOOR[0] + DOOR[1]) / 2, 0.0, B_FZ + 0.1, 25)
bd = kit.part('bld.processing-room', extras={'size': [BW, BD, BH], 'front': B_FZ, 'watch': list(WATCH)})
x0, x1 = B_CX - BW / 2, B_CX + BW / 2
# 앞벽(문·창 구멍). panel 로컬 x = 게임 x - B_CX
bd.panel(BW, EAVE_H, WALL_T, holes=[(DOOR[0] - B_CX, 0.0, DOOR[1] - B_CX, DOOR[2]),
                                    (WIN[0] - B_CX, WIN[2], WIN[1] - B_CX, WIN[3])],
         at=(B_CX, 0.0, B_FZ - WALL_T / 2), color=SIDING, bevel=0, jitter=0.002)
# 옆벽·뒷벽(지붕 경사만큼 뒤가 낮다)
BACK_H = EAVE_H - 0.35
bd.prism([(0.0, 0.0), (BD, 0.0), (BD, BACK_H), (0.0, EAVE_H)], WALL_T, at=(x1 - WALL_T / 2, 0.0, B_FZ), rot=(0, 90, 0),
         color=SIDING, bevel=0, jitter=0.0)
bd.prism([(0.0, 0.0), (BD, 0.0), (BD, BACK_H), (0.0, EAVE_H)], WALL_T, at=(x0 + WALL_T / 2, 0.0, B_FZ), rot=(0, 90, 0),
         color=SIDING, bevel=0, jitter=0.0)
bd.box(BW, WALL_T, BACK_H, at=(B_CX, 0.0, B_BZ + WALL_T / 2), color=SIDING, shade=0.9, bevel=0, jitter=0.0)
# 블록 허리벽(앞·오른쪽)과 줄눈
for (sx0, sx1) in ((x0, DOOR[0]), (DOOR[1], x1)):
    bd.box(sx1 - sx0, 0.03, 0.85, at=((sx0 + sx1) / 2, 0.0, B_FZ + 0.012), color=BLOCK, bevel=0, jitter=0.0)
    for y in (0.28, 0.56):
        bd.box(sx1 - sx0, 0.006, 0.012, at=((sx0 + sx1) / 2, y, B_FZ + 0.03), color=K.shade(BLOCK, 0.75), bevel=0,
               jitter=0.0, ao=False)
bd.box(0.03, BD, 0.85, at=(x1 + 0.012, 0.0, B_FZ - BD / 2), color=BLOCK, bevel=0, jitter=0.0)
for (cx, w) in ((x0 + 0.04, 0.08), (x1 - 0.04, 0.08)):
    bd.box(w, 0.08, EAVE_H, at=(cx, 0.0, B_FZ + 0.02), color='wood-dark', bevel=0, jitter=0.0)
# 지붕: 외쪽 경사(앞 처마 2.3 → 뒤 1.95), 골 무늬, 처마 판, 물받이·홈통
SLOPE = math.degrees(math.atan2(EAVE_H - BACK_H, BD))
RL = math.hypot(BD, EAVE_H - BACK_H) + 0.45
RZ = B_FZ - BD / 2 + 0.07                                   # 지붕판 가운데(앞 0.3, 뒤 0.15 내밈)
RY = EAVE_H + 0.02 - (B_FZ - RZ) * math.tan(math.radians(SLOPE))
bd.box(BW + 0.3, RL, 0.04, at=(B_CX, RY, RZ), rot=(-SLOPE, 0, 0), color=ROOF, bevel=0, jitter=0.0)
for k in range(12):
    x = x0 - 0.1 + k * (BW + 0.2) / 11
    bd.box(0.03, RL, 0.02, at=(x, RY + 0.04, RZ), rot=(-SLOPE, 0, 0), color=K.shade(ROOF, 0.85),
           bevel=0, jitter=0.0, ao=False)
FRONT_Y = RY + (B_FZ + 0.29 - RZ) * math.tan(math.radians(SLOPE))      # 앞 처마 끝 지붕 밑면 높이
bd.box(BW + 0.3, 0.03, 0.12, at=(B_CX, FRONT_Y - 0.06, B_FZ + 0.29), color='wood-dark', bevel=0, jitter=0.0)
bd.cyl(0.04, BW + 0.3, at=(B_CX, FRONT_Y - 0.1, B_FZ + 0.34), axis='x', n=6, color='tin', shade=0.9, bevel=0, jitter=0.0)
bd.cyl(0.03, FRONT_Y - 0.1, at=(x1 + 0.12, 0.0, B_FZ + 0.34), n=6, color='tin', shade=0.85, bevel=0, jitter=0.0)
# 문틀·계단·문 위 등·빈 간판
for x in (DOOR[0] - 0.04, DOOR[1] + 0.04):
    bd.box(0.08, 0.18, DOOR[2], at=(x, 0.0, B_FZ), color='wood-dark', bevel=0.008, segs=1)
bd.box(DOOR[1] - DOOR[0] + 0.16, 0.18, 0.08, at=((DOOR[0] + DOOR[1]) / 2, DOOR[2], B_FZ), color='wood-dark',
       bevel=0.008, segs=1)
bd.box(DOOR[1] - DOOR[0] + 0.3, 0.36, 0.1, at=((DOOR[0] + DOOR[1]) / 2, 0.0, B_FZ + 0.16), color=BLOCK, shade=0.9,
       bevel=0.01, segs=1)
LAMP = ((DOOR[0] + DOOR[1]) / 2, DOOR[2] + 0.12, B_FZ + 0.02)
bd.box(0.04, 0.16, 0.04, at=LAMP, color='metal', shade=0.6, bevel=0, jitter=0.0)
bd.lathe([(0.0, 0.08), (0.03, 0.08), (0.08, 0.0), (0.07, 0.0), (0.0, 0.05)], at=(LAMP[0], LAMP[1] - 0.06, LAMP[2] + 0.14),
         n=8, color=K.mix('leaf-dark', 'tin', 0.5))
bd.box(0.9, 0.03, 0.22, at=(WIN[0] + 0.5, EAVE_H - 0.34, B_FZ + 0.015), color='wood', bevel=0.006, segs=1)
# 창틀·창턱
for (x, y, w, h) in ((((WIN[0] + WIN[1]) / 2), WIN[2] - 0.05, WIN[1] - WIN[0] + 0.1, 0.05),
                     (((WIN[0] + WIN[1]) / 2), WIN[3], WIN[1] - WIN[0] + 0.1, 0.05)):
    bd.box(w, 0.18, h, at=(x, y, B_FZ - 0.02), color='wood-dark', bevel=0.006, segs=1)
for x in (WIN[0] - 0.025, WIN[1] + 0.025):
    bd.box(0.05, 0.18, WIN[3] - WIN[2], at=(x, WIN[2], B_FZ - 0.02), color='wood-dark', bevel=0.006, segs=1)
bd.box(0.04, 0.04, WIN[3] - WIN[2], at=((WIN[0] + WIN[1]) / 2, WIN[2], B_FZ - 0.04), color='wood-dark', bevel=0,
       jitter=0.0)
bd.box(WIN[1] - WIN[0] + 0.2, 0.16, 0.04, at=((WIN[0] + WIN[1]) / 2, WIN[2] - 0.09, B_FZ + 0.05), color=BLOCK,
       bevel=0.006, segs=1)
# .door  문짝(왼쪽 경첩, 바깥으로 열림)
DW = DOOR[1] - DOOR[0] - 0.02
door = bd.part('door', at=(DOOR[0] + 0.01, 0.0, B_FZ - 0.02), extras={'hinge': 'y', 'openDeg': -100, 'width': DW})
door.ground_ao = False
door.box(DW, 0.04, DOOR[2] - 0.02, at=(DW / 2, 0.01, 0.0), color=K.mix('leaf-dark', 'tin', 0.4), bevel=0.006, segs=1)
for (y, h) in ((0.15, 0.75), (1.05, 0.8)):
    door.box(DW - 0.14, 0.012, h, at=(DW / 2, y, 0.024), color=K.mix('leaf-dark', 'tin', 0.5), bevel=0, jitter=0.0,
             ao=False)
door.box(0.025, 0.05, 0.12, at=(DW - 0.08, 0.95, 0.04), color='metal', shade=0.7, bevel=0, jitter=0.0, ao=False)
# .window-light  창 유리 .off(기본)/.on(발광) + 문 안쪽 불빛 판
wl = bd.part('window-light', at=((WIN[0] + WIN[1]) / 2, WIN[2], B_FZ - 0.06),
             extras={'size': [WIN[1] - WIN[0], WIN[3] - WIN[2]]})
wl.ground_ao = False
for name, col, mat, default in (('off', K.mix('navy', 'concrete', 0.45), 'vc', True), ('on', 'glow', 'glow', False)):
    s_ = wl.state(name, default=default)
    s_.ground_ao = False
    s_.box(WIN[1] - WIN[0], 0.012, WIN[3] - WIN[2], at=(0, 0, 0), color=col, mat=mat, bevel=0, jitter=0.0, ao=False,
           ao_cast=False)
    s_.box(DOOR[1] - DOOR[0] + 0.5, 0.012, DOOR[2] + 0.2,
           at=((DOOR[0] + DOOR[1]) / 2 - (WIN[0] + WIN[1]) / 2, -WIN[2], -0.5),
           color=K.shade(col, 0.55) if name == 'off' else K.mix('glow', 'crate', 0.35), mat=mat, bevel=0, jitter=0.0,
           ao=False, ao_cast=False)

# ---------------------------------------------------------------------------
# prop.label-table  이름표 탁자 (0.6, 0, 0.75) + 병 6 + 이름표 6
# ---------------------------------------------------------------------------
JAR_X = [-0.45 + 0.18 * k for k in range(6)]
JAR_Z = 0.05
JAR_LABEL = [(TABLE[0] + x, TH + 0.045 + 0.025, TABLE[2] + JAR_Z + 0.0495) for x in JAR_X]
lt = kit.part('prop.label-table', at=TABLE,
              extras={'top': TH, 'size': [TW, TD, TH], 'young': list(YOUNG),
                      'jars': [round(v, 3) for p in JAR_LABEL for v in p]})
lt.box(TW, TD, 0.04, at=(0, TH - 0.04, 0), color='wood-light', bevel=0.01, segs=1)
for sx in (-1, 1):
    for sz in (-1, 1):
        lt.box(0.05, 0.05, TH - 0.04, at=(sx * (TW / 2 - 0.06), 0, sz * (TD / 2 - 0.06)), color='wood', bevel=0,
               jitter=0.0)
lt.box(TW - 0.16, TD - 0.16, 0.025, at=(0, 0.18, 0), color='wood', shade=0.9, bevel=0, jitter=0.0)
# 아래 선반: 빈 병 상자 / 탁자 위: 깔때기·양파 바구니·이름표 묶음(빈 종이)
lt.box(0.4, 0.3, 0.12, at=(-0.3, 0.205, 0.0), color=K.mix(KRAFT, 'wood', 0.15), bevel=0.006, segs=1)
lt.lathe([(0.0, 0.0), (0.012, 0.0), (0.012, 0.05), (0.07, 0.11), (0.065, 0.11), (0.0, 0.06)], at=(0.47, TH, -0.18), n=8,
         color='tin', shade=0.95)
lt.lathe([(0.0, 0.0), (0.11, 0.0), (0.14, 0.08), (0.13, 0.08), (0.0, 0.03)], at=(-0.42, TH, -0.17), n=10,
         color='straw', ring_colors=['straw', K.shade('straw', 0.85), 'straw', K.shade('straw', 0.8), 'straw'])
for k, (x, z) in enumerate(((-0.46, -0.19), (-0.39, -0.14), (-0.42, -0.2))):
    S.onion_ball(lt, (x, TH + 0.04 + 0.03 * (k == 2), z), r=0.045, color=K.shade('onion', 0.9 + 0.05 * k), n=6, rings=4)
lt.box(0.1, 0.07, 0.02, at=(0.25, TH, -0.18), rot=(0, 12, 0), color='paper', bevel=0, jitter=0.0, ao=False)
# .jars  병 6(prop.jar와 같은 꼴)
AMBER = K.mix('onion', 'crate', 0.35)
jr = lt.part('jars')
jr.ground_ao = False
for x in JAR_X:
    jr.lathe([(0.0, 0.0), (0.042, 0.0), (0.048, 0.01), (0.05, 0.13), (0.04, 0.16), (0.03, 0.17), (0.0, 0.17)],
             at=(x, TH, JAR_Z), n=10,
             ring_colors=[K.shade(AMBER, 0.8), K.shade(AMBER, 0.8), AMBER, K.mix(AMBER, 'paper', 0.2),
                          K.mix(AMBER, 'paper', 0.35), K.mix(AMBER, 'paper', 0.35), K.mix(AMBER, 'paper', 0.35)])
    jr.cyl(0.034, 0.032, at=(x, TH + 0.168, JAR_Z), n=10, color='tin', bevel=0, jitter=0.0)
# .tag-1 ~ .tag-6  병 앞 이름표(캔버스, hidden)
for k, x in enumerate(JAR_X):
    tg = lt.part(f'tag-{k + 1}', at=(x, TH + 0.045, JAR_Z + 0.0495), extras={'canvas': [0.06, 0.05], 'hidden': True})
    tg.ground_ao = False
    tg.plate(0.06, 0.05, color='paper', thick=0.0015, ao=False)

# ---------------------------------------------------------------------------
# prop.first-parcel  첫 상자 (1.45, 0, 1.0)
# ---------------------------------------------------------------------------
fp = kit.part('prop.first-parcel', at=FIRST, yaw=-14, extras={'size': [0.36, 0.26, 0.22]})
fp.box(0.36, 0.26, 0.22, color=K.mix(KRAFT, 'wood', 0.15), bevel=0.008, segs=1, jitter=0.004)
fp.box(0.37, 0.05, 0.004, at=(0, 0.22, 0), color=TAPE, bevel=0, jitter=0.0)
for s_ in (-1, 1):
    fp.box(0.004, 0.05, 0.08, at=(s_ * 0.182, 0.142, 0), color=TAPE, bevel=0, jitter=0.0)
fp.box(0.12, 0.09, 0.002, at=(-0.08, 0.224, 0.06), color='paper', bevel=0, jitter=0.0)


# ---------------------------------------------------------------------------
# 리뷰: 문 열림·창 불 켬 상태로 맥락 렌더(기본 상태는 34·front)
# ---------------------------------------------------------------------------
def review(k):
    import bpy
    door_o = k.nodes['bld.processing-room.door'].obj
    on_o = k.nodes['bld.processing-room.window-light.on'].obj
    off_o = k.nodes['bld.processing-room.window-light.off'].obj
    rz0 = door_o.rotation_euler.z
    door_o.rotation_euler.z = rz0 + math.radians(-100)   # 문 열림(openDeg) 상태로 본다
    for c in [on_o] + list(on_o.children_recursive):
        c.hide_render = False
    for c in [off_o] + list(off_o.children_recursive):
        c.hide_render = True
    tags = []
    for i in range(6):
        o = k.nodes[f'prop.label-table.tag-{i + 1}'].obj
        if i < 3:
            o.hide_render = False
            tags.append(o)
    bpy.context.view_layer.update()
    S.stage_context(k, chars=[('ch.park', (WATCH[0], 0.0, WATCH[2] + 0.1), WATCH[3]),
                              ('ch.youth', (YOUNG[0], 0.0, YOUNG[2]), YOUNG[3]),
                              ('ch.postman', (2.0, 0.0, 1.05), 90)],
                    kit_glbs=[('kit-villagers', {'npc.neighbor-1': ((-1.45, 0.0, 0.95), 215),
                                                 'npc.neighbor-2': ((-1.0, 0.0, 0.6), 200)})],
                    views=S.round_views('stage') + [K.View('stage-close', 25, 30, target=(0.1, 0.9, 0.2),
                                                           span=(3.6, 2.03))])
    door_o.rotation_euler.z = rz0
    for c in [on_o] + list(on_o.children_recursive):
        c.hide_render = True
    for c in [off_o] + list(off_o.children_recursive):
        c.hide_render = False
    for o in tags:
        o.hide_render = True
    bpy.context.view_layer.update()


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.label-table', 'prop.first-parcel'])],
           after_review=review)
