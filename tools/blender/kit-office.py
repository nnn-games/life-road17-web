"""kit-office: 10번 사건 농장 사무실 소형 무대 stage.office (L9 뒤, env.interior-warm).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-office), docs/scenes/02-staging.md 1절 소형 무대·2절 10 `seed`.
원판 중심이 원점, 윗면 y 0. 실내는 앞벽·천장이 없다. 창고 안 한 칸이라 뒷벽(z -1.75)과 왼벽(x -1.84)은 세로 판자벽이고,
왼벽 앞쪽에 문간(z -0.25~0.55)이 열려 창고 바닥이 보인다. 소품은 연출 좌표에 둔다(노드 위치 = 배치).

노드
  kit-office.static        바닥(사무 칸 널마루, 문 밖 창고 콘크리트), 판자벽 둘·문틀, 외투 걸이, 철제 사물함(정면 z -0.5,
                           진료 예약표 prop.clinic-card (1.8, 1.3, -0.5) 자리), 석유 난로, 양파 나무 상자
                           extras.doorway = 문간 인형 자리(x, y, z, 방위), extras.clinicAt = 예약표 자리
  prop.office-desk         철제 책상 1.4 × 0.7 × 0.75, 중심 (-0.6, 0, 0.05). 박경작 회전 의자(뒤, 앉는 높이 0.47) 포함.
                           책상 위 펼친 장부·볼펜·계산기·서류 더미·컵. 씨앗 봉투 prop.seed-envelopes (-1.0, 0.8, 0.1) 자리는 비운다
                           extras.seat = 앉는 자리(x, y, z, 방위), extras.pen = 장부 위 펜 끝(획 시작점)
  prop.office-shelf        철제 선반 4단(왼쪽 뒤). 씨앗 자루·상자·병. 정적(extras.static)
  prop.office-coat         문 옆 걸이에 건 외투(10번 C에서 박경작이 걸치고 나간다. 숨기기용 노드)
  stage.office.window      뒷벽 창(창틀·유리 발광·창턱). 빛줄기 기준: extras.shaft(시작점·방향·폭·높이)
  stage.office.price-sheet 벽 값 종이 평면 0.42 × 0.6(앞면 UV 0..1, 주 무대 sign.price-sheet와 같은 캔버스 공유)
실행: node tools/blender/build-kit.mjs kit-office
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-office')

BACK_Z = -1.75
LEFT_X = -1.84
WALL_H = 2.4
WIN = (0.1, 0.95, 1.0, 1.75)      # 창 x0, y0, x1, y1
DOOR = (-0.25, 0.55)              # 왼벽 문간 z 범위
DOOR_H = 2.0
PLANK = K.mix('wood', 'wood-light', 0.45)
BOARDS = K.mix('wood-light', 'straw', 0.25)      # 널마루
DESK_AT = (-0.6, 0.0, 0.05)
DESK_H = 0.75
SEAT = (-0.45, 0.47, -0.62, 0)
LEATHER = K.mix('soil-rich', 'rust', 0.3)
LOCKER = K.mix('tin', 'leaf-dark', 0.25)
CLINIC_AT = (1.8, 1.3, -0.5)
DOORWAY = (-1.62, 0.0, 0.15, 90)
PRICE = (-0.55, 1.1, BACK_Z + 0.092)     # 값 종이 아래 가운데(판 뒷면, 판자 겉면 + 집게판 앞)

# ---------------------------------------------------------------------------
# kit-office.static  판자벽·문틀·사물함·난로·상자
# ---------------------------------------------------------------------------
st = kit.part('kit-office.static', extras={'static': True, 'doorway': list(DOORWAY), 'clinicAt': list(CLINIC_AT)})


def floor_col(x, z):
    if x < LEFT_X - 0.05:
        return K.mix(BOARDS, 'concrete', 0.4)
    return BOARDS


S.floor_disc(st, BOARDS, r=2.46, n=28, rings=4, var=0.06, colfn=floor_col)
# 널마루 줄눈(좌우로 긴 띠 몇 줄)
for k in range(5):
    z = BACK_Z + 0.55 + k * 0.62
    half = S.chord(z, 2.4) - 0.05
    x0 = max(-half, LEFT_X + 0.06)
    st.box(half - x0, 0.012, 0.003, at=((x0 + half) / 2, 0.004, z), color=K.shade(BOARDS, 0.8), bevel=0, jitter=0.0,
           ao=False)
# 뒷벽(판자, 창 구멍)
bx0, bx1 = -S.chord(BACK_Z) + 0.02, S.chord(BACK_Z) - 0.02
yaw_b, at_b = S.wall(st, (bx0, BACK_Z), (bx1, BACK_Z), h=WALL_H, t=0.1, bevel=0, planks=17, plank_color=PLANK,
                     holes=[(WIN[0] - bx0, WIN[1], WIN[2] - bx0, WIN[3])], color=K.shade(PLANK, 0.7),
                     trim='wood-dark')
# 왼벽(판자, 문간 구멍)
lz0 = BACK_Z + 0.05
lz1 = 0.8
yaw_l, at_l = S.wall(st, (LEFT_X, lz0), (LEFT_X, lz1), h=WALL_H, t=0.1, bevel=0, planks=11, plank_color=PLANK,
                     holes=[(DOOR[0] - lz0, 0.0, DOOR[1] - lz0, DOOR_H)], color=K.shade(PLANK, 0.7),
                     trim='wood-dark', toward=(1.0, 0.0))
for z in DOOR:
    st.box(0.14, 0.08, DOOR_H, at=(LEFT_X + 0.01, 0.0, z + (0.04 if z == DOOR[0] else -0.04)), color='wood-dark',
           bevel=0.01, segs=1, tilt=0.4)
st.box(0.14, DOOR[1] - DOOR[0], 0.09, at=(LEFT_X + 0.01, DOOR_H, (DOOR[0] + DOOR[1]) / 2), color='wood-dark',
       bevel=0.01, segs=1)
st.box(0.16, DOOR[1] - DOOR[0], 0.02, at=(LEFT_X, 0.0, (DOOR[0] + DOOR[1]) / 2), color='wood-dark', shade=0.8,
       bevel=0, jitter=0.0)
# 외투 걸이(문 옆)
HOOK = (LEFT_X + 0.06, 1.66, -0.62)
st.box(0.03, 0.03, 0.42, at=(HOOK[0], HOOK[1], HOOK[2] - 0.21), rot=(90, 0, 0), color='wood-dark', bevel=0, jitter=0.0)
for dz in (-0.12, 0.12):
    st.box(0.1, 0.018, 0.018, at=(HOOK[0] + 0.04, HOOK[1] - 0.01, HOOK[2] + dz), rot=(0, 0, -20), color='metal',
           shade=0.6, bevel=0, jitter=0.0)
# 철제 사물함(오른쪽, 정면 z -0.5): 진료 예약표가 붙는 문
LK = (1.8, 0.0, -0.74)
st.box(0.5, 0.46, 1.8, at=LK, color=LOCKER, bevel=0.012, segs=1)
for sx in (-1, 1):
    st.box(0.235, 0.012, 1.68, at=(LK[0] + sx * 0.122, 0.06, LK[2] + 0.232), color=K.shade(LOCKER, 1.07), bevel=0,
           jitter=0.0)
    st.box(0.02, 0.02, 0.16, at=(LK[0] + sx * 0.03, 0.85, LK[2] + 0.24), color='metal', shade=0.6, bevel=0, jitter=0.0)
    for k in range(3):
        st.box(0.12, 0.006, 0.012, at=(LK[0] + sx * 0.122, 1.55 + k * 0.035, LK[2] + 0.239), color=K.shade(LOCKER, 0.55),
               bevel=0, jitter=0.0, ao=False)
st.box(0.36, 0.3, 0.2, at=(LK[0] - 0.02, 1.8, LK[2]), rot=(0, -6, 0), color='crate', shade=0.72, bevel=0.006, segs=1)
# 석유 난로(창 아래)와 양파 나무 상자
S.heater(st, (0.62, 0.0, BACK_Z + 0.42), yaw=-8)
S.crate_wood(st, (1.32, 0.0, BACK_Z + 0.4), yaw=8, w=0.55, d=0.38, h=0.32, fill='onion', slats=2, fill_cols=3)

# ---------------------------------------------------------------------------
# prop.office-desk  책상 (-0.6, 0, 0.05) + 회전 의자
# ---------------------------------------------------------------------------
dk = kit.part('prop.office-desk', extras={'top': DESK_H, 'size': [1.4, 0.7, DESK_H], 'seat': list(SEAT)})
S.steel_desk(dk, DESK_AT, yaw=180, w=1.4, d=0.7, h=DESK_H, top='wood', body=K.mix('tin', 'concrete', 0.3),
             pedestal='left')
dk.box(1.3, 0.02, 0.5, at=(DESK_AT[0], 0.2, DESK_AT[2] + 0.32), color=K.mix('tin', 'concrete', 0.38), bevel=0,
       jitter=0.0)
S.office_chair(dk, (SEAT[0], 0.0, SEAT[2]), yaw=SEAT[3], color=LEATHER, h=SEAT[1])
T = DESK_H
# 펼친 장부(박경작 앞)와 볼펜
LG = (-0.4, T, -0.05)
dk.box(0.44, 0.3, 0.012, at=LG, rot=(0, -4, 0), color='navy', shade=0.8, bevel=0, jitter=0.0)
for sx in (-1, 1):
    dk.box(0.2, 0.28, 0.016, at=(LG[0] + sx * 0.105, T + 0.006, LG[2]), rot=(0, -4, sx * -3), color='paper',
           shade=0.98, bevel=0, jitter=0.0, ao=False)
PEN = (LG[0] + 0.1, T + 0.03, LG[2] + 0.02)
dk.cyl(0.005, 0.14, at=(PEN[0] - 0.06, PEN[1], PEN[2] + 0.04), axis='x', rot=(0, 30, 0), n=5, color='navy', bevel=0,
       jitter=0.0, ao=False)
dk.extras['pen'] = [round(PEN[0], 3), round(PEN[1], 3), round(PEN[2], 3)]
# 계산기, 서류 더미 둘, 필통, 컵
dk.box(0.11, 0.16, 0.025, at=(0.0, T, -0.16), rot=(0, 10, 0), color=K.mix('concrete', 'soil-dark', 0.5), bevel=0.006,
       segs=1)
dk.box(0.08, 0.04, 0.004, at=(0.0, T + 0.025, -0.21), rot=(0, 10, 0), color=K.mix('leaf', 'concrete', 0.6), bevel=0,
       jitter=0.0, ao=False)
for k, (x, z, w, d, h, yaw) in enumerate(((-1.1, -0.21, 0.21, 0.16, 0.09, 6), (-0.05, 0.22, 0.24, 0.31, 0.05, -8))):
    dk.box(w, d, h, at=(x, T, z), rot=(0, yaw, 0), color='paper', shade=0.95, bevel=0, jitter=0.01, tilt=1.5)
dk.cyl(0.035, 0.1, at=(-0.78, T, -0.24), n=8, color=K.mix('tin', 'navy', 0.2), bevel=0, jitter=0.0)
for k, (dx, dz) in enumerate(((-0.01, 0.0), (0.012, 0.008), (0.0, -0.012))):
    dk.box(0.008, 0.008, 0.08, at=(-0.78 + dx, T + 0.07, -0.24 + dz), rot=(8 * (k - 1), 0, 6 * (1 - k)),
           color=('navy', 'rust', 'leaf-dark')[k], bevel=0, jitter=0.0, ao=False)
dk.lathe([(0.0, 0.0), (0.038, 0.0), (0.042, 0.09), (0.036, 0.09), (0.0, 0.075)], at=(-0.12, T, -0.22), n=8,
         color=K.mix('paper', 'crate', 0.3))

# ---------------------------------------------------------------------------
# prop.office-shelf  철제 선반(왼쪽 뒤)
# ---------------------------------------------------------------------------
SH_AT = (-1.32, 0.0, BACK_Z + 0.25)
sh = kit.part('prop.office-shelf', at=SH_AT, extras={'static': True})
ys = S.shelf_unit(sh, (0.0, 0.0, 0.0), w=0.82, d=0.36, h=1.55, tiers=4)
# 1단: 씨앗 자루 둘(눕힘) / 2단: 초록 상자·병 / 3단: 종이 상자 / 4단: 바구니
for k, x in enumerate((-0.2, 0.18)):
    sh.sphere(0.17, at=(x, ys[0] + 0.025 + 0.066, 0.0), color=K.mix('paper', 'sack', 0.2), n=8, rings=5,
              scale=(1.05, 0.42, 0.78), shade=0.95 + 0.04 * k, jitter=0.04)
S.crate_plastic(sh, (-0.18, ys[1] + 0.025, 0.0), w=0.36, d=0.3, h=0.18, color=S.CRATE_GREEN, slots=False,
                handles=False)
for k in range(3):
    sh.lathe([(0.0, 0.0), (0.04, 0.0), (0.04, 0.15), (0.02, 0.19), (0.02, 0.21), (0.0, 0.21)],
             at=(0.12 + k * 0.09, ys[1] + 0.025, 0.02 - 0.03 * k), n=8,
             color=('leaf', 'paper', 'leaf-dark')[k], shade=0.9)
sh.box(0.34, 0.28, 0.22, at=(-0.17, ys[2] + 0.025, 0.0), color='crate', shade=0.75, bevel=0.006, segs=1)
sh.box(0.26, 0.24, 0.16, at=(0.2, ys[2] + 0.025, 0.02), rot=(0, 8, 0), color='crate', shade=0.82, bevel=0.006, segs=1)
sh.lathe([(0.0, 0.0), (0.15, 0.0), (0.17, 0.13), (0.155, 0.13), (0.0, 0.02)], at=(0.0, ys[3] + 0.025, 0.0), n=10,
         color='straw', ring_colors=['straw', K.shade('straw', 0.85), 'straw', K.shade('straw', 0.8), 'straw'])

# ---------------------------------------------------------------------------
# prop.office-coat  문 옆 걸이의 외투(정면 +x, 왼벽에 붙음)
# ---------------------------------------------------------------------------
COAT = K.mix('leaf-dark', 'soil-rich', 0.45)
ct = kit.part('prop.office-coat', at=(HOOK[0] + 0.07, HOOK[1] - 0.04, HOOK[2] - 0.08), yaw=90,
              extras={'hook': [HOOK[0] + 0.07, HOOK[1], HOOK[2] - 0.08]})
ct.ground_ao = False
ct.prism([(-0.25, -0.86), (0.25, -0.86), (0.21, -0.12), (0.12, -0.02), (-0.12, -0.02), (-0.21, -0.12)], 0.09,
         at=(0.0, 0.0, 0.0), color=COAT, bevel=0.012, segs=1)
for sx in (-1, 1):
    ct.box(0.09, 0.08, 0.62, at=(sx * 0.215, -0.72, 0.02), rot=(0, 0, sx * 4), color=K.shade(COAT, 0.88), bevel=0.01,
           segs=1)
    ct.box(0.12, 0.012, 0.1, at=(sx * 0.12, -0.7, 0.05), color=K.shade(COAT, 0.72), bevel=0, jitter=0.0, ao=False)
ct.box(0.26, 0.1, 0.07, at=(0.0, -0.07, 0.0), color=K.mix(COAT, 'soil-dark', 0.4), bevel=0.01, segs=1)
ct.box(0.012, 0.012, 0.72, at=(0.0, -0.84, 0.05), color=K.shade(COAT, 0.6), bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# stage.office.window  뒷벽 창(빛줄기 기준)
# ---------------------------------------------------------------------------
WX = (WIN[0] + WIN[2]) / 2
WW, WH = WIN[2] - WIN[0], WIN[3] - WIN[1]
SHAFT_DIR = (-0.42, -0.5, 0.76)
nrm = math.sqrt(sum(v * v for v in SHAFT_DIR))
wn = kit.part('stage.office.window', at=(WX, WIN[1], BACK_Z),
              extras={'size': [WW, WH], 'shaft': {'from': [WX, round(WIN[1] + WH / 2, 3), BACK_Z + 0.05],
                                                  'dir': [round(v / nrm, 3) for v in SHAFT_DIR],
                                                  'width': WW, 'height': WH}})
wn.ground_ao = False
wn.box(WW, 0.012, WH, at=(0, 0, -0.03), color='glow', mat='glow', bevel=0, jitter=0.0, ao=False)
FW = 0.06
for (x, y, w, h) in ((0, -FW, WW + 2 * FW, FW), (0, WH, WW + 2 * FW, FW)):
    wn.box(w, 0.14, h, at=(x, y, 0.0), color='wood-dark', bevel=0.01, segs=1)
for sx in (-1, 1):
    wn.box(FW, 0.14, WH, at=(sx * (WW / 2 + FW / 2), 0, 0.0), color='wood-dark', bevel=0.01, segs=1)
wn.box(0.04, 0.05, WH, at=(0, 0, -0.01), color='wood-dark', bevel=0, jitter=0.0)
wn.box(WW, 0.04, 0.035, at=(0, WH * 0.5, -0.01), color='wood-dark', bevel=0, jitter=0.0)
wn.box(WW + 0.2, 0.2, 0.035, at=(0, -FW - 0.035, 0.06), color='wood', bevel=0.008, segs=1)
# 창턱 위 마른 양파 두 알과 컵
for k, x in enumerate((-0.3, -0.2)):
    S.onion_ball(wn, (x, -FW, 0.1 - 0.02 * k), r=0.045, color=K.shade('onion', 0.9 + 0.06 * k), n=7, rings=5)
wn.lathe([(0.0, 0.0), (0.035, 0.0), (0.04, 0.085), (0.034, 0.085), (0.0, 0.07)], at=(0.3, -FW, 0.1), n=8,
         color='paper', shade=0.95)

# ---------------------------------------------------------------------------
# stage.office.price-sheet  벽 값 종이(캔버스 공유) + 뒤 집게판
# ---------------------------------------------------------------------------
st.box(0.5, 0.015, 0.7, at=(PRICE[0], PRICE[1] - 0.05, PRICE[2] - 0.0085), color='wood', shade=0.85, bevel=0, jitter=0.0)
st.box(0.14, 0.03, 0.05, at=(PRICE[0], PRICE[1] + 0.58, PRICE[2] + 0.012), color='metal', shade=0.7, bevel=0.005, segs=1)
ps = kit.part('stage.office.price-sheet', at=PRICE,
              extras={'canvas': [0.42, 0.6], 'center': [PRICE[0], PRICE[1] + 0.3, round(PRICE[2] + 0.002, 3)],
                      'shares': 'sign.price-sheet'})
ps.ground_ao = False
ps.plate(0.42, 0.6, at=(0, 0, 0), color='paper', thick=0.003, ao=False)

# ---------------------------------------------------------------------------
# 리뷰
# ---------------------------------------------------------------------------


def review(k):
    S.stage_context(k, chars=[('ch.park', (SEAT[0], 0.0, SEAT[2]), 0)],
                    kit_glbs=[('kit-villagers', {'npc.farmer': ((DOORWAY[0], 0.0, DOORWAY[2]), DOORWAY[3])}),
                              ('kit-farm-life', {'prop.seed-envelopes': ((-1.0, DESK_H, 0.1), 0),
                                                 'prop.seed-company-box': ((0.4, 0.0, 1.0), -10),
                                                 'prop.clinic-card': ((CLINIC_AT[0], CLINIC_AT[1] - 0.07,
                                                                       CLINIC_AT[2]), 0)})],
                    views=S.round_views('stage') + [K.View('stage-close', 25, 30, target=(-0.3, 0.9, -0.5),
                                                           span=(3.6, 2.03))])


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.office-desk', 'prop.office-shelf', 'prop.office-coat', 'stage.office.window',
                               'stage.office.price-sheet'])],
           after_review=review)
