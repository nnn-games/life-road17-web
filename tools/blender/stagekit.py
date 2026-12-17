"""소형 무대 키트(kit-market·nursery·meeting·sort·counsel·office·processing) 공용 도우미.

kitlib(kits-A 소유)은 고치지 않고 그 위에 소형 무대에서 되풀이되는 부품과 리뷰 맥락 렌더만 더한다.
명세: docs/assets/02-asset-list.md 3절, docs/scenes/02-staging.md 1절 '소형 무대'(원판 지름 5.2, 중심 = 원점,
윗면 y 0, 실내는 앞벽·천장 없음), 카메라 cam.stage.round(대상 (0, 0.7, 0), 방위 25°, 고도 30°, 6.0 × 3.8).

좌표는 kitlib과 같은 게임 좌표(x 오른쪽, y 위, z 카메라 쪽, m)다.
모든 도형은 kitlib Node의 도형 함수를 부르므로 난수 씨앗(노드 ID + 도형 순번)과 재현성 규칙을 그대로 따른다.
"""
from __future__ import annotations

import math
import os

import kitlib as K

DISC_R = 2.6
PLASTER = K.mix('paper', 'concrete', 0.28)        # kit-stage 벽과 같은 회벽
STEEL = K.mix('metal', 'tin', 0.5)
STEEL_GREEN = K.mix('leaf-dark', 'tin', 0.55)      # 녹색 도장 철물(사물함·선별기)
CRATE_GREEN = K.mix('leaf-dark', 'leaf', 0.25)     # 초록 플라스틱 상자
LINO = K.mix('concrete', 'wood-light', 0.25)
CORK = K.mix('wood-light', 'straw', 0.45)


def chord(z, r=DISC_R):
    """원판에서 z 높이의 반현(|x| 한계)."""
    return math.sqrt(max(0.0, r * r - z * z))


# ---------------------------------------------------------------------------
# 바닥·벽
# ---------------------------------------------------------------------------

def floor_disc(node, color, r=2.5, y=0.004, n=28, rings=4, var=0.05, colfn=None, clip=None, **kw):
    """원판 위에 까는 얇은 바닥(극좌표 격자, 꼭짓점 색 얼룩). colfn(x, z) -> 색. clip(x, z) -> bool(남길 면)."""
    from mathutils import Vector, noise
    verts, cols, faces = [(0.0, y, 0.0)], [], []
    base = K.resolve_color(color)

    def col(x, z):
        c = K.resolve_color(colfn(x, z)) if colfn else base
        v = var * noise.noise(Vector((x * 1.3 + 7.1, z * 1.3 - 2.3, 0.41))) + var * 0.5 * noise.noise(
            Vector((x * 4.1, z * 4.1, 1.7)))
        return tuple(max(0.0, min(1.0, ch * (1 + v))) for ch in c)

    cols.append(col(0.0, 0.0))
    for k in range(1, rings + 1):
        rr = r * k / rings
        for i in range(n):
            a = math.tau * i / n
            x, z = rr * math.sin(a), rr * math.cos(a)
            verts.append((x, y, z))
            cols.append(col(x, z))

    def vi(k, i):
        return 0 if k == 0 else 1 + (k - 1) * n + (i % n)

    for i in range(n):
        tri = [vi(0, 0), vi(1, i), vi(1, i + 1)]
        faces.append(tri)
    for k in range(1, rings):
        for i in range(n):
            faces.append([vi(k, i), vi(k + 1, i), vi(k + 1, i + 1), vi(k, i + 1)])
    if clip is not None:
        keep = []
        for f in faces:
            cx = sum(verts[j][0] for j in f) / len(f)
            cz = sum(verts[j][2] for j in f) / len(f)
            if clip(cx, cz):
                keep.append(f)
        faces = keep
    # 위를 보도록 감기 방향 정리(게임 좌표 반시계 = 위에서 볼 때)
    out = []
    for f in faces:
        a, b, c = (verts[f[0]], verts[f[1]], verts[f[2]])
        ux, uz = b[0] - a[0], b[2] - a[2]
        vx, vz = c[0] - a[0], c[2] - a[2]
        ny = uz * vx - ux * vz
        out.append(f if ny > 0 else list(reversed(f)))
    kw.setdefault('jitter', 0.0)
    kw.setdefault('ao', False)
    kw.setdefault('ao_cast', False)
    return node.mesh(verts, out, vcols=cols, sharp=80, **kw)


def wall_yaw(p0, p1, toward=(0.0, 0.0)):
    """p0→p1 벽이 toward 쪽을 보게 하는 방위(°)와 길이, 중점, 로컬 x 방향 부호."""
    (x0, z0), (x1, z1) = p0, p1
    dx, dz = x1 - x0, z1 - z0
    L = math.hypot(dx, dz)
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    nx, nz = -dz / L, dx / L
    if nx * (toward[0] - mx) + nz * (toward[1] - mz) < 0:
        nx, nz = -nx, -nz
    yaw = math.degrees(math.atan2(nx, nz))
    lx, lz = math.cos(math.radians(yaw)), -math.sin(math.radians(yaw))
    sgn = 1 if lx * dx + lz * dz > 0 else -1
    return yaw, L, (mx, mz), sgn


def wall(node, p0, p1, h=2.4, t=0.12, color=PLASTER, holes=(), wain=0.9, wain_color='wood', trim='wood-dark',
         rail=True, base=True, top=True, toward=(0.0, 0.0), planks=0, plank_color=None, bevel=0.02):
    """p0=(x, z) → p1 직선 벽. 안쪽 면(toward 쪽)이 정면. holes=[(s0, y0, s1, y1)]는 p0에서 잰 거리 s(m).
    wain: 징두리 높이(0이면 없음). planks>0이면 벽 전체를 세로 판자로 덮는다(창고 안 칸)."""
    yaw, L, (mx, mz), sgn = wall_yaw(p0, p1, toward)
    # 판 로컬 x: s를 중점 기준 로컬 x로(로컬 x 방향이 p0→p1과 반대면 뒤집는다)
    def lx(s):
        return sgn * (s - L / 2)

    lholes = []
    for (s0, y0, s1, y1) in holes:
        a, b = sorted((lx(s0), lx(s1)))
        lholes.append((a, y0, b, y1))
    rot = (0, yaw, 0)
    node.panel(L, h, t, holes=lholes, at=(mx, 0.0, mz), rot=rot, color=color, bevel=bevel, jitter=0.002)
    ox, oz = math.sin(math.radians(yaw)), math.cos(math.radians(yaw))   # 안쪽 법선

    def at_local(x, y, off):
        c, s = math.cos(math.radians(yaw)), -math.sin(math.radians(yaw))
        return (mx + c * x + ox * off, y, mz + s * x + oz * off)

    def spans(skip):
        out = [(-L / 2, L / 2)]
        for (a, b) in skip:
            nxt = []
            for (p, q) in out:
                if b <= p or a >= q:
                    nxt.append((p, q)); continue
                if a > p:
                    nxt.append((p, a))
                if b < q:
                    nxt.append((b, q))
            out = nxt
        return [(p, q) for (p, q) in out if q - p > 0.04]

    floor_holes = [(a, b) for (a, y0, b, y1) in lholes if y0 < 0.05]
    if planks:
        pc = plank_color or 'wood'
        pw = L / planks
        for i in range(planks):
            cx = -L / 2 + pw * (i + 0.5)
            segs_y = [(0.0, h)]
            for (a, y0, b, y1) in lholes:
                if a - 0.01 < cx < b + 0.01:
                    nseg = []
                    for (p, q) in segs_y:
                        if y1 <= p or y0 >= q:
                            nseg.append((p, q)); continue
                        if y0 > p:
                            nseg.append((p, y0))
                        if y1 < q:
                            nseg.append((y1, q))
                    segs_y = nseg
            for (p, q) in segs_y:
                if q - p < 0.05:
                    continue
                node.box(pw - 0.014, 0.025, q - p, at=at_local(cx, p, t / 2 + 0.013), rot=rot, color=pc, bevel=0,
                         jitter=0.004, tilt=0.6, shade=1.0 + 0.07 * (((i * 7) % 5) - 2) / 2)
    elif wain > 0:
        for (p, q) in spans(floor_holes):
            node.box(q - p, 0.02, wain, at=at_local((p + q) / 2, 0.0, t / 2 + 0.01), rot=rot, color=wain_color,
                     bevel=0, jitter=0.002)
            if rail:
                node.box(q - p, 0.05, 0.05, at=at_local((p + q) / 2, wain, t / 2 + 0.025), rot=rot, color=trim,
                         bevel=0.012, segs=1, jitter=0.002)
    if base:
        for (p, q) in spans(floor_holes):
            node.box(q - p, 0.035, 0.1, at=at_local((p + q) / 2, 0.0, t / 2 + 0.018), rot=rot, color=trim,
                     bevel=0.008, segs=1, jitter=0.002)
    if top:
        node.box(L + 0.06, t + 0.05, 0.1, at=at_local(0, h - 0.1, 0.0), rot=rot, color=trim, bevel=0.015, segs=1,
                 jitter=0.002)
    return yaw, at_local


def frame_hole(node, at_local, yaw, s0, y0, s1, y1, L, sgn, depth=0.16, w=0.07, color='wood-dark', sill=True):
    """벽 구멍 둘레 틀. at_local은 wall()이 돌려준 함수."""
    def lx(s):
        return sgn * (s - L / 2)
    a, b = sorted((lx(s0), lx(s1)))
    rot = (0, yaw, 0)
    node.box(b - a + 2 * w, depth, w, at=at_local((a + b) / 2, y1, 0.0), rot=rot, color=color, bevel=0.012, segs=1)
    if y0 > 0.05 and sill:
        node.box(b - a + 2 * w + 0.06, depth + 0.06, w, at=at_local((a + b) / 2, y0 - w, 0.01), rot=rot, color=color,
                 bevel=0.012, segs=1)
    for x in (a - w / 2, b + w / 2):
        node.box(w, depth, y1 - y0, at=at_local(x, y0, 0.0), rot=rot, color=color, bevel=0.012, segs=1)


# ---------------------------------------------------------------------------
# 가구·상자
# ---------------------------------------------------------------------------

def rotp(x, z, yaw):
    """(x, z)를 방위 yaw(°)만큼 돌린다(로컬 → 부모)."""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    return (c * x + s * z, -s * x + c * z)


def place(at, yaw, x, y, z):
    px, pz = rotp(x, z, yaw)
    return (at[0] + px, at[1] + y, at[2] + pz)


def lathe_vc(node, profile, at=(0, 0, 0), n=12, colfn=None, color='onion', dent=None, phase=0.0, **kw):
    """꼭짓점마다 색을 주는 회전체. profile=[(r, y), ...] 아래→위(r=0 끝점은 막힘, 닫힌 회전체).
    colfn(k, j, r, y) -> 색(k=고리 번호, j=둘레 번호). dent(a, y, r) -> 새 r(눌린 자국 등)."""
    verts, cols, faces, rings = [], [], [], []
    ph = math.radians(phase)
    for k, (r, y) in enumerate(profile):
        if r <= 1e-6:
            verts.append((0.0, y, 0.0))
            cols.append(colfn(k, 0, r, y) if colfn else color)
            rings.append([len(verts) - 1])
            continue
        ring = []
        for j in range(n):
            a = math.tau * j / n + ph
            rr = dent(a, y, r) if dent else r
            verts.append((rr * math.sin(a), y, rr * math.cos(a)))
            cols.append(colfn(k, j, r, y) if colfn else color)
            ring.append(len(verts) - 1)
        rings.append(ring)
    for a_, b_ in zip(rings, rings[1:]):
        if len(a_) == 1 and len(b_) == 1:
            continue
        if len(a_) == 1:
            for i in range(n):
                faces.append([a_[0], b_[i], b_[(i + 1) % n]])
        elif len(b_) == 1:
            for i in range(n):
                faces.append([a_[i], b_[0], a_[(i + 1) % n]])
        else:
            for i in range(n):
                faces.append([a_[i], b_[i], b_[(i + 1) % n], a_[(i + 1) % n]])
    if len(rings[0]) > 1:
        faces.append(list(reversed(rings[0])))
    if len(rings[-1]) > 1:
        faces.append(list(rings[-1]))
    kw.setdefault('jitter', 0.0)
    return node.mesh(verts, faces, at=at, color=color, vcols=cols, _fix_normals=True, **kw)


def onion_ball(node, at, r=0.045, color='onion', n=7, rings=5, **kw):
    """낮은 면 양파 한 알(위가 살짝 뾰족)."""
    kw.setdefault('jitter', 0.03)
    return node.sphere(r, at=at, color=color, n=n, rings=rings, scale=(1.0, 0.86, 1.0), **kw)


def onion_heap(node, cx, cy, cz, w, d, rows=3, cols=4, r=0.045, layers=1, yaw=0.0, seed=0, color='onion',
               n=6, rings=4):
    """상자·자루 위 양파 더미(구 여러 개). cy = 첫 층 양파 아랫면."""
    k = 0
    for L in range(layers):
        rr, cc = max(1, rows - L), max(1, cols - L)
        for i in range(cc):
            for j in range(rr):
                x = -w / 2 + w * (i + 0.5) / cc + 0.012 * math.sin(seed + k * 1.7)
                z = -d / 2 + d * (j + 0.5) / rr + 0.012 * math.cos(seed + k * 2.3)
                px, pz = rotp(x, z, yaw)
                y = cy + r * 0.86 + L * r * 1.45 + 0.008 * math.sin(seed + k * 3.1)
                tone = 0.9 + 0.12 * ((k * 5 + seed) % 4) / 3
                onion_ball(node, (cx + px, y - r * 0.86, cz + pz), r=r * (0.92 + 0.1 * ((k * 3) % 3) / 2),
                           color=K.shade(color, tone), n=n, rings=rings)
                k += 1
    return k


def crate_plastic(node, at, yaw=0.0, w=0.52, d=0.36, h=0.3, color=CRATE_GREEN, fill=None, fill_layers=1,
                  slots=True, handles=True):
    """플라스틱 상자(구멍 무늬는 어두운 띠). fill='onion' 등이면 양파를 얹는다."""
    T = 0.022
    rot = (0, yaw, 0)
    node.box(w, d, 0.03, at=place(at, yaw, 0, 0, 0), rot=rot, color=color, bevel=0.006, segs=1, shade=0.9)
    for (x, z, ww, dd) in ((0, d / 2 - T / 2, w, T), (0, -d / 2 + T / 2, w, T),
                           (w / 2 - T / 2, 0, T, d - 2 * T), (-w / 2 + T / 2, 0, T, d - 2 * T)):
        node.box(ww, dd, h, at=place(at, yaw, x, 0, z), rot=rot, color=color, bevel=0.008, segs=1)
    dark = K.shade(color, 0.55)
    if slots:
        for row in (0.32, 0.62):
            for k in range(3):
                x = -w / 2 + w * (k + 0.5) / 3
                node.box(w / 3 - 0.05, 0.006, h * 0.17, at=place(at, yaw, x, h * row, d / 2 + 0.001), rot=rot,
                         color=dark, bevel=0, jitter=0.0)
            node.box(0.006, d * 0.6, h * 0.17, at=place(at, yaw, w / 2 + 0.001, h * row, 0), rot=rot, color=dark,
                     bevel=0, jitter=0.0)
    if handles:
        for sx in (-1, 1):
            node.box(0.006, d * 0.38, 0.045, at=place(at, yaw, sx * (w / 2 + 0.002), h - 0.085, 0), rot=rot,
                     color=K.shade(color, 0.4), bevel=0, jitter=0.0)
    if fill:
        onion_heap(node, at[0], at[1] + h - 0.075, at[2], w - 0.09, d - 0.08, rows=2, cols=3, r=0.06,
                   layers=fill_layers, yaw=yaw, seed=int(at[0] * 10 + at[2] * 7) % 13, color=fill)


def crate_wood(node, at, yaw=0.0, w=0.6, d=0.42, h=0.36, color='wood-light', fill=None, slats=3, fill_cols=4):
    """나무 상자(가로 판자 3단 + 모서리 각목)."""
    rot = (0, yaw, 0)
    gap = 0.018
    sh = (h - gap * (slats - 1)) / slats
    for k in range(slats):
        y = k * (sh + gap)
        tone = 1.0 + 0.06 * (((k * 3) % 3) - 1)
        for (x, z, ww, dd) in ((0, d / 2 - 0.011, w, 0.022), (0, -d / 2 + 0.011, w, 0.022),
                               (w / 2 - 0.011, 0, 0.022, d - 0.044), (-w / 2 + 0.011, 0, 0.022, d - 0.044)):
            node.box(ww, dd, sh, at=place(at, yaw, x, y, z), rot=rot, color=color, shade=tone, bevel=0, jitter=0.006,
                     tilt=0.6)
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        node.box(0.04, 0.04, h, at=place(at, yaw, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02)), rot=rot,
                 color=K.shade(color, 0.8), bevel=0, jitter=0.0)
    node.box(w - 0.04, d - 0.04, 0.02, at=place(at, yaw, 0, 0.0, 0), rot=rot, color=K.shade(color, 0.7), bevel=0,
             jitter=0.0)
    if fill:
        onion_heap(node, at[0], at[1] + h - 0.07, at[2], w - 0.1, d - 0.08, rows=2, cols=fill_cols, r=0.055, layers=1,
                   yaw=yaw, seed=int(abs(at[0]) * 10 + abs(at[2]) * 7) % 11, color=fill)


def pallet(node, at, yaw=0.0, w=1.1, d=1.0, color='wood', boards=5):
    """나무 팔레트(높이 0.14). 판자·받침 모두 베벨 없이."""
    rot = (0, yaw, 0)
    bw = (w - 0.04 * (boards - 1)) / boards
    for i in range(boards):
        x = -w / 2 + bw / 2 + i * (bw + 0.04)
        node.box(bw, d, 0.022, at=place(at, yaw, x, 0.118, 0), rot=rot, color=color,
                 shade=1.0 + 0.07 * (((i * 7) % 3) - 1), bevel=0, jitter=0.006, tilt=0.5)
    for z in (-d / 2 + 0.05, 0.0, d / 2 - 0.05):
        node.box(w, 0.1, 0.022, at=place(at, yaw, 0, 0.096, z), rot=rot, color=K.shade(color, 0.85), bevel=0,
                 jitter=0.004)
        for x in (-w / 2 + 0.05, 0.0, w / 2 - 0.05):
            node.box(0.1, 0.1, 0.074, at=place(at, yaw, x, 0.022, z), rot=rot, color=K.shade(color, 0.75), bevel=0,
                     jitter=0.004)
    for x in (-w / 2 + 0.05, 0.0, w / 2 - 0.05):
        node.box(0.1, d, 0.022, at=place(at, yaw, x, 0.0, 0), rot=rot, color=K.shade(color, 0.8), bevel=0,
                 jitter=0.004)


def stool(node, at, yaw=0.0, h=0.45, r=0.17, seat='wood', legs=STEEL):
    """둥근 의자(등받이 없음). 앉는 면 높이 h."""
    rot = (0, yaw, 0)
    node.cyl(r, 0.045, at=(at[0], at[1] + h - 0.045, at[2]), n=10, color=seat, bevel=0.01, segs=1)
    for k in range(4):
        a = math.radians(45 + 90 * k + yaw)
        x, z = math.sin(a) * r * 0.72, math.cos(a) * r * 0.72
        node.box(0.028, 0.028, h - 0.04, at=(at[0] + x * 1.08, at[1], at[2] + z * 1.08), rot=(0, yaw + 45, 0),
                 color=legs, bevel=0, jitter=0.0)
    node.box(r * 1.45, 0.02, 0.02, at=place(at, yaw + 45, 0, h * 0.35, 0), rot=(0, yaw + 45, 0), color=legs, bevel=0,
             jitter=0.0)
    node.box(0.02, r * 1.45, 0.02, at=place(at, yaw + 45, 0, h * 0.35, 0), rot=(0, yaw + 45, 0), color=legs, bevel=0,
             jitter=0.0)


def chair(node, at, yaw=0.0, seat=K.mix('rust', 'wood-dark', 0.5), frame=STEEL, h=0.45, back=0.4, w=0.42):
    """접이식 철제 의자(비닐 방석). yaw는 앉은 사람이 보는 방향."""
    rot = (0, yaw, 0)
    node.box(w, w, 0.05, at=place(at, yaw, 0, h - 0.05, 0), rot=rot, color=seat, bevel=0.02, segs=1)
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        hh = h - 0.04 if sz > 0 else h + back
        node.box(0.026, 0.026, hh, at=place(at, yaw, sx * (w / 2 - 0.02), 0, sz * (w / 2 - 0.02)), rot=rot,
                 color=frame, bevel=0, jitter=0.0)
    node.box(w, 0.04, back * 0.55, at=place(at, yaw, 0, h + back * 0.38, -(w / 2 - 0.02)), rot=rot, color=seat,
             bevel=0.015, segs=1)


def office_chair(node, at, yaw=0.0, color=K.mix('navy', 'concrete', 0.35), h=0.47):
    """회전 사무 의자(다리 5갈래, 등받이)."""
    rot = (0, yaw, 0)
    for k in range(5):
        a = yaw + 72 * k
        node.box(0.035, 0.26, 0.03, at=place(at, a, 0, 0.04, 0.13), rot=(0, a, 0), color='metal', shade=0.6,
                 bevel=0, jitter=0.0)
    node.cyl(0.03, h - 0.12, at=(at[0], at[1] + 0.06, at[2]), n=6, color='metal', bevel=0)
    node.box(0.46, 0.44, 0.08, at=place(at, yaw, 0, h - 0.08, 0), rot=rot, color=color, bevel=0.025)
    node.box(0.42, 0.06, 0.5, at=place(at, yaw, 0, h + 0.06, -0.22), rot=(-6, yaw, 0), color=color, bevel=0.025)
    node.box(0.04, 0.05, 0.22, at=place(at, yaw, 0, h - 0.02, -0.2), rot=rot, color='metal', shade=0.6, bevel=0,
             jitter=0.0)


def steel_desk(node, at, yaw=0.0, w=1.4, d=0.7, h=0.75, top='wood-light', body=K.mix('tin', 'paper', 0.3),
               pedestal='right'):
    """사무용 철제 책상(나무 상판, 서랍 받침 하나, 반대쪽 다리 판)."""
    rot = (0, yaw, 0)
    node.box(w, d, 0.035, at=place(at, yaw, 0, h - 0.035, 0), rot=rot, color=top, bevel=0.012, segs=1)
    sx = 1 if pedestal == 'right' else -1
    pw = 0.42
    node.box(pw, d - 0.06, h - 0.035, at=place(at, yaw, sx * (w / 2 - pw / 2 - 0.02), 0, 0), rot=rot, color=body,
             bevel=0.015, segs=1)
    for k in range(3):
        y = 0.06 + k * (h - 0.13) / 3
        node.box(pw - 0.05, 0.012, (h - 0.13) / 3 - 0.03,
                 at=place(at, yaw, sx * (w / 2 - pw / 2 - 0.02), y, d / 2 - 0.028), rot=rot,
                 color=K.shade(body, 1.08), bevel=0, jitter=0.0)
        node.box(0.12, 0.018, 0.02, at=place(at, yaw, sx * (w / 2 - pw / 2 - 0.02), y + 0.12, d / 2 - 0.018),
                 rot=rot, color='metal', shade=0.7, bevel=0, jitter=0.0)
    node.box(0.035, d - 0.08, h - 0.035, at=place(at, yaw, -sx * (w / 2 - 0.04), 0, 0), rot=rot, color=body,
             bevel=0.01, segs=1)
    node.box(w - pw - 0.08, 0.02, 0.3, at=place(at, yaw, -sx * 0.21, h - 0.34, -d / 2 + 0.06), rot=rot, color=body,
             shade=0.9, bevel=0, jitter=0.0)


def shelf_unit(node, at, yaw=0.0, w=0.9, d=0.38, h=1.6, tiers=4, color=STEEL, board=None):
    """철제 선반(기둥 4 + 선반판)."""
    rot = (0, yaw, 0)
    board = board or K.shade(color, 1.08)
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        node.box(0.035, 0.035, h, at=place(at, yaw, sx * (w / 2 - 0.018), 0, sz * (d / 2 - 0.018)), rot=rot,
                 color=color, bevel=0, jitter=0.0)
    ys = []
    for k in range(tiers):
        y = 0.08 + k * (h - 0.12) / (tiers - 1)
        ys.append(y)
        node.box(w, d, 0.025, at=place(at, yaw, 0, y, 0), rot=rot, color=board, bevel=0.006, segs=1)
    return ys


def heater(node, at, yaw=0.0):
    """석유 난로(사각 몸통, 발광 창)."""
    rot = (0, yaw, 0)
    body = K.mix('neighbor-2', 'tin', 0.35)
    node.box(0.36, 0.26, 0.5, at=place(at, yaw, 0, 0.04, 0), rot=rot, color=body, bevel=0.02)
    node.box(0.4, 0.3, 0.04, at=place(at, yaw, 0, 0.0, 0), rot=rot, color='metal', shade=0.6, bevel=0.01, segs=1)
    node.box(0.24, 0.01, 0.26, at=place(at, yaw, 0, 0.14, 0.13), rot=rot, color='glow', mat='glow', bevel=0,
             jitter=0.0)
    for k in range(4):
        node.box(0.24, 0.012, 0.012, at=place(at, yaw, 0, 0.16 + k * 0.06, 0.137), rot=rot, color='metal',
                 shade=0.5, bevel=0, jitter=0.0)
    node.box(0.3, 0.2, 0.03, at=place(at, yaw, 0, 0.54, 0), rot=rot, color='metal', shade=0.75, bevel=0.008,
             segs=1)


def papers_on_board(node, x0, y0, x1, y1, z, rows=2, cols=3, seed=0, colors=('paper',), tilt=3.0):
    """게시판 위 빈 종이·사진(글자 없음). 정면 +z 판 위 사각 범위."""
    k = 0
    for j in range(rows):
        for i in range(cols):
            w = (x1 - x0) / cols * (0.62 + 0.2 * ((k * 7 + seed) % 3) / 2)
            hh = (y1 - y0) / rows * (0.6 + 0.25 * ((k * 5 + seed) % 3) / 2)
            cx = x0 + (x1 - x0) * (i + 0.5) / cols + 0.03 * math.sin(seed + k)
            cy = y0 + (y1 - y0) * (j + 0.5) / rows + 0.02 * math.cos(seed + k * 2)
            col = colors[(k + seed) % len(colors)]
            node.box(w, 0.006, hh, at=(cx, cy - hh / 2, z), rot=(0, 0, ((k * 3 + seed) % 5 - 2) * tilt / 2),
                     color=col, bevel=0, jitter=0.0, shade=0.96 + 0.04 * (k % 2))
            node.cyl(0.011, 0.012, at=(cx, cy + hh / 2 - 0.025, z + 0.006), axis='z', n=6,
                     color=('neighbor-1', 'neighbor-2', 'crate')[(k + seed) % 3], bevel=0, jitter=0.0)
            k += 1


def sheet(node, w, h, at=(0, 0, 0), rot=(0, 0, 0), color='paper', thick=0.003, u=(0.0, 1.0), v=(0.0, 1.0), **kw):
    """plate()와 같은 판이되 앞면 UV를 [u0, u1] × [v0, v1](glTF 규약, v 0이 위)로 준다(한 캔버스를 여러 판이 나눠 쓸 때)."""
    u0, u1 = u
    v0, v1 = v
    verts = [(-w / 2, 0, thick), (w / 2, 0, thick), (w / 2, h, thick), (-w / 2, h, thick),
             (-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)]
    faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 5, 1, 0], [3, 2, 6, 7], [4, 0, 3, 7], [1, 5, 6, 2]]
    uvs = [(u0, v1), (u1, v1), (u1, v0), (u0, v0), (u1, v1), (u0, v1), (u0, v0), (u1, v0)]
    kw.setdefault('jitter', 0.0)
    return node.mesh(verts, faces, at=at, rot=rot, color=color, uvs=uvs, sharp=30, **kw)


# ---------------------------------------------------------------------------
# 리뷰 맥락(원판·인물을 불러 실제 무대처럼 본다. GLB에는 들어가지 않는다)
# ---------------------------------------------------------------------------

def _kits_dir(kit):
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(kit.args.out))))


def _dup_tree(root, col):
    """root와 모든 자식을 복제한다(메시 데이터 공유, 부모 관계 유지)."""
    m = {}

    def rec(o, parent):
        d = o.copy()
        col.objects.link(d)
        m[o] = d
        if parent is not None:
            d.parent = parent
            d.matrix_parent_inverse = o.matrix_parent_inverse.copy()
        for c in o.children:
            rec(c, d)
    rec(root, None)
    return m


def stage_context(kit, chars=(), kit_glbs=(), views=(), show_wall=None):
    """kit-stage 원시 GLB의 stage.disc를 원점에 불러오고 chars 비교 모델과 kit_glbs 다른 키트의 노드를 세워 views를 렌더한다.
    chars=[(plain 이름, (x, y, z), yaw[, scale])] 또는 [(plain 이름, [((x, y, z), yaw), ...][, scale])](여러 벌은 복제).
    kit_glbs=[(키트 이름, {id: ((x, y, z), yaw) 또는 [((x, y, z), yaw), ...]})]. 끝나면 불러온 것을 모두 지운다."""
    import bpy
    kits = _kits_dir(kit)
    made = []
    col = bpy.context.scene.collection

    def import_glb(path):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        return [o for o in bpy.data.objects if o not in before]

    def spread(roots, spots, scale=1.0):
        """roots(한 벌)를 spots마다 세운다. 첫 자리는 원본, 나머지는 복제."""
        base = {r: (r.location.copy(), r.rotation_euler.z, tuple(r.scale)) for r in roots}
        for k, (at, yaw) in enumerate(spots):
            for r in roots:
                if k == 0:
                    obj = r
                else:
                    mp = _dup_tree(r, col)
                    made.extend(mp.values())
                    obj = mp[r]
                loc, rz, sc = base[r]
                obj.location = K.gv(at) + loc
                obj.rotation_euler.z = rz + math.radians(yaw)
                obj.scale = tuple(v * scale for v in sc)

    stage = os.path.join(kits, 'kit-stage', 'work', 'kit-stage.raw.glb')
    if os.path.exists(stage):
        new = import_glb(stage)
        made.extend(new)
        for o in new:
            oid = o.get('id', '')
            if oid.startswith('stage.wall'):
                keep = show_wall is not None and (oid == 'stage.wall' or oid == f'stage.wall.{show_wall}')
                if not keep:
                    o.hide_render = True
    cmp_dir = os.path.join(kits, '_compare')
    for entry in chars:
        name = entry[0]
        if isinstance(entry[1], list):
            spots = entry[1]
            scale = entry[2] if len(entry) > 2 else 1.0
        else:
            spots = [(entry[1], entry[2])]
            scale = entry[3] if len(entry) > 3 else 1.0
        path = os.path.join(cmp_dir, f'{name}.plain.glb')
        if not os.path.exists(path):
            continue
        new = import_glb(path)
        made.extend(new)
        spread([o for o in new if o.parent is None], spots, scale)
    for (kname, wanted) in kit_glbs:
        path = os.path.join(kits, kname, 'work', f'{kname}.raw.glb')
        if not os.path.exists(path):
            continue
        new = import_glb(path)
        made.extend(new)
        roots = {}
        for o in new:
            if o.get('id') in wanted:
                roots[o] = wanted[o.get('id')]
        keep = set()
        for r in roots:
            keep.add(r)
            keep.update(r.children_recursive)
        for o in new:
            if o not in keep:
                o.hide_render = True
            elif o.get('state') and not o.get('default'):
                for c in [o] + list(o.children_recursive):
                    c.hide_render = True
        for r, spots in roots.items():
            mw = r.matrix_world.copy()
            r.parent = None
            r.matrix_world = mw
            r.location = (0, 0, 0)
            r.rotation_euler = (0, 0, 0)
            spread([r], spots if isinstance(spots, list) else [spots])
    bpy.context.view_layer.update()
    for v in views:
        kit.render(v, filename=f'{kit.name}-{v.name}.png')
    for o in made:
        try:
            bpy.data.objects.remove(o, do_unlink=True)
        except ReferenceError:
            pass
    bpy.context.view_layer.update()


def round_views(prefix='stage', extra=()):
    """게임 카메라 cam.stage.round와 같은 직교 구도(대상 (0, 0.7, 0), 25°·30°, 16:9에 6.0 × 3.8 맞춤)."""
    return [K.View(f'{prefix}-round', 25, 30, target=(0.0, 0.7, 0.0), span=(6.76, 3.8)),
            K.View(f'{prefix}-wide', 25, 30, target=(0.0, 0.6, 0.0), span=(7.6, 4.75))] + list(extra)
