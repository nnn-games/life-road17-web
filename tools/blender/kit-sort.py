"""kit-sort: 양파 고르기(7번 선택 전 일) 소형 무대 stage.sort (L7, 놀이 켬).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-sort), docs/scenes/02-staging.md 1절 소형 무대·3절 양파 고르기.
원판 중심이 원점, 윗면 y 0. 카메라 cam.stage.sort(대상 (0, 0.9, 0.2), 방위 0°, 고도 50°, 3.8 × 2.4)는 좌우가 화면과 같다.
인스턴스 원형 키트라 build-kit.mjs가 위치·법선을 float로 둔다(FLOAT_POSITION).

노드
  prop.sort-table       선별대 1.6 × 0.7 × 0.9, 중심 (0, 0.1). 윗면 0.9, 뒤·옆 턱, 앞은 낮은 턱(시간이 지나면 앞 끝으로 밀려난다)
                        extras.drop = 내려놓는 점(게임 좌표) (0, 0.95, 0.1)
    .chute              뒤 가운데 투입구(깔때기 + 기운 홈). 원점 = 홈 아래 끝(항목이 굴러 나오는 입)
  prop.onion-sack-open  입 벌린 빈 자루(높이 0.55, pal.sack 망 무늬)와 자루 걸이, (-0.9, 0, 0.5). extras.mouth = 입 중심
    .fill               자루 안 양파 더미. 원점 = 더미 바닥. extras.emptyY·fullY(부모 로컬 y)로 코드가 차오르게 한다
                        (기본 자리 = 가득. 빈 자리는 자루 몸통에 가려진다)
  prop.reject-crate     골라낸 상자 0.5 × 0.35 × 0.3(초록 플라스틱), (0.9, 0, 0.5). extras.mouth = 상자 입 중심
  prop.invoice          송장 0.18 × 0.12(두께 3 mm, 앞면 UV 0..1 캔버스, 글씨 없음). 선별대 오른쪽 저울·인쇄기 앞.
                        기본 = 밀려 나온 자리, extras.inOffset = 인쇄기 안 시작 자리까지의 이동
  stage.sort.wall       조합 선별장 벽(z -1.4, 창·징두리)과 바닥, 옆 선별대(농가 인형 둘이 일하는 자리), 양파 상자.
                        정적(extras.static). extras.workers = 인형 자리(x, y, z, 방위) × 2
  item.firm·item.fine-skin·item.heavy·item.soft·item.sprouted·item.stone
                        놀이 항목 원형(원점 바닥 중앙, 지름 0.08 안팎, 각 ≤ 300 삼각형). 모두 원점에 있고 코드가 놓는다
실행: node tools/blender/build-kit.mjs kit-sort
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-sort')

TABLE_AT = (0.0, 0.0, 0.1)
TW, TD, TH = 1.6, 0.7, 0.9
DROP = (0.0, 0.95, 0.1)
SACK_AT = (-0.9, 0.0, 0.5)
CRATE_AT = (0.9, 0.0, 0.5)
WALL_Z = -1.4
TOP = K.mix('tin', 'paper', 0.25)
LEG_X = 0.58   # 다리는 안쪽으로 들여 상판이 내민다(양옆 자루·상자 자리와 겹치지 않게)

# ---------------------------------------------------------------------------
# prop.sort-table  선별대
# ---------------------------------------------------------------------------
tb = kit.part('prop.sort-table', at=TABLE_AT, extras={'top': TH, 'size': [TW, TD, TH], 'drop': list(DROP)})
for sx in (-1, 1):
    for sz in (-1, 1):
        tb.box(0.05, 0.05, TH - 0.04, at=(sx * LEG_X, 0, sz * (TD / 2 - 0.06)), color=S.STEEL, bevel=0,
               jitter=0.0)
    tb.box(0.05, TD - 0.12, 0.04, at=(sx * LEG_X, 0.16, 0), color=S.STEEL, bevel=0, jitter=0.0)
tb.box(TW, TD, 0.04, at=(0, TH - 0.04, 0), color=TOP, bevel=0.01, segs=1)
tb.box(TW - 0.06, TD - 0.06, 0.004, at=(0, TH, 0.0), color=K.mix('chalk', 'concrete', 0.55), bevel=0, jitter=0.0,
       ao=False)
for (x, z, w, d, h) in ((0, -TD / 2 + 0.015, TW, 0.03, 0.05), (-TW / 2 + 0.015, 0, 0.03, TD, 0.05),
                        (TW / 2 - 0.015, 0, 0.03, TD, 0.05), (0, TD / 2 - 0.01, TW, 0.02, 0.018)):
    tb.box(w, d, h, at=(x, TH - 0.005, z), color=TOP, shade=0.92, bevel=0, jitter=0.0)
# 아래 선반: 접은 빈 망 더미
tb.box(2 * LEG_X + 0.05, TD - 0.14, 0.025, at=(0, 0.2, 0), color=S.STEEL, shade=1.08, bevel=0.005, segs=1)
for k in range(3):
    tb.box(0.4, 0.28, 0.025, at=(-0.38, 0.225 + k * 0.025, 0.0), rot=(0, (k * 7) % 9 - 4, 0), color='sack',
           shade=0.85 + 0.06 * (k % 2), bevel=0, jitter=0.02)
# 오른쪽 끝: 저울과 송장 인쇄기(송장 prop.invoice가 앞으로 밀려 나온다)
SC = (0.5, TH, -0.12)
tb.box(0.3, 0.26, 0.05, at=SC, color=K.mix('paper', 'tin', 0.4), bevel=0.012, segs=1)
tb.box(0.27, 0.23, 0.012, at=(SC[0], TH + 0.05, SC[2]), color='tin', shade=1.1, bevel=0.004, segs=1)
tb.box(0.12, 0.03, 0.05, at=(SC[0], TH + 0.01, SC[2] + 0.14), rot=(-25, 0, 0), color='navy', shade=0.8, bevel=0,
       jitter=0.0)
PR = (0.5, TH, 0.14)
tb.box(0.2, 0.16, 0.11, at=PR, color=K.mix('paper', 'concrete', 0.5), bevel=0.015, segs=1)
tb.box(0.15, 0.01, 0.008, at=(PR[0], TH + 0.03, PR[2] + 0.081), color='soil-rich', bevel=0, jitter=0.0, ao=False)

# .chute  투입구: 뒤 받침대 위 깔때기 + 기운 홈. 원점 = 홈 아래 끝(입)
SLOPE = 28.0
CL = 0.3
cs, sn = math.cos(math.radians(SLOPE)), math.sin(math.radians(SLOPE))
CH = tb.part('chute', at=(0.0, TH + 0.012, -0.04),
             extras={'mouth': [0.0, 0.0, 0.0], 'rollFrom': [0.0, round(CL * sn, 3), round(-CL * cs, 3)]})
CH.ground_ao = False
# 홈 바닥판과 옆벽(아래 끝이 원점, 뒤로 올라간다)
CH.box(0.2, CL, 0.012, at=(0.0, CL / 2 * sn, -CL / 2 * cs), rot=(SLOPE, 0, 0), color='tin', shade=1.05, bevel=0, jitter=0.0)
for sx in (-1, 1):
    CH.box(0.015, CL, 0.06, at=(sx * 0.1, CL / 2 * sn, -CL / 2 * cs), rot=(SLOPE, 0, 0), color='tin', shade=0.9, bevel=0,
           jitter=0.0)
# 깔때기(위가 넓은 사다리꼴 상자)와 받침 다리
HOP = (0.0, CL * sn + 0.01, -CL * cs - 0.02)
CH.prism([(-0.11, 0.0), (0.11, 0.0), (0.17, 0.16), (-0.17, 0.16)], 0.2, at=HOP, color=S.STEEL_GREEN, bevel=0.008,
         segs=1)
CH.box(0.3, 0.16, 0.012, at=(HOP[0], HOP[1] + 0.15, HOP[2]), color=K.shade(S.STEEL_GREEN, 0.45), bevel=0, jitter=0.0,
       ao=False)
for k, x in enumerate((-0.05, 0.06)):
    S.onion_ball(CH, (x, HOP[1] + 0.155 + 0.01 * k, HOP[2] + 0.01 - 0.03 * k), r=0.042,
                 color=K.shade('onion', 0.92 + 0.05 * k), n=6, rings=4)
for sx in (-1, 1):
    CH.box(0.025, 0.025, HOP[1], at=(sx * 0.1, 0.0, HOP[2]), color=S.STEEL_GREEN, shade=0.8, bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# prop.onion-sack-open  입 벌린 자루와 걸이 (-0.9, 0, 0.5)
# ---------------------------------------------------------------------------
SACK = K.resolve_color('sack')
SACK_D = K.shade('sack', 0.62)
SACK_IN = K.shade('sack', 0.45)
MOUTH_Y = 0.55
sk = kit.part('prop.onion-sack-open', at=SACK_AT,
              extras={'height': 0.55, 'mouth': [SACK_AT[0], MOUTH_Y, SACK_AT[2]], 'replaceWith': 'prop.onion-sack'})
prof = [(0.0, 0.0), (0.13, 0.0), (0.18, 0.04), (0.2, 0.12), (0.205, 0.22), (0.2, 0.32), (0.192, 0.42),
        (0.188, 0.49), (0.205, 0.53), (0.222, MOUTH_Y), (0.205, MOUTH_Y), (0.17, 0.5), (0.16, 0.3), (0.15, 0.08),
        (0.0, 0.08)]
OUTER = 9   # 바깥 고리 수(0~8), 나머지는 안쪽


def sack_col(k, j, r, y):
    if k >= OUTER:
        return SACK_IN
    if k == 0:
        return SACK_D
    # 망 무늬: 고리·둘레 번호로 엇갈린 체크 → 삼각형 보간이 마름모 그물처럼 보인다
    return SACK if (k + j) % 2 == 0 else SACK_D


S.lathe_vc(sk, prof, n=12, colfn=sack_col, sharp=70)
# 자루 걸이: 육각 고리(막대 6) + 다리 셋
for k in range(6):
    a = math.radians(60 * k)
    sk.box(0.262, 0.018, 0.016, at=(0.227 * math.sin(a), 0.5, 0.227 * math.cos(a)), rot=(0, math.degrees(a), 0),
           color=S.STEEL, shade=0.9, bevel=0, jitter=0.0)
for k in range(3):
    a = math.radians(30 + 120 * k)
    p0 = (0.225 * math.sin(a), 0.5, 0.225 * math.cos(a))
    p1 = (0.31 * math.sin(a), 0.0, 0.31 * math.cos(a))
    L = math.dist(p0, p1)
    tilt = math.degrees(math.atan2(0.085, 0.5))
    sk.box(0.022, 0.022, L, at=p1, rot=(-tilt, math.degrees(a), 0), color=S.STEEL, bevel=0, jitter=0.0)
# .fill  자루 안 양파 더미(원점 = 더미 바닥). 가득 = y 0.33, 비움 = y 0.02
FULL_Y, EMPTY_Y = 0.33, 0.02
fill = sk.part('fill', at=(0.0, FULL_Y, 0.0), extras={'fullY': FULL_Y, 'emptyY': EMPTY_Y})
fill.ground_ao = False
for k, (x, y, z) in enumerate(((0.0, 0.0, 0.0), (0.085, 0.0, 0.03), (-0.08, 0.0, 0.05), (0.03, 0.0, -0.09),
                               (-0.06, 0.0, -0.07), (0.07, 0.0, -0.06), (0.0, 0.07, 0.0))):
    S.onion_ball(fill, (x, y + 0.08, z), r=0.055, color=K.shade('onion', 0.88 + 0.05 * (k % 4)), n=6, rings=4)

# ---------------------------------------------------------------------------
# prop.reject-crate  골라낸 상자 (0.9, 0, 0.5)
# ---------------------------------------------------------------------------
cr = kit.part('prop.reject-crate', at=CRATE_AT, yaw=-6,
              extras={'size': [0.5, 0.35, 0.3], 'mouth': [CRATE_AT[0], 0.3, CRATE_AT[2]]})
S.crate_plastic(cr, (0.0, 0.0, 0.0), w=0.5, d=0.35, h=0.3, color=S.CRATE_GREEN)

# ---------------------------------------------------------------------------
# prop.invoice  송장(인쇄기 앞으로 나온 자리)
# ---------------------------------------------------------------------------
IV_W, IV_H = 0.18, 0.12
iv_at = (TABLE_AT[0] + PR[0], TH + 0.002, TABLE_AT[2] + PR[2] + 0.08)
iv = kit.part('prop.invoice', at=iv_at, yaw=-4, extras={'canvas': [IV_W, IV_H], 'inOffset': [0.0, 0.03, -0.1]})
iv.ground_ao = False
iv.plate(IV_W, IV_H, at=(0, 0, IV_H), rot=(-90, 0, 0), color='paper', thick=0.003, ao=False)

# ---------------------------------------------------------------------------
# stage.sort.wall  조합 선별장 벽·바닥·옆 선별대
# ---------------------------------------------------------------------------
WORKERS = [(1.05, 0.0, -0.45, 180), (1.65, 0.0, -0.45, 180)]
wl = kit.part('stage.sort.wall', extras={'static': True, 'workers': [v for w in WORKERS for v in w],
                                         'wallZ': WALL_Z})


def floor_col(x, z):
    if z < WALL_Z + 0.5:
        return K.shade('concrete', 0.9)
    return K.mix('concrete', 'soil-dry', 0.1)


S.floor_disc(wl, 'concrete', r=2.46, n=20, rings=3, var=0.06, colfn=floor_col)
wx = S.chord(WALL_Z) - 0.02
WIN = (-0.95, 1.15, 0.95, 2.0)
yaw_w, at_w = S.wall(wl, (-wx, WALL_Z), (wx, WALL_Z), h=2.5, t=0.12, color=S.PLASTER,
                     holes=[(WIN[0] + wx, WIN[1], WIN[2] + wx, WIN[3])], wain=1.0, bevel=0,
                     wain_color=K.shade('concrete', 0.95), trim='wood-dark')
_, Lw, _, sgn_w = S.wall_yaw((-wx, WALL_Z), (wx, WALL_Z))
S.frame_hole(wl, at_w, yaw_w, WIN[0] + wx, WIN[1], WIN[2] + wx, WIN[3], Lw, sgn_w, color='wood')
wl.box(WIN[2] - WIN[0], 0.012, WIN[3] - WIN[1], at=(0.0, WIN[1], WALL_Z - 0.02), color='glow', mat='glow', bevel=0,
       jitter=0.0, ao=False)
# 옆 선별대(오른쪽 뒤): 인형 둘이 앞에서 벽 쪽을 보고 일한다
NT = (1.35, 0.0, -0.95)
for sx in (-1, 1):
    for sz in (-1, 1):
        wl.box(0.045, 0.045, 0.82, at=(NT[0] + sx * 0.5, 0.0, NT[2] + sz * 0.2), color=S.STEEL, bevel=0, jitter=0.0)
wl.box(1.14, 0.52, 0.035, at=(NT[0], 0.82, NT[2]), color=TOP, bevel=0.008, segs=1)
for (dx, dz, w, d) in ((0, -0.245, 1.14, 0.03), (-0.555, 0, 0.03, 0.52), (0.555, 0, 0.03, 0.52)):
    wl.box(w, d, 0.04, at=(NT[0] + dx, 0.85, NT[2] + dz), color=TOP, shade=0.92, bevel=0, jitter=0.0)
for k in range(3):
    x = NT[0] - 0.3 + k * 0.3 + 0.03 * math.sin(k * 2.3)
    z = NT[2] + 0.04 * math.cos(k * 1.7)
    S.onion_ball(wl, (x, 0.855, z), r=0.045, color=K.shade('onion', 0.88 + 0.06 * (k % 3)), n=6, rings=4)
S.crate_plastic(wl, (NT[0] + 0.85, 0.0, NT[2] + 0.05), yaw=80, w=0.5, d=0.35, h=0.3, color='crate', fill='onion',
                slots=False)
# 왼쪽 뒤: 양파 나무 상자
S.crate_wood(wl, (-1.45, 0.0, -1.0), yaw=6, w=0.6, d=0.42, h=0.36, fill='onion', slats=2,
             fill_cols=3)

# ---------------------------------------------------------------------------
# item.*  놀이 항목 원형(원점 바닥 중앙)
# ---------------------------------------------------------------------------
ONION_PROF = [(0.0, 0.0), (0.45, 0.03), (0.9, 0.18), (1.0, 0.45), (0.88, 0.7), (0.52, 0.88), (0.16, 0.99),
              (0.09, 1.1), (0.0, 1.17)]


def onion_item(nid, R, H, base, stripe, neck, root='soil-rich', dent=None, extras=None, prof=ONION_PROF, n=10,
               spot=None):
    node = kit.part(nid, extras=extras or {})
    node.ground_ao = False
    profile = [(r * R, y * H) for (r, y) in prof]

    def col(k, j, r, y):
        if k <= 1:
            return root
        if y > 0.93 * H:
            return neck
        c = base if j % 2 == 0 else stripe
        if spot and spot(k, j):
            c = K.mix(c, 'soil-rich', 0.55)
        return c

    S.lathe_vc(node, profile, n=n, colfn=col, dent=dent, sharp=75, ao=False, ao_cast=False)
    return node


ON = K.resolve_color('onion')
# 단단한 양파: 둥글고 고른 줄무늬
onion_item('item.firm', 0.04, 0.072, ON, K.shade('onion', 0.86), K.mix('onion', 'soil-rich', 0.45),
           extras={'good': True, 'label': 'firm'})
# 껍질 고운 양파: 밝은 금빛, 매끈(줄무늬 약하게), 목이 가늘다
GOLD = K.mix('onion', 'crate', 0.42)
onion_item('item.fine-skin', 0.039, 0.076, K.shade(GOLD, 1.04), K.shade(GOLD, 0.95), K.mix('crate', 'wood-light', 0.4),
           extras={'good': True, 'label': 'fine-skin'},
           prof=[(0.0, 0.0), (0.45, 0.03), (0.9, 0.18), (1.0, 0.45), (0.86, 0.7), (0.48, 0.88), (0.12, 1.0),
                 (0.06, 1.14), (0.0, 1.22)])
# 묵직한 양파: 1.2배(형상에 반영, extras.sizeRatio는 설명용), 납작하고 짙다
onion_item('item.heavy', 0.048, 0.08, K.shade('onion', 0.9), K.shade('onion', 0.76), K.mix('onion', 'soil-rich', 0.5),
           extras={'good': True, 'label': 'heavy', 'sizeRatio': 1.2},
           prof=[(0.0, 0.0), (0.48, 0.03), (0.93, 0.17), (1.0, 0.44), (0.9, 0.66), (0.56, 0.85), (0.18, 0.97),
                 (0.09, 1.08), (0.0, 1.16)])


# 무른 양파: 한쪽이 눌려 들어가고(눌린 자국) 거무스름한 멍
def soft_dent(a, y, r):
    d = math.cos(a - math.radians(20))
    if d > 0.45 and 0.25 * 0.072 < y < 0.8 * 0.072:
        return r * (1 - 0.32 * (d - 0.45) / 0.55)
    return r * (0.97 + 0.03 * math.sin(a * 3 + y * 90))


onion_item('item.soft', 0.041, 0.068, K.mix('onion', 'soil', 0.32), K.mix('onion', 'soil', 0.45),
           K.mix('soil-rich', 'onion', 0.3), dent=soft_dent, extras={'good': False, 'label': 'soft'},
           spot=lambda k, j: 2 <= k <= 4 and j in (0, 1, 9))
# 싹 난 양파: 조금 바랜 껍질 + 초록 싹 0.04
sp = onion_item('item.sprouted', 0.04, 0.07, K.mix('onion', 'straw', 0.25), K.mix('onion', 'straw', 0.12),
                K.mix('onion', 'leaf', 0.4), extras={'good': False, 'label': 'sprouted', 'sprout': 0.04})
for k in range(3):
    a = math.radians(40 + 120 * k)
    lean = math.radians(12 + 6 * k)
    h = 0.04 - 0.008 * k
    x0, y0 = 0.0, 0.07 * 1.15
    dx, dz = math.sin(a) * math.sin(lean) * h, math.cos(a) * math.sin(lean) * h
    w = 0.006
    bx, bz = math.cos(a) * w, -math.sin(a) * w
    verts = [(x0 - bx, y0, -bz), (x0 + bx, y0, bz), (dx * 0.25, y0, dz * 0.25 + 0.003), (dx, y0 + h * math.cos(lean), dz)]
    sp.mesh(verts, [[0, 1, 3], [1, 2, 3], [2, 0, 3], [2, 1, 0]], color='leaf',
            vcols=[K.mix('leaf', 'leaf-dry', 0.4)] * 3 + ['leaf'], sharp=180, ao=False, ao_cast=False,
            _fix_normals=True)
# 섞여 든 돌: 각진 회색 덩어리(평평한 면)
stn = kit.part('item.stone', extras={'good': False, 'label': 'stone'})
stn.ground_ao = False
stn.blob(0.04, at=(0, 0.028, 0), color=K.mix('concrete', 'metal', 0.35), subdiv=1, noise_amp=0.28,
         scale=(1.1, 0.75, 0.9), sharp=25, ao=False, ao_cast=False)

ITEMS = ['item.firm', 'item.fine-skin', 'item.heavy', 'item.soft', 'item.sprouted', 'item.stone']


def hide_items(k):
    for nid in ITEMS:
        o = k.nodes[nid].obj
        for c in [o] + list(o.children_recursive):
            c.hide_render = True


def review(k):
    import bpy
    # 맥락 렌더: 항목 하나를 내려놓는 점에, 하나는 상자 안에
    shown = []
    for nid, at in (('item.firm', DROP), ('item.stone', (CRATE_AT[0], 0.04, CRATE_AT[2]))):
        o = k.nodes[nid].obj
        o.location = K.gv(at[0], at[1] - 0.04 if nid == 'item.firm' else at[1], at[2])
        for c in [o] + list(o.children_recursive):
            c.hide_render = False
        shown.append(o)
    bpy.context.view_layer.update()
    S.stage_context(k, chars=[('ch.park', (0.0, 0.0, -0.5), 0)],
                    kit_glbs=[('kit-villagers', {'npc.farmer': [((x, y, z), yaw) for (x, y, z, yaw) in WORKERS]})],
                    views=[K.View('sort-cam', 0, 50, target=(0.0, 0.9, 0.2), span=(4.27, 2.4)),
                           K.View('sort-cam-portrait', 0, 50, target=(0.0, 0.9, 0.2), span=(3.8, 5.07),
                                  res=(768, 1024))] + S.round_views('stage'))
    for o in shown:
        o.location = (0, 0, 0)
        for c in [o] + list(o.children_recursive):
            c.hide_render = True
    bpy.context.view_layer.update()
    k.lineup(ITEMS, 'items', gap=0.04, view=K.View('items', 20, 25))


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.sort-table', 'prop.onion-sack-open', 'prop.reject-crate', 'prop.invoice'])],
           before_review=hide_items, after_review=review)
