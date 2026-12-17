"""kit-stage: 소형 무대 공용 원판과 벽 판 (docs/assets/02-asset-list.md 3절, docs/scenes/02-staging.md 1절 소형 무대).

노드
  stage.disc   지름 5.2 m 원판. 윗면 y 0(나무 마루), 테두리(옆면) 높이 0.3 m(y -0.3~0). 원점 = 원판 중심.
  stage.wall   5.2 × 2.6 m 벽 판, 두께 0.14. 원점 = 바닥 중앙, 정면 +z. 상태 변형 4개(하나만 보인다)
               .plain(기본)  민벽: 아래 판자 징두리 + 회벽 + 위 보
               .window       가운데 오른쪽 창(빛줄기 기준). 유리는 pal.glow
               .door         왼쪽 문(문짝 포함, 닫힘)
               .open-bay     왼쪽에 넓게 뚫린 칸(선별기·복도가 보이는 자리)
실행: node tools/blender/build-kit.mjs kit-stage
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402

kit = K.Kit('kit-stage')

# ---------------------------------------------------------------------------
# stage.disc
# ---------------------------------------------------------------------------
R = 2.6
disc = kit.part('stage.disc', extras={'radius': R, 'rim': 0.3})
disc.ground_ao = False
# 몸통(옆면 테두리): 짙은 나무 회전체. 윗면 가운데는 마루 판 아래로 숨는다
disc.lathe([(0.0, -0.3), (R - 0.05, -0.3), (R, -0.26), (R, -0.04), (R - 0.035, -0.008), (R - 0.12, -0.008)],
           n=32, color='wood-dark', jitter=0.0)
# 마루 판: x로 뻗은 판자 열여섯 장, 원에 맞춰 끝을 깎는다
PW = 2 * (R - 0.04) / 16
for i in range(16):
    z0 = -(R - 0.04) + i * PW + 0.006
    z1 = z0 + PW - 0.012
    pts = []
    # 원호를 따라 끝을 4점으로
    def xr(z):
        return math.sqrt(max(0.0, (R - 0.04) ** 2 - z * z))
    zs = [z0 + (z1 - z0) * t for t in (0, 0.33, 0.67, 1)]
    right = [(xr(z), z) for z in zs]
    left = [(-xr(z), z) for z in reversed(zs)]
    ring = right + left
    verts = [(x, 0.0, z) for (x, z) in ring]
    n = len(ring)
    # 윗면 다각형 하나(볼록) + 옆 띠 없이 얇게 깐다
    faces = [list(reversed(range(n)))]
    shade = 1.0 + (0.06 if i % 3 == 0 else (-0.05 if i % 3 == 1 else 0.0))
    disc.mesh(verts, faces, color='wood-light', shade=shade, jitter=0.0)

# ---------------------------------------------------------------------------
# stage.wall
# ---------------------------------------------------------------------------
W, H, T = 5.2, 2.6, 0.14
wall = kit.group('stage.wall', extras={'width': W, 'height': H})
PLASTER = K.mix('paper', 'concrete', 0.28)
WAIN = 0.9


def spans(x0, x1, skip):
    """[x0, x1]에서 skip 구간을 뺀 조각들."""
    out = [(x0, x1)]
    for (a, b) in skip:
        nxt = []
        for (p, q) in out:
            if b <= p or a >= q:
                nxt.append((p, q))
                continue
            if a > p:
                nxt.append((p, a))
            if b < q:
                nxt.append((b, q))
        out = nxt
    return [(p, q) for (p, q) in out if q - p > 0.05]


def wall_common(node, holes, wain_skip=()):
    """회벽 판(구멍 포함) + 징두리 판자 + 징두리 띠 + 위 보."""
    node.panel(W, H, T, holes=holes, color=PLASTER, bevel=0.02)
    n = 7
    pw = W / n
    for i in range(n):
        x0 = -W / 2 + i * pw
        cx = x0 + pw / 2
        if any(a <= cx <= b for (a, b) in wain_skip):
            continue
        node.box(pw - 0.02, 0.03, WAIN, at=(cx, 0.0, T / 2 + 0.012), color='wood', bevel=0, jitter=0.01,
                 tilt=0.8, shade=1.0 + 0.06 * ((i * 7) % 3 - 1))
    for (p, q) in spans(-W / 2 - 0.02, W / 2 + 0.02, wain_skip):
        node.box(q - p, 0.06, 0.07, at=((p + q) / 2, WAIN, T / 2 + 0.02), color='wood-dark', bevel=0.015, segs=1)
    node.box(W + 0.1, T + 0.08, 0.16, at=(0, H - 0.16, 0), color='wood-dark', bevel=0.02, segs=1)


plain = wall.state('plain', default=True)
wall_common(plain, [])

# 창: 폭 1.5, 높이 1.0, 창턱 1.05, 중심 x +0.9
win = wall.state('window')
WX0, WX1, WY0, WY1 = 0.15, 1.65, 1.05, 2.05
wall_common(win, [(WX0, WY0, WX1, WY1)])
FT = 0.06
win.box(WX1 - WX0 + 0.16, 0.1, 0.06, at=((WX0 + WX1) / 2, WY0 - 0.06, T / 2 - 0.01), color='wood-dark', bevel=0.015, segs=1)
win.box(WX1 - WX0 + 0.12, 0.08, FT, at=((WX0 + WX1) / 2, WY1, 0.0), color='wood', bevel=0, jitter=0.01)
for x in (WX0 - FT / 2, WX1 + FT / 2):
    win.box(FT, 0.08, WY1 - WY0, at=(x, WY0, 0.0), color='wood', bevel=0.012, segs=1)
win.box(0.045, 0.05, WY1 - WY0, at=((WX0 + WX1) / 2, WY0, 0.0), color='wood', bevel=0, jitter=0)
win.box(WX1 - WX0, 0.05, 0.04, at=((WX0 + WX1) / 2, (WY0 + WY1) / 2 - 0.02, 0.0), color='wood', bevel=0, jitter=0)
win.box(WX1 - WX0, 0.012, WY1 - WY0, at=((WX0 + WX1) / 2, WY0, -0.02), color='glow', mat='glow', bevel=0, jitter=0)
win.extras['light'] = [(WX0 + WX1) / 2, (WY0 + WY1) / 2, 0.0]

# 문: 폭 0.95, 높이 2.05, 중심 x -1.4 (문짝은 닫힌 상태로 붙어 있다)
door = wall.state('door')
DX0, DX1, DH = -1.875, -0.925, 2.05
wall_common(door, [(DX0, 0.0, DX1, DH)], wain_skip=[(DX0 - 0.1, DX1 + 0.1)])
door.box(DX1 - DX0 + 0.2, 0.1, 0.09, at=((DX0 + DX1) / 2, DH, 0.0), color='wood-dark', bevel=0.015, segs=1)
for x in (DX0 - 0.045, DX1 + 0.045):
    door.box(0.09, 0.1, DH, at=(x, 0.0, 0.0), color='wood-dark', bevel=0.015, segs=1)
door.box(DX1 - DX0 - 0.02, 0.05, DH - 0.02, at=((DX0 + DX1) / 2, 0.0, 0.0), color='wood', bevel=0.015, segs=1, tilt=0.5)
door.box(DX1 - DX0 - 0.14, 0.02, 0.06, at=((DX0 + DX1) / 2, 0.55, 0.03), color='wood-dark', bevel=0)
door.box(DX1 - DX0 - 0.14, 0.02, 0.06, at=((DX0 + DX1) / 2, 1.5, 0.03), color='wood-dark', bevel=0)
door.cyl(0.03, 0.05, at=(DX1 - 0.12, 1.0, 0.05), axis='z', color='metal', n=6, bevel=0)

# 열린 칸: 왼쪽 폭 2.3, 높이 2.25
bay = wall.state('open-bay')
BX0, BX1, BH = -2.45, -0.15, 2.25
wall_common(bay, [(BX0, 0.0, BX1, BH)], wain_skip=[(BX0 - 0.2, BX1 + 0.05)])
bay.box(BX1 - BX0 + 0.24, T + 0.06, 0.14, at=((BX0 + BX1) / 2, BH, 0.0), color='wood-dark', bevel=0.02, segs=1)
for x in (BX0 - 0.06, BX1 + 0.06):
    bay.box(0.12, T + 0.06, BH, at=(x, 0.0, 0.0), color='wood-dark', bevel=0.02, segs=1, tilt=0.6)
bay.extras['bay'] = [BX0, 0.0, BX1, BH]

def stage_preview(k):
    # 리뷰 전용: 벽을 원판 뒤쪽 현 위치에 세워 실제 무대 구도를 본다(GLB의 노드 위치는 원점 그대로)
    k.nodes['stage.wall'].obj.location = K.gv(0, 0, -1.55)


kit.finish(review=[K.View('34', 25, 30), K.View('front', 0, 8)],
           lineups=[('walls', ['stage.wall'])], before_review=stage_preview)
