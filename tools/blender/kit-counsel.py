"""kit-counsel: 9번 사건 상담실 소형 무대 stage.counsel (L9, env.interior-dusk).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-counsel), docs/scenes/02-staging.md 1절 소형 무대·2절 09 `solar`.
원판 중심이 원점, 윗면 y 0. 실내는 앞벽·천장이 없다. 상담실은 뒷벽(z -1.75, 해 질 녘 창)과 왼벽(x -1.85),
오른쪽은 문틀(x 1.1)로 열려 회관 복도(복도 판 z -0.68, 게시판·긴 의자)로 이어진다. 소품은 연출 좌표에 둔다(노드 위치 = 배치).

노드
  kit-counsel.static   바닥(상담실 리놀륨, 복도 밝은 타일), 뒷벽·창·블라인드·그림, 왼벽·낮은 장·서류철·빈 포스터·화분,
                       서류 캐비닛, 문틀과 복도 판(징두리), 복도 긴 의자, 말뚝 모형 곁탁자 (-1.0, 0, 0)
                       extras.bench = 복도 긴 의자 두 자리(x, 앉는 높이, z, 방위), extras.young = 청년 자리 (1.6, 0, 0.4)
  prop.counsel-desk    철제 책상 1.4 × 0.7 × 0.75, (0, 0). 업체 사람 회전 의자(뒤)와 손님 의자 둘(앞) 포함.
                       책상 위 전화·서류함·필통·스탠드(갓 안 발광)·서류철·빈 서류 묶음.
                       extras.seats = 자리(x, 앉는 높이, z, 방위) 평탄 목록. 0번 업체 사람, 1·2번 손님
  prop.stake-model     경계 말뚝 모형 0.5 × 0.35(밭 축소판), 곁탁자 위 (-1.0, 0.73, 0.0)
    .stakes            동쪽 절반 둘레 작은 말뚝 10. 원점 = 모형 윗면. extras.downY(숨김 높이)로 코드가 솟게 한다
  prop.bizcard         명함 0.09 × 0.055 × 0.003(앞면 UV 0..1, 글씨 없음), 원점 = 명함 중심 (0.1, 0.752, 0.2).
                       광택 재질은 런타임이 입힌다(extras.gloss)
  prop.notice-board    회관 게시판 1.2 × 0.9(복도 판, 원점 = 아래 가운데 (1.9, 0.85, -0.62)). 빈 종이 셋
    .surface           코르크 면(앞면 UV 0..1, tex.cork 캔버스)
    .pins              압정 6(미리보기 반짝임). extras.noteAt = 쪽지 prop.notice-note를 붙일 자리(게임 좌표)
실행: node tools/blender/build-kit.mjs kit-counsel
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-counsel')

BACK_Z = -1.75
LEFT_X = -1.85
DOOR_X = 1.1                 # 상담실 오른쪽 문틀 선
CORR_Z = -0.68               # 복도 판(앞면 z -0.62)
WALL_H = 2.4
WIN = (-0.95, 0.95, 0.65, 1.8)   # 뒷벽 창 x0, y0, x1, y1
DOOR = (-0.6, 0.24)          # 문틀 z 범위
DESK_H = 0.75
LEATHER = K.mix('soil-rich', 'rust', 0.35)
CHROME = K.mix('metal', 'paper', 0.3)
HALL = K.mix('leaf-dark', 'concrete', 0.6)       # 회관 복도 징두리
CORR_FLOOR = K.mix('paper', 'concrete', 0.55)
YOUNG = (1.6, 0.0, 0.4)
BENCH = [(1.55, 0.44, -0.4, 0), (2.1, 0.44, -0.4, 0)]

# ---------------------------------------------------------------------------
# kit-counsel.static  방 껍데기·복도 판·고정 가구
# ---------------------------------------------------------------------------
st = kit.part('kit-counsel.static', extras={'static': True, 'bench': [v for b in BENCH for v in b],
                                            'young': list(YOUNG)})


def floor_col(x, z):
    if x > DOOR_X - 0.02 and z > CORR_Z:
        return CORR_FLOOR
    return S.LINO


S.floor_disc(st, S.LINO, r=2.46, n=28, rings=4, var=0.05, colfn=floor_col)
# 뒷벽(왼 가장자리 ~ 문틀 선): 창 구멍
bx0 = -S.chord(BACK_Z) + 0.02
yaw_b, at_b = S.wall(st, (bx0, BACK_Z), (DOOR_X + 0.06, BACK_Z), h=WALL_H, t=0.12, bevel=0,
                     holes=[(WIN[0] - bx0, WIN[1], WIN[2] - bx0, WIN[3])], wain=0.85,
                     wain_color=K.mix('wood', 'concrete', 0.3))
_, Lb, _, sgn_b = S.wall_yaw((bx0, BACK_Z), (DOOR_X + 0.06, BACK_Z))
S.frame_hole(st, at_b, yaw_b, WIN[0] - bx0, WIN[1], WIN[2] - bx0, WIN[3], Lb, sgn_b, color='wood-dark')
st.box(WIN[2] - WIN[0], 0.012, WIN[3] - WIN[1], at=((WIN[0] + WIN[2]) / 2, WIN[1], BACK_Z - 0.02), color='glow',
       mat='glow', bevel=0, jitter=0.0, ao=False)
for x in (WIN[0] + (WIN[2] - WIN[0]) / 3, WIN[0] + 2 * (WIN[2] - WIN[0]) / 3):
    st.box(0.04, 0.05, WIN[3] - WIN[1], at=(x, WIN[1], BACK_Z), color='wood-dark', bevel=0, jitter=0.0)
# 블라인드(위 1/4을 내린 상태)
for k in range(5):
    st.box(WIN[2] - WIN[0] - 0.02, 0.05, 0.02, at=((WIN[0] + WIN[2]) / 2, WIN[3] - 0.05 - k * 0.042, BACK_Z + 0.07),
           rot=(-25, 0, 0), color=K.mix('paper', 'tin', 0.35), bevel=0, jitter=0.0, ao=False)
st.box(WIN[2] - WIN[0] + 0.06, 0.07, 0.05, at=((WIN[0] + WIN[2]) / 2, WIN[3] - 0.01, BACK_Z + 0.07), color='tin',
       bevel=0, jitter=0.0)
# 왼벽(뒤 모서리 ~ z 0.45)
yaw_l, at_l = S.wall(st, (LEFT_X, BACK_Z + 0.06), (LEFT_X, 0.45), h=WALL_H, t=0.12, bevel=0, wain=0.85,
                     wain_color=K.mix('wood', 'concrete', 0.3), toward=(1.0, 0.0))
# 오른쪽: 문틀 뒤 벽 조각(복도 판 뒤로 가려진다)과 문틀·인방 위 벽
st.box(0.12, CORR_Z - BACK_Z, WALL_H, at=(DOOR_X, 0.0, (CORR_Z + BACK_Z) / 2), color=S.PLASTER, bevel=0,
       jitter=0.0)
for z in DOOR:
    st.box(0.16, 0.09, 2.08, at=(DOOR_X, 0.0, z), color='wood-dark', bevel=0.012, segs=1, tilt=0.4)
st.box(0.16, DOOR[1] - DOOR[0] + 0.09, 0.1, at=(DOOR_X, 2.04, (DOOR[0] + DOOR[1]) / 2), color='wood-dark',
       bevel=0.012, segs=1)
st.box(0.12, DOOR[1] - DOOR[0] + 0.1, WALL_H - 2.14, at=(DOOR_X, 2.14, (DOOR[0] + DOOR[1]) / 2), color=S.PLASTER,
       bevel=0, jitter=0.0)
st.box(0.14, DOOR[1] - DOOR[0], 0.012, at=(DOOR_X, 0.0, (DOOR[0] + DOOR[1]) / 2), color='metal', shade=0.8, bevel=0,
       jitter=0.0, ao=False)
# 복도 판(z -0.68, 문틀 ~ 오른 가장자리): 회관 징두리
cx1 = S.chord(CORR_Z) - 0.02
S.wall(st, (DOOR_X - 0.06, CORR_Z), (cx1, CORR_Z), h=WALL_H, t=0.12, bevel=0, wain=0.8, wain_color=HALL,
       trim=K.shade(HALL, 0.7), toward=(1.8, 0.5))
# 복도 긴 의자(게시판 아래, 대기 의자 가죽)
BX = (BENCH[0][0] + BENCH[1][0]) / 2
st.box(1.05, 0.4, 0.07, at=(BX, 0.37, BENCH[0][2]), color=LEATHER, bevel=0.02, segs=1)
for sx in (-1, 1):
    st.box(0.04, 0.34, 0.37, at=(BX + sx * 0.45, 0.0, BENCH[0][2]), color=CHROME, bevel=0, jitter=0.0)
st.box(0.94, 0.03, 0.03, at=(BX, 0.12, BENCH[0][2]), color=CHROME, bevel=0, jitter=0.0)
# 서류 캐비닛(뒷벽 오른쪽)과 위 상자
FC = (0.86, 0.0, BACK_Z + 0.34)
FC_BODY = K.mix('tin', 'paper', 0.25)
st.box(0.45, 0.55, 1.3, at=FC, color=FC_BODY, bevel=0.015, segs=1)
for k in range(4):
    y = 0.07 + k * 0.3
    st.box(0.39, 0.012, 0.26, at=(FC[0], y, FC[2] + 0.278), color=K.shade(FC_BODY, 1.08), bevel=0, jitter=0.0)
    st.box(0.12, 0.02, 0.025, at=(FC[0], y + 0.19, FC[2] + 0.29), color='metal', shade=0.7, bevel=0, jitter=0.0)
st.box(0.34, 0.3, 0.16, at=(FC[0] - 0.02, 1.3, FC[2]), rot=(0, 6, 0), color='crate', shade=0.75, bevel=0.006, segs=1)
# 그림 액자(창 왼쪽, 밭 풍경을 색 띠로만)
PIC = (-1.35, 1.25, BACK_Z + 0.07)
st.box(0.5, 0.03, 0.38, at=PIC, color='wood-dark', bevel=0, jitter=0.0)
for (y, h, c) in ((0.04, 0.1, 'leaf'), (0.14, 0.06, 'leaf-dark'), (0.2, 0.14, K.mix('glow', 'navy', 0.25))):
    st.box(0.44, 0.006, h, at=(PIC[0], PIC[1] + y, PIC[2] + 0.018), color=c, bevel=0, jitter=0.0, ao=False)
# 왼벽: 낮은 장, 서류철, 빈 포스터(초록 반원 상징만), 화분
CAB = (LEFT_X + 0.27, 0.0, -0.85)
st.box(0.4, 1.2, 0.8, at=CAB, color=FC_BODY, bevel=0.015, segs=1)
for k, z in enumerate((-0.3, 0.3)):
    st.box(0.012, 0.56, 0.66, at=(CAB[0] + 0.2, 0.07, CAB[2] + z), color=K.shade(FC_BODY, 1.08), bevel=0, jitter=0.0)
    st.box(0.02, 0.02, 0.12, at=(CAB[0] + 0.21, 0.4, CAB[2] + z * 0.12), color='metal', shade=0.6, bevel=0,
           jitter=0.0)
for k in range(5):
    st.box(0.24, 0.05, 0.3, at=(CAB[0] - 0.02, 0.8, CAB[2] - 0.5 + k * 0.06),
           color=('navy', 'navy', K.mix('navy', 'paper', 0.3), 'leaf-dark', 'navy')[k], shade=0.9, bevel=0,
           jitter=0.0, tilt=1.0)
st.box(0.3, 0.24, 0.1, at=(CAB[0], 0.8, CAB[2] + 0.3), rot=(0, 8, 0), color='paper', shade=0.95, bevel=0, jitter=0.0)
POS = (LEFT_X + 0.07, 1.3, CAB[2])
st.box(0.02, 0.62, 0.5, at=POS, color=K.mix('paper', 'chalk', 0.3), bevel=0, jitter=0.0)
st.cyl(0.12, 0.012, at=(POS[0] + 0.012, POS[1] + 0.27, POS[2]), axis='x', n=12, color='leaf-dark', bevel=0,
       jitter=0.0, ao=False)
st.box(0.008, 0.5, 0.05, at=(POS[0] + 0.012, POS[1] + 0.07, POS[2]), rot=(4, 0, 0), color='leaf', bevel=0, jitter=0.0,
       ao=False)
PL = (-1.5, 0.0, 0.15)
st.lathe([(0.0, 0.0), (0.13, 0.0), (0.16, 0.3), (0.15, 0.3), (0.0, 0.28)], at=PL, n=8, color=K.mix('paper', 'concrete', 0.3))
for k, (dx, dy, dz, r) in enumerate(((0.0, 0.62, 0.0, 0.22), (0.08, 0.92, -0.05, 0.17), (-0.07, 0.8, 0.07, 0.16))):
    st.blob(r, at=(PL[0] + dx, dy, PL[2] + dz), color=('leaf-dark', 'leaf', 'leaf-dark')[k], subdiv=1, noise_amp=0.3,
            scale=(1.0, 1.3, 1.0), shade=0.9 + 0.08 * k)
st.cyl(0.02, 0.4, at=(PL[0], 0.28, PL[2]), n=5, color='wood-dark', bevel=0, jitter=0.0)
# 말뚝 모형 곁탁자 (-1.0, 0, 0.0)
SIDE = (-1.0, 0.0, 0.0)
st.box(0.62, 0.45, 0.035, at=(SIDE[0], 0.695, SIDE[2]), color='wood', bevel=0.008, segs=1)
for sx in (-1, 1):
    for sz in (-1, 1):
        st.box(0.035, 0.035, 0.695, at=(SIDE[0] + sx * 0.27, 0.0, SIDE[2] + sz * 0.18), color='wood-dark', bevel=0,
               jitter=0.0)

# ---------------------------------------------------------------------------
# prop.counsel-desk  책상 (0, 0) + 의자 셋
# ---------------------------------------------------------------------------
SEATS = [(0.0, 0.47, -0.62, 0), (-0.36, 0.45, 0.74, 180), (0.38, 0.45, 0.76, 186)]
dk = kit.part('prop.counsel-desk', extras={'top': DESK_H, 'size': [1.4, 0.7, DESK_H],
                                           'seats': [v for s in SEATS for v in s]})
S.steel_desk(dk, (0.0, 0.0, 0.0), yaw=180, w=1.4, d=0.7, h=DESK_H, top='wood', body=K.mix('tin', 'concrete', 0.35))
# 앞 가림판(손님 쪽 전면)
dk.box(1.3, 0.02, 0.5, at=(0.0, 0.2, 0.32), color=K.mix('tin', 'concrete', 0.42), bevel=0, jitter=0.0)
S.office_chair(dk, (SEATS[0][0], 0.0, SEATS[0][2]), yaw=0, color=LEATHER, h=0.47)
for (x, _, z, yaw) in SEATS[1:]:
    S.chair(dk, (x, 0.0, z), yaw=yaw, seat=LEATHER, frame=CHROME, back=0.42)
# 책상 위: 전화, 서류함 2단, 필통, 스탠드, 서류철, 빈 서류 묶음(9번 '서류')
T = DESK_H
dk.box(0.17, 0.2, 0.05, at=(0.45, T, -0.12), rot=(0, -10, 0), color=K.mix('concrete', 'soil-dark', 0.5), bevel=0.01,
       segs=1)
dk.box(0.2, 0.055, 0.04, at=(0.45, T + 0.05, -0.12), rot=(0, -10, 0), color=K.mix('concrete', 'soil-dark', 0.6),
       bevel=0.01, segs=1)
for k in range(2):
    dk.box(0.26, 0.34, 0.012, at=(-0.48, T + k * 0.07, -0.13), color='metal', shade=0.8, bevel=0, jitter=0.0)
    dk.box(0.24, 0.3, 0.03, at=(-0.48, T + 0.012 + k * 0.07, -0.13), color='paper', shade=0.95, bevel=0, jitter=0.0)
for sx in (-1, 1):
    dk.box(0.012, 0.34, 0.13, at=(-0.48 + sx * 0.125, T, -0.13), color='metal', shade=0.75, bevel=0, jitter=0.0)
dk.cyl(0.035, 0.1, at=(-0.2, T, -0.24), n=8, color=K.mix('metal', 'navy', 0.3), bevel=0, jitter=0.0)
for k, (dx, dz) in enumerate(((-0.01, 0.0), (0.012, 0.008), (0.0, -0.012))):
    dk.box(0.008, 0.008, 0.08, at=(-0.2 + dx, T + 0.07, -0.24 + dz), rot=(8 * (k - 1), 0, 6 * (1 - k)),
           color=('navy', 'neighbor-1', 'paper')[k], bevel=0, jitter=0.0, ao=False)
# 스탠드: 받침, 팔 두 마디, 갓(안쪽 발광)
LP = (0.6, T, -0.27)
dk.cyl(0.07, 0.02, at=LP, n=10, color='metal', shade=0.6, bevel=0, jitter=0.0)
dk.box(0.02, 0.02, 0.34, at=(LP[0], T + 0.02, LP[2]), rot=(14, 0, 0), color='metal', shade=0.6, bevel=0, jitter=0.0)
ARM_TOP = (LP[0], T + 0.02 + 0.34 * math.cos(math.radians(14)), LP[2] + 0.34 * math.sin(math.radians(14)))
dk.box(0.02, 0.02, 0.2, at=ARM_TOP, rot=(100, 0, 0), color='metal', shade=0.6, bevel=0, jitter=0.0)
ARM_END = (ARM_TOP[0], ARM_TOP[1] + 0.2 * math.cos(math.radians(100)), ARM_TOP[2] + 0.2 * math.sin(math.radians(100)))
SH = (ARM_END[0], ARM_END[1] - 0.1, ARM_END[2])
dk.lathe([(0.0, 0.12), (0.03, 0.12), (0.05, 0.08), (0.09, 0.0), (0.085, 0.0), (0.0, 0.07)], at=SH, n=10,
         color=K.mix('leaf-dark', 'metal', 0.4), shade=0.9)
dk.sphere(0.03, at=(SH[0], SH[1] + 0.02, SH[2]), color='glow', mat='glow', n=6, rings=4, ao=False, ao_cast=False)
# 서류철 셋(세움)과 빈 서류 묶음
for k in range(3):
    dk.box(0.05, 0.26, 0.3, at=(0.17 + k * 0.055, T, -0.26), color=('navy', K.mix('navy', 'paper', 0.25), 'navy')[k],
           shade=0.92, bevel=0, jitter=0.0)
dk.box(0.33, 0.25, 0.01, at=(-0.2, T, 0.06), rot=(0, 8, 0), color='navy', shade=0.85, bevel=0, jitter=0.0)
dk.box(0.29, 0.21, 0.012, at=(-0.2, T + 0.008, 0.06), rot=(0, 11, 0), color='paper', bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# prop.stake-model  경계 말뚝 모형 0.5 × 0.35 (-1.0, 0.73, 0.0)
# ---------------------------------------------------------------------------
MW, MD, MT = 0.5, 0.35, 0.04
sm = kit.part('prop.stake-model', at=(SIDE[0], 0.73, SIDE[2]), yaw=8, extras={'size': [MW, MD], 'surface': MT})
sm.ground_ao = False
sm.box(MW, MD, MT - 0.01, at=(0, 0, 0), color='wood', shade=0.9, bevel=0.006, segs=1)
sm.box(MW - 0.03, MD - 0.03, 0.012, at=(0, MT - 0.012, 0), color='soil', bevel=0, jitter=0.0, ao=False)
# 이랑 6줄(초록 띠)과 둑길, 창고 덩이
for k in range(6):
    z = -MD / 2 + 0.05 + k * 0.05
    sm.box(MW - 0.1, 0.022, 0.008, at=(-0.02, MT, z), color='leaf' if k % 2 else 'leaf-dark', bevel=0, jitter=0.0,
           ao=False)
sm.box(0.03, MD - 0.03, 0.004, at=(MW / 2 - 0.045, MT, 0.0), color='soil-dry', bevel=0, jitter=0.0, ao=False)
sm.box(0.06, 0.05, 0.04, at=(-MW / 2 + 0.06, MT, -MD / 2 + 0.05), color='tin', bevel=0, jitter=0.0)
sm.prism([(-0.035, 0.0), (0.035, 0.0), (0.0, 0.025)], 0.06, at=(-MW / 2 + 0.06, MT + 0.04, -MD / 2 + 0.05 - 0.03),
         color='rust', bevel=0, jitter=0.0)
# .stakes  동쪽 절반(x 0 ~ +0.21) 둘레 말뚝 10
SK_H = 0.045
stk = sm.part('stakes', at=(0.0, MT, 0.0), extras={'count': 10, 'height': SK_H, 'downY': round(MT - SK_H - 0.002, 3),
                                                   'upY': MT})
stk.ground_ao = False
pts = [(0.0, -0.13), (0.0, -0.045), (0.0, 0.045), (0.0, 0.13), (0.07, -0.13), (0.14, -0.13), (0.21, -0.13),
       (0.07, 0.13), (0.14, 0.13), (0.21, 0.13)]
for (x, z) in pts:
    stk.box(0.008, 0.008, SK_H, at=(x, 0.0, z), color='wood-light', bevel=0, jitter=0.0, ao=False)
    stk.box(0.011, 0.011, 0.01, at=(x, SK_H - 0.01, z), color=K.mix('rust', 'crate', 0.3), bevel=0, jitter=0.0,
            ao=False)

# ---------------------------------------------------------------------------
# prop.bizcard  명함 (0.1, 0.752, 0.2)
# ---------------------------------------------------------------------------
BC_W, BC_H = 0.09, 0.055
bc = kit.part('prop.bizcard', at=(0.1, DESK_H + 0.002, 0.2), yaw=-12,
              extras={'canvas': [BC_W, BC_H], 'gloss': True})
bc.ground_ao = False
bc.plate(BC_W, BC_H, at=(0, 0, BC_H / 2), rot=(-90, 0, 0), color='paper', thick=0.003, ao=False)

# ---------------------------------------------------------------------------
# prop.notice-board  회관 게시판 1.2 × 0.9, 아래 가운데 (1.9, 0.85, -0.62)
# ---------------------------------------------------------------------------
NB_W, NB_H = 1.2, 0.9
NB_AT = (1.9, 0.85, CORR_Z + 0.06)
NOTE_AT = (NB_AT[0] + 0.3, NB_AT[1] + 0.5, NB_AT[2] + 0.035)
nb = kit.part('prop.notice-board', at=NB_AT, extras={'size': [NB_W, NB_H], 'center': [1.9, 1.3, -0.6]})
nb.ground_ao = False
nb.box(NB_W, 0.02, NB_H, at=(0, 0, 0.01), color=S.CORK, shade=0.85, bevel=0, jitter=0.0)
for (x, y, w, h) in ((0, 0.0, NB_W, 0.045), (0, NB_H - 0.045, NB_W, 0.045)):
    nb.box(w, 0.04, h, at=(x, y, 0.02), color='wood', bevel=0.008, segs=1)
for sx in (-1, 1):
    nb.box(0.045, 0.04, NB_H - 0.09, at=(sx * (NB_W / 2 - 0.0225), 0.045, 0.02), color='wood', bevel=0.008, segs=1)
# 빈 종이 셋(글씨 없음). 오른쪽 위 한 칸은 쪽지 자리로 비운다
for (x, y, w, h, rz, c) in ((-0.38, 0.18, 0.21, 0.3, -2, 'paper'), (-0.08, 0.44, 0.22, 0.3, 3, 'paper'),
                            (-0.12, 0.1, 0.28, 0.2, 1, K.mix('paper', 'glow', 0.35))):
    nb.box(w, 0.006, h, at=(x, y, 0.039), rot=(0, 0, rz), color=c, bevel=0, jitter=0.0, ao=False)
nbs = nb.part('surface', at=(0.0, 0.045, 0.0), extras={'canvas': [NB_W - 0.09, NB_H - 0.09]})
nbs.ground_ao = False
nbs.plate(NB_W - 0.09, NB_H - 0.09, at=(0, 0, 0.02), color=S.CORK, thick=0.003, ao=False)
pins = nb.part('pins', extras={'noteAt': [round(v, 3) for v in NOTE_AT], 'glint': True})
pins.ground_ao = False
for k, (x, y) in enumerate(((-0.38, 0.46), (-0.08, 0.72), (-0.12, 0.28), (0.3, 0.62), (0.42, 0.25), (0.18, 0.78))):
    pins.cyl(0.012, 0.012, at=(x, y, 0.042), axis='z', n=6, color=('neighbor-1', 'crate', 'neighbor-2')[k % 3],
             bevel=0, jitter=0.0, ao=False)

# ---------------------------------------------------------------------------
# 리뷰
# ---------------------------------------------------------------------------


def review(k):
    S.stage_context(k, chars=[('ch.park', (0.9, 0.0, 0.85), 205), ('ch.youth', YOUNG, 195)],
                    kit_glbs=[('kit-villagers', {'npc.agent': ((SEATS[0][0], 0.0, SEATS[0][2]), 0)})],
                    views=S.round_views('stage') + [K.View('stage-close', 25, 30, target=(0.3, 0.9, -0.2),
                                                           span=(3.6, 2.03))])


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.counsel-desk', 'prop.stake-model', 'prop.bizcard', 'prop.notice-board'])],
           after_review=review)
