"""kit-nursery: 5번 사건 육묘장 소형 무대 stage.nursery (L5).

명세: docs/assets/02-asset-list.md 3절 키트 목록(kit-nursery), docs/scenes/02-staging.md 1절 소형 무대·2절 05 `young`.
원판 중심이 원점, 윗면 y 0. 고정물과 소품은 연출 명세 좌표에 둔다(노드 위치 = 배치).

노드
  bld.vinyl-frame      반 터널 비닐 틀(폭 4.0, 높이 2.2). 쇠 활대 5개와 띠장, 비닐(pal.vc-alpha), 걷어 올린 비닐 말이.
                       뒤 발 z -1.65에서 꼭대기를 넘어 z -0.17에서 잘린 절개면(카메라 쪽이 열려 있다)
  prop.nursery-shelf   육묘 선반 둘의 묶음. .left·.right 각 1.6 × 0.5 × 1.4, 3단 모판(어린 모종)
  prop.potting-table   작업대 1.4 × 0.6 × 0.8, 중심 (0, 0.3). 윗면 가운데 띠(z 0.3)는 이름표·수첩·봉투 자리로 비워 둔다
  prop.wage-envelope   품삯 봉투(누런 종이, 두께 3 mm 이상). 원점 바닥 중앙
    .flap              덮개. 원점 = 먼 쪽 접는 선(로컬 x축 경첩). 들리면 안쪽 동전이 보인다
  kit-nursery.static   흙·자갈 바닥, 빈 모판 더미, 상토 포대, 화분, 물뿌리개, 호스
실행: node tools/blender/build-kit.mjs kit-nursery
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
import stagekit as S  # noqa: E402

kit = K.Kit('kit-nursery')

PIPE = K.mix('tin', 'metal', 0.4)
TRAY = K.mix('navy', 'metal', 0.45)          # 검은 플라스틱 모판(짙은 남회색)
SPROUT = K.mix('leaf', 'leaf-dry', 0.15)

# ---------------------------------------------------------------------------
# bld.vinyl-frame  반 터널 비닐 틀
# ---------------------------------------------------------------------------
VF_AT = (0.0, 0.0, -1.1)
ZC, A, B = -0.55 - VF_AT[2], 1.1, 2.2       # 타원 중심(노드 로컬 z), z 반지름, 높이
T0, T1, NSEG = 180.0, 70.0, 8
ARC = [(ZC + A * math.cos(math.radians(T0 + (T1 - T0) * i / NSEG)), B * math.sin(math.radians(T0 + (T1 - T0) * i / NSEG)))
       for i in range(NSEG + 1)]
HOOPS = (-2.0, -1.0, 0.0, 1.0, 2.0)
vf = kit.part('bld.vinyl-frame', at=VF_AT, extras={'width': 4.0, 'height': 2.2, 'foot': [0.0, 0.0, -1.65],
                                                   'cut': [0.0, round(ARC[-1][1], 3), round(VF_AT[2] + ARC[-1][0], 3)]})


def pipe(node, p, q, r=0.02, n=6, color=PIPE, **kw):
    """두 점(게임 좌표) 사이 쇠파이프. 원기둥을 p에 세우고 q로 돌린다."""
    dx, dy, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
    L = math.sqrt(dx * dx + dy * dy + dz * dz)
    yaw = math.degrees(math.atan2(dx, dz)) if abs(dx) + abs(dz) > 1e-6 else 0.0
    h = math.hypot(dx, dz)
    pitch = math.degrees(math.atan2(h, dy))
    kw.setdefault('jitter', 0.0)
    return node.cyl(r, L, at=p, n=n, caps=False, rot=(pitch, yaw, 0), color=color, bevel=0, **kw)


for x in HOOPS:
    for i in range(NSEG):
        (z0, y0), (z1, y1) = ARC[i], ARC[i + 1]
        pipe(vf, (x, y0, z0), (x, y1, z1))
    # 땅에 박힌 발목(조금 굵게)
    vf.cyl(0.03, 0.12, at=(x, 0.0, ARC[0][0]), n=6, color='metal', shade=0.7, bevel=0, jitter=0.0)
# 띠장(가로 파이프) 셋과 바닥 띠판
for i in (2, 5, NSEG):
    z, y = ARC[i]
    vf.cyl(0.016, 4.12, at=(0.0, y, z), axis='x', n=6, caps=False, color=PIPE, shade=0.95, bevel=0, jitter=0.0)
vf.box(4.1, 0.04, 0.2, at=(0.0, 0.0, ARC[0][0] + 0.03), color='wood', bevel=0.01, segs=1, tilt=0.4)
# 비닐: 활대 사이는 조금 처진다(가운데 열 0.025 안쪽)
cols_x = []
for k in range(len(HOOPS) - 1):
    cols_x += [HOOPS[k], (HOOPS[k] + HOOPS[k + 1]) / 2]
cols_x.append(HOOPS[-1])
verts, faces = [], []
R1 = len(ARC)
for ci, x in enumerate(cols_x):
    mid = ci % 2 == 1
    for (z, y) in ARC:
        # 처짐: 타원 중심 쪽으로 당긴다
        if mid:
            dz, dy = ZC - z, -y
            L = math.hypot(dz, dy) or 1.0
            z, y = z + dz / L * 0.025, y + dy / L * 0.025
        verts.append((x, y + 0.004, z))
for ci in range(len(cols_x) - 1):
    for ri in range(R1 - 1):
        a = ci * R1 + ri
        faces.append([a, a + 1, a + R1 + 1, a + R1])
vf.mesh(verts, faces, color='vinyl', mat='alpha', _fix_normals=False, jitter=0.0, ao=False, ao_cast=False, sharp=80)
# 걷어 올린 비닐 말이(절개면 끝)
zc, yc = ARC[-1]
vf.cyl(0.028, 4.04, at=(0.0, yc + 0.006, zc + 0.006), axis='x', n=8, color='vinyl', shade=0.8, bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# prop.nursery-shelf  육묘 선반 둘
# ---------------------------------------------------------------------------
SH_W, SH_D, SH_H = 1.6, 0.5, 1.4
shelves = kit.group('prop.nursery-shelf', at=(0.0, 0.0, -1.05), extras={'count': 2})


def blade_tuft(node, x, z, y0, h, col, n=2, seed=0.0, spread=16):
    for b in range(n):
        a = (b / n) * math.tau + seed
        lean = math.radians(spread + 9 * math.sin(seed * 3 + b))
        dx, dz = math.sin(a) * math.sin(lean) * h, math.cos(a) * math.sin(lean) * h
        w = 0.009
        bx, bz = math.cos(a) * w, -math.sin(a) * w
        verts = [(x - bx, y0, z - bz), (x + bx, y0, z + bz), (x + dx * 0.2, y0, z + dz * 0.2 + 0.004),
                 (x + dx, y0 + h * math.cos(lean), z + dz)]
        node.mesh(verts, [[0, 1, 3], [1, 2, 3], [2, 0, 3], [2, 1, 0]], color=col,
                  vcols=[K.mix(col, 'leaf-dark', 0.45)] * 3 + [K.mix(col, 'leaf-dry', 0.2)], sharp=180, ao=False,
                  ao_cast=False, _fix_normals=True)


def plug_tray(node, at, w=0.56, d=0.3, grow=0.07, seed=0, empty=False):
    """검은 플러그 모판. grow=모종 높이(0이면 흙만)."""
    x0, y0, z0 = at
    node.box(w, d, 0.05, at=(x0, y0, z0), color=TRAY, bevel=0.006, segs=1)
    node.box(w - 0.03, d - 0.03, 0.006, at=(x0, y0 + 0.046, z0), color='soil-rich', shade=1.1, bevel=0, jitter=0.0,
             ao=False)
    if empty or grow <= 0:
        return
    nx, nz = 6, 3
    for i in range(nx):
        for j in range(nz):
            x = x0 - w / 2 + w * (i + 0.5) / nx + 0.01 * math.sin(seed + i * 1.3 + j)
            z = z0 - d / 2 + d * (j + 0.5) / nz + 0.01 * math.cos(seed + i * 0.7 + j * 1.9)
            hh = grow * (0.8 + 0.4 * ((i * 3 + j * 5 + seed) % 5) / 4)
            blade_tuft(node, x, z, y0 + 0.05, hh, SPROUT if (i + j + seed) % 4 else 'leaf', n=2,
                       seed=seed * 0.37 + i * 1.1 + j * 2.3)


def nursery_shelf(node, seed):
    ys = S.shelf_unit(node, (0.0, 0.0, 0.0), w=SH_W, d=SH_D, h=SH_H, tiers=3, color=PIPE, board=K.shade(PIPE, 1.05))
    # 선반판은 철망 느낌으로 가는 가로대 몇 개를 더한다
    for y in ys:
        for z in (-0.12, 0.12):
            node.box(SH_W - 0.04, 0.012, 0.012, at=(0, y + 0.025, z), color=PIPE, shade=0.8, bevel=0, jitter=0.0)
    grows = [(0.09, 0.08), (0.06, 0.0), (0.04, 0.07)]
    for t, y in enumerate(ys):
        for k, x in enumerate((-0.4, 0.4)):
            g = grows[t][k] if (t + seed) % 2 == 0 else grows[t][1 - k]
            plug_tray(node, (x, y + 0.025, 0.0), grow=g, seed=seed * 7 + t * 3 + k, empty=False)


left = shelves.part('left', at=(-1.15, 0.0, 0.0), yaw=8)
nursery_shelf(left, 1)
right = shelves.part('right', at=(1.15, 0.0, 0.0), yaw=-8)
nursery_shelf(right, 2)

# ---------------------------------------------------------------------------
# prop.potting-table  작업대 (0, 0, 0.3), 1.4 × 0.6 × 0.8
# ---------------------------------------------------------------------------
PT_W, PT_D, PT_H = 1.4, 0.6, 0.8
pt = kit.part('prop.potting-table', at=(0.0, 0.0, 0.3), extras={'top': PT_H,
                                                               'slots': [-0.5, PT_H, 0.0, 0.0, PT_H, 0.0, 0.5, PT_H, 0.0]})
for k in range(4):
    z = -PT_D / 2 + PT_D * (k + 0.5) / 4
    pt.box(PT_W, PT_D / 4 - 0.01, 0.05, at=(0, PT_H - 0.05, z), color='wood-light', shade=1.0 + 0.05 * ((k * 2) % 3 - 1),
           bevel=0.01, segs=1, tilt=0.4)
for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
    pt.box(0.07, 0.07, PT_H - 0.05, at=(sx * (PT_W / 2 - 0.06), 0, sz * (PT_D / 2 - 0.06)), color='wood', bevel=0.012,
           segs=1, tilt=1.0)
for sz in (-1, 1):
    pt.box(PT_W - 0.1, 0.04, 0.08, at=(0, PT_H - 0.13, sz * (PT_D / 2 - 0.06)), color='wood', shade=0.9, bevel=0.008,
           segs=1)
# 아래 선반판과 상토 포대
pt.box(PT_W - 0.1, PT_D - 0.1, 0.03, at=(0, 0.16, 0), color='wood', shade=0.92, bevel=0.006, segs=1)
pt.box(0.5, 0.36, 0.14, at=(-0.32, 0.19, 0.0), rot=(0, 6, 0), color=K.mix('paper', 'straw', 0.4), bevel=0.04,
       jitter=0.02)
pt.box(0.42, 0.04, 0.08, at=(-0.32, 0.25, 0.17), rot=(0, 6, 0), color='leaf', shade=0.85, bevel=0, jitter=0.0)
for k in range(3):
    pt.cyl(0.06 - 0.003 * k, 0.07, at=(0.35 + 0.0, 0.19 + k * 0.035, 0.05), r_top=0.075, n=10, color='rust',
           shade=1.0 + 0.04 * k, bevel=0.006)
# 윗면 뒤 띠: 흙 담은 모판, 작은 화분, 모종삽 (앞 z 0.3 띠는 비운다)
plug_tray(pt, (-0.38, PT_H, -0.17), w=0.44, d=0.2, grow=0.05, seed=5)
for k, x in enumerate((0.22, 0.34, 0.46)):
    pt.lathe([(0.0, 0.0), (0.035, 0.0), (0.05, 0.08), (0.055, 0.085), (0.045, 0.085), (0.0, 0.07)],
             at=(x, PT_H, -0.2 + 0.03 * (k % 2)), n=8, color='rust', shade=0.95 + 0.05 * k)
    pt.blob(0.035, at=(x, PT_H + 0.075, -0.2 + 0.03 * (k % 2)), color='soil-rich', subdiv=1, noise_amp=0.2,
            scale=(1, 0.3, 1), ao=False)
pt.box(0.15, 0.045, 0.02, at=(0.56, PT_H, -0.24), rot=(0, 8, 0), color='metal', bevel=0, jitter=0.0)
pt.box(0.08, 0.03, 0.025, at=(0.43, PT_H, -0.25), rot=(0, 8, 0), color='wood-dark', bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# prop.wage-envelope  품삯 봉투 (0.5, 0.8, 0.3). 덮개는 먼 쪽
# ---------------------------------------------------------------------------
EW, ED = 0.24, 0.13
ENV = K.mix('straw', 'wood-light', 0.55)
env = kit.part('prop.wage-envelope', at=(0.5, PT_H, 0.3), yaw=10, extras={'coins': 3})
env.ground_ao = False
env.box(EW, ED, 0.008, at=(0, 0, 0), color=ENV, bevel=0.003, segs=1, jitter=0.0)
# 덮개 아래 입구에 비친 동전 셋
for k, x in enumerate((-0.04, 0.0, 0.045)):
    env.cyl(0.016, 0.004, at=(x, 0.006 + 0.001 * k, -ED / 2 + 0.012), n=10, color='tin' if k != 1 else 'crate',
            shade=1.1, bevel=0, jitter=0.0)
env.box(EW - 0.03, 0.01, 0.003, at=(0, 0.008, ED / 2 - 0.02), color=K.shade(ENV, 0.82), bevel=0, jitter=0.0)
eflap = env.part('flap', at=(0.0, 0.008, -ED / 2), extras={'hinge': 'x', 'lift': -70})
eflap.ground_ao = False
eflap.prism([(-EW / 2, 0.0), (EW / 2, 0.0), (EW / 2 - 0.02, 0.03), (0.0, 0.058), (-EW / 2 + 0.02, 0.03)], 0.004,
            at=(0, 0.002, 0.0), rot=(90, 0, 0), color=K.shade(ENV, 0.95), bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# kit-nursery.static  바닥과 곁 소품
# ---------------------------------------------------------------------------
st = kit.static


def floor_col(x, z):
    # 비닐 안(뒤)은 짙은 흙, 앞 통로는 자갈 섞인 마른 흙
    if z < -0.4:
        return K.mix('soil', 'soil-dark', 0.35)
    return K.mix('soil-dry', 'concrete', 0.35)


S.floor_disc(st, 'soil', r=2.46, n=30, rings=4, var=0.07, colfn=floor_col)
# 빈 모판 더미(오른쪽 앞), 물뿌리개, 감긴 호스(왼쪽 뒤)
for k in range(5):
    st.box(0.56, 0.3, 0.045, at=(1.75, k * 0.042, 0.35), rot=(0, -30 + (k * 7) % 9 - 4, 0), color=TRAY,
           shade=1.0 + 0.04 * (k % 2), bevel=0.005, segs=1)
WC = (1.35, 0.0, 0.95)
st.lathe([(0.0, 0.0), (0.11, 0.0), (0.12, 0.02), (0.12, 0.2), (0.1, 0.24), (0.04, 0.26), (0.0, 0.26)], at=WC, n=12,
         color='leaf', shade=0.9)
pipe(st, (WC[0] + 0.1, 0.05, WC[2]), (WC[0] + 0.33, 0.27, WC[2]), r=0.016, color='leaf')
st.cyl(0.035, 0.03, at=(WC[0] + 0.33, 0.27, WC[2]), rot=(0, 90, -45), n=8, color='leaf', shade=0.8, bevel=0, jitter=0.0)
pipe(st, (WC[0] - 0.09, 0.24, WC[2]), (WC[0] - 0.04, 0.33, WC[2]), r=0.014, color='leaf', shade=0.85)
pipe(st, (WC[0] - 0.04, 0.33, WC[2]), (WC[0] + 0.06, 0.33, WC[2]), r=0.014, color='leaf', shade=0.85)
pipe(st, (WC[0] + 0.06, 0.33, WC[2]), (WC[0] + 0.08, 0.25, WC[2]), r=0.014, color='leaf', shade=0.85)
# 호스 감개(바퀴 둘 + 감긴 초록 호스 + 손잡이)
HOSE = (-1.95, 0.0, 0.3)
HY = 30
for sx in (-1, 1):
    st.cyl(0.19, 0.03, at=S.place(HOSE, HY, sx * 0.2, 0.2, 0), axis='x', rot=(0, HY, 0), n=12, color='crate', shade=0.9,
           bevel=0.006)
st.cyl(0.15, 0.37, at=S.place(HOSE, HY, 0, 0.2, 0), axis='x', rot=(0, HY, 0), n=12, color='leaf', shade=0.95, bevel=0)
for sx in (-1, 1):
    pipe(st, S.place(HOSE, HY, sx * 0.2, 0.2, 0), S.place(HOSE, HY, sx * 0.2, 0.62, -0.12), r=0.012, color='metal')
pipe(st, S.place(HOSE, HY, -0.2, 0.62, -0.12), S.place(HOSE, HY, 0.2, 0.62, -0.12), r=0.015, color='wood-dark')
# 상토 포대 둘(오른쪽 뒤 선반 옆)과 화분 더미
for k, (x, z, yaw) in enumerate(((2.0, -0.55, 20), (1.88, -0.25, -12))):
    st.box(0.5, 0.34, 0.16, at=(x, 0.0, z), rot=(0, yaw, 0), color=K.mix('paper', 'straw', 0.35), shade=1.0 - 0.06 * k,
           bevel=0.05, jitter=0.02)
    st.box(0.4, 0.05, 0.07, at=(x, 0.06, z + 0.16), rot=(0, yaw, 0), color='leaf', shade=0.85, bevel=0, jitter=0.0)
for k in range(4):
    st.cyl(0.075 - 0.002 * k, 0.09, at=(-1.55, k * 0.05, -0.35), r_top=0.095, n=10, color='rust', shade=0.95 + 0.03 * k,
           bevel=0.006)


# ---------------------------------------------------------------------------
# 리뷰: 원판 위 청년(작업대 뒤)과 퇴비 더미(축척 0.6), 박경작 자리 비교
# ---------------------------------------------------------------------------
def review(k):
    S.stage_context(k, chars=[('ch.youth', (0.3, 0.0, -0.5), 0), ('prop.compost', (-1.2, 0.0, 0.9), 15, 0.6),
                              ('ch.park', (-0.3, 0.0, 1.1), 160)],
                    views=S.round_views('stage') + [
                        K.View('stage-close', 25, 30, target=(0.1, 0.8, 0.1), span=(2.6, 1.62))])


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 10)],
           lineups=[('props', ['prop.nursery-shelf', 'prop.potting-table', 'prop.wage-envelope'])],
           after_review=review)
