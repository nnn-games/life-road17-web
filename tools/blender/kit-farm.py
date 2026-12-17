"""kit-farm: 주 무대 받침·지형·고정 건물·상주 소품 (L1 필수).

명세: docs/assets/02-asset-list.md 3절 키트 목록, docs/scenes/02-staging.md 1절 주 무대 배치·5절 흔적 표.
좌표는 게임 좌표(x 오른쪽, y 위, z 카메라 쪽). 받침 12 × 8 m(x -6~6, z -4~4), 윗면 y 0, 두께 0.4.
받침·지형·건물·소품 노드는 연출 명세 자리에 놓고 메시 원점은 각 노드의 바닥 중앙(문·쪽은 경첩 축, 덧창은 기본인 열린 자리)이다.
실행: node tools/blender/build-kit.mjs kit-farm [--compare]
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402
from mathutils import noise, Vector  # noqa: E402

kit = K.Kit('kit-farm')

SOIL = K.resolve_color('soil')
SOIL_DARK = K.resolve_color('soil-dark')
FURROW = K.mix('soil', 'soil-dark', 0.55)
YARD = K.mix('soil', 'soil-dry', 0.42)
ROW_TOP = K.mix('soil', 'soil-dry', 0.14)


def n2(x, z, f=1.0, o=0.0):
    return noise.noise(Vector((x * f + o, z * f - o, 0.37 + o)))


def lerp(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def grid(node, x0, x1, z0, z1, nx, nz, hfn, cfn, at=(0, 0, 0), **kw):
    """xz 격자 윗면. hfn(x, z) 높이, cfn(x, z) 색. 노드 로컬 좌표."""
    verts, cols, faces = [], [], []
    for i in range(nx + 1):
        for j in range(nz + 1):
            x = x0 + (x1 - x0) * i / nx
            z = z0 + (z1 - z0) * j / nz
            verts.append((x, hfn(x, z), z))
            cols.append(cfn(x, z))
    for i in range(nx):
        for j in range(nz):
            a = i * (nz + 1) + j
            faces.append([a, a + 1, a + 1 + nz + 1, a + nz + 1])
    kw.setdefault('jitter', 0.0)
    return node.mesh(verts, faces, at=at, vcols=cols, sharp=80, **kw)


def ridge(node, x0, x1, half_w, h, segs, base_col, top_col, seed=0.0, at=(0, 0, 0), wobble=0.012, **kw):
    """x로 뻗은 두둑(단면 7점 아치). 양 끝은 낮게 둥글린다. 노드 로컬 z 0이 두둑 중심선."""
    prof = [(-1.0, 0.0), (-0.78, 0.5), (-0.42, 0.88), (0.0, 1.0), (0.42, 0.88), (0.78, 0.5), (1.0, 0.0)]
    verts, cols, faces = [], [], []
    S = segs + 1
    for s in range(S):
        t = s / segs
        x = x0 + (x1 - x0) * t
        end = min(t, 1 - t) * (x1 - x0)
        taper = min(1.0, 0.35 + end / 0.25 * 0.65)
        hs = h * taper * (1 + 0.12 * n2(x, 0, 2.3, seed) + 0.06 * n2(x, 0, 7.9, seed + 1))
        ws = half_w * (0.75 + 0.25 * taper) * (1 + 0.07 * n2(x, 1, 3.1, seed))
        zc = wobble * n2(x, 2, 1.7, seed)
        for k, (pz, py) in enumerate(prof):
            clod = 0.06 * n2(x * 3 + k, pz, 4.3, seed + 2) * py
            verts.append((x, py * hs * (1 + clod), zc + pz * ws))
            c = lerp(base_col, top_col, py ** 1.5)
            cols.append(tuple(min(1, ch * (1 + 0.06 * n2(x, pz, 5.7, seed + 3))) for ch in c))
    P = len(prof)
    for s in range(segs):
        for k in range(P - 1):
            a = s * P + k
            faces.append([a, a + 1, a + 1 + P, a + P])
    faces.append(list(reversed(range(P))))
    faces.append([segs * P + k for k in range(P)])
    kw.setdefault('jitter', 0.0)
    return node.mesh(verts, faces, at=at, vcols=cols, sharp=80, **kw)


# ---------------------------------------------------------------------------
# board.farm  받침(옆면 판자) + board.farm.top(흙 윗면)
# ---------------------------------------------------------------------------
board = kit.part('board.farm', extras={'size': [12.0, 8.0, 0.4]})
board.ground_ao = False
PT = 0.07   # 판자 두께
for side in ('front', 'back'):
    zs = 4.0 - PT / 2 if side == 'front' else -4.0 + PT / 2
    for row, (y0, hh) in enumerate(((-0.4, 0.205), (-0.19, 0.21))):
        for k, (xa, xb) in enumerate(((-6.0 + PT, -0.05), (0.05, 6.0 - PT))):
            board.box(xb - xa - 0.02, PT, hh - 0.012, at=((xa + xb) / 2, y0, zs), color='wood', bevel=0.018,
                      tilt=0.35, vary=0.0, shade=(1.04 if (row + k) % 2 else 0.95) * (1.1 if row else 0.92))
for side in (-1, 1):
    xs = side * (6.0 - PT / 2)
    for row, (y0, hh) in enumerate(((-0.4, 0.205), (-0.19, 0.21))):
        for k, (za, zb) in enumerate(((-4.0 + PT, -0.05), (0.05, 4.0 - PT))):
            board.box(PT, zb - za - 0.02, hh - 0.012, at=(xs, y0, (za + zb) / 2), color='wood', bevel=0.018,
                      tilt=0.35, shade=(0.97 if (row + k) % 2 else 1.03) * (1.1 if row else 0.92))
# 모서리 기둥과 가운데 띠쇠
for (x, z) in ((-6, -4), (6, -4), (-6, 4), (6, 4)):
    board.box(0.16, 0.16, 0.44, at=(x - 0.0 * x, -0.41, z), color='wood-dark', bevel=0.025)
for (x, z, w, d) in ((0, 4.0, 0.12, 0.09), (0, -4.0, 0.12, 0.09), (-6.0, 0, 0.09, 0.12), (6.0, 0, 0.09, 0.12)):
    board.box(w, d, 0.42, at=(x, -0.405, z), color='wood-dark', bevel=0.02, segs=1)

top = board.part('top')
top.ground_ao = False


def top_h(x, z):
    edge = min(6 - abs(x), 4 - abs(z))
    return 0.006 * n2(x, z, 0.9, 3.0) + 0.004 * n2(x, z, 2.7, 5.0) - (0.012 if edge < 0.05 else 0.0)


def top_c(x, z):
    field = (-3.6 < x < 3.6) and (-1.6 < z < 2.5)
    nb = (3.6 < x < 5.9) and (-1.95 < z < -0.95)
    base = FURROW if field else (lerp(FURROW, SOIL, 0.5) if nb else YARD)
    v = 0.05 * n2(x, z, 0.8, 7.0)
    return tuple(min(1, c * (1 + v)) for c in base)


grid(top, -6.0 + PT, 6.0 - PT, -4.0 + PT, 4.0 - PT, 22, 15, top_h, top_c)

# ---------------------------------------------------------------------------
# terrain.rows  이랑 8줄: row.1~row.8, z -1.25부터 0.5 간격, x -3.3~3.3, 폭 0.34, 높이 0.12
# ---------------------------------------------------------------------------
rows = kit.group('terrain.rows', extras={'count': 8, 'plantsPerRow': 74})
for i in range(8):
    z = -1.25 + 0.5 * i
    r = rows.child(f'row.{i + 1}', at=(0.0, 0.0, z), extras={'row': i + 1})
    ridge(r, -3.3, 3.3, 0.17, 0.12, 26, SOIL_DARK, ROW_TOP, seed=i * 3.7)

# 이웃 밭 두 이랑 (x 3.7~5.8, z -1.7 · -1.2)
nrows = kit.part('terrain.neighbor-rows', at=(4.75, 0.0, -1.45))
for k, dz in enumerate((-0.25, 0.25)):
    ridge(nrows, -1.05, 1.05, 0.17, 0.12, 8, SOIL_DARK, K.mix('soil', 'soil-dark', 0.25), seed=20 + k,
          at=(0, 0, dz))

# 둑 (z 2.55~3.15, 높이 0.18)
bank = kit.part('terrain.bank', at=(0.0, 0.0, 2.85))
ridge(bank, -5.92, 5.92, 0.30, 0.18, 40, SOIL_DARK, K.mix('soil', 'leaf-dark', 0.42), seed=31.0, wobble=0.02)

# 가장자리 길 (z 3.25~4.0): 바퀴 자국 두 줄
path = kit.part('path.edge', at=(0.0, 0.0, 3.62))
path.ground_ao = False
RUTS = (-0.2, 0.2)


def path_h(x, z):
    r = min(abs(z - a) for a in RUTS)
    dip = -0.006 if r < 0.06 else 0.0
    edge = 0.375 - abs(z)
    lift = 0.012 if edge > 0.06 else 0.012 * max(0.0, edge) / 0.06
    return lift + dip + 0.003 * n2(x, z, 1.9, 11.0)


def path_c(x, z):
    r = min(abs(z - a) for a in RUTS)
    base = K.resolve_color('soil-dry')
    if r < 0.06:
        base = K.mix('soil-dry', 'soil', 0.45)
    elif abs(z) > 0.3:
        base = K.mix('soil-dry', 'leaf-dry', 0.25)
    v = 0.05 * n2(x, z, 1.1, 13.0)
    return tuple(min(1, c * (1 + v)) for c in base)


grid(path, -5.93, 5.93, -0.375, 0.375, 30, 6, path_h, path_c)

# ---------------------------------------------------------------------------
# bld.cold-store  저온 저장고 (-1.5, -3.1), 1.8 × 1.6 × 2.0, 문 z -2.3, 왼쪽 경첩
# ---------------------------------------------------------------------------
WALL_CS = K.mix('paper', 'tin', 0.5)
cs = kit.part('bld.cold-store', at=(-1.5, 0.0, -3.1), extras={'size': [1.8, 1.6, 2.0]})
cs.box(1.9, 1.7, 0.1, at=(0, 0, 0), color='concrete', bevel=0.02)
cs.box(1.78, 1.58, 1.72, at=(0, 0.1, 0), color=WALL_CS, bevel=0.03)
# 지붕: 뒤로 기운 판 + 처마 띠
cs.box(2.0, 1.85, 0.08, at=(0, 1.83, 0.0), color='tin', shade=0.82, bevel=0.02, rot=(-4, 0, 0))
cs.box(2.02, 0.06, 0.1, at=(0, 1.78, 0.93), color='rust', bevel=0.015, segs=1)
# 패널 이음 띠(앞·오른쪽·왼쪽)
for x in (-0.89, 0.89):
    cs.box(0.06, 0.06, 1.72, at=(x, 0.1, 0.79), color='tin', shade=0.9, bevel=0, jitter=0.0)
for z in (-0.45, 0.2):
    for x in (-0.895, 0.895):
        cs.box(0.03, 0.05, 1.68, at=(x, 0.12, z), color='tin', shade=0.95, bevel=0, jitter=0.0)
# 문틀
cs.box(1.0, 0.05, 0.08, at=(0, 1.86 - 0.08, 0.80), color='tin', shade=0.85, bevel=0.012, segs=1)
for x in (-0.47, 0.47):
    cs.box(0.07, 0.05, 1.76, at=(x, 0.1, 0.80), color='tin', shade=0.85, bevel=0.012, segs=1)
# 냉각기(오른쪽 옆)와 배관
cs.box(0.34, 0.62, 0.55, at=(1.08, 0.1, 0.1), color='tin', shade=0.92, bevel=0.025)
cs.cyl(0.19, 0.03, at=(1.26, 0.38, 0.1), axis='x', color='metal', n=14, bevel=0, shade=0.55)
cs.cyl(0.05, 0.03, at=(1.275, 0.38, 0.1), axis='x', color='metal', n=8, bevel=0, shade=0.9)
cs.cyl(0.022, 0.8, at=(0.93, 0.6, -0.28), axis='y', color='metal', n=6, bevel=0)
cs.cyl(0.022, 0.25, at=(1.0, 1.39, -0.28), axis='x', color='metal', n=6, bevel=0)
# 문 위 작은 등(발광)
cs.box(0.16, 0.08, 0.07, at=(0, 1.92, 0.84), color='metal', bevel=0.01, segs=1)
door = cs.part('door', at=(-0.44, 0.1, 0.80), extras={'hinge': 'left', 'opens': 'out'})
door.ground_ao = False
door.box(0.86, 0.07, 1.72, at=(0.43, 0.0, 0.035), color='tin', shade=1.06, bevel=0.025)
door.box(0.06, 0.06, 0.34, at=(0.74, 0.78, 0.1), color='metal', bevel=0.012, segs=1)
door.box(0.12, 0.05, 0.05, at=(0.70, 0.93, 0.1), color='metal', bevel=0.01, segs=1, shade=0.8)
for y in (0.2, 1.45):
    door.box(0.1, 0.04, 0.12, at=(0.02, y, 0.08), color='metal', bevel=0.01, segs=1, shade=0.8)

# ---------------------------------------------------------------------------
# bld.neighbor  이웃집 (4.7, -3.1), 2.4 × 1.8 × 2.4. 창 (4.2, 1.35, -2.18), 덧창이 오른쪽에서 미끄러져 닫힌다
# ---------------------------------------------------------------------------
PLASTER = K.mix('paper', 'concrete', 0.32)
nb = kit.part('bld.neighbor', at=(4.7, 0.0, -3.1), extras={'size': [2.4, 1.8, 2.4]})
WH, RH = 1.72, 2.22
WX, WY, WW, WHH = -0.5, 1.35, 0.72, 0.56
nb.box(2.46, 1.86, 0.22, at=(0, 0, 0), color='concrete', shade=0.9, bevel=0.02)
# 앞벽은 창 구멍이 있는 판, 나머지는 박공 몸통
nb.panel(2.36, WH - 0.22, 0.08, holes=[(WX - WW / 2, WY - WHH / 2 - 0.22, WX + WW / 2, WY + WHH / 2 - 0.22)],
         at=(0, 0.22, 0.86), color=PLASTER, bevel=0.02)
nb.prism([(-0.80, 0.0), (0.9, 0.0), (0.9, WH - 0.22), (0.0, RH - 0.22), (-0.80, WH - 0.22)], 2.36,
         at=(0, 0.22, 0.0), rot=(0, 90, 0), color=PLASTER, shade=0.97, bevel=0.025)
# 지붕(파란 함석): 앞뒤 두 판, 골 띠, 용마루
th = math.atan2(RH - WH, 0.9)
L = 1.08 / math.cos(th)
for sgn in (1, -1):
    zm = sgn * 0.54
    ym = RH - 0.54 * math.tan(th) + 0.03
    nb.box(2.72, L, 0.06, at=(0, ym - 0.0, zm), rot=(math.degrees(th) * sgn, 0, 0), color='neighbor-2', bevel=0.02)
    for k in range(7):
        x = -1.2 + k * 0.4
        nb.box(0.04, L - 0.04, 0.025, at=(x, ym + 0.055 * math.cos(th), zm + sgn * 0.0),
               rot=(math.degrees(th) * sgn, 0, 0), color='neighbor-2', shade=1.12, bevel=0, jitter=0.0)
nb.cyl(0.06, 2.76, at=(0, RH + 0.05, 0), axis='x', n=8, color='neighbor-2', shade=0.8, bevel=0)
# 창틀·덧창 레일
for (x, y, w, h) in ((WX, WY - WHH / 2 - 0.05, WW + 0.16, 0.06), (WX, WY + WHH / 2, WW + 0.12, 0.05)):
    nb.box(w, 0.07, h, at=(x, y, 0.92), color='wood-dark', bevel=0.012, segs=1)
for x in (WX - WW / 2 - 0.03, WX + WW / 2 + 0.03):
    nb.box(0.05, 0.06, WHH, at=(x, WY - WHH / 2, 0.92), color='wood-dark', bevel=0, jitter=0.0)
nb.box(1.75, 0.05, 0.04, at=(WX + 0.55, WY + WHH / 2 + 0.07, 0.95), color='wood-dark', shade=0.85, bevel=0, jitter=0.0)
# 오른쪽 옆 문, 굴뚝, 가스통
nb.box(0.06, 0.62, 1.5, at=(1.21, 0.22, 0.25), color='neighbor-3', bevel=0.015, segs=1)
nb.box(0.04, 0.08, 0.04, at=(1.25, 0.95, 0.47), color='metal', bevel=0, jitter=0.0)
nb.box(0.1, 0.8, 0.07, at=(1.25, 1.75, 0.25), color='neighbor-2', shade=0.85, bevel=0.015, segs=1, rot=(0, 0, 0))
nb.cyl(0.07, 0.62, at=(-0.75, 1.75, -0.45), n=8, color='metal', shade=0.8, bevel=0)
nb.cyl(0.11, 0.05, at=(-0.75, 2.36, -0.45), n=8, color='metal', shade=0.7, bevel=0)
nb.lathe([(0.0, 0.0), (0.15, 0.0), (0.16, 0.05), (0.16, 0.62), (0.1, 0.72), (0.04, 0.74), (0.04, 0.8), (0.0, 0.8)],
         at=(-1.36, 0.0, 0.35), n=10, color='neighbor-1', shade=0.9)
win = nb.part('window', at=(WX, WY, 0.865), extras={'world': [4.2, 1.35, -2.235]})
win.ground_ao = False
glass = win.part('glass')  # bld.neighbor.window.glass: 덧창을 닫을 때 런타임이 숨긴다
glass.ground_ao = False
glass.box(WW, 0.02, WHH, at=(0, -WHH / 2, 0.0), color='glow', mat='glow', bevel=0, jitter=0.0)
win.box(0.03, 0.025, WHH, at=(0, -WHH / 2, 0.012), color='wood-dark', bevel=0, jitter=0.0)
win.box(WW, 0.025, 0.03, at=(0, -0.015, 0.012), color='wood-dark', bevel=0, jitter=0.0)
# 덧창은 기본(열린) 자리, 창 오른쪽 레일 위에 둔다. 닫힌 자리는 창 앞(x WX). openX·closedX는 부모(bld.neighbor) 로컬 x
SHUT_OPEN = 0.82
shutter = nb.part('shutter', at=(WX + SHUT_OPEN, WY - WHH / 2 - 0.03, 0.985),
                  extras={'openX': WX + SHUT_OPEN, 'closedX': WX, 'closedOffset': [-SHUT_OPEN, 0.0, 0.0]})
shutter.ground_ao = False
shutter.box(WW + 0.08, 0.035, WHH + 0.06, at=(0, 0, 0), color='wood', bevel=0.012)
for y in (0.1, WHH - 0.04):
    shutter.box(WW + 0.02, 0.025, 0.06, at=(0, y - 0.03, 0.025), color='wood', shade=0.85, bevel=0, jitter=0.0)
shutter.box(0.05, 0.03, 0.12, at=(-(WW / 2) + 0.06, WHH / 2 - 0.03, 0.03), color='metal', bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# bld.wondumak  원두막 (4.8, 0.1), 1.6 × 1.6, 마루 0.9, 지붕 꼭대기 2.7. 앞 왼쪽 기둥 (4.05, 0.9)
# ---------------------------------------------------------------------------
wd = kit.part('bld.wondumak', at=(4.8, 0.0, 0.1), extras={'floor': 0.9, 'post': [4.05, 0.0, 0.9]})
for (x, z) in ((-0.75, 0.8), (0.75, 0.8), (-0.75, -0.8), (0.75, -0.8)):
    wd.box(0.11, 0.11, 2.08, at=(x, 0, z), color='wood-dark', bevel=0.02, tilt=1.2)
    wd.box(0.2, 0.2, 0.06, at=(x, 0, z), color='concrete', bevel=0.015, segs=1)
for z in (-0.8, 0.8):
    wd.box(1.66, 0.1, 0.1, at=(0, 0.78, z), color='wood', bevel=0.015, segs=1, tilt=0.6)
for x in (-0.75, 0.75):
    wd.box(0.1, 1.66, 0.08, at=(x, 0.79, 0), color='wood', bevel=0.015, segs=1, tilt=0.6)
for k in range(6):
    z = -0.75 + k * 0.3
    wd.box(1.6, 0.28, 0.04, at=(0, 0.86, z), color='wood-light', bevel=0.008, segs=1, tilt=0.5,
           shade=1.0 + 0.05 * ((k * 5) % 3 - 1))
# 난간(뒤·오른쪽), 사다리
wd.box(1.6, 0.05, 0.06, at=(0, 1.22, -0.8), color='wood', bevel=0, tilt=1.0)
wd.box(0.05, 1.6, 0.06, at=(0.75, 1.22, 0), color='wood', bevel=0, tilt=1.0)
for x in (-0.18, 0.18):
    wd.box(0.06, 0.06, 1.0, at=(0.15 + x, 0.0, 1.12), rot=(-14, 0, 0), color='wood', bevel=0, tilt=1.0)
for y in (0.28, 0.58):
    wd.box(0.44, 0.045, 0.045, at=(0.15, y, 1.12 - y * 0.245), color='wood-light', bevel=0, jitter=0.0)
# 지붕 아래 보
for z in (-0.8, 0.8):
    wd.box(1.75, 0.1, 0.1, at=(0, 2.0, z), color='wood', bevel=0.015, segs=1)
for x in (-0.75, 0.75):
    wd.box(0.1, 1.75, 0.08, at=(x, 2.02, 0), color='wood', bevel=0.015, segs=1)
# 짚 지붕: 볼록한 모임지붕(층마다 결 색), 처마 밑은 어둡게, 꼭지 매듭
S2 = math.sqrt(2)
roof_prof = [(0.0, 2.0), (1.12 * S2, 2.0), (1.14 * S2, 2.09), (1.0 * S2, 2.2), (0.84 * S2, 2.3), (0.66 * S2, 2.4),
             (0.46 * S2, 2.49), (0.26 * S2, 2.57), (0.0, 2.62)]
roof_cols = [K.shade('straw', 0.55), K.shade('straw', 0.62), K.shade('straw', 0.86), K.shade('straw', 1.02),
             K.shade('straw', 0.9), K.shade('straw', 1.04), K.shade('straw', 0.92), K.shade('straw', 1.06), K.shade('straw', 1.0)]
wd.lathe(roof_prof, n=4, phase=45, at=(0, 0, 0), color='straw', ring_colors=roof_cols, sharp=40)
wd.lathe([(0.13, 2.56), (0.11, 2.64), (0.05, 2.69), (0.0, 2.7)], n=6, at=(0, 0, 0), color='straw', shade=0.75)

# ---------------------------------------------------------------------------
# 창고 앞 의자·장부·주소록
# ---------------------------------------------------------------------------
bench = kit.part('prop.shed-bench', at=(-3.3, 0.0, -1.6), extras={'seat': 0.45})
for k, dz in enumerate((-0.09, 0.09)):
    bench.box(1.12, 0.17, 0.045, at=(0, 0.405, dz), color='wood-light', bevel=0.015, tilt=1.2, shade=(1.03, 0.96)[k])
for x in (-0.46, 0.46):
    for dz in (-0.13, 0.13):
        bench.box(0.06, 0.06, 0.4, at=(x, 0, dz), color='wood-dark', bevel=0.012, segs=1, tilt=1.5)
    bench.box(0.06, 0.32, 0.05, at=(x, 0.12, 0), color='wood-dark', bevel=0.01, segs=1, tilt=1.0)
    bench.box(0.07, 0.36, 0.05, at=(x, 0.355, 0), color='wood', bevel=0.01, segs=1)

ledger = kit.part('prop.ledger', at=(-3.52, 0.45, -1.6), yaw=-8, extras={'open': True})
ledger.ground_ao = False
COVER = 'chalk'
ledger.box(0.45, 0.31, 0.012, at=(0, 0, 0), color=COVER, bevel=0.004, segs=1)
ledger.box(0.205, 0.29, 0.018, at=(-0.112, 0.012, 0), color='paper', bevel=0.004, segs=1, rot=(0, 0, 2.5))
ledger.box(0.03, 0.3, 0.02, at=(0, 0.006, 0), color=COVER, shade=0.85, bevel=0.004, segs=1)
ledger.box(0.205, 0.29, 0.012, at=(0.112, 0.012, 0), color='paper', shade=0.96, bevel=0.003, segs=1, rot=(0, 0, -2.5))
page = ledger.part('page', at=(0.008, 0.026, 0.0), extras={'hinge': 'spine', 'canvas': [0.205, 0.285]})
page.ground_ao = False
page.plate(0.205, 0.285, at=(0.1025, 0.0, 0.1425), rot=(-90, 0, 0), color='paper', thick=0.003)

ab = kit.group('prop.address-book', at=(-3.0, 0.45, -1.58), yaw=12)
thin = ab.state('thin', default=True)
thin.ground_ao = False
thin.box(0.15, 0.21, 0.012, at=(0, 0, 0), color='neighbor-2', bevel=0.004, segs=1)
thin.box(0.138, 0.2, 0.01, at=(0.004, 0.001, 0), color='paper', bevel=0.002, segs=1)
thin.cyl(0.005, 0.15, at=(0.11, 0.008, 0.0), axis='z', n=6, color='crate', bevel=0)
thick = ab.state('thick')
thick.ground_ao = False
thick.box(0.155, 0.215, 0.05, at=(0, 0, 0), color='neighbor-2', bevel=0.006, segs=1)
thick.box(0.145, 0.205, 0.042, at=(0.006, 0.004, 0), color='paper', bevel=0.003, segs=1)
for k, (z, col) in enumerate(((-0.06, 'crate'), (0.0, 'sack'), (0.055, 'leaf'))):
    thick.box(0.025, 0.03, 0.01, at=(0.085, 0.02 + k * 0.008, z), color=col, bevel=0, jitter=0.0)
thick.box(0.16, 0.012, 0.056, at=(0, -0.003, 0.05), color='rust', shade=0.8, bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# 길가 말뚝 (3.8, 2.85), 걸이 높이 1.0
# ---------------------------------------------------------------------------
post = kit.part('prop.path-post', at=(3.8, 0.0, 2.85), extras={'hook': [0.0, 1.0, 0.07]})
post.box(0.1, 0.1, 1.28, at=(0, 0, 0), color='wood-dark', bevel=0.018, tilt=1.6)
post.lathe([(0.075, 1.27), (0.075, 1.3), (0.0, 1.36)], n=4, phase=45, color='wood-dark', shade=0.85)
post.cyl(0.018, 0.14, at=(0, 1.0, 0.11), axis='z', n=6, color='wood-light', bevel=0)
post.box(0.12, 0.02, 0.05, at=(0, 0.6, 0.05), color='straw', bevel=0, jitter=0.0, shade=0.9)

# ---------------------------------------------------------------------------
# 모종 상자 (.full / .empty). 둑 위 6자리: x -3.6~-0.6, y 0.18, z 2.85
# ---------------------------------------------------------------------------
SLOTS = [(-3.6 + 0.6 * i, 0.17, 2.85) for i in range(6)]
tray = kit.part('prop.seedling-tray', at=SLOTS[0], extras={'slots': [c for s in SLOTS for c in s]})
TW, TD, TH = 0.54, 0.34, 0.12
tray.box(TW, TD, 0.025, at=(0, 0, 0), color='crate', bevel=0.008, segs=1)
for (x, z, w, d) in ((0, TD / 2 - 0.012, TW, 0.024), (0, -TD / 2 + 0.012, TW, 0.024),
                     (TW / 2 - 0.012, 0, 0.024, TD - 0.048), (-TW / 2 + 0.012, 0, 0.024, TD - 0.048)):
    tray.box(w, d, TH, at=(x, 0, z), color='crate', bevel=0.008, segs=1)
for x in (-0.15, 0.0, 0.15):
    tray.box(0.08, 0.012, 0.04, at=(x, 0.05, TD / 2 + 0.001), color='crate', shade=0.62, bevel=0, jitter=0.0)
full = tray.state('full', default=True)
full.ground_ao = False
full.box(TW - 0.05, TD - 0.05, 0.02, at=(0, 0.075, 0), color='soil-rich', bevel=0, jitter=0.0)


def tuft(node, x, z, y0, h, col, n=3, seed=0.0, spread=18):
    for b in range(n):
        a = (b / n) * math.tau + seed
        lean = math.radians(spread + 8 * math.sin(seed * 3 + b))
        dx, dz = math.sin(a) * math.sin(lean) * h, math.cos(a) * math.sin(lean) * h
        w = 0.008
        bx, bz = math.cos(a) * w, -math.sin(a) * w
        verts = [(x - bx, y0, z - bz), (x + bx, y0, z + bz), (x + dx * 0.2, y0, z + dz * 0.2 + 0.004),
                 (x + dx, y0 + h * math.cos(lean), z + dz)]
        node.mesh(verts, [[0, 1, 3], [1, 2, 3], [2, 0, 3], [2, 1, 0]], color=col, vcols=[K.mix(col, 'leaf-dark', 0.5)] * 3 + [col],
                  sharp=180, ao=False, ao_cast=False, _fix_normals=True)


for i in range(5):
    for j in range(3):
        x = -0.2 + i * 0.1
        z = -0.1 + j * 0.1
        tuft(full, x, z, 0.095, 0.075 + 0.015 * ((i + j * 2) % 3), 'leaf', n=3, seed=i * 1.3 + j * 2.1)
empty = tray.state('empty')
empty.ground_ao = False
empty.box(TW - 0.06, TD - 0.06, 0.006, at=(0, 0.025, 0), color='soil-rich', shade=1.1, bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# 보리 씨 바구니 (3.55, 0, -0.75)
# ---------------------------------------------------------------------------
bb = kit.part('prop.barley-basket', at=(3.55, 0.0, -0.75))
prof = [(0.0, 0.0), (0.15, 0.0), (0.18, 0.03), (0.2, 0.08), (0.215, 0.14), (0.23, 0.2), (0.24, 0.22), (0.225, 0.225),
        (0.205, 0.2), (0.19, 0.1), (0.0, 0.1)]
rc = [K.shade('straw', 0.85 if k % 2 else 1.0) for k in range(len(prof))]
bb.lathe(prof, n=14, color='straw', ring_colors=rc)
bb.blob(0.17, at=(0, 0.19, 0), color='leaf-dry', subdiv=1, noise_amp=0.12, scale=(1, 0.28, 1), ao=True)
for sgn in (-1, 1):
    bb.box(0.035, 0.035, 0.12, at=(sgn * 0.235, 0.17, 0), rot=(0, 0, -sgn * 12), color='straw', shade=0.8, bevel=0.008, segs=1)

# ---------------------------------------------------------------------------
# 우편함: 저장고 문 오른쪽 앞 (-0.42, 0, -2.18)
# ---------------------------------------------------------------------------
mb = kit.part('prop.mailbox', at=(-0.42, 0.0, -2.18), extras={'slot': [0.0, 1.06, 0.13]})
mb.box(0.07, 0.07, 0.92, at=(0, 0, 0), color='wood-dark', bevel=0.012, tilt=1.5)
mb.box(0.3, 0.22, 0.24, at=(0, 0.9, 0), color='neighbor-1', bevel=0.025)
mb.cyl(0.11, 0.3, at=(0, 1.14, 0), axis='x', n=10, color='neighbor-1', shade=1.05, bevel=0)
mb.box(0.16, 0.012, 0.03, at=(0, 1.04, 0.111), color='metal', shade=0.6, bevel=0, jitter=0.0)
mb.box(0.03, 0.02, 0.14, at=(0.16, 1.02, 0.02), color='crate', bevel=0, jitter=0.0)

# ---------------------------------------------------------------------------
# sign.price-sheet  창고 앞벽 값 종이 평면 0.42 × 0.6, 중심 (-3.5, 1.45, -1.98). 앞면 UV 0..1(캔버스)
# ---------------------------------------------------------------------------
sign = kit.part('sign.price-sheet', at=(-3.5, 1.15, -1.983), extras={'canvas': [0.42, 0.6], 'center': [-3.5, 1.45, -1.98]})
sign.ground_ao = False
sign.plate(0.42, 0.6, at=(0, 0, 0), color='paper', thick=0.003, ao=False)

# ---------------------------------------------------------------------------
# trace.fertilizer-empty-sacks  빈 포대 묶음, 창고 앞 (-4.6, 0, -1.2)
# ---------------------------------------------------------------------------
sk = kit.part('trace.fertilizer-empty-sacks', at=(-4.6, 0.0, -1.2))
for k in range(5):
    y = k * 0.024
    sk.box(0.52, 0.8, 0.022, at=(0.01 * math.sin(k * 2.1), y, 0.012 * math.cos(k * 1.7)), rot=(0, (k * 7) % 11 - 5, 0),
           color='paper', shade=0.97 + 0.02 * (k % 2), bevel=0.008, segs=1, jitter=0.015)
    sk.box(0.5, 0.06, 0.004, at=(0.01 * math.sin(k * 2.1), y + 0.022, 0.18 + 0.012 * math.cos(k * 1.7)),
           rot=(0, (k * 7) % 11 - 5, 0), color='leaf', shade=0.9, bevel=0, jitter=0.0)
    sk.box(0.5, 0.03, 0.004, at=(0.01 * math.sin(k * 2.1), y + 0.022, 0.26 + 0.012 * math.cos(k * 1.7)),
           rot=(0, (k * 7) % 11 - 5, 0), color='leaf', shade=0.9, bevel=0, jitter=0.0)
for z in (-0.22, 0.22):
    sk.box(0.56, 0.03, 0.135, at=(0, -0.003, z), color='straw', shade=0.85, bevel=0.006, segs=1)

# ---------------------------------------------------------------------------
# kit-farm.static  변하지 않는 장식: 뒤 울타리, 저장고 옆 상자, 가장자리 돌
# ---------------------------------------------------------------------------
st = kit.static
for k, x in enumerate((0.05, 1.05, 2.05)):
    st.box(0.08, 0.08, 0.95, at=(x, 0, -3.86), color='wood-dark', bevel=0.015, segs=1, tilt=2.0, vary=0.05)
for y in (0.35, 0.72):
    st.box(2.2, 0.04, 0.08, at=(1.05, y, -3.82), color='wood', bevel=0.012, segs=1, tilt=1.2)
for k, y in enumerate((0.0, 0.29)):
    st.box(0.5, 0.36, 0.28, at=(-0.18, y, -3.55), rot=(0, 4 - 9 * k, 0), color='crate', bevel=0.02, segs=1)
    st.box(0.42, 0.37, 0.05, at=(-0.18, y + 0.15, -3.55), rot=(0, 4 - 9 * k, 0), color='crate', shade=0.6, bevel=0, jitter=0.0)
for (x, z, r) in ((-5.82, 2.3, 0.13), (-5.7, 2.15, 0.08), (5.85, 0.95, 0.11), (5.7, 2.35, 0.09), (-2.25, -3.9, 0.1)):
    st.blob(r, at=(x, r * 0.35, z), color='concrete', subdiv=1, noise_amp=0.25, scale=(1.2, 0.75, 1.0), flat_bottom=True)


# ---------------------------------------------------------------------------
# 리뷰
# ---------------------------------------------------------------------------
def compare(k):
    if k.args.compare:
        cdir = k.args.compare_dir
        glbs = [(os.path.join(cdir, 'bld.shed.plain.glb'), (-4.3, 0.0, -3.0), 0.0),
                (os.path.join(cdir, 'ch.youth.plain.glb'), (0.0, 0.0, 1.0), 20.0),
                (os.path.join(cdir, 'ch.youth.plain.glb'), (-2.6, 0.0, -1.55), 0.0),
                (os.path.join(cdir, 'ch.youth.plain.glb'), (4.2, 0.9, 0.3), 0.0)]
        glbs = [g for g in glbs if os.path.exists(g[0])]
        if glbs:
            k.compare(glbs, 'compare-field', K.View('compare-field', 25, 35))
            k.compare(glbs, 'compare-close', K.View('compare-close', 25, 22, target=(-2.4, 0.9, -2.0), span=(6.4, 4.0)))
    context(k)


def context(k):
    """리뷰 전용: kit-farm-deco·kit-onion-plants 원시 GLB를 불러 런타임처럼 포기를 이랑에 늘어놓고 본다(GLB에는 안 들어간다)."""
    import bpy
    import random as _r
    kits = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(k.args.out))))
    deco = os.path.join(kits, 'kit-farm-deco', 'work', 'kit-farm-deco.raw.glb')
    plants = os.path.join(kits, 'kit-onion-plants', 'work', 'kit-onion-plants.raw.glb')
    if not (os.path.exists(deco) and os.path.exists(plants)):
        return
    made = []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=deco)
    bpy.ops.import_scene.gltf(filepath=plants)
    new = [o for o in bpy.data.objects if o not in before]
    made.extend(new)
    by = {o.name.split('.0')[0] if o.name.endswith(('.001', '.002')) else o.name: o for o in new}
    for o in new:
        if o.get('state') and not o.get('default'):
            o.hide_render = True
    proto = next(o for o in new if o.get('id') == 'onion.plant-proto')
    bulb = next(o for o in new if o.get('id') == 'onion.bulb')
    weed = next(o for o in new if o.get('id') == 'weed.clump')
    barley = next(o for o in new if o.get('id') == 'barley.tuft')
    for o in (proto, bulb, weed, barley):
        o.hide_render = True
    rng = _r.Random(7)
    col = bpy.context.scene.collection

    def inst(src, x, y, z, s, yaw):
        o = src.copy()
        col.objects.link(o)
        o.hide_render = False
        o.location = K.gv(x, y, z)
        o.scale = (s, s, s)
        o.rotation_euler = (0, 0, math.radians(yaw))
        made.append(o)

    for i in range(8):
        zc = -1.25 + 0.5 * i
        for c in (-0.07, 0.07):
            for j in range(37):
                x = -3.2 + j * (6.4 / 36) + rng.uniform(-0.02, 0.02)
                if i < 3:
                    inst(barley, x, 0.1, zc + c, 0.18 * rng.uniform(0.85, 1.1), rng.uniform(0, 360))
                else:
                    inst(proto, x, 0.1, zc + c, 0.3 * rng.uniform(0.9, 1.1), rng.uniform(-25, 25) + (0 if c < 0 else 180))
        for j in range(5):
            inst(weed, rng.uniform(-3.2, 3.2), 0.0, zc + 0.25, rng.uniform(0.1, 0.2), rng.uniform(0, 360))
    tray = k.nodes['prop.seedling-tray'].obj
    extra = []
    for sx in (-3.0, -2.4, -1.8, -1.2, -0.6):
        o = tray.copy(); col.objects.link(o); o.location = K.gv(sx, 0.17, 2.85); extra.append(o)
        for ch in tray.children:
            c2 = ch.copy(); col.objects.link(c2); c2.parent = o; extra.append(c2)
    made.extend(extra)
    bpy.context.view_layer.update()
    k.render(K.View('context', 25, 35), filename='kit-farm-context.png')
    k.render(K.View('context-close', 25, 30, target=(0.0, 0.4, 0.6), span=(4.2, 2.6)), filename='kit-farm-context-close.png')
    for o in made:
        try:
            bpy.data.objects.remove(o, do_unlink=True)
        except ReferenceError:
            pass


kit.finish(review=[K.View('34', 25, 35), K.View('front', 0, 12), K.View('shed', 15, 18, target=(-3.0, 0.9, -1.8), span=(4.6, 2.9)),
                   K.View('right', 35, 30, target=(3.6, 0.8, -0.8), span=(6.0, 3.75))],
           lineups=[('props', ['prop.shed-bench', 'prop.ledger', 'prop.address-book', 'prop.path-post', 'prop.seedling-tray',
                               'prop.barley-basket', 'prop.mailbox', 'sign.price-sheet', 'trace.fertilizer-empty-sacks']),
                    ('buildings', ['bld.cold-store', 'bld.neighbor', 'bld.wondumak'])],
           after_review=compare)
