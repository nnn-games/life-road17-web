"""kit-farm-deco: 주 무대 장식 (L1 선택, 실패해도 진행).

노드
  deco.persimmon  감나무 (2.8, 0, -3.3), 높이 2.8. 줄기·가지·잔가지는 공통 메시, 계절은 상태 변형(하나만 보인다)
                  .autumn(기본: 주황 감과 드문 단풍잎) · .bare(빈 가지, 빈 노드) · .bud(새잎) · .summer(짙은 잎)
  deco.grass-edge 둑 발치·받침 가장자리·건물과 기둥 밑의 풀 포기(한 노드)
실행: node tools/blender/build-kit.mjs kit-farm-deco
"""
import math
import os
import random
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402

kit = K.Kit('kit-farm-deco')
rng = random.Random(K.seed_of('kit-farm-deco'))

# ---------------------------------------------------------------------------
# deco.persimmon
# ---------------------------------------------------------------------------
tree = kit.part('deco.persimmon', at=(2.8, 0.0, -3.3), extras={'height': 2.8})
BARK = K.mix('wood-dark', 'concrete', 0.25)
# 줄기: 살짝 굽은 회전체(아래 넓게)
tree.lathe([(0.0, -0.02), (0.16, -0.02), (0.135, 0.12), (0.115, 0.5), (0.1, 0.8), (0.08, 1.0), (0.05, 1.12), (0.0, 1.16)], n=8,
           color=BARK, rot=(3, 0, -4))
# 큰 가지 4개, 작은 가지 각 2개, 잔가지
LIMBS = [(-50, 38, 1.0), (40, 34, 1.05), (150, 42, 0.9), (230, 30, 0.95)]
tips = []
crown_c = (-0.3, 0.0, 0.15)   # 이웃집 지붕을 피해 왼쪽 앞으로 조금 치우친 수관
for i, (yaw, tilt, L) in enumerate(LIMBS):
    ay, at = math.radians(yaw), math.radians(tilt)
    base = (0.0, 0.82 + 0.06 * i, 0.0)
    d = (math.sin(ay) * math.sin(at), math.cos(at), math.cos(ay) * math.sin(at))
    tree.cyl(0.07, L, at=base, r_top=0.035, n=6, caps=False, rot=(tilt, yaw, 0), color=BARK, bevel=0, jitter=0.02)
    end = tuple(base[k] + d[k] * L for k in range(3))
    for j, dy in enumerate((-35, 30)):
        ay2 = math.radians(yaw + dy)
        at2 = math.radians(tilt + 18 + 8 * j)
        L2 = 0.55 + 0.1 * j
        d2 = (math.sin(ay2) * math.sin(at2), math.cos(at2), math.cos(ay2) * math.sin(at2))
        st = tuple(base[k] + d[k] * L * (0.55 + 0.3 * j) for k in range(3))
        tree.cyl(0.03, L2, at=st, r_top=0.012, n=5, caps=False, rot=(math.degrees(at2), yaw + dy, 0), color=BARK,
                 bevel=0, jitter=0.02)
        tips.append(tuple(st[k] + d2[k] * L2 for k in range(3)))
    tips.append(end)
    # 잔가지(빈 가지 계절의 잔 실루엣)
    for j in range(2):
        ay3 = math.radians(yaw + rng.uniform(-60, 60))
        at3 = math.radians(rng.uniform(20, 55))
        L3 = rng.uniform(0.25, 0.4)
        tree.cyl(0.012, L3, at=end, r_top=0.004, n=4, caps=False, rot=(math.degrees(at3), math.degrees(ay3), 0), color=BARK,
                 bevel=0, jitter=0.0)


def crown_points(n, r, y0, y1, seed):
    rr = random.Random(K.seed_of(f'crown{seed}'))
    pts = []
    for i in range(n):
        a = rr.uniform(0, math.tau)
        rad = r * math.sqrt(rr.uniform(0.15, 1.0))
        y = rr.uniform(y0, y1)
        # 둥근 수관: 위로 갈수록 좁게
        k = 1.0 - 0.45 * ((y - y0) / (y1 - y0)) ** 2
        pts.append((crown_c[0] + rad * k * math.sin(a), y, crown_c[2] + rad * k * math.cos(a)))
    return pts


autumn = tree.state('autumn', default=True)
autumn.ground_ao = False
for i, p in enumerate(crown_points(20, 0.85, 1.5, 2.6, 1)):
    autumn.sphere(0.042, at=p, color='sack', n=6, rings=4, shade=0.95 + 0.1 * (i % 3) / 2, ao=False)
for i, p in enumerate(crown_points(6, 0.8, 1.55, 2.4, 2)):
    autumn.blob(0.16, at=p, color=K.mix('leaf-dry', 'rust', 0.35 + 0.15 * (i % 2)), subdiv=2, noise_amp=0.3,
                scale=(1.0, 0.6, 1.0))
bare = tree.state('bare')
bare.ground_ao = False
bud = tree.state('bud')
bud.ground_ao = False
for i, p in enumerate(crown_points(14, 0.85, 1.45, 2.65, 3)):
    bud.blob(0.13, at=p, color=K.mix('leaf', 'leaf-dry', 0.45), subdiv=2, noise_amp=0.3, scale=(1.0, 0.65, 1.0),
             shade=1.08 + 0.05 * (i % 2))
summer = tree.state('summer')
summer.ground_ao = False
for i, (x, y, z, r) in enumerate(((-0.05, 1.85, 0.05, 0.6), (0.3, 1.75, 0.2, 0.42), (-0.6, 1.8, 0.2, 0.48),
                                  (0.0, 2.33, -0.05, 0.48), (-0.15, 1.75, -0.45, 0.46), (0.15, 1.95, 0.55, 0.4),
                                  (-0.5, 2.25, 0.35, 0.38))):
    summer.blob(r, at=(crown_c[0] + x, y, crown_c[2] + z), color='leaf-dark' if i % 2 else K.mix('leaf', 'leaf-dark', 0.55),
                subdiv=3, noise_amp=0.2, scale=(1.0, 0.8, 1.0))

# ---------------------------------------------------------------------------
# deco.grass-edge  (게임 월드 좌표, 노드 원점 0)
# ---------------------------------------------------------------------------
grass = kit.part('deco.grass-edge')
grass.ao_dist = 0.08


def tuft(x, z, h, y0=0.0, n=5):
    base_a = rng.uniform(0, math.tau)
    dry = rng.random()
    col = K.mix('leaf', 'leaf-dry', 0.1 + 0.65 * dry)
    dark = K.mix('leaf-dark', 'soil-dark', 0.25)
    for b in range(n):
        a = base_a + b * math.tau / n + rng.uniform(-0.35, 0.35)
        lean = math.radians(rng.uniform(10, 34))
        hh = h * rng.uniform(0.65, 1.0)
        w = 0.016
        r0 = 0.025
        cx, cz = x + math.sin(a) * r0, z + math.cos(a) * r0
        dx, dz = math.sin(a) * math.sin(lean) * hh, math.cos(a) * math.sin(lean) * hh
        bx, bz = math.cos(a) * w, -math.sin(a) * w
        verts = [(cx - bx, y0, cz - bz), (cx + bx, y0, cz + bz), (cx + dx * 0.15, y0, cz + dz * 0.15 + 0.006),
                 (cx + dx, y0 + hh * math.cos(lean), cz + dz)]
        grass.mesh(verts, [[0, 1, 3], [1, 2, 3], [2, 0, 3]], color=col, vcols=[dark, dark, dark, col], sharp=180,
                   ao=False, ao_cast=False, _fix_normals=True)


# 둑 발치 두 줄 (z 2.55 · 3.15)
for zline in (2.53, 3.17):
    x = -5.75
    while x < 5.8:
        tuft(x + rng.uniform(-0.08, 0.08), zline + rng.uniform(-0.04, 0.04), rng.uniform(0.12, 0.24))
        x += rng.uniform(0.32, 0.6)
# 받침 앞 가장자리(길 바깥)와 좌우 가장자리
for x in [i * 0.7 - 5.6 for i in range(17)]:
    if rng.random() < 0.6:
        tuft(x + rng.uniform(-0.15, 0.15), 3.93, rng.uniform(0.1, 0.18), n=4)
for sx in (-5.9, 5.9):
    for z in [i * 0.6 - 3.5 for i in range(12)]:
        if -1.7 < z < 2.5 and sx < 0:
            continue  # 왼쪽 마당 사건 자리는 비운다
        if rng.random() < 0.7:
            tuft(sx, z + rng.uniform(-0.1, 0.1), rng.uniform(0.1, 0.2), n=4)
# 건물 밑·울타리·기둥
spots = [(-2.42, -3.85), (-0.55, -3.9), (-2.4, -2.35), (0.55, -3.85), (1.55, -3.85), (2.1, -3.8),
         (3.45, -2.2), (3.5, -3.9), (5.95, -2.25), (4.0, -0.75), (5.62, 0.95), (4.02, 1.02), (5.6, -0.75),
         (3.88, 2.62), (3.72, 3.05), (2.55, -3.1), (3.05, -3.5), (-5.85, -1.75), (-2.75, -2.05)]
for (x, z) in spots:
    tuft(x + rng.uniform(-0.06, 0.06), z + rng.uniform(-0.05, 0.05), rng.uniform(0.15, 0.26))


def context(k):
    # 리뷰 전용: kit-farm 원시 GLB를 함께 불러 주 무대 안에서 본다(반출 뒤라 GLB에는 들어가지 않는다)
    farm = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(k.args.out)))), 'kit-farm', 'work',
                        'kit-farm.raw.glb')
    if os.path.exists(farm):
        k.compare([(farm, (0, 0, 0), 0)], 'context', K.View('context', 25, 35))
        k.compare([(farm, (0, 0, 0), 0)], 'context-close', K.View('context-close', 25, 22, target=(2.8, 1.2, -2.8), span=(5.0, 3.1)))


kit.finish(review=[K.View('34', 25, 35), K.View('tree', 25, 12, target=(2.8, 1.4, -3.3), span=(3.4, 3.2))],
           lineups=[('seasons', ['deco.persimmon'])], after_review=context)
