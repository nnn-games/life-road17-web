"""kit-weather: 4번(서리·가뭄)·6번(우박·병해) 돌발 소품 (L4).

명세: docs/assets/02-asset-list.md 3절 키트 목록(`kit-weather`), docs/scenes/02-staging.md 2절 e04·e06 사건, 5절 흔적.
모든 최상위 노드는 원점에 두고 코드가 배치한다(1절 "옮겨 쓰는 소품"). 정면은 +z.
원점: 바닥에 놓는 소품은 바닥 가운데, 거는 소품(water-roster·flashlight 걸이)은 걸이 점, 기둥에 붙이는 판
(neighbor-map·harvest-calendar)은 판 뒷면 가운데(연출 좌표 (4.05, 1.2, 0.9)가 판 가운데).

노드(상태 변형은 하나만 보인다. extras.hidden=true 부품은 처음에 숨기고 연출이 켠다)
  prop.fleece-roll      부직포 두루마리 지름 0.25 × 1.2(축 x). .tail(풀린 끝 0.3 m, hidden. 원점 = 바닥 접점,
                        코드가 scale.z 0→1로 푼다)
  prop.fleece-folded    접은 부직포 더미(흔적)
  prop.thermometer      둑 온도계(말뚝 + 둥근 눈금판). .needle(원점 = 눈금판 가운데, rotation.z, extras.stepDeg = 한 칸 내림)
  prop.flashlight       손전등(축 +z, 원점 = 무는 자리 = socket.head에 그대로 붙인다). .lens(발광, hidden).
                        extras.beamOrigin·beamRange 4·beamAngle 25, hang = 끈 고리(말뚝 걸이)
  prop.well-rig         관정 기계 1.2 × 1.2 × 3.0. .mast(원점 = 뒤 아래 경첩, rotation.x extras.liftDeg) · .mast.drill(rotation.y 회전)
  prop.well-pump        관정 펌프(시멘트 판·케이싱·모터·토출관). extras.outlet·outletDir = 물줄기 자리
  prop.drip-reel        점적 호스 감개. .coil(원점 = 축, rotation.x로 감고 푼다)
  prop.water-roster     물 순서표(원점 = 걸이 점). .sheet(캔버스 판, 원점 = 위 가장자리, 펄럭)
  prop.shears           전정가위(누운 자세)
  prop.leaf-pile        잘라 낸 양파 잎 더미 0.7 × 0.5
  prop.claim-form       서류판(누운 자세). .sheet(캔버스 판) · .corner(오른쪽 아래 모서리, 원점 = 접힌 대각선, rotation.x)
  prop.neighbor-map     마을 지도 0.6 × 0.45(그린 밭·길·집, 글자 없음). .pin(빨간 핀, 원점 = 핀 끝) ·
                        .photos(사진 조각 .1~.4, hidden. .4 = 박경작 밭, 맨 아래)
  prop.sprayer          등짐 분무기(원점 = 바닥 가운데, 멜빵 쪽 +z). extras.backAnchor = socket.back에 맞출 점, nozzle = 분사구
  prop.pesticide-bottle 빈 약병(흔적은 3개)
  prop.collect-sack     수거 자루 .folded(기본: 접은 자루 셋) · .full(찬 자루)
  prop.harvest-calendar 벽 달력 0.3 × 0.44. .page(캔버스 판, 원점 = 위 철심, rotation.x extras.flipDeg로 넘긴다)
캔버스 판은 extras.canvas = [폭, 높이] m, 앞면 UV 0..1(위 = v 0). 누운 판은 위가 앞면이고 판 위쪽이 -z다.
실행: node tools/blender/build-kit.mjs kit-weather
"""
import math
import os
import random
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402

kit = K.Kit('kit-weather')

FLEECE = K.mix('paper', 'vinyl', 0.6)
PAPER = 'paper'
DARK = '#4a4844'
IRON = '#3b3a38'
RED = '#c0392b'
BLUE = '#3f78b0'
YELLOW = 'crate'
HOSE = '#2b2b2a'
WOVEN = K.mix('paper', 'concrete', 0.22)


def hidden(node):
    node.extras['hidden'] = True
    return node


def lie_plate(node, w, h, y=0.0, color=PAPER, thick=0.003, **kw):
    """누운 캔버스 판(윗면이 앞면, 판 위쪽 = -z). 원점 = 판 가운데 바닥."""
    node.extras['canvas'] = [w, h]
    node.plate(w, h, at=(0.0, y, h / 2), rot=(-90, 0, 0), color=color, thick=thick, **kw)


def rod(node, p, q, r, r2=None, color='metal', n=8, **kw):
    """p → q 원기둥(게임 좌표)."""
    dx, dy, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
    L = math.sqrt(dx * dx + dy * dy + dz * dz)
    h = math.hypot(dx, dz)
    pitch = math.degrees(math.atan2(h, dy))
    yaw = math.degrees(math.atan2(dx, dz)) if h > 1e-9 else 0.0
    kw.setdefault('bevel', 0.0)
    kw.setdefault('jitter', 0.0)
    return node.cyl(r, L, at=p, r_top=r2, n=n, color=color, rot=(pitch, yaw, 0), **kw)


def torus(node, R, r, at=(0, 0, 0), n=16, m=6, color=DARK, rot=(0, 0, 0), **kw):
    """xz 평면 고리(법선 +y)."""
    verts, faces = [], []
    for i in range(n):
        a = math.tau * i / n
        for j in range(m):
            b = math.tau * j / m
            rr = R + r * math.cos(b)
            verts.append((rr * math.sin(a), r * math.sin(b), rr * math.cos(a)))
    for i in range(n):
        for j in range(m):
            i2, j2 = (i + 1) % n, (j + 1) % m
            faces.append([i * m + j, i2 * m + j, i2 * m + j2, i * m + j2])
    kw.setdefault('jitter', 0.0)
    return node.mesh(verts, faces, at=at, color=color, rot=rot, _fix_normals=True, sharp=80, **kw)


# ---------------------------------------------------------------------------
# prop.fleece-roll  부직포 두루마리(축 x, 지름 0.25 × 1.2)
# ---------------------------------------------------------------------------
FR = 0.125
fr = kit.part('prop.fleece-roll', extras={'length': 1.2, 'diameter': 0.25, 'unroll': 0.3})
fr.cyl(FR, 1.2, at=(0, FR, 0), axis='x', n=16, color=FLEECE, bevel=0.02, jitter=0.002)
for s in (-1, 1):
    fr.cyl(0.095, 0.004, at=(s * 0.6, FR, 0), axis='x', n=14, color=K.shade(FLEECE, 0.9), bevel=0.0, jitter=0.0)
    fr.cyl(0.036, 0.012, at=(s * 0.602, FR, 0), axis='x', n=10, color=K.mix('wood-light', 'straw', 0.3), bevel=0.0, jitter=0.0)
    fr.cyl(0.024, 0.016, at=(s * 0.602, FR, 0), axis='x', n=8, color='#3a3230', bevel=0.0, jitter=0.0)
# 바깥 겹의 끝선(바닥 앞쪽)
fr.box(1.19, 0.004, 0.006, at=(0, 0.035, 0.088), rot=(45, 0, 0), color=K.shade(FLEECE, 0.85), bevel=0.0, jitter=0.0)
tail = hidden(fr.part('tail', at=(0, 0.0, 0.0)))
tail.ground_ao = False
tail.box(1.18, 0.3, 0.004, at=(0, 0.0, 0.15), color=FLEECE, bevel=0.0, jitter=0.0)
tail.box(1.18, 0.01, 0.0045, at=(0, 0.0, 0.295), color=K.shade(FLEECE, 0.88), bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.fleece-folded  접은 부직포 더미(흔적)
# ---------------------------------------------------------------------------
ff = kit.part('prop.fleece-folded', extras={'size': [0.62, 0.42, 0.14]})
for i in range(4):
    y = 0.034 * i
    off = 0.012 * ((i * 5) % 3 - 1)
    ff.box(0.62, 0.40, 0.03, at=(off, y, 0.0), rot=(0, (i % 2) * 2 - 1, 0), color=FLEECE, shade=1.0 - 0.025 * (i % 2),
           bevel=0.012, segs=2, jitter=0.01)
    ff.cyl(0.016, 0.6, at=(off, y + 0.016, 0.2 if i % 2 == 0 else -0.2), axis='x', n=8, color=K.shade(FLEECE, 0.96),
           bevel=0.0, jitter=0.004)
ff.box(0.5, 0.004, 0.02, at=(0.02, 0.008, 0.212), color=K.mix(FLEECE, 'soil', 0.35), bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.thermometer  둑 온도계(말뚝 + 둥근 눈금판)
# ---------------------------------------------------------------------------
TH_Y = 0.80
th = kit.part('prop.thermometer', extras={'height': 0.9})
th.box(0.04, 0.03, 0.86, at=(0, 0.0, 0), color='wood-light', bevel=0.005, segs=1, jitter=0.004)
th.prism([(-0.02, 0.0), (0.0, -0.05), (0.02, 0.0)], 0.03, color='wood-light', bevel=0.0, jitter=0.0)
th.cyl(0.09, 0.03, axis='z', at=(0, TH_Y, 0.03), n=18, color='metal', bevel=0.008, jitter=0.0)
th.cyl(0.078, 0.004, axis='z', at=(0, TH_Y, 0.046), n=18, color=K.mix('paper', 'vinyl', 0.6), bevel=0.0, jitter=0.0)
for i in range(11):
    a = math.radians(-120 + 24 * i)
    col = BLUE if i < 3 else (RED if i > 8 else DARK)
    r0 = 0.06
    th.box(0.004, 0.002, 0.014 if i % 5 == 0 else 0.01, at=(r0 * math.sin(a), TH_Y + r0 * math.cos(a) - 0.005, 0.0485),
           rot=(0, 0, math.degrees(a)), color=col, bevel=0.0, jitter=0.0)
needle = th.part('needle', at=(0, TH_Y, 0.049), extras={'axis': 'z', 'stepDeg': 24})
needle.ground_ao = False
needle.box(0.005, 0.002, 0.062, at=(0, -0.008, 0.0), color=RED, bevel=0.0, jitter=0.0)
needle.cyl(0.008, 0.004, axis='z', at=(0, 0, 0.003), n=8, color=DARK, bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.flashlight  손전등(축 +z). 원점 = 무는 자리(꼬리에서 2 cm)
# ---------------------------------------------------------------------------
fl = kit.part('prop.flashlight', extras={'socket': 'socket.head', 'beamOrigin': [0.0, 0.0, 0.176], 'beamDir': [0.0, 0.0, 1.0],
                                         'beamRange': 4.0, 'beamAngle': 25, 'hang': [0.0, 0.0, -0.05]})
fl.ground_ao = False
fl.cyl(0.019, 0.14, axis='z', at=(0, 0, 0.05), n=10, color=YELLOW, bevel=0.004, jitter=0.0)
fl.cyl(0.02, 0.05, r_top=0.031, axis='z', at=(0, 0, 0.145), n=10, color=YELLOW, bevel=0.0, jitter=0.0)
fl.cyl(0.032, 0.008, axis='z', at=(0, 0, 0.172), n=12, color=DARK, bevel=0.0, jitter=0.0)
fl.cyl(0.026, 0.004, axis='z', at=(0, 0, 0.175), n=12, color='#d8e0e0', bevel=0.0, jitter=0.0)
fl.cyl(0.0195, 0.03, axis='z', at=(0, 0, 0.0), n=10, color=DARK, bevel=0.0, jitter=0.0)
fl.box(0.012, 0.016, 0.006, at=(0, 0.017, 0.07), color=RED, bevel=0.0, jitter=0.0)
torus(fl, 0.016, 0.003, at=(0, 0, -0.035), n=10, m=4, color=DARK, rot=(0, 0, 90))
lens = hidden(fl.part('lens', at=(0, 0, 0.177)))
lens.ground_ao = False
lens.cyl(0.026, 0.003, axis='z', at=(0, 0, 0.0), n=12, mat='glow', color='glow', bevel=0.0, jitter=0.0, ao=False)


# ---------------------------------------------------------------------------
# prop.well-rig  관정 기계(1.2 × 1.2 × 3.0). 바닥 썰매 틀 + 엔진 + 세운 기둥
# ---------------------------------------------------------------------------
wr = kit.part('prop.well-rig', extras={'size': [1.2, 1.2, 3.0]})
for s in (-1, 1):
    wr.box(0.1, 1.2, 0.1, at=(s * 0.52, 0.0, 0.0), color=IRON, bevel=0.01, segs=1, jitter=0.0)
for z in (-0.5, 0.0, 0.5):
    wr.box(1.14, 0.08, 0.08, at=(0, 0.1, z), color=IRON, bevel=0.0, jitter=0.0)
wr.box(1.2, 1.2, 0.04, at=(0, 0.18, 0), color=K.mix('metal', 'tin', 0.4), bevel=0.01, segs=1, jitter=0.0)
# 엔진(앞 왼쪽)과 연료통·유압 통
wr.box(0.48, 0.42, 0.40, at=(-0.30, 0.22, 0.30), color=YELLOW, bevel=0.03, segs=1, jitter=0.002)
wr.box(0.30, 0.02, 0.22, at=(-0.30, 0.30, 0.52), color=DARK, bevel=0.0, jitter=0.0)
for i in range(5):
    wr.box(0.26, 0.022, 0.012, at=(-0.30, 0.33 + 0.035 * i, 0.522), color=K.shade(DARK, 0.7), bevel=0.0, jitter=0.0)
rod(wr, (-0.40, 0.62, 0.22), (-0.40, 0.82, 0.22), 0.025, color=IRON)
wr.cyl(0.13, 0.36, at=(0.32, 0.36, 0.32), axis='x', n=12, color=RED, bevel=0.02, jitter=0.0)
wr.box(0.06, 0.14, 0.18, at=(0.32, 0.22, 0.32), color=IRON, bevel=0.0, jitter=0.0)
# 기둥 받침 귀
for s in (-1, 1):
    wr.box(0.06, 0.16, 0.16, at=(s * 0.22, 0.22, -0.38), color=IRON, bevel=0.01, segs=1, jitter=0.0)
MAST_H = 2.80
mast = wr.part('mast', at=(0, 0.30, -0.38), extras={'hinge': 'x', 'liftDeg': -10})
MC = K.shade(YELLOW, 0.92)
for s in (-1, 1):
    mast.box(0.07, 0.07, MAST_H, at=(s * 0.18, 0.0, 0.0), color=MC, bevel=0.01, segs=1, jitter=0.0)
for i in range(7):
    y = 0.25 + 0.4 * i
    mast.box(0.36, 0.04, 0.04, at=(0, y, 0.0), color=MC, bevel=0.0, jitter=0.0)
    if i < 6:
        rod(mast, (-0.17, y + 0.02, 0.0), (0.17, y + 0.38, 0.0), 0.014, color=MC, n=5)
mast.box(0.52, 0.30, 0.16, at=(0, MAST_H - 0.04, 0.08), color=MC, bevel=0.02, segs=1, jitter=0.0)
mast.cyl(0.09, 0.05, at=(0, MAST_H + 0.03, 0.2), axis='x', n=12, color=IRON, bevel=0.0, jitter=0.0)
rod(mast, (0, MAST_H - 0.02, 0.24), (0, 1.3, 0.24), 0.006, color=DARK, n=4)
# 머리 쪽 유압 실린더(기둥을 든다)
rod(mast, (0.0, 0.12, 0.02), (0.0, 0.9, 0.06), 0.035, color='metal')
drill = mast.part('drill', at=(0, -0.30, 0.24), extras={'axis': 'y'})
drill.ground_ao = False
drill.cyl(0.032, 1.55, at=(0, 0.1, 0), n=8, color='metal', bevel=0.0, jitter=0.0)
drill.cyl(0.06, 0.14, at=(0, 1.62, 0), n=10, color=IRON, bevel=0.01, jitter=0.0)
drill.cyl(0.075, 0.1, r_top=0.03, at=(0, 0.0, 0), n=10, color=K.shade('metal', 0.8), bevel=0.0, jitter=0.0)
for i in range(4):
    drill.box(0.15, 0.01, 0.02, at=(0, 0.12 + 0.09 * i, 0), rot=(0, 45 * i, 18), color=K.shade('metal', 0.85), bevel=0.0,
              jitter=0.0)


# ---------------------------------------------------------------------------
# prop.well-pump  관정 펌프(시멘트 판 · 케이싱 · 모터 · 토출관)
# ---------------------------------------------------------------------------
PUMP = K.mix('neighbor-2', 'leaf-dark', 0.3)
wp = kit.part('prop.well-pump', extras={'outlet': [0.72, 0.16, 0.0], 'outletDir': [1.0, -0.3, 0.0]})
wp.box(0.72, 0.72, 0.08, color='concrete', bevel=0.015, segs=1, jitter=0.006)
wp.cyl(0.075, 0.30, at=(0, 0.08, 0), n=12, color=K.mix('vinyl', 'concrete', 0.4), bevel=0.006, jitter=0.0)
wp.cyl(0.095, 0.03, at=(0, 0.36, 0), n=12, color=IRON, bevel=0.0, jitter=0.0)
wp.cyl(0.12, 0.34, at=(-0.02, 0.52, 0), axis='x', n=12, color=PUMP, bevel=0.02, jitter=0.0)
for i in range(4):
    wp.cyl(0.124, 0.012, at=(-0.14 + 0.06 * i, 0.52, 0), axis='x', n=12, color=K.shade(PUMP, 0.8), bevel=0.0, jitter=0.0)
wp.cyl(0.13, 0.03, at=(-0.20, 0.52, 0), axis='x', n=12, color=IRON, bevel=0.0, jitter=0.0)
wp.box(0.12, 0.10, 0.08, at=(-0.02, 0.64, 0.0), color=K.shade(PUMP, 0.85), bevel=0.01, segs=1, jitter=0.0)
wp.box(0.16, 0.16, 0.06, at=(0.02, 0.38, 0), color=IRON, bevel=0.0, jitter=0.0)
# 토출관: 펌프 오른쪽에서 나와 판 밖으로 내려간다
rod(wp, (0.15, 0.52, 0.0), (0.52, 0.52, 0.0), 0.032, color=BLUE, n=10)
wp.sphere(0.04, at=(0.52, 0.52, 0.0), color=BLUE, n=10, rings=6, jitter=0.0)
rod(wp, (0.52, 0.52, 0.0), (0.64, 0.2, 0.0), 0.032, color=BLUE, n=10)
wp.cyl(0.04, 0.03, at=(0.62, 0.22, 0.0), axis='x', n=10, color=IRON, bevel=0.0, jitter=0.0, rot=(0, 0, -70))
wp.cyl(0.03, 0.05, at=(0.34, 0.56, 0.0), n=10, color=RED, bevel=0.0, jitter=0.0)
wp.box(0.08, 0.012, 0.02, at=(0.34, 0.61, 0.0), color=RED, bevel=0.0, jitter=0.0)
# 압력계·전원함
wp.cyl(0.028, 0.012, axis='z', at=(0.24, 0.62, 0.0), n=10, color=PAPER, bevel=0.0, jitter=0.0)
rod(wp, (0.24, 0.52, 0.0), (0.24, 0.60, 0.0), 0.006, color=IRON, n=4)
wp.box(0.04, 0.04, 0.62, at=(-0.30, 0.08, -0.28), color=IRON, bevel=0.0, jitter=0.0)
wp.box(0.18, 0.08, 0.22, at=(-0.30, 0.46, -0.24), color=K.mix('paper', 'concrete', 0.3), bevel=0.01, segs=1, jitter=0.0)
rod(wp, (-0.30, 0.48, -0.20), (-0.12, 0.44, -0.02), 0.008, color=HOSE, n=4)


# ---------------------------------------------------------------------------
# prop.drip-reel  점적 호스 감개. .coil = 감긴 호스·옆판·손잡이(축 = x)
# ---------------------------------------------------------------------------
RY = 0.32
REEL = K.mix('leaf-dark', 'leaf', 0.3)
dr = kit.part('prop.drip-reel', extras={'unwind': 0.4, 'axis': 'x'})
for s in (-1, 1):
    rod(dr, (s * 0.21, 0.0, -0.18), (s * 0.21, RY, 0.0), 0.014, color=REEL, n=6)
    rod(dr, (s * 0.21, 0.0, 0.18), (s * 0.21, RY, 0.0), 0.014, color=REEL, n=6)
    dr.box(0.03, 0.40, 0.02, at=(s * 0.21, 0.0, 0.0), color=REEL, bevel=0.0, jitter=0.0)
dr.cyl(0.014, 0.48, at=(0, RY, 0), axis='x', n=6, color='metal', bevel=0.0, jitter=0.0)
rod(dr, (0.0, 0.10, 0.17), (0.02, 0.012, 0.36), 0.009, color=HOSE, n=6)
rod(dr, (0.02, 0.012, 0.36), (0.06, 0.008, 0.46), 0.009, color=HOSE, n=6)
coil = dr.part('coil', at=(0, RY, 0), extras={'axis': 'x'})
coil.ground_ao = False
coil.cyl(0.16, 0.34, at=(0, 0, 0), axis='x', n=14, color=HOSE, bevel=0.0, jitter=0.0)
for i in range(5):
    torus(coil, 0.158, 0.014, at=(-0.13 + 0.065 * i, 0, 0), n=14, m=4, color=K.shade(HOSE, 1.25), rot=(0, 0, 90))
for s in (-1, 1):
    coil.cyl(0.21, 0.014, at=(s * 0.178, 0, 0), axis='x', n=14, color=REEL, bevel=0.0, jitter=0.0)
rod(coil, (0.19, 0.0, 0.0), (0.19 + 0.012, 0.12, 0.05), 0.01, color='metal', n=5)
coil.cyl(0.014, 0.06, at=(0.23, 0.12, 0.05), axis='x', n=6, color=RED, bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.water-roster  물 순서표(원점 = 걸이 점). .sheet 캔버스(원점 = 위 가장자리)
# ---------------------------------------------------------------------------
wrs = kit.part('prop.water-roster', extras={'size': [0.21, 0.30]})
wrs.ground_ao = False
rod(wrs, (0, 0, 0), (-0.06, -0.035, 0.002), 0.002, color=DARK, n=4)
rod(wrs, (0, 0, 0), (0.06, -0.035, 0.002), 0.002, color=DARK, n=4)
wrs.box(0.15, 0.012, 0.022, at=(0, -0.048, 0.003), color=K.mix('metal', 'tin', 0.5), bevel=0.003, segs=1, jitter=0.0)
ws = wrs.part('sheet', at=(0, -0.03, 0.001), extras={'canvas': [0.21, 0.30], 'flutter': True})
ws.ground_ao = False
ws.plate(0.21, 0.30, at=(0, -0.30, 0), color=K.mix('paper', 'vinyl', 0.4), thick=0.002)


# ---------------------------------------------------------------------------
# prop.shears  전정가위(누운 자세, 날 = +x)
# ---------------------------------------------------------------------------
sh = kit.part('prop.shears', extras={'length': 0.21})
sh.ground_ao = False
sh.prism([(0.0, 0.006), (0.05, 0.014), (0.085, 0.004), (0.09, -0.004), (0.05, 0.0), (0.0, -0.008)], 0.004,
         at=(0.0, 0.010, 0.0), rot=(-90, 0, 0), color=K.mix('metal', 'tin', 0.6), bevel=0.0, jitter=0.0, sharp=40)
sh.prism([(0.0, 0.008), (0.07, 0.002), (0.074, -0.006), (0.05, -0.012), (0.0, -0.01)], 0.004,
         at=(0.0, 0.006, 0.0), rot=(-90, 8, 0), color=K.mix('metal', 'tin', 0.3), bevel=0.0, jitter=0.0, sharp=40)
sh.cyl(0.009, 0.014, at=(0.0, 0.0, 0.0), n=8, color=DARK, bevel=0.0, jitter=0.0)
for s in (-1, 1):
    rod(sh, (-0.005, 0.008, 0.0), (-0.05, 0.008, s * 0.016), 0.006, color='metal', n=6)
    rod(sh, (-0.05, 0.008, s * 0.016), (-0.125, 0.008, s * 0.034), 0.0095, 0.0085, color=RED, n=8)
sh.box(0.004, 0.004, 0.03, at=(-0.03, 0.006, 0.0), rot=(0, 90, 0), color='metal', bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.leaf-pile  잘라 낸 양파 잎 더미(납작한 띠 잎을 겹쳐 쌓는다)
# ---------------------------------------------------------------------------
lp = kit.part('prop.leaf-pile', extras={'size': [0.7, 0.5, 0.16]})
lp.blob(0.26, at=(0, 0.0, 0), color=K.mix('leaf-dark', 'leaf', 0.4), subdiv=2, noise_amp=0.14, scale=(1.3, 0.42, 0.95),
        flat_bottom=True)


def leaf(node, rng, cx, cz, base_y):
    L = rng.uniform(0.22, 0.34)
    yaw = rng.uniform(0, math.tau)
    w = rng.uniform(0.012, 0.017)
    lift = rng.uniform(0.02, 0.06)
    dx, dz = math.cos(yaw), math.sin(yaw)
    px, pz = -dz, dx
    col = K.mix('leaf', 'leaf-dry', rng.uniform(0.0, 0.7))
    pts = []
    for k in range(4):
        t = k / 3
        x = cx + dx * (t - 0.5) * L
        z = cz + dz * (t - 0.5) * L
        y = base_y + lift * math.sin(math.pi * t) + 0.004
        ww = w * (1.0 - 0.6 * t)
        pts.append(((x + px * ww, y, z + pz * ww), (x - px * ww, y, z - pz * ww)))
    verts, faces = [], []
    for (a, b) in pts:
        verts.extend([a, b])
    for k in range(3):
        i = 2 * k
        faces.append([i, i + 2, i + 3, i + 1])
    n = len(verts)
    verts += [(x, y - 0.002, z) for (x, y, z) in verts]
    faces += [[n + f[3], n + f[2], n + f[1], n + f[0]] for f in faces]
    node.mesh(verts, faces, color=col, jitter=0.0, sharp=70)


rng = random.Random(K.seed_of('prop.leaf-pile'))
for i in range(48):
    a = rng.uniform(0, math.tau)
    rr = math.sqrt(rng.random())
    cx, cz = 0.30 * rr * math.cos(a), 0.20 * rr * math.sin(a)
    base = 0.1 * max(0.0, 1.0 - rr * rr) * (0.6 + 0.4 * rng.random())
    leaf(lp, rng, cx, cz, base)


# ---------------------------------------------------------------------------
# prop.claim-form  서류판(누운 자세). .sheet(캔버스) · .corner(오른쪽 아래 모서리, 대각선 접힘)
# ---------------------------------------------------------------------------
CF_W, CF_H = 0.23, 0.32
SH_W, SH_H = 0.21, 0.27
cf = kit.part('prop.claim-form', extras={'size': [CF_W, CF_H]})
cf.ground_ao = False
cf.box(CF_W, CF_H, 0.008, color=K.mix('wood', 'wood-light', 0.4), bevel=0.003, segs=1, jitter=0.0)
cf.box(SH_W, SH_H, 0.004, at=(0.002, 0.008, 0.016), color=K.shade(PAPER, 0.95), bevel=0.0, jitter=0.0)
cf.box(0.11, 0.035, 0.012, at=(0, 0.008, -CF_H / 2 + 0.03), color=K.mix('metal', 'tin', 0.5), bevel=0.004, segs=1, jitter=0.0)
cf.box(0.07, 0.012, 0.01, at=(0, 0.02, -CF_H / 2 + 0.03), color=DARK, bevel=0.0, jitter=0.0)
cfs = cf.part('sheet', at=(0, 0.012, 0.016))
cfs.ground_ao = False
lie_plate(cfs, SH_W, SH_H, thick=0.0015)
C = 0.06
cfx, cfz = SH_W / 2 - C / 2, 0.016 + SH_H / 2 - C / 2
corner = cf.part('corner', at=(cfx, 0.0138, cfz), yaw=45, extras={'hinge': 'x', 'liftDeg': -40})
corner.ground_ao = False
h = C / math.sqrt(2)
corner.mesh([(-h, 0.0, 0.0), (h, 0.0, 0.0), (0.0, 0.0, h), (-h, 0.0008, 0.0), (h, 0.0008, 0.0), (0.0, 0.0008, h)],
            [[0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], color=PAPER, _fix_normals=True, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.neighbor-map  마을 지도 0.6 × 0.45(원점 = 판 뒷면 가운데)
# ---------------------------------------------------------------------------
NM_W, NM_H = 0.60, 0.45
nm = kit.part('prop.neighbor-map', extras={'size': [NM_W, NM_H]})
nm.ground_ao = False
nm.box(NM_W, 0.02, NM_H, at=(0, -NM_H / 2, 0.01), color='wood', bevel=0.004, segs=1, jitter=0.0)
MZ = 0.0215
nm.box(NM_W - 0.04, 0.002, NM_H - 0.04, at=(0, -NM_H / 2 + 0.02, MZ), color=K.mix('paper', 'straw', 0.15), bevel=0.0, jitter=0.0)


def patch(x, y, w, h, color, z=0.0):
    nm.box(w, 0.0015, h, at=(x, y - h / 2, MZ + 0.002 + z), color=color, bevel=0.0, jitter=0.0)


# 냇물(위 왼쪽에서 오른쪽 아래로)과 길(가로·세로)
for i in range(5):
    patch(-0.24 + 0.11 * i, 0.15 - 0.03 * i, 0.12, 0.022, K.mix(BLUE, 'paper', 0.35))
patch(0.0, -0.06, NM_W - 0.06, 0.018, K.mix('concrete', 'paper', 0.3), 0.0003)
patch(0.06, 0.0, 0.018, NM_H - 0.06, K.mix('concrete', 'paper', 0.3), 0.0003)
# 열두 집 밭(색이 다른 사각형)과 집
FIELD = ['leaf', 'leaf-dark', K.mix('leaf', 'leaf-dry', 0.5), 'leaf-dry', K.mix('leaf-dark', 'leaf', 0.5), 'leaf']
k_ = 0
for row, y in enumerate((0.07, -0.12)):
    for col, x in enumerate((-0.22, -0.12, -0.02, 0.15, 0.24)):
        if k_ >= 10:
            break
        patch(x, y, 0.08, 0.07 if row == 0 else 0.09, FIELD[k_ % len(FIELD)], 0.0001)
        k_ += 1
patch(-0.22, -0.02, 0.07, 0.05, FIELD[1], 0.0001)
patch(0.24, 0.13, 0.07, 0.05, FIELD[3], 0.0001)
for (x, y) in ((-0.17, 0.12), (0.0, 0.13), (0.11, 0.1), (-0.08, -0.02), (0.15, -0.02), (0.21, -0.18)):
    patch(x, y, 0.022, 0.022, K.mix('rust', 'paper', 0.15), 0.0006)
# 박경작 밭: 양파색 테두리
PX, PY = -0.12, -0.12
for (x, y, w, hh) in ((PX, PY + 0.047, 0.088, 0.006), (PX, PY - 0.041, 0.088, 0.006), (PX - 0.041, PY + 0.003, 0.006, 0.088),
                      (PX + 0.041, PY + 0.003, 0.006, 0.088)):
    patch(x, y, w, hh, 'onion', 0.0007)
pin_ = nm.part('pin', at=(PX + 0.01, PY + 0.01, MZ + 0.003), extras={'pulse': 1.6})
pin_.ground_ao = False
pin_.cyl(0.0025, 0.02, axis='z', at=(0, 0, 0.01), n=5, color='metal', bevel=0.0, jitter=0.0)
pin_.sphere(0.011, at=(0, 0, 0.026), color=RED, n=10, rings=6, jitter=0.0)
photos = hidden(nm.part('photos', at=(0, 0, MZ + 0.004)))
for i, (x, y, rz, tone) in enumerate(((-0.25, 0.18, -6, 'leaf'), (0.25, 0.17, 5, 'leaf-dry'), (0.27, -0.06, -4, 'leaf'),
                                      (-0.05, -0.20, 3, K.mix('leaf', 'soil', 0.4)))):
    p = photos.part(str(i + 1), at=(x, y, 0.0), extras={'park': i == 3})
    p.ground_ao = False
    p.box(0.085, 0.003, 0.065, at=(0, -0.0325, 0), rot=(0, 0, rz), color='#f7f4ee', bevel=0.0, jitter=0.0)
    p.box(0.071, 0.003, 0.045, at=(0, -0.0265, 0.0015), rot=(0, 0, rz), color=tone, bevel=0.0, jitter=0.0)
    p.box(0.05, 0.003, 0.012, at=(0, -0.022, 0.0028), rot=(0, 0, rz), color=K.mix('leaf-dry', 'soil', 0.3), bevel=0.0, jitter=0.0)
    p.sphere(0.006, at=(0, 0.0, 0.006), color=BLUE if i < 3 else RED, n=8, rings=5, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.sprayer  등짐 분무기(원점 = 바닥 가운데, 멜빵 쪽 = +z)
# ---------------------------------------------------------------------------
TANK = K.mix('vinyl', 'paper', 0.3)
sp = kit.part('prop.sprayer', extras={'backAnchor': [0.0, 0.34, 0.02], 'nozzle': [0.22, 0.83, 0.03], 'socket': 'socket.back'})
sp.box(0.38, 0.20, 0.05, at=(0, 0.0, -0.10), color=DARK, bevel=0.01, segs=1, jitter=0.0)
sp.box(0.36, 0.18, 0.48, at=(0, 0.04, -0.10), color=TANK, bevel=0.05, jitter=0.002)
sp.box(0.362, 0.182, 0.05, at=(0, 0.30, -0.10), color=K.mix(BLUE, 'vinyl', 0.2), bevel=0.0, jitter=0.0)
sp.cyl(0.06, 0.045, at=(0.06, 0.515, -0.10), n=10, color=RED, bevel=0.008, jitter=0.0)
# 펌프 손잡이(왼쪽)
rod(sp, (-0.19, 0.10, -0.06), (-0.21, 0.44, 0.02), 0.012, color=IRON, n=6)
rod(sp, (-0.21, 0.44, 0.02), (-0.21, 0.44, 0.14), 0.016, color=DARK, n=6)
# 분사대(오른쪽에 꽂아 둠)와 호스
rod(sp, (0.215, 0.06, -0.04), (0.215, 0.80, -0.02), 0.008, color='metal', n=6)
rod(sp, (0.215, 0.80, -0.02), (0.22, 0.83, 0.03), 0.01, 0.006, color=DARK, n=6)
rod(sp, (0.16, 0.08, -0.02), (0.215, 0.10, -0.03), 0.009, color=HOSE, n=6)
sp.box(0.04, 0.03, 0.04, at=(0.215, 0.30, -0.035), color=DARK, bevel=0.0, jitter=0.0)
# 멜빵(앞면)과 등판
for s in (-1, 1):
    sp.box(0.05, 0.012, 0.36, at=(s * 0.1, 0.10, 0.006), color=K.mix(DARK, 'navy', 0.4), bevel=0.0, jitter=0.0)
    rod(sp, (s * 0.1, 0.46, 0.006), (s * 0.1, 0.52, -0.03), 0.01, color=K.mix(DARK, 'navy', 0.4), n=5)
sp.box(0.26, 0.008, 0.30, at=(0, 0.12, 0.0), color=K.mix(DARK, 'navy', 0.25), bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.pesticide-bottle  빈 약병(글자 없는 빈 이름표 띠)
# ---------------------------------------------------------------------------
pbt = kit.part('prop.pesticide-bottle', extras={'height': 0.2})
BOT = K.mix('leaf-dark', 'neighbor-2', 0.25)
pbt.lathe([(0.0, 0.0), (0.04, 0.0), (0.045, 0.01), (0.045, 0.04), (0.045, 0.11), (0.045, 0.13), (0.035, 0.155), (0.017, 0.165)],
          n=10, ring_colors=[BOT, BOT, BOT, PAPER, PAPER, BOT, BOT, BOT])
pbt.lathe([(0.0, 0.163), (0.02, 0.163), (0.02, 0.19), (0.0, 0.19)], n=10, color=PAPER)


# ---------------------------------------------------------------------------
# prop.collect-sack  수거 자루 .folded(기본) · .full
# ---------------------------------------------------------------------------
cs = kit.group('prop.collect-sack')
fo = cs.state('folded', default=True)
for i in range(3):
    fo.box(0.48, 0.34, 0.022, at=(0.01 * (i - 1), 0.022 * i, 0.008 * ((i * 2) % 3 - 1)), rot=(0, (i - 1) * 4, 0), color=WOVEN,
           shade=1.0 - 0.03 * i, bevel=0.006, segs=1, jitter=0.004)
    fo.box(0.482, 0.05, 0.023, at=(0.01 * (i - 1), 0.022 * i, 0.008 * ((i * 2) % 3 - 1) - 0.1), rot=(0, (i - 1) * 4, 0),
           color=K.mix('leaf-dark', WOVEN, 0.3), bevel=0.0, jitter=0.0)
fu = cs.state('full')
fu.lathe([(0.0, 0.0), (0.16, 0.0), (0.2, 0.05), (0.21, 0.18), (0.2, 0.36), (0.17, 0.46), (0.1, 0.53), (0.05, 0.56),
          (0.045, 0.6), (0.06, 0.64), (0.0, 0.66)], n=12,
         ring_colors=[WOVEN, WOVEN, WOVEN, WOVEN, K.mix('leaf-dark', WOVEN, 0.3), WOVEN, WOVEN, WOVEN, WOVEN, WOVEN, WOVEN],
         jitter=0.03)
fu.cyl(0.05, 0.03, at=(0, 0.555, 0), n=8, color=K.mix('straw', 'wood', 0.25), bevel=0.0, jitter=0.0)
for i, (yaw, tilt) in enumerate(((20, 18), (140, 25), (260, 14))):
    a = math.radians(yaw)
    fu.box(0.012, 0.004, 0.1, at=(0.03 * math.sin(a), 0.62, 0.03 * math.cos(a)), rot=(tilt, yaw, 0),
           color=K.mix('leaf-dry', 'soil', 0.25), bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.harvest-calendar  벽 달력 0.3 × 0.44(원점 = 판 뒷면 가운데). .page 넘김
# ---------------------------------------------------------------------------
HC_W, HC_H = 0.30, 0.44
hc = kit.part('prop.harvest-calendar', extras={'size': [HC_W, HC_H]})
hc.ground_ao = False
hc.box(HC_W, 0.004, HC_H, at=(0, -HC_H / 2, 0.002), color=K.mix('wood-light', 'straw', 0.3), bevel=0.0, jitter=0.0)
hc.box(HC_W - 0.01, 0.006, HC_H - 0.04, at=(0, -HC_H / 2 + 0.005, 0.007), color=K.shade(PAPER, 0.95), bevel=0.0, jitter=0.0)
hc.box(HC_W - 0.02, 0.008, 0.012, at=(0, HC_H / 2 - 0.035, 0.012), color='metal', bevel=0.0, jitter=0.0)
rod(hc, (-0.06, HC_H / 2 - 0.03, 0.006), (0, HC_H / 2 + 0.03, 0.003), 0.0025, color=DARK, n=4)
rod(hc, (0.06, HC_H / 2 - 0.03, 0.006), (0, HC_H / 2 + 0.03, 0.003), 0.0025, color=DARK, n=4)
hcp = hc.part('page', at=(0, HC_H / 2 - 0.03, 0.0105), extras={'canvas': [HC_W - 0.01, HC_H - 0.05], 'hinge': 'x',
                                                              'flipDeg': -165})
hcp.ground_ao = False
hcp.plate(HC_W - 0.01, HC_H - 0.05, at=(0, -(HC_H - 0.05), 0), color=PAPER, thick=0.0015)


# ---------------------------------------------------------------------------
# 리뷰(GLB에는 영향 없음)
# ---------------------------------------------------------------------------
ROWS = [
    ['prop.well-rig', 'prop.well-pump', 'prop.drip-reel', 'prop.sprayer', 'prop.collect-sack'],
    ['prop.fleece-roll', 'prop.fleece-folded', 'prop.thermometer', 'prop.leaf-pile', 'prop.pesticide-bottle'],
    ['prop.flashlight', 'prop.shears', 'prop.claim-form', 'prop.water-roster', 'prop.neighbor-map', 'prop.harvest-calendar'],
]


def subtree(k, nid):
    o = k.nodes[nid].obj
    return [x for x in [o] + list(o.children_recursive) if x.type == 'MESH' and not x.hide_render]


def set_hidden(k, show_hidden_parts, show_states):
    for nid in k.order:
        k.nodes[nid].obj.hide_render = False
    for nid in k.order:
        n = k.nodes[nid]
        hide = (n.extras.get('hidden') and not show_hidden_parts) or (
            'state' in n.extras and not n.extras.get('default') and not show_states)
        if hide:
            for c in [n.obj] + list(n.obj.children_recursive):
                c.hide_render = True


def arrange(k):
    """원점에 겹친 소품을 줄마다 늘어세운다(Blender 좌표: 게임 x = x, 게임 -z = y, 게임 y = z)."""
    import bpy
    set_hidden(k, False, False)
    yb = 0.0
    for ri, row in enumerate(ROWS):
        for nid in row:
            k.nodes[nid].obj.location = (0, 0, 0)
        bpy.context.view_layer.update()
        boxes = [k._visible_bounds(subtree(k, nid)) for nid in row]
        depth = max(mx.y - mn.y for (mn, mx) in boxes)
        x = 0.0
        for nid, (mn, mx) in zip(row, boxes):
            k.nodes[nid].obj.location = (x - mn.x, yb - depth / 2 - (mn.y + mx.y) / 2, -mn.z)
            x += (mx.x - mn.x) + (0.3 if ri == 0 else 0.12)
        yb -= depth + 0.25
    bpy.context.view_layer.update()


def dup(k, nid, at, yaw, out, show_state=None):
    """리뷰 전용 사본(메시 공유). 상태 변형은 show_state만 보인다."""
    import bpy
    src = k.nodes[nid].obj
    root = src.copy()
    k.collection.objects.link(root)
    out.append(root)
    mapping = {src: root}
    for c in src.children_recursive:
        cc = c.copy()
        k.collection.objects.link(cc)
        mapping[c] = cc
        out.append(cc)
    for c, cc in mapping.items():
        if c is src:
            continue
        cc.parent = mapping[c.parent]
        cc.matrix_parent_inverse = c.matrix_parent_inverse.copy()
    def off(c):
        st = c.get('state')
        if c.get('hidden'):
            return True
        if st is not None:
            return st != show_state if show_state else not c.get('default')
        return False

    for c, cc in mapping.items():
        p, hide = c, False
        while p is not None and p in mapping:
            hide = hide or off(p)
            p = p.parent
        cc.hide_render = hide
    root.location = K.gv(*at)
    root.rotation_euler = (0, 0, math.radians(yaw))
    bpy.context.view_layer.update()
    return root


def after(k):
    import bpy
    set_hidden(k, False, False)
    bpy.context.view_layer.update()
    for i, nm in enumerate(('big', 'ground', 'small')):
        objs = [o for nid in ROWS[i] for o in subtree(k, nid)]
        k.render(K.View(nm, 20, 26), objs=objs, filename=f'kit-weather-{nm}.png')
    # 부품 동작: 꼬리 풀림·바늘·렌즈·기둥 들림·모서리 들림·사진·달력 넘김
    moves = []

    def mv(nid):
        o = k.nodes[nid].obj
        moves.append((o, o.location.copy(), o.rotation_euler.copy()))
        return o

    mv('prop.thermometer.needle').rotation_euler.y = math.radians(-48)  # 게임 rotation.z +48°(두 칸 내림) = Blender y축 -48°
    mv('prop.well-rig.mast').rotation_euler.x = math.radians(k.nodes['prop.well-rig.mast'].extras['liftDeg'])
    mv('prop.well-rig.mast.drill').rotation_euler.z = math.radians(30)
    mv('prop.claim-form.corner').rotation_euler.x = math.radians(k.nodes['prop.claim-form.corner'].extras['liftDeg'])
    mv('prop.harvest-calendar.page').rotation_euler.x = math.radians(-100)
    mv('prop.water-roster.sheet').rotation_euler.x = math.radians(-25)
    set_hidden(k, True, False)
    bpy.context.view_layer.update()
    ids = ['prop.fleece-roll', 'prop.thermometer', 'prop.flashlight', 'prop.well-rig', 'prop.claim-form', 'prop.neighbor-map',
           'prop.harvest-calendar', 'prop.water-roster']
    objs = [x for nid in ids for x in subtree(k, nid)]
    k.render(K.View('parts', 20, 26), objs=objs, filename='kit-weather-parts.png')
    for (o, loc, rot) in moves:
        o.location, o.rotation_euler = loc, rot
    set_hidden(k, False, False)
    bpy.context.view_layer.update()
    context(k)


def context(k):
    """kit-farm 원시 GLB 위에 연출 명세 좌표로 소품을 놓고 박경작·이웃 인형과 축척을 본다."""
    import bpy
    kits = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(k.args.out))))
    farm = os.path.join(kits, 'kit-farm', 'work', 'kit-farm.raw.glb')
    vill = os.path.join(kits, 'kit-villagers', 'work', 'kit-villagers.raw.glb')
    cmp_dir = k.args.compare_dir or os.path.join(kits, '_compare')
    park = os.path.join(cmp_dir, 'ch.park.plain.glb')
    if not os.path.exists(farm):
        print('CONTEXT skip: no kit-farm.raw.glb')
        return
    saved = {}
    for nid in k.order:
        if k.nodes[nid].parent is None:
            o = k.nodes[nid].obj
            saved[o] = (o.location.copy(), o.rotation_euler.copy())
            for c in [o] + list(o.children_recursive):
                c.hide_render = True
    extra = []
    BANK = 0.18
    dup(k, 'prop.well-rig', (-4.9, 0, 1.9), 90, extra)
    dup(k, 'prop.well-pump', (-4.2, 0, 2.3), 0, extra)
    for (x, y) in ((-2.75, 0.0), (-2.45, 0.0), (-2.15, 0.0), (-2.6, 0.2)):
        dup(k, 'prop.fleece-roll', (x, y, -1.6), 90, extra)
    dup(k, 'prop.fleece-folded', (-1.6, 0, -1.55), 10, extra)
    dup(k, 'prop.thermometer', (0.3, BANK, 2.85), 0, extra)
    dup(k, 'prop.drip-reel', (0.9, BANK, 2.85), -20, extra)
    dup(k, 'prop.flashlight', (3.8, 1.0, 2.90), 0, extra)
    dup(k, 'prop.water-roster', (3.9, 1.05, 2.90), 0, extra)
    dup(k, 'prop.leaf-pile', (-3.4, 0, 1.0), 0, extra)
    dup(k, 'prop.shears', (-3.0, 0.02, 1.1), 30, extra)
    dup(k, 'prop.neighbor-map', (4.05, 1.2, 0.98), 0, extra)
    dup(k, 'prop.sprayer', (-3.0, 0, -1.5), 0, extra)
    for i in range(3):
        dup(k, 'prop.pesticide-bottle', (-2.75 + 0.1 * i, 0, -1.3 + 0.05 * (i % 2)), 0, extra)
    for i in range(7):
        dup(k, 'prop.collect-sack', (3.6 + 0.3 * i, 0, 3.55), (i * 41) % 60 - 30, extra, show_state='full')
    dup(k, 'prop.claim-form', (1.4, BANK + 0.08, 2.85), -10, extra)
    imported = []

    def load(path, at=None, yaw=0.0, keep=None):
        if not os.path.exists(path):
            print('CONTEXT missing', path)
            return []
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.get('state') and not o.get('default'):
                for c in [o] + list(o.children_recursive):
                    c.hide_render = True
        roots = [o for o in new if o.parent is None]
        if keep is not None:
            for r in roots:
                if r.get('id') not in keep:
                    for c in [r] + list(r.children_recursive):
                        c.hide_render = True
        if at is not None:
            for r in roots:
                r.location = K.gv(*at) + r.location
                r.rotation_euler.z += math.radians(yaw)
        imported.extend(new)
        return roots

    load(farm)
    load(park, (0.0, 0, 2.2), 160)
    if os.path.exists(vill):
        for nid, at, yaw in (('npc.neighbor-1', (2.2, 0, 2.6), 200), ('npc.neighbor-3', (-1.6, 0, -1.4), 40)):
            for r in load(vill, None, 0.0, keep={nid}):
                if r.get('id') == nid:
                    r.location = K.gv(*at)
                    r.rotation_euler.z = math.radians(yaw)
    bpy.context.view_layer.update()
    k.render(K.View('context', 25, 30, target=(0.0, 0.4, 1.0), span=(12.5, 7.8)), filename='kit-weather-context.png')
    k.render(K.View('context-bank', 25, 22, target=(1.2, 0.6, 2.5), span=(4.0, 2.5)), filename='kit-weather-context-bank.png')
    for o in imported + extra:
        bpy.data.objects.remove(o, do_unlink=True)
    for o, (loc, rot) in saved.items():
        o.location, o.rotation_euler = loc, rot
    set_hidden(k, False, False)
    bpy.context.view_layer.update()


kit.finish(review=[K.View('overview', 25, 35)], before_review=arrange,
           lineups=[('states', ['prop.collect-sack'])], after_review=after)
