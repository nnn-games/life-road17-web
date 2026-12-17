"""kit-onion-plants: 인스턴스 원형 (L1 필수). 런타임이 상태마다 InstancedMesh 하나로 그린다.

노드(모두 원점 = 바닥 중앙, 노드 위치 (0, 0, 0))
  onion.plant-proto  잎 5장, 높이 1로 정규화, 삼각형 ≤ 48. UV v = 뿌리 0 → 잎끝 1, u = 잎 번호(0.1, 0.3, … 0.9).
                     상태(onion.seedling·young·frost-tip·…)의 높이·꺾임·색은 인스턴스 값과 v로 바꾼다.
  onion.bulb         캔 양파, 지름 0.08, 높이 0.095(목 포함). 선 자세로 만들고 눕히기는 코드가 한다.
  weed.clump         고랑 풀, 높이 1로 정규화(런타임 0.1~0.32). UV v = 뿌리 0 → 끝 1.
  barley.tuft        보리 한 포기, 높이 1로 정규화. 위 15%가 이삭(v ≥ 0.85). UV v = 뿌리 0 → 끝 1.
위치는 float로 반출한다(build-kit FLOAT_POSITION) — geometry를 그대로 InstancedMesh에 쓴다.
실행: node tools/blender/build-kit.mjs kit-onion-plants
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402

kit = K.Kit('kit-onion-plants')


def blade(verts, faces, uvs, cols, *, yaw, lean, h, r0, bend=0.35, u=0.5, mid=0.55, base_col, mid_col, tip_col,
          tip_drop=0.0, x0=0.0, z0=0.0, sides=3):
    """세모 단면 잎 하나: 바닥 고리(sides) → 가운데 고리(sides) → 끝점. 삼각형 = sides*2 + sides."""
    ay = math.radians(yaw)
    dirx, dirz = math.sin(ay), math.cos(ay)
    l1 = math.radians(lean)
    l2 = math.radians(lean + bend * 90)

    def ring(cx, cy, cz, r, v, col):
        idx = []
        for k in range(sides):
            a = math.tau * k / sides + ay
            verts.append((cx + r * math.cos(a), cy, cz - r * math.sin(a)))
            uvs.append((u + (k - 1) * 0.02, v))
            cols.append(col)
            idx.append(len(verts) - 1)
        return idx

    b = ring(x0, 0.0, z0, r0, 0.0, base_col)
    hm = h * mid
    mx = x0 + dirx * math.sin(l1) * hm
    mz = z0 + dirz * math.sin(l1) * hm
    my = math.cos(l1) * hm
    m = ring(mx, my, mz, r0 * 0.75, mid, mid_col)
    ht = h - hm
    tx = mx + dirx * math.sin(l2) * ht
    tz = mz + dirz * math.sin(l2) * ht
    ty = my + math.cos(l2) * ht - tip_drop
    verts.append((tx, ty, tz)); uvs.append((u, 1.0)); cols.append(tip_col)
    t = len(verts) - 1
    for k in range(sides):
        k2 = (k + 1) % sides
        faces.append([b[k], b[k2], m[k2], m[k]])
        faces.append([m[k], m[k2], t])


def normalize_height(verts):
    top = max(v[1] for v in verts)
    return [(x / top, y / top, z / top) for (x, y, z) in verts]


# ---------------------------------------------------------------------------
# onion.plant-proto: 잎 5장(두 줄로 어긋나게 부채꼴), 45 삼각형
# ---------------------------------------------------------------------------
verts, faces, uvs, cols = [], [], [], []
BASE = K.mix('leaf', 'paper', 0.4)
LEAVES = [(-12, 22, 1.0, 0.10), (168, 26, 0.93, 0.08), (24, 12, 0.86, 0.05), (196, 16, 0.8, 0.04), (92, 6, 0.97, 0.0)]
for i, (yaw, lean, h, drop) in enumerate(LEAVES):
    blade(verts, faces, uvs, cols, yaw=yaw, lean=lean, h=h, r0=0.042, bend=0.18 + 0.05 * (i % 2), u=0.1 + 0.2 * i,
          base_col=BASE, mid_col=K.resolve_color('leaf'), tip_col=K.mix('leaf', 'leaf-dark', 0.15), tip_drop=drop)
plant = kit.part('onion.plant-proto', extras={'normalized': True, 'leaves': 5})
plant.ground_ao = False
plant.mesh(normalize_height(verts), faces, uvs=uvs, vcols=cols, color='leaf', ao=False)

# ---------------------------------------------------------------------------
# onion.bulb: 지름 0.08
# ---------------------------------------------------------------------------
bulb = kit.part('onion.bulb', extras={'diameter': 0.08})
prof = [(0.0, 0.0), (0.014, 0.003), (0.031, 0.013), (0.04, 0.03), (0.037, 0.047), (0.026, 0.062), (0.011, 0.074),
        (0.006, 0.088), (0.0, 0.095)]
rc = [K.mix('onion', 'paper', 0.35), K.shade('onion', 0.95), 'onion', K.shade('onion', 1.05), 'onion',
      K.shade('onion', 0.95), K.mix('onion', 'leaf-dry', 0.4), 'leaf-dry', 'leaf-dry']
bulb.lathe(prof, n=8, color='onion', ring_colors=rc, sharp=80)

# ---------------------------------------------------------------------------
# weed.clump: 가는 풀잎 9장, 높이 1
# ---------------------------------------------------------------------------
verts, faces, uvs, cols = [], [], [], []
for i in range(9):
    yaw = i * 137.5
    lean = 14 + (i * 23) % 26
    h = 0.62 + ((i * 41) % 38) / 100
    rr = 0.06 + 0.04 * ((i * 7) % 3)
    blade(verts, faces, uvs, cols, yaw=yaw, lean=lean, h=h, r0=0.022, bend=0.25, u=(i + 0.5) / 9,
          x0=rr * math.sin(math.radians(yaw)) * 0.5, z0=rr * math.cos(math.radians(yaw)) * 0.5,
          base_col=K.resolve_color('leaf-dark'), mid_col=K.mix('leaf', 'leaf-dark', 0.3),
          tip_col=K.mix('leaf', 'leaf-dry', 0.35), tip_drop=0.04 * (i % 3), sides=3)
weed = kit.part('weed.clump', extras={'normalized': True})
weed.ground_ao = False
weed.mesh(normalize_height(verts), faces, uvs=uvs, vcols=cols, color='leaf', ao=False)

# ---------------------------------------------------------------------------
# barley.tuft: 잎 6장 + 이삭 2개(위 15%)
# ---------------------------------------------------------------------------
verts, faces, uvs, cols = [], [], [], []
for i in range(6):
    yaw = i * 60 + 15
    blade(verts, faces, uvs, cols, yaw=yaw, lean=20 + (i * 13) % 14, h=0.6 + 0.08 * (i % 3), r0=0.016, bend=0.3,
          u=(i + 0.5) / 8, base_col=K.resolve_color('leaf-dark'), mid_col=K.resolve_color('leaf'),
          tip_col=K.mix('leaf', 'leaf-dry', 0.3), tip_drop=0.05, sides=3)
for j, (yaw, lean) in enumerate(((40, 6), (220, 9))):
    # 줄기(가는 세모 기둥) + 이삭(마름모 방추)
    ay, l = math.radians(yaw), math.radians(lean)
    dx, dz = math.sin(ay) * math.sin(l), math.cos(ay) * math.sin(l)
    s0 = len(verts)
    for k in range(3):
        a = math.tau * k / 3
        verts.append((0.012 * math.cos(a), 0.0, 0.012 * math.sin(a))); uvs.append((0.85 + j * 0.1, 0.0))
        cols.append(K.resolve_color('leaf-dark'))
    hc = 0.84
    for k in range(3):
        a = math.tau * k / 3
        verts.append((dx * hc + 0.008 * math.cos(a), hc * math.cos(l), dz * hc + 0.008 * math.sin(a)))
        uvs.append((0.85 + j * 0.1, 0.84)); cols.append(K.resolve_color('leaf'))
    for k in range(3):
        k2 = (k + 1) % 3
        faces.append([s0 + k, s0 + 3 + k, s0 + 3 + k2, s0 + k2])
    # 이삭: 가운데 고리(4) 와 끝점
    e0 = len(verts)
    he = 0.93
    for k in range(4):
        a = math.tau * k / 4
        verts.append((dx * he + 0.03 * math.cos(a), he * math.cos(l), dz * he + 0.03 * math.sin(a)))
        uvs.append((0.85 + j * 0.1, 0.93)); cols.append(K.mix('leaf', 'leaf-dry', 0.5))
    verts.append((dx * 1.08, 1.08 * math.cos(l), dz * 1.08)); uvs.append((0.85 + j * 0.1, 1.0))
    cols.append(K.resolve_color('leaf-dry'))
    tip = len(verts) - 1
    base_c = s0 + 4  # 줄기 윗고리의 한 점을 이삭 아래 꼭짓점으로
    for k in range(4):
        k2 = (k + 1) % 4
        faces.append([e0 + k, e0 + k2, tip])
        faces.append([e0 + k2, e0 + k, base_c])
barley = kit.part('barley.tuft', extras={'normalized': True, 'ear': 0.85})
barley.ground_ao = False
barley.mesh(normalize_height(verts), faces, uvs=uvs, vcols=cols, color='leaf', ao=False, _fix_normals=True)


def spread(k):
    # 리뷰 전용: 원형들을 나란히(실제 크기 근처로 키워) 놓는다
    lay = {'onion.plant-proto': (-0.6, 0.45), 'onion.bulb': (-0.15, 4.0), 'weed.clump': (0.25, 0.3), 'barley.tuft': (0.65, 0.3)}
    for nid, (x, sc) in lay.items():
        o = k.nodes[nid].obj
        o.location = K.gv(x, 0, 0)
        o.scale = (sc, sc, sc)


kit.finish(review=[K.View('34', 25, 20, res=(1200, 800)), K.View('front', 0, 5, res=(1200, 800))], before_review=spread)
