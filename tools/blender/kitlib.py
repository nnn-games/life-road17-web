"""LifeRoad17 02 Blender 스크립트 키트 공용 라이브러리 (Blender 5.3, 헤드리스).

명세: docs/assets/02-asset-list.md 3절(스타일 규칙·팔레트·키트 목록), docs/scenes/02-staging.md 1절·5절.
팔레트: tools/blender/palette.json (읽기 전용).

실행
----
    blender --factory-startup -b --python tools/blender/<kit>.py -- --out <raw>.glb [--review <dir>] [--compare]
보통은 한 번에 처리하는 node tools/blender/build-kit.mjs <kit> 를 쓴다
(Blender 실행 → 원시 GLB → 홀더 분리·meshopt 압축 → 검증기·예산·three r187 파싱 → public/assets/models/<kit>.glb).

좌표
----
모든 API는 **게임 좌표**(glTF·three와 같다: x 오른쪽, y 위, z 카메라 쪽, m)를 받는다.
라이브러리가 Blender 좌표(x, -z, y)로 바꿔 넣고, 반출기(+Y Up)가 다시 게임 좌표로 돌린다.
정면은 +z. 방위(yaw)는 y축 기준이며 0°가 +z를 본다(+x 쪽으로 돌면 양수).

사용법
------
    import os, sys
    sys.dont_write_bytecode = True               # 저장소에 __pycache__를 남기지 않는다
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import kitlib as K

    kit = K.Kit('kit-farm')                       # 빈 장면, 팔레트, 재질 pal.vc / pal.vc-alpha / pal.glow
    bench = kit.part('prop.shed-bench', at=(-3.3, 0, -1.6), yaw=0)   # 노드(메시 원점 = 노드 원점 = 바닥 중앙)
    bench.box(1.2, 0.36, 0.05, at=(0, 0.40, 0), color='wood-light', tilt=1.5)   # 폭(x) × 깊이(z) × 높이(y), at=바닥 중앙
    for x in (-0.5, 0.5):
        bench.box(0.07, 0.3, 0.40, at=(x, 0, 0), color='wood-dark', tilt=1.5, vary=0.05)

    book = kit.group('prop.address-book', at=(...))          # 메시 없는 묶음 노드
    thin = book.state('thin', default=True)                   # 'prop.address-book.thin', extras.default=true
    thin.box(...)
    thick = book.state('thick'); thick.box(...)

    store = kit.part('bld.cold-store', at=(-1.5, 0, -3.1))
    door = store.part('door', at=(-0.4, 0.02, 0.8))            # 'bld.cold-store.door', 원점 = 경첩 축
    door.box(0.8, 0.05, 1.7, at=(0.4, 0, 0), color='tin')

    kit.static.box(0.4, 0.4, 0.4, at=(5.2, 0, -3.6), color='crate')   # '<kit>.static' 한 노드로 병합(게임 월드 좌표)
    kit.finish()                                   # 마무리 → GLB 반출 → (--review면) 리뷰 렌더

도형 (모든 도형 공통 키워드는 아래 '공통 키워드')
    box(w, d, h, at)                     바닥 중앙 at, 폭 w(x) 깊이 d(z) 높이 h(y)
    cyl(r, h, at, n=12, r_top=None, axis='y', caps=True)
                                          axis='y'면 at=바닥 중앙, 'x'·'z'면 at=중심(눕힌 원기둥). r_top으로 원뿔대
    sphere(r, at, n=12, rings=7, scale=(1,1,1))      at=중심. 매끈한 음영
    blob(r, at, subdiv=2, noise=0.18, scale=(1,1,1)) 울퉁불퉁한 덩어리(잎 뭉치·흙더미). at=중심
    lathe(profile, at, n=12, ring_colors=None, phase=0)  profile=[(반지름, 높이), ...] 아래→위, y축 회전체. at=바닥 중앙
    prism(points, depth, at)             points=[(x, y), ...] 정면(xy) 다각형(반시계), z로 depth만큼 앞뒤 대칭 돌출
    plate(w, h, at, uv='unit')           정면(+z)을 보는 얇은 판(두께 thick=0.003). uv='unit'이면 앞면 UV 0..1
    panel(w, h, thick, holes, at)        벽 판(z 중심). holes=[(x0, y0, x1, y1)] 문·창 구멍. at=바닥 중앙
    mesh(verts, faces, at, uvs=None, vcols=None)  임의 메시(게임 좌표, 반시계가 앞면). uvs=꼭짓점별 (u, v) glTF 규약,
                                          vcols=꼭짓점별 색(팔레트 이름·hex·sRGB). 베벨·분리를 거쳐도 유지된다
    strip(points, width, at)             바닥에 깔리는 띠(끈·바퀴 자국 대용), points=[(x, z), ...]

공통 키워드
    color='wood'          팔레트 이름 | '#rrggbb' | (r, g, b) sRGB 0..1
    mat='vc'              'vc'(불투명) | 'alpha'(pal.vc-alpha, 비닐·유리) | 'glow'(pal.glow, 창·전등)
    bevel=0.02            모서리 베벨 폭(m). 0이면 없음. 두께의 30%로 자동 제한. segs=2, 각도 30° 초과 모서리만
    jitter=0.008          꼭짓점 흔들기(축별 치수 대비 비율, 0.005~0.015). 부드러운 노이즈 장이라 베벨이 구겨지지 않는다
    tilt=0                무작위 기울임 최대 각(°). 판자·말뚝은 1~2
    vary=0                축별 크기 흔들기 비율(반복 물체 0.05)
    rot=(0, 0, 0)         게임 축 오일러 각(°) (x 끄덕, y 방위, z 갸웃). 적용 순서 y·x·z
    shade=1.0             이 도형만 밝기 곱(같은 팔레트 안 명암 구분)
    ao=True               이 도형이 AO를 받을지. ao_cast=True: 다른 꼭짓점을 가릴지
    sharp=50              이 각보다 꺾인 모서리는 딱딱한 음영(1단 베벨 45°·8각 원기둥은 부드럽게, sphere·blob은 80)

노드
    kit.part(id, at, yaw, extras={})     최상위 노드. 메시를 가질 수 있다
    kit.group(id, at, yaw, extras={})    메시 없는 묶음(상태 묶음 등). group.part()/state() 사용
    node.part(name, at, yaw)             자식 부품 '<id>.<name>' (문·덧창·쪽 등. 원점 = 경첩/닫힌 자리)
    node.child(id, at, yaw)              이름을 그대로 쓰는 자식(예: terrain.rows 아래 'row.1')
    node.state(name, default=False)      상태 변형 '<id>.<name>'. extras {id, state:name, default:true}
    node.extras['key'] = value          extras 추가(숫자·문자열·불·숫자 목록. 중첩 목록은 평탄화해서)
    node.ground_ao = True                바닥(노드 원점 y=0) 접지 AO. 떠 있는 물체는 False
    kit.static                           '<kit>.static' 병합 노드(게임 월드 좌표로 도형을 넣는다)
    kit.static_node(id)                  두 번째 정적 노드가 필요할 때(노드당 3,000 삼각형 제한)

마무리 규칙
    - 노드 이름과 extras.id에 같은 ID. 상태 변형은 extras.state, 기본 상태에 extras.default=true.
    - 꼭짓점 색 COLOR_0 = 팔레트 × (도형별 명도 ±4%, 색상 ±2°, 위치 노이즈 ±3%) × 오목 AO(최대 20% 어둡게)
      × 볼록 모서리 밝힘(최대 +10%) × 접지 노드의 바닥 그라데이션(-6%), 선형 저장.
    - 법선은 면적 가중 꼭짓점 법선(큰 면은 평평, 베벨은 둥글게), 꺾인 모서리는 분리.
    - UV: 상자 투영(노드 로컬 좌표, 1 m = 0.5 반복). plate(uv='unit')·mesh(uvs=)는 지정 UV(glTF 규약: v=0이 위)이고
      그런 노드는 extras.uv='unit'이며 지정 UV 도형만 담아야 한다.
      build-kit.mjs가 상자 투영 UV를 배포용으로 uv' = 0.5 + uv/16 로 바꿔 12비트로 양자화한다(±16 m 범위).
      런타임은 tex.kit-paint 에 repeat 16(장면 extras.uvRepeat)을 주면 1 m = 0.5 반복이 된다.
    - 재질은 pal.vc / pal.vc-alpha / pal.glow 셋 중 쓰인 것만. 기본색 흰색, 거칠기 0.9, 금속 0, 텍스처 없음.
    - 노드당 삼각형 3,000 초과면 실패(allow_over=True로만 우회).
    - 난수 씨앗 = crc32(노드 ID [+ 도형 순번]). 같은 스크립트·Blender 5.3이면 같은 결과.
    - 반출: glTF 2.0 GLB, +Y Up, 변환 그대로(노드 TRS), COLOR_0·TEXCOORD_0·NORMAL, 애니메이션·카메라·조명 없음.

리뷰 렌더 (--review DIR 일 때만)
    kit.finish(review=[K.View('34', ...), ...]) 또는 기본(전체 3/4 + 정면). 렌더는 Eevee, 회색 배경, 직교 카메라.
    kit.lineup(ids, name)  선택 노드(상태 변형은 따로)를 한 줄로 늘어세운 리뷰 렌더.
    kit.compare(paths, name, at)  다른 GLB(평문, meshopt 해제본)를 임시로 불러와 축척 비교(반출 뒤라 GLB에 안 들어간다).
"""
from __future__ import annotations

import argparse
import colorsys
import json
import math
import os
import random
import sys
import zlib

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
PALETTE_PATH = os.path.join(HERE, 'palette.json')
TRI_LIMIT = 3000
AO_STRENGTH = 0.20
EDGE_STRENGTH = 0.10
UV_SCALE = 0.5  # 1 m = 0.5 반복

# ---------------------------------------------------------------------------
# 좌표 변환
# ---------------------------------------------------------------------------

def gv(x, y=None, z=None) -> Vector:
    """게임 좌표 (x, y, z) → Blender 좌표 (x, -z, y)."""
    if y is None:
        x, y, z = x
    return Vector((x, -z, y))


def bv(v) -> tuple:
    """Blender 좌표 → 게임 좌표."""
    return (v[0], v[2], -v[1])


def grot(rx=0.0, ry=0.0, rz=0.0) -> Matrix:
    """게임 축 오일러(°)를 Blender 회전 행렬로. 순서: yaw(y) · pitch(x) · roll(z)."""
    return (Matrix.Rotation(math.radians(ry), 4, 'Z')
            @ Matrix.Rotation(math.radians(rx), 4, 'X')
            @ Matrix.Rotation(math.radians(-rz), 4, 'Y'))


def seed_of(key: str) -> int:
    return zlib.crc32(key.encode('utf-8')) & 0xFFFFFFFF


_NV_OFFS = (Vector((9.321, -1.531, -7.951)), Vector((-3.17, 5.73, 2.31)), Vector((6.29, 8.41, -4.93)))


def _noise_vec(p):
    """축별 부드러운 노이즈(-1..1). mathutils.noise.noise_vector는 Blender 실행마다 값이 달라(5.3.1 확인)
    같은 결과를 보장하는 noise.noise 세 번으로 만든다."""
    return Vector([noise.noise(p + o) for o in _NV_OFFS])


# ---------------------------------------------------------------------------
# 색
# ---------------------------------------------------------------------------

def _load_palette():
    with open(PALETTE_PATH, encoding='utf-8') as f:
        raw = json.load(f)
    pal = {}
    for k, v in raw.items():
        if isinstance(v, str) and v.startswith('#'):
            pal[k] = hex_rgb(v)
    pal['_vinyl_alpha'] = float(raw.get('vinyl-alpha', 0.35))
    return pal


def hex_rgb(h: str):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


PALETTE = _load_palette()


def resolve_color(color):
    if isinstance(color, str):
        if color.startswith('#'):
            return hex_rgb(color)
        key = color[4:] if color.startswith('pal.') else color
        if key not in PALETTE:
            raise KeyError(f'palette has no colour {color!r}')
        return PALETTE[key]
    return tuple(color)


def mix(a, b, t):
    """두 팔레트 색 섞기(sRGB). 예: mix('leaf', 'leaf-dry', 0.3)"""
    a, b = resolve_color(a), resolve_color(b)
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def shade(color, k):
    c = resolve_color(color)
    return tuple(min(1.0, c[i] * k) for i in range(3))


# ---------------------------------------------------------------------------
# 장면·재질
# ---------------------------------------------------------------------------

MAT_NAMES = {'vc': 'pal.vc', 'alpha': 'pal.vc-alpha', 'glow': 'pal.glow'}


def _make_material(key):
    name = MAT_NAMES[key]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Base Color'].default_value = (1.0, 1.0, 1.0, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = 0.9
    m.use_backface_culling = True
    if key == 'alpha':
        bsdf.inputs['Alpha'].default_value = PALETTE['_vinyl_alpha']
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
        m.use_backface_culling = False
    if key == 'glow':
        g = PALETTE['glow']
        bsdf.inputs['Emission Color'].default_value = (*[srgb_to_linear(c) for c in g], 1.0)
        bsdf.inputs['Emission Strength'].default_value = 1.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return m


# ---------------------------------------------------------------------------
# 도형 조각
# ---------------------------------------------------------------------------

class _Piece:
    __slots__ = ('verts', 'faces', 'color', 'mat', 'uvs', 'ao', 'ao_cast', 'shade')

    def __init__(self):
        self.verts = []   # Blender 좌표(노드 로컬)
        self.faces = []
        self.uvs = None   # 꼭짓점별 glTF UV 또는 None(상자 투영)
        self.color = (1, 1, 1)
        self.mat = 'vc'
        self.ao = True
        self.ao_cast = True
        self.shade = 1.0


def _bm_bevel(bm, width, segs, limit_deg=30.5):
    if width <= 0:
        return
    lim = math.radians(limit_deg)
    edges = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                ang = e.calc_face_angle()
            except ValueError:
                continue
            if ang > lim:
                edges.append(e)
        elif len(e.link_faces) == 1:
            pass
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, offset_type='OFFSET', profile_type='SUPERELLIPSE',
                        segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True,
                        miter_outer='ARC', vmesh_method='ADJ')


def _bm_split_sharp(bm, sharp_deg):
    lim = math.radians(sharp_deg)
    edges = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                if e.calc_face_angle() > lim:
                    edges.append(e)
            except ValueError:
                pass
    if edges:
        bmesh.ops.split_edges(bm, edges=edges)


def _bm_bounds(bm):
    xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def _is_convex(f):
    vs = [v.co for v in f.verts]
    n = f.normal
    sign = 0
    for i in range(len(vs)):
        a, b, c = vs[i - 1], vs[i], vs[(i + 1) % len(vs)]
        cr = (b - a).cross(c - b).dot(n)
        if abs(cr) < 1e-12:
            continue
        sg = 1 if cr > 0 else -1
        if sign == 0:
            sign = sg
        elif sg != sign:
            return False
    return True


class Node:
    """키트 노드. 도형을 더하면 메시 노드, 아니면 빈 노드로 반출된다."""

    def __init__(self, kit, nid, parent=None, at=(0, 0, 0), yaw=0.0, extras=None, state=None,
                 default=False, world_space=False):
        self.kit = kit
        self.id = nid
        self.parent = parent
        self.at = tuple(at)
        self.yaw = float(yaw)
        self.extras = dict(extras or {})
        self.children = []
        self.pieces = []
        self.ground_ao = True
        self.allow_over = False
        self.ao_dist = None
        self.uv_mode = 'box'
        self.obj = None
        self.tris = 0
        if state is not None:
            self.extras['state'] = state
            if default:
                self.extras['default'] = True
        if nid in kit.nodes:
            raise ValueError(f'duplicate node id {nid}')
        kit.nodes[nid] = self
        kit.order.append(nid)
        if parent is not None:
            parent.children.append(self)

    # --- 트리 -----------------------------------------------------------
    def part(self, name, at=(0, 0, 0), yaw=0.0, extras=None):
        return Node(self.kit, f'{self.id}.{name}', parent=self, at=at, yaw=yaw, extras=extras)

    def child(self, nid, at=(0, 0, 0), yaw=0.0, extras=None):
        """이름을 그대로 쓰는 자식 노드(예: terrain.rows 아래 'row.1')."""
        return Node(self.kit, nid, parent=self, at=at, yaw=yaw, extras=extras)

    def state(self, name, default=False, at=(0, 0, 0), yaw=0.0, extras=None):
        return Node(self.kit, f'{self.id}.{name}', parent=self, at=at, yaw=yaw, extras=extras,
                    state=name, default=default)

    # --- 공통 처리 --------------------------------------------------------
    def _rng(self):
        return random.Random(seed_of(f'{self.id}#{len(self.pieces)}'))

    def _finish_piece(self, bm, *, at, color, mat='vc', bevel=0.0, segs=2, jitter=0.008, tilt=0.0, vary=0.0,
                      rot=(0, 0, 0), shade=1.0, ao=True, ao_cast=True, sharp=50.0, uvs=None, pivot=None):
        rng = self._rng()
        if bevel > 0:
            mn, mx = _bm_bounds(bm)
            dims = mx - mn
            thin = min(d for d in dims if d > 1e-6) if any(d > 1e-6 for d in dims) else 0
            w = min(bevel, thin * 0.3)
            if w > 0.002:
                _bm_bevel(bm, w, segs)
        bm.normal_update()
        _bm_split_sharp(bm, sharp)
        mn, mx = _bm_bounds(bm)
        dims = mx - mn
        # 부드러운 노이즈 흔들기(축별 치수 비율)
        if jitter > 0:
            off = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
            size = max(dims.x, dims.y, dims.z, 1e-3)
            freq = 2.2 / max(size, 0.25)
            for v in bm.verts:
                n = _noise_vec(v.co * freq + off)
                v.co.x += n.x * jitter * max(dims.x, 0.02)
                v.co.y += n.y * jitter * max(dims.y, 0.02)
                v.co.z += n.z * jitter * max(dims.z, 0.02)
        m = Matrix.Identity(4)
        if vary > 0:
            s = Vector((1 + rng.uniform(-vary, vary), 1 + rng.uniform(-vary, vary), 1 + rng.uniform(-vary, vary)))
            m = Matrix.Diagonal((*s, 1.0)) @ m
        if tilt > 0:
            ang = math.radians(rng.uniform(0.5, 1.0) * tilt) * (1 if rng.random() < 0.5 else -1)
            th = rng.uniform(0, math.tau)
            axis = Vector((math.cos(th), math.sin(th), 0))
            m = Matrix.Rotation(ang, 4, axis) @ m
        if any(rot):
            m = grot(*rot) @ m
        m = Matrix.Translation(gv(at)) @ m
        bm.transform(m)
        p = _Piece()
        lut = {}
        vcl = bm.verts.layers.float_color.get('vc')
        vcs = [] if vcl is not None else None
        for i, v in enumerate(bm.verts):
            lut[v] = i
            p.verts.append(v.co.copy())
            if vcs is not None:
                vcs.append(tuple(v[vcl])[:3])
        for f in bm.faces:
            fv = [lut[v] for v in f.verts]
            k0 = fv.index(min(fv))
            p.faces.append(fv[k0:] + fv[:k0])  # 감기 방향은 두고 시작점만 최소 번호로
        # bmesh 생성 연산(create_uvsphere 등)은 실행마다 면 순서·시작점이 달라질 수 있어(5.3.1 확인) 정렬로 고정한다
        p.faces.sort()
        if uvs is not None:
            p.uvs = uvs
        bm.free()
        # 도형별 색 흩기: 명도 ±4%, 색상 ±2°
        dh = rng.uniform(-2, 2) / 360.0
        dv = (1 + rng.uniform(-0.04, 0.04)) * shade

        def vary_col(c):
            h, s_, val = colorsys.rgb_to_hsv(*c)
            return colorsys.hsv_to_rgb((h + dh) % 1.0, s_, min(val * dv, 1.0))

        if vcs is not None:
            p.color = [vary_col(c) for c in vcs]
        else:
            p.color = vary_col(resolve_color(color))
        p.mat = mat
        p.ao = ao
        p.ao_cast = ao_cast
        self.pieces.append(p)
        return p

    # --- 도형 -------------------------------------------------------------
    def box(self, w, d, h, at=(0, 0, 0), color='wood', bevel=0.02, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
        return self._finish_piece(bm, at=at, color=color, bevel=bevel, **kw)

    def cyl(self, r, h, at=(0, 0, 0), color='wood', n=12, r_top=None, axis='y', caps=True, bevel=0.015, **kw):
        bm = bmesh.new()
        rt = r if r_top is None else r_top
        bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=n, radius1=r, radius2=rt, depth=h)
        if axis == 'y':
            bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
        elif axis == 'x':
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'), verts=bm.verts)
        elif axis == 'z':
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
        if not caps:
            bevel = 0
        return self._finish_piece(bm, at=at, color=color, bevel=bevel, **kw)

    def sphere(self, r, at=(0, 0, 0), color='leaf', n=12, rings=7, scale=(1, 1, 1), **kw):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=rings, radius=r)
        sx, sy, sz = scale
        bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
        kw.setdefault('sharp', 80)
        kw.setdefault('jitter', 0.015)
        return self._finish_piece(bm, at=at, color=color, bevel=0, **kw)

    def blob(self, r, at=(0, 0, 0), color='leaf', subdiv=2, noise_amp=0.18, scale=(1, 1, 1), flat_bottom=False, **kw):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
        rng = random.Random(seed_of(f'{self.id}#blob{len(self.pieces)}'))
        off = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
        for v in bm.verts:
            d = v.co.normalized()
            k = 1 + noise_amp * noise.noise(d * 1.7 + off) + noise_amp * 0.5 * noise.noise(d * 3.9 + off * 1.3)
            v.co = d * r * k
        sx, sy, sz = scale
        bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
        if flat_bottom:
            for v in bm.verts:
                if v.co.z < 0:
                    v.co.z *= 0.15
        kw.setdefault('sharp', 80)
        kw.setdefault('jitter', 0.0)
        return self._finish_piece(bm, at=at, color=color, bevel=0, **kw)

    def lathe(self, profile, at=(0, 0, 0), color='wood', n=12, bevel=0.0, ring_colors=None, phase=0.0, **kw):
        """profile=[(r, y), ...] 아래→위. r=0인 끝점은 막힌다. ring_colors=고리별 색(바구니 결 등). phase=시작 각(°)."""
        verts, faces = [], []
        rings = []
        vc = [] if ring_colors is not None else None
        ph = math.radians(phase)
        for k, (r, y) in enumerate(profile):
            if r <= 1e-6:
                verts.append((0.0, y, 0.0)); rings.append([len(verts) - 1])
                if vc is not None:
                    vc.append(ring_colors[k])
            else:
                ring = []
                for i in range(n):
                    a = math.tau * i / n + ph
                    verts.append((r * math.sin(a), y, r * math.cos(a))); ring.append(len(verts) - 1)
                    if vc is not None:
                        vc.append(ring_colors[k])
                rings.append(ring)
        if vc is not None:
            kw['vcols'] = vc
        for a, b in zip(rings, rings[1:]):
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                for i in range(n):
                    faces.append([a[0], b[i], b[(i + 1) % n]])
            elif len(b) == 1:
                for i in range(n):
                    faces.append([a[i], b[0], a[(i + 1) % n]])
            else:
                for i in range(n):
                    faces.append([a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]])
        if len(rings[0]) > 1:
            faces.append(list(reversed(rings[0])))
        if len(rings[-1]) > 1:
            faces.append(list(rings[-1]))
        return self.mesh(verts, faces, at=at, color=color, bevel=bevel, _fix_normals=True, **kw)

    def prism(self, points, depth, at=(0, 0, 0), color='wood', bevel=0.02, **kw):
        """정면 다각형 points=[(x, y), ...]를 z로 ±depth/2 돌출."""
        bm = bmesh.new()
        front = [bm.verts.new(gv(x, y, depth / 2)) for (x, y) in points]
        back = [bm.verts.new(gv(x, y, -depth / 2)) for (x, y) in points]
        n = len(points)
        bm.faces.new(front)
        bm.faces.new(list(reversed(back)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([front[i], back[i], back[j], front[j]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._finish_piece(bm, at=at, color=color, bevel=bevel, **kw)

    def panel(self, w, h, thick, holes=(), at=(0, 0, 0), color='paper', bevel=0.02, **kw):
        """정면(+z)을 보는 벽 판(폭 w, 높이 h, 두께 thick, z 중심). holes=[(x0, y0, x1, y1), ...] 판 로컬 사각 구멍.
        구멍 둘레와 바깥 모서리만 베벨된다(같은 평면의 격자 모서리는 0°라 베벨되지 않는다)."""
        xs = sorted({-w / 2, w / 2, *[c for hl in holes for c in (hl[0], hl[2])]})
        ys = sorted({0.0, h, *[c for hl in holes for c in (hl[1], hl[3])]})
        nx, ny = len(xs) - 1, len(ys) - 1

        def solid(i, j):
            if i < 0 or j < 0 or i >= nx or j >= ny:
                return False
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            return not any(hl[0] < cx < hl[2] and hl[1] < cy < hl[3] for hl in holes)

        bm = bmesh.new()
        F, B = {}, {}

        def vf(i, j):
            if (i, j) not in F:
                F[(i, j)] = bm.verts.new(gv(xs[i], ys[j], thick / 2))
            return F[(i, j)]

        def vb(i, j):
            if (i, j) not in B:
                B[(i, j)] = bm.verts.new(gv(xs[i], ys[j], -thick / 2))
            return B[(i, j)]

        for i in range(nx):
            for j in range(ny):
                if not solid(i, j):
                    continue
                bm.faces.new([vf(i, j), vf(i + 1, j), vf(i + 1, j + 1), vf(i, j + 1)])
                bm.faces.new([vb(i, j + 1), vb(i + 1, j + 1), vb(i + 1, j), vb(i, j)])
                if not solid(i, j - 1):
                    bm.faces.new([vb(i, j), vb(i + 1, j), vf(i + 1, j), vf(i, j)])
                if not solid(i, j + 1):
                    bm.faces.new([vf(i, j + 1), vf(i + 1, j + 1), vb(i + 1, j + 1), vb(i, j + 1)])
                if not solid(i - 1, j):
                    bm.faces.new([vb(i, j + 1), vb(i, j), vf(i, j), vf(i, j + 1)])
                if not solid(i + 1, j):
                    bm.faces.new([vf(i + 1, j + 1), vf(i + 1, j), vb(i + 1, j), vb(i + 1, j + 1)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # 같은 평면 격자 모서리를 녹여 면 수를 줄인다(구멍 모양은 유지)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), use_dissolve_boundaries=False,
                                 verts=bm.verts, edges=bm.edges, delimit=set())
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4 or not _is_convex(f)])
        return self._finish_piece(bm, at=at, color=color, bevel=bevel, **kw)

    def plate(self, w, h, at=(0, 0, 0), color='paper', thick=0.003, uv='unit', **kw):
        """정면(+z)을 보는 판. at=바닥 중앙 뒤쪽면 기준(판은 at.z ~ at.z+thick). uv='unit'이면 앞면 0..1."""
        verts = [(-w / 2, 0, thick), (w / 2, 0, thick), (w / 2, h, thick), (-w / 2, h, thick),
                 (-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)]
        faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 5, 1, 0], [3, 2, 6, 7], [4, 0, 3, 7], [1, 5, 6, 2]]
        uvs = None
        if uv == 'unit':
            uvs = [(0, 1), (1, 1), (1, 0), (0, 0), (1, 1), (0, 1), (0, 0), (1, 0)]
        kw.setdefault('jitter', 0.0)
        return self.mesh(verts, faces, at=at, color=color, uvs=uvs, sharp=30, **kw)

    def mesh(self, verts, faces, at=(0, 0, 0), color='wood', uvs=None, bevel=0.0, vcols=None, _fix_normals=False, **kw):
        bm = bmesh.new()
        lay = bm.verts.layers.float_color.new('vc') if vcols is not None else None  # 층은 꼭짓점보다 먼저 만든다
        bvs = [bm.verts.new(gv(*v)) for v in verts]
        bm.verts.index_update()
        if vcols is not None:
            for bvert, c in zip(bvs, vcols):
                c = resolve_color(c)
                bvert[lay] = (c[0], c[1], c[2], 1.0)
        for f in faces:
            try:
                bm.faces.new([bvs[i] for i in f])
            except ValueError:
                pass
        if _fix_normals:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if uvs is not None:
            # 지정 UV는 꼭짓점 순서를 지켜야 하므로 베벨·분리 없이 그대로 쓴다
            kw['sharp'] = 180
            bevel = 0
            kw.setdefault('jitter', 0.0)
        return self._finish_piece(bm, at=at, color=color, bevel=bevel, uvs=uvs, **kw)

    def strip(self, points, width, at=(0, 0, 0), color='soil-dark', lift=0.004, **kw):
        """바닥에 깔리는 띠. points=[(x, z), ...]."""
        verts, faces = [], []
        for i, (x, z) in enumerate(points):
            if i == 0:
                dx, dz = points[1][0] - x, points[1][1] - z
            elif i == len(points) - 1:
                dx, dz = x - points[i - 1][0], z - points[i - 1][1]
            else:
                dx, dz = points[i + 1][0] - points[i - 1][0], points[i + 1][1] - points[i - 1][1]
            L = math.hypot(dx, dz) or 1
            nx, nz = -dz / L * width / 2, dx / L * width / 2
            verts.append((x + nx, lift, z + nz)); verts.append((x - nx, lift, z - nz))
        for i in range(len(points) - 1):
            a = i * 2
            faces.append([a, a + 2, a + 3, a + 1])
        kw.setdefault('jitter', 0.0)
        return self.mesh(verts, faces, at=at, color=color, _fix_normals=False, **kw)

    # --- 마무리 -----------------------------------------------------------
    def _build(self):
        kit = self.kit
        if self.pieces:
            verts, polys, vcol, vuv, pmat, vao, vcast = [], [], [], [], [], [], []
            mats = []
            explicit = [p.uvs is not None for p in self.pieces]
            if any(explicit) and not all(explicit):
                raise RuntimeError(f'{self.id}: 지정 UV 도형과 상자 투영 도형을 한 노드에 섞을 수 없다(지정 UV 판은 별도 노드로)')
            if all(explicit):
                self.extras['uv'] = 'unit'
            for p in self.pieces:
                base = len(verts)
                verts.extend(p.verts)
                if p.mat not in mats:
                    mats.append(p.mat)
                mi = mats.index(p.mat)
                for f in p.faces:
                    polys.append([base + i for i in f])
                    pmat.append(mi)
                if isinstance(p.color, list):
                    vcol.extend(p.color)
                else:
                    vcol.extend([p.color] * len(p.verts))
                vao.extend([p.ao] * len(p.verts))
                vcast.extend([p.ao_cast] * len(p.verts))
                if p.uvs is not None:
                    vuv.extend(p.uvs)
                else:
                    vuv.extend([None] * len(p.verts))
            me = bpy.data.meshes.new(self.id)
            me.from_pydata([tuple(v) for v in verts], [], polys)
            me.update()
            tris = sum(len(pl) - 2 for pl in polys)
            self.tris = tris
            if tris > TRI_LIMIT and not self.allow_over:
                raise RuntimeError(f'{self.id}: {tris} triangles > {TRI_LIMIT}')
            # 면적 가중 꼭짓점 법선
            nrm = [Vector((0, 0, 0)) for _ in verts]
            for poly in me.polygons:
                w = poly.normal * poly.area
                for vi in poly.vertices:
                    nrm[vi] += w
            for i, n_ in enumerate(nrm):
                if n_.length < 1e-12:
                    nrm[i] = Vector((0, 0, 1))
                else:
                    nrm[i] = n_.normalized()
            # AO (자기 메시 + 바닥 평면)
            cast_polys = [pl for pl, poly in zip(polys, me.polygons) if all(vcast[i] for i in pl)]
            bvh = BVHTree.FromPolygons([tuple(v) for v in verts], cast_polys, all_triangles=False) if cast_polys else None
            mn = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
            mx = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
            size = (mx - mn).length
            dist = self.ao_dist or max(0.05, min(0.45, size * 0.25))
            dirs = kit.ao_dirs
            # 볼록 모서리 밝히기(손으로 칠한 피규어의 드라이브러시), 오목은 AO가 맡는다
            nbrs = [[] for _ in verts]
            for e in me.edges:
                a_, b_ = e.vertices
                nbrs[a_].append(b_); nbrs[b_].append(a_)
            conv = []
            for i, v in enumerate(verts):
                if not nbrs[i]:
                    conv.append(0.0); continue
                acc = 0.0
                for j in nbrs[i]:
                    d = v - verts[j]
                    L = d.length
                    if L > 1e-9:
                        acc += nrm[i].dot(d) / L
                conv.append(acc / len(nbrs[i]))
            hspan = max(mx.z - mn.z, 1e-6)
            colors = []
            for i, v in enumerate(verts):
                c = vcol[i]
                occ = 0.0
                if vao[i]:
                    n_ = nrm[i]
                    t1 = n_.orthogonal().normalized(); t2 = n_.cross(t1)
                    origin = v + n_ * 0.002
                    hits = 0.0
                    for (dx, dy, dz) in dirs:
                        d = (t1 * dx + t2 * dy + n_ * dz)
                        hit = None
                        if bvh is not None:
                            loc, _, _, t = bvh.ray_cast(origin, d, dist)
                            if loc is not None:
                                hit = t
                        if self.ground_ao and d.z < -1e-4 and v.z > -0.01:
                            tg = (v.z + 0.0) / (-d.z)
                            if tg < dist and (hit is None or tg < hit):
                                hit = tg
                        if hit is not None:
                            hits += 1.0 - 0.5 * (hit / dist)
                    occ = hits / len(dirs)
                # 위치 노이즈 얼룩(±3%), 볼록 모서리 +최대 10%, 바닥 쪽 그라데이션(접지 노드만 -6%)
                nz = noise.noise(v * 3.1 + kit.noise_off) * 0.022 + noise.noise(v * 9.7 + kit.noise_off) * 0.012
                edge = 1.0 + EDGE_STRENGTH * max(0.0, min(1.0, conv[i] * 2.5))
                grad = 1.0
                if self.ground_ao and hspan > 0.3:
                    grad = 0.94 + 0.06 * min(1.0, (v.z - mn.z) / min(hspan, 1.2))
                k = (1.0 - AO_STRENGTH * min(1.0, occ * 1.25)) * (1.0 + nz) * edge * grad
                colors.append(tuple(srgb_to_linear(max(0.0, min(1.0, ch * k))) for ch in c) + (1.0,))
            ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            for i, col in enumerate(colors):
                ca.data[i].color = col
            me.color_attributes.active_color = ca
            try:
                me.color_attributes.render_color_index = 0
            except Exception:
                pass
            # UV
            uvl = me.uv_layers.new(name='UVMap')
            for poly in me.polygons:
                for li in poly.loop_indices:
                    vi = me.loops[li].vertex_index
                    if vuv[vi] is not None:
                        u, vv = vuv[vi]
                        uvl.data[li].uv = (u, 1.0 - vv)
                    else:
                        g = bv(verts[vi]); gn = bv(nrm[vi])
                        ax = max(range(3), key=lambda k_: abs(gn[k_]))
                        if ax == 1:
                            u, vv = g[0], g[2]
                        elif ax == 0:
                            u, vv = g[2], g[1]
                        else:
                            u, vv = g[0], g[1]
                        uvl.data[li].uv = (u * UV_SCALE, vv * UV_SCALE)
            for k_ in mats:
                me.materials.append(kit.materials[k_])
            for poly, mi in zip(me.polygons, pmat):
                poly.material_index = mi
                poly.use_smooth = True
            me.normals_split_custom_set_from_vertices([tuple(n_) for n_ in nrm])
            obj = bpy.data.objects.new(self.id, me)
        else:
            obj = bpy.data.objects.new(self.id, None)
            obj.empty_display_size = 0.2
        kit.collection.objects.link(obj)
        obj.location = gv(self.at)
        obj.rotation_euler = (0, 0, math.radians(self.yaw))
        obj['id'] = self.id
        for k_, v_ in self.extras.items():
            obj[k_] = v_
        self.obj = obj
        for ch in self.children:
            ch._build()
            ch.obj.parent = obj
            ch.obj.matrix_parent_inverse = Matrix.Identity(4)
        return obj


# ---------------------------------------------------------------------------
# 키트
# ---------------------------------------------------------------------------

class View:
    """리뷰 렌더 시점. az·el(°)은 게임 카메라와 같은 정의(az: +z에서 +x 쪽, el: 위로)."""

    def __init__(self, name, az=25.0, el=35.0, target=None, span=None, res=(1600, 1000), ortho=True):
        self.name, self.az, self.el, self.target, self.span, self.res, self.ortho = name, az, el, target, span, res, ortho


def _ao_dirs(n=24):
    out = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - (i + 0.5) / n          # 반구 cos 분포 근사
        z = math.sqrt(z)
        r = math.sqrt(max(0.0, 1 - z * z))
        th = ga * i
        out.append((r * math.cos(th), r * math.sin(th), z))
    return out


class Kit:
    def __init__(self, name, argv=None):
        if argv is None:
            argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
        ap = argparse.ArgumentParser(prog=name)
        ap.add_argument('--out', required=True)
        ap.add_argument('--review', default=None, help='리뷰 렌더 폴더')
        ap.add_argument('--compare', action='store_true', help='축척 비교 렌더(평문 GLB 필요)')
        ap.add_argument('--compare-dir', default=None, help='평문 비교 GLB 폴더')
        ap.add_argument('--res', type=float, default=1.0, help='리뷰 해상도 배율')
        self.args = ap.parse_args(argv)
        self.name = name
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.collection = self.scene.collection
        self.materials = {k: _make_material(k) for k in MAT_NAMES}
        self.nodes = {}
        self.order = []
        self.roots = []
        self.ao_dirs = _ao_dirs()
        self.noise_off = Vector((seed_of(name) % 97, seed_of(name) % 89, seed_of(name) % 83))
        self._static = {}
        self.built = False

    # --- 노드 -------------------------------------------------------------
    def part(self, nid, at=(0, 0, 0), yaw=0.0, extras=None):
        n = Node(self, nid, at=at, yaw=yaw, extras=extras)
        self.roots.append(n)
        return n

    def group(self, nid, at=(0, 0, 0), yaw=0.0, extras=None):
        return self.part(nid, at=at, yaw=yaw, extras=extras)

    @property
    def static(self):
        return self.static_node(f'{self.name}.static')

    def static_node(self, nid):
        if nid not in self._static:
            n = self.part(nid)
            n.extras['static'] = True
            self._static[nid] = n
        return self._static[nid]

    # --- 마무리 -----------------------------------------------------------
    def build(self):
        if self.built:
            return
        for r in self.roots:
            r._build()
        self.built = True
        total = 0
        rows = []
        for nid in self.order:
            n = self.nodes[nid]
            total += n.tris
            rows.append((nid, n.tris, len(n.pieces)))
        for nid, t, pc in rows:
            print(f'NODE {nid} tris={t} pieces={pc}')
        print(f'KIT {self.name} nodes={len(rows)} tris={total}')
        self.total_tris = total

    def export(self, path=None):
        path = path or self.args.out
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        bpy.ops.object.select_all(action='DESELECT')
        for nid in self.order:
            self.nodes[nid].obj.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
            export_extras=True, export_animations=False, export_cameras=False, export_lights=False,
            export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='NONE',
            export_vertex_color='ACTIVE', export_all_vertex_colors=False,
            export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=False,
            export_morph=False)
        print(f'EXPORT {path}')

    def finish(self, review=None, lineups=None, before_review=None, after_review=None):
        """마무리 → 반출 → 리뷰 렌더.
        review: View 목록(없으면 3/4·정면 두 장). 기본 상태가 아닌 변형은 숨기고 그린다.
        lineups: [(이름, [id...]), ...] 늘어세운 렌더(상태 변형 모두).
        before_review(kit): 반출 뒤 리뷰 전에 부를 함수(리뷰용으로만 옮기기 등, GLB에는 영향 없음).
        after_review(kit): 리뷰 뒤 추가 렌더(축척 비교 등)."""
        self.build()
        self.export()
        if self.args.review:
            self.setup_review()
            if before_review:
                before_review(self)
            hidden = []
            for nid in self.order:
                n = self.nodes[nid]
                if 'state' in n.extras and not n.extras.get('default'):
                    for o in [n.obj] + list(n.obj.children_recursive):
                        if not o.hide_render:
                            o.hide_render = True
                            hidden.append(o)
            views = review or [View('34', 25, 35), View('front', 0, 8)]
            for v in views:
                self.render(v)
            for o in hidden:
                o.hide_render = False
            for (nm, ids) in (lineups or []):
                self.lineup(ids, nm)
            if after_review:
                after_review(self)

    # --- 리뷰 렌더 -----------------------------------------------------------
    def setup_review(self, floor=True):
        sc = self.scene
        sc.render.engine = 'BLENDER_EEVEE'
        try:
            sc.eevee.taa_render_samples = 32
        except Exception:
            pass
        try:
            sc.eevee.use_shadows = True
        except Exception:
            pass
        sc.view_settings.view_transform = 'Standard'
        sc.view_settings.look = 'None'
        world = bpy.data.worlds.new('review')
        world.use_nodes = True
        bg = world.node_tree.nodes['Background']
        bg.inputs[0].default_value = (0.42, 0.42, 0.43, 1)
        bg.inputs[1].default_value = 1.0
        sc.world = world
        if floor:
            fm = bpy.data.materials.new('review.floor'); fm.use_nodes = True
            fb = fm.node_tree.nodes.get('Principled BSDF')
            fb.inputs['Base Color'].default_value = (0.36, 0.36, 0.37, 1); fb.inputs['Roughness'].default_value = 1.0
            fme = bpy.data.meshes.new('review.floor')
            S = 400.0
            fme.from_pydata([(-S, -S, -0.002), (S, -S, -0.002), (S, S, -0.002), (-S, S, -0.002)], [], [(0, 1, 2, 3)])
            fme.materials.append(fm)
            fo = bpy.data.objects.new('review.floor', fme)
            self.collection.objects.link(fo)
            self._floor = fo
        sun_d = bpy.data.lights.new('review.sun', 'SUN'); sun_d.energy = 2.6; sun_d.angle = math.radians(8)
        sun_d.color = (1.0, 0.96, 0.9)
        sun = bpy.data.objects.new('review.sun', sun_d)
        # 게임 env.dusk 주광과 비슷하게 왼쪽 앞 위에서
        sun.rotation_euler = (math.radians(48), 0, math.radians(-35))
        self.collection.objects.link(sun)
        cam_d = bpy.data.cameras.new('review.cam')
        cam = bpy.data.objects.new('review.cam', cam_d)
        self.collection.objects.link(cam)
        sc.camera = cam
        self._cam = cam
        os.makedirs(self.args.review, exist_ok=True)

    def _visible_bounds(self, objs=None):
        pts = []
        deps = bpy.context.evaluated_depsgraph_get()
        objs = objs or [o for o in self.scene.objects if o.type == 'MESH' and not o.hide_render and not o.name.startswith('review.')]
        for o in objs:
            if o.type != 'MESH' or o.hide_render:
                continue
            for c in o.bound_box:
                pts.append(o.matrix_world @ Vector(c))
        if not pts:
            return Vector((0, 0, 0)), Vector((1, 1, 1))
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        return mn, mx

    def render(self, view, objs=None, filename=None):
        sc = self.scene
        cam = self._cam
        bpy.context.view_layer.update()
        mn, mx = self._visible_bounds(objs)
        if getattr(self, '_floor', None) is not None:
            self._floor.location.z = mn.z
        center = (mn + mx) / 2 if view.target is None else gv(view.target)
        az, el = math.radians(view.az), math.radians(view.el)
        # 게임 방향: 대상에서 카메라 쪽 = (sin az cos el, sin el, cos az cos el)
        dir_g = (math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el))
        d = gv(dir_g)
        radius = (mx - mn).length / 2 + 1
        cam.location = center + d * (radius * 3 + 5)
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        cam.data.clip_start = 0.05
        cam.data.clip_end = radius * 8 + 50
        rx = int(view.res[0] * self.args.res); ry = int(view.res[1] * self.args.res)
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        if view.ortho:
            cam.data.type = 'ORTHO'
            if view.span:
                sw, sh = view.span
            else:
                # 화면 평면에 투영한 경계 크기
                right = cam.matrix_world.to_3x3() @ Vector((1, 0, 0))
                up = cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
                corners = [Vector((x, y, z)) for x in (mn.x, mx.x) for y in (mn.y, mx.y) for z in (mn.z, mx.z)]
                us = [(c - center).dot(right) for c in corners]; vs = [(c - center).dot(up) for c in corners]
                sw = (max(us) - min(us)) * 1.08; sh = (max(vs) - min(vs)) * 1.08
            cam.data.ortho_scale = max(sw, sh * rx / ry)
        else:
            cam.data.type = 'PERSP'
            cam.data.lens = 50
        sc.render.filepath = os.path.join(self.args.review, filename or f'{self.name}-{view.name}.png')
        bpy.ops.render.render(write_still=True)
        print(f'REVIEW {sc.render.filepath}')

    def lineup(self, ids, name, gap=0.25, view=None):
        """ids의 노드를 x로 늘어세운 렌더. 상태 변형은 나란히 펼쳐 모두 보인다(부모 메시는 변형마다 복제). 끝나면 원래대로 되돌린다."""
        kit_objs = [self.nodes[k].obj for k in self.order]
        saved = {o: (o.location.copy(), o.rotation_euler.copy(), o.hide_render) for o in kit_objs}
        for o in kit_objs:
            o.hide_render = True
        x = 0.0
        shown = []
        dups = []
        for nid in ids:
            n = self.nodes[nid]
            o = n.obj
            o.rotation_euler = (0, 0, 0)
            sub = [o] + list(o.children_recursive)
            for c in sub:
                c.hide_render = False
            bpy.context.view_layer.update()
            states = [c for c in n.children if 'state' in c.extras]
            if len(states) > 1:
                # 부모에 메시(줄기·틀)가 있으면 변형마다 그 메시를 함께 복제해 세운다(리뷰 전용, 끝나면 지운다)
                body = o if o.type == 'MESH' else None
                sx = None
                for s in states:
                    ssub = [s.obj] + list(s.obj.children_recursive)
                    bpy.context.view_layer.update()
                    mn, mx = self._visible_bounds(ssub + ([body] if body else []))
                    if sx is None:
                        sx = mx.x + gap * 0.6
                        continue
                    dx = sx - mn.x
                    s.obj.location.x += dx
                    if body is not None:
                        d = body.copy()
                        self.collection.objects.link(d)
                        d.parent = o
                        d.matrix_parent_inverse = Matrix.Identity(4)
                        d.location, d.rotation_euler, d.scale = (dx, 0, 0), (0, 0, 0), (1, 1, 1)
                        d.hide_render = False
                        dups.append(d)
                        ssub.append(d)
                    bpy.context.view_layer.update()
                    mn, mx = self._visible_bounds(ssub)
                    sx = mx.x + gap * 0.6
                sub = [o] + list(o.children_recursive)
            bpy.context.view_layer.update()
            mn, mx = self._visible_bounds(sub)
            o.location.x += x - mn.x
            o.location.y += -(mn.y + mx.y) / 2
            o.location.z += -mn.z
            x += (mx.x - mn.x) + gap
            shown.extend(sub)
        bpy.context.view_layer.update()
        self.render(view or View('lineup', 25, 22), objs=shown, filename=f'{self.name}-{name}.png')
        for d in dups:
            bpy.data.objects.remove(d, do_unlink=True)
        for o, (loc, rot, hide) in saved.items():
            o.location, o.rotation_euler, o.hide_render = loc, rot, hide
        bpy.context.view_layer.update()

    def compare(self, glbs, name='compare', view=None, keep_kit=True):
        """평문 GLB(meshopt 해제본)를 불러와 게임 좌표 at에 세운 비교 렌더. glbs=[(path, (x, y, z), yaw)]."""
        imported = []
        for (path, at, yaw) in glbs:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=path)
            new = [o for o in bpy.data.objects if o not in before]
            for o in new:
                # 키트 GLB를 불러올 때는 기본이 아닌 상태 변형을 숨긴다
                if o.get('state') and not o.get('default'):
                    for c in [o] + list(o.children_recursive):
                        c.hide_render = True
            roots = [o for o in new if o.parent is None]
            for r in roots:
                r.location = gv(at) + r.location
                r.rotation_euler.z += math.radians(yaw)
            imported.extend(new)
        bpy.context.view_layer.update()
        self.render(view or View(name, 25, 20), filename=f'{self.name}-{name}.png')
        for o in imported:
            bpy.data.objects.remove(o, do_unlink=True)
