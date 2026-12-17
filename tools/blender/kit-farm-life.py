"""kit-farm-life: 두 무대 이상에서 쓰는 상주 소품·차량·흔적·박경작 손 부속 (L2).

명세: docs/assets/02-asset-list.md 3절 키트 목록(`kit-farm-life`), docs/scenes/02-staging.md 2절(사건별 소품)·5절(흔적)·6절.
모든 최상위 노드는 원점(바닥 가운데)에 두고 코드가 배치한다(1절 "옮겨 쓰는 소품"). 정면은 +z.
차량은 길이가 z다(명세 치수 = 길이 × 폭 × 높이). 마당 길(x 방향)에서는 방위 ±90°로 돌린다.

노드(상태 변형은 하나만 보인다. extras.hidden=true인 부품은 처음에 숨겨 두었다가 연출이 켠다)
  prop.homi            호미(꽂힌 자세, 날 끝 = 원점, extras.bury = 묻는 깊이). extras.anchor = 손잡이 가운데
  prop.van             12인승 승합차 4.2 × 1.7 × 1.9. .door(오른쪽(-x) 미닫이 문, 닫힌 자리.
                       extras.openOffset·peekOffset = 열림·살짝 열림 이동량 m) · .lights(전조등 발광, hidden)
  prop.bill            고지서 봉투(누운 0.23 × 0.11)
  prop.postman-note    우체부 쪽지(반 접힌 종이)
  prop.box-kit         상자 묶음 .flat(기본: 펼친 판지와 끈 뭉치) · .folded(접은 상자 3) · .string(끈으로 묶은 상자 3)
  prop.name-stake      모종 이름표 말뚝(높이 0.39, 끝 -0.04). .label(캔버스 판) · .ribbon(파란 띠, hidden)
  prop.youth-notebook  청년 수첩 .closed(기본) · .open(펼침, .open.page = 오른쪽 쪽 누운 캔버스 판)
  prop.onion-box       개인 양파 상자(나무 살) 0.5 × 0.35 × 0.3. .lid(원점 = 뒤 위 경첩, 열림 = rotation.x extras.openDeg°)
  prop.truck           상인 1톤 트럭 4.5 × 1.8 × 2.0. extras.bed = 짐칸 바닥 [x0, y, z0, x1, z1]
  prop.tractor         트랙터 2.6 × 1.4 × 1.8, 뒤 로터리. extras.exhaust = 배기구 끝
  prop.cauldron-pair   아궁이와 가마솥 둘 1.4 × 0.7 × 0.9. .lid-l·.lid-r(원점 = 뚜껑 바닥 가운데). extras.fireL·fireR = 아궁이 입구
  prop.jar             가공 병(양파즙, 0.2). .label(이름표 캔버스 판, hidden)
  prop.boundary-stake  경계 말뚝 0.05 × 1.0(끝 = 원점, 위 붉은 칠)
  prop.notice-note     게시판 쪽지(세운 캔버스 판, 정면 +z) + .pin(빨간 압정)
  prop.seed-envelopes  씨앗 봉투 .1~.6(누운 캔버스 판, .2~.6 hidden) · .stalk(마른 양파 꽃대)
  prop.seed-company-box 씨앗 회사 상자(색 봉투 묶음, 글자·상표 없음) .lid(뒤 경첩)
  prop.clinic-card     진료 예약표(세운 캔버스 판, 정면 +z)
  prop.lend-string     이랑 표식 끈(짧은 말뚝 + 이웃 끈, 꼬리는 +x로 땅에 끈다)
  prop.timesheet       작업 시간표 집게판 + .sheet(캔버스 판)
  prop.parcel-box      소포 상자(테이프·끈)
  prop.coop-band       마을 띠(prop.onion-sack 허리 고리 + 빈 꼬리표). 원점 = 자루 바닥 가운데(자루와 같은 자리에 둔다)
  trace.meeting-board  열두 집 명단 종이(누운 캔버스 판)
  acc.park.hand-wrap   오른손 천(socket.hand.r 좌표계 그대로)
  acc.park.gloves      목장갑 .r(socket.hand.r) · .l(socket.hand.l). 각 자식 노드를 해당 연결점에 그대로 붙인다
캔버스 판은 extras.canvas = [폭, 높이] m, 앞면 UV 0..1(위 = v 0). 누운 판은 위가 앞면이고 판 위쪽이 -z다.
손 부속은 ch.park 손 정점(R_/L_ Hand·손가락·엄지 가중치)을 park-rig.ts 연결점 좌표계로 옮긴 점군의 볼록 껍질(mm 정수,
아래 상수)을 바깥으로 부풀려 만든다. 장갑·엄지 = three r187 스키닝으로 work를 뺀 클립 6개 × 9시점 합집합(손가락이 굽어도
덜 뚫고 나오게), 천 = 같은 합집합의 손바닥 띠(연결점 y −82~−18 mm). 점군 추출은 저장소 밖 browser-verify/r1/kits-B/
hand-cloud.mjs·hand-probe.mjs, 껍질은 blender/hand_hull_anim.py.
실행: node tools/blender/build-kit.mjs kit-farm-life
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
import kitlib as K  # noqa: E402
from mathutils import Vector  # noqa: E402

kit = K.Kit('kit-farm-life')

KRAFT = K.mix('wood-light', 'straw', 0.35)
PAPER = 'paper'
IRON = '#3b3a38'
TIRE = '#2e2c2b'
DARK = '#4a4844'
GLASS = K.mix('navy', 'concrete', 0.25)
LAMP = '#f0e6c8'
TAIL = '#b8483a'
BLUE = '#3f78b0'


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


def wheel(node, x, z, r, w, hub='tin', tire=TIRE, n=14):
    s = 1 if x > 0 else -1
    node.cyl(r, w, at=(x, r, z), axis='x', color=tire, n=n, bevel=0.03, jitter=0.0)
    node.cyl(r * 0.52, 0.02, at=(x + s * (w / 2 + 0.004), r, z), axis='x', color=hub, n=10, bevel=0.006, jitter=0.0)


def side_body(node, profile, width, color, **kw):
    """옆모습 다각형 [(z, y)]를 x로 ±width/2 돌출(차체)."""
    # prism은 (x, y) 다각형을 z로 돌출한다 → 방위 90°로 돌리면 prism x → -z, prism z → +x
    node.prism([(-z, y) for (z, y) in profile], width, at=(0, 0, 0), rot=(0, 90, 0), color=color, **kw)


def slope_glass(node, p0, p1, width, inset=0.05, color=GLASS, thick=0.03):
    """옆모습 선분 p0=(z, y) → p1 위의 유리(차 앞 유리). 아래 끝을 기준으로 기울인다."""
    dz, dy = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dz, dy)
    ang = math.degrees(math.atan2(dz, dy))  # 양수 = 위가 +z로
    uz, uy = dz / L, dy / L
    nz, ny = uy, -uz  # 바깥 법선(앞쪽 위)
    base = (0.0, p0[1] + uy * inset + ny * 0.004, p0[0] + uz * inset + nz * 0.004)
    node.box(width, thick, L - 2 * inset, at=base, rot=(ang, 0, 0), color=color, bevel=0.01, segs=1, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.homi  호미(꽂힌 자세). 날 끝 = 원점
# ---------------------------------------------------------------------------
homi = kit.part('prop.homi', extras={'anchor': [0.0, 0.225, -0.17], 'length': 0.34, 'bury': 0.03})
homi.ground_ao = False
homi.prism([(0.0, 0.0), (0.036, 0.06), (0.047, 0.10), (0.03, 0.112), (-0.03, 0.112), (-0.047, 0.10), (-0.036, 0.06)],
           0.006, at=(0, 0, 0), color='metal', bevel=0.0, jitter=0.0, sharp=40)
homi.prism([(0.0, 0.0), (0.03, 0.05), (-0.03, 0.05)], 0.0064, at=(0, 0, 0), color='rust', bevel=0.0, jitter=0.0, sharp=40)
rod(homi, (0, 0.105, 0.0), (0, 0.165, -0.028), 0.0075, color='metal', n=6)
rod(homi, (0, 0.165, -0.028), (0, 0.192, -0.075), 0.0075, color='metal', n=6)
rod(homi, (0, 0.188, -0.068), (0, 0.205, -0.105), 0.016, color='tin', n=8)
rod(homi, (0, 0.203, -0.10), (0, 0.255, -0.25), 0.019, 0.016, color='wood-dark', n=8, bevel=0.006)


# ---------------------------------------------------------------------------
# prop.van  12인승 승합차(길이 z 4.2, 폭 x 1.7, 높이 1.9). 미닫이 문은 오른쪽(-x, 길가 쪽)
# ---------------------------------------------------------------------------
VAN_W, VAN_L = 1.70, 4.20
VAN_BODY = '#dcd6ca'
L2 = VAN_L / 2
van = kit.part('prop.van', extras={'length': VAN_L, 'width': VAN_W, 'height': 1.9})
WS0, WS1 = (L2 - 0.62, 1.12), (L2 - 1.18, 1.84)
side_body(van, [(-L2, 0.34), (L2 - 0.02, 0.34), (L2, 0.48), (L2 + 0.02, 0.80), (L2 - 0.12, 0.98), WS0, WS1,
                (L2 - 1.32, 1.88), (-L2 + 0.08, 1.88), (-L2, 1.80)], VAN_W, VAN_BODY, bevel=0.05, jitter=0.002)
van.box(VAN_W + 0.02, VAN_L + 0.04, 0.16, at=(0, 0.28, 0), color='#6c6a66', bevel=0.03, segs=1, jitter=0.0)
for z in (L2 - 0.78, -L2 + 0.72):
    for x in (-0.74, 0.74):
        wheel(van, x, z, 0.33, 0.22)
slope_glass(van, WS0, WS1, VAN_W - 0.16)
WIN_Y, WIN_H = 1.26, 0.5
DOOR_Z0, DOOR_Z1 = -0.45, 0.62
for s in (-1, 1):
    for (z0, z1) in ((0.70, 0.98), (DOOR_Z0 + 0.05, DOOR_Z1 - 0.05), (-1.35, -0.55), (-2.0, -1.45)):
        if s < 0 and z0 == DOOR_Z0 + 0.05:
            continue  # 오른쪽 미닫이 문 창은 문 노드가 가진다
        van.box(0.02, z1 - z0, WIN_H, at=(s * (VAN_W / 2 + 0.004), WIN_Y, (z0 + z1) / 2), color=GLASS, bevel=0.0, jitter=0.0)
    van.box(0.012, 0.012, 1.0, at=(s * (VAN_W / 2 + 0.003), 0.42, 0.66), color=K.shade(VAN_BODY, 0.8), bevel=0.0, jitter=0.0)
    van.box(0.24, 0.03, 0.11, at=(s * 0.62, 0.64, L2 + 0.02), color=LAMP, bevel=0.01, segs=1, jitter=0.0)
    van.box(0.16, 0.03, 0.16, at=(s * 0.68, 0.98, -L2 - 0.012), color=TAIL, bevel=0.01, segs=1, jitter=0.0)
    van.box(0.05, 0.06, 0.13, at=(s * (VAN_W / 2 + 0.09), 1.06, L2 - 0.66), color=DARK, bevel=0.01, segs=1, jitter=0.0)
    van.box(0.08, 0.02, 0.02, at=(s * (VAN_W / 2 + 0.04), 1.10, L2 - 0.66), color=DARK, bevel=0.0, jitter=0.0)
van.box(VAN_W - 0.3, 0.02, 0.46, at=(0, 1.26, -L2 - 0.006), color=GLASS, bevel=0.0, jitter=0.0)
van.box(0.86, 0.03, 0.13, at=(0, 0.58, L2 + 0.018), color=DARK, bevel=0.01, segs=1, jitter=0.0)
van.box(0.34, 0.02, 0.1, at=(0, 0.30, L2 + 0.03), color='#f3efe6', bevel=0.0, jitter=0.0)
# 미닫이 문 자리의 어두운 안쪽(문이 열리면 보인다)
van.box(0.01, DOOR_Z1 - DOOR_Z0 - 0.02, 1.30, at=(-VAN_W / 2 - 0.001, 0.44, (DOOR_Z0 + DOOR_Z1) / 2), color='#2a2a2c',
        bevel=0.0, jitter=0.0, ao=False)
DZC = (DOOR_Z0 + DOOR_Z1) / 2
door = van.part('door', at=(-VAN_W / 2 - 0.016, 0.0, DZC),
                extras={'openOffset': [-0.07, 0.0, -0.98], 'peekOffset': [-0.07, 0.0, -0.10], 'slide': 'z'})
door.box(0.028, DOOR_Z1 - DOOR_Z0, 1.34, at=(0, 0.42, 0), color=VAN_BODY, bevel=0.012, segs=1, jitter=0.0)
door.box(0.02, DOOR_Z1 - DOOR_Z0 - 0.1, WIN_H, at=(-0.006, WIN_Y, 0.0), color=GLASS, bevel=0.0, jitter=0.0)
door.box(0.02, 0.14, 0.035, at=(-0.016, 0.98, (DOOR_Z1 - DOOR_Z0) / 2 - 0.12), color=DARK, bevel=0.0, jitter=0.0)
lights = hidden(van.part('lights'))
for s in (-1, 1):
    lights.box(0.22, 0.02, 0.09, at=(s * 0.62, 0.65, L2 + 0.036), mat='glow', color='glow', bevel=0.0, jitter=0.0, ao=False)


# ---------------------------------------------------------------------------
# 종이류
# ---------------------------------------------------------------------------
bill = kit.part('prop.bill', extras={'size': [0.23, 0.11]})
bill.ground_ao = False
bill.box(0.23, 0.11, 0.004, color=K.mix('paper', 'vinyl', 0.35), bevel=0.0, jitter=0.0)
bill.box(0.23, 0.032, 0.0012, at=(0, 0.004, -0.039), color=K.mix('neighbor-2', 'paper', 0.4), bevel=0.0, jitter=0.0)
bill.box(0.08, 0.035, 0.0012, at=(-0.05, 0.004, 0.02), color=K.mix('paper', 'concrete', 0.35), bevel=0.0, jitter=0.0)

note = kit.part('prop.postman-note', extras={'size': [0.15, 0.11]})
note.ground_ao = False
for s in (-1, 1):
    note.box(0.15, 0.056, 0.003, at=(0, 0.0, s * 0.027), rot=(s * -7, 0, 0), color=K.mix('paper', 'crate', 0.12), bevel=0.0,
             jitter=0.0)

meet = kit.part('trace.meeting-board')
meet.ground_ao = False
lie_plate(meet, 0.30, 0.42)

clinic = kit.part('prop.clinic-card')
clinic.ground_ao = False
clinic.extras['canvas'] = [0.10, 0.14]
clinic.plate(0.10, 0.14, color=K.mix('paper', 'vinyl', 0.5), thick=0.003)

nn = kit.part('prop.notice-note')
nn.ground_ao = False
nn.extras['canvas'] = [0.16, 0.20]
nn.plate(0.16, 0.20, color=K.mix('paper', 'crate', 0.18), thick=0.003)
pin = nn.part('pin', at=(0.0, 0.182, 0.003))
pin.ground_ao = False
pin.cyl(0.011, 0.007, axis='z', at=(0, 0, 0.0035), color='#c0392b', n=8, bevel=0.002, jitter=0.0)
pin.sphere(0.008, at=(0, 0, 0.012), color='#c0392b', n=8, rings=5, jitter=0.0)

ts = kit.part('prop.timesheet', extras={'size': [0.25, 0.34]})
ts.ground_ao = False
ts.box(0.25, 0.012, 0.34, color='wood-light', bevel=0.004, segs=1, jitter=0.003)
ts.box(0.11, 0.02, 0.035, at=(0, 0.305, 0.012), color='metal', bevel=0.004, segs=1, jitter=0.0)
sheet = ts.part('sheet', at=(0, 0.02, 0.0062), extras={'canvas': [0.21, 0.28]})
sheet.ground_ao = False
sheet.plate(0.21, 0.28, color=PAPER, thick=0.002)


# ---------------------------------------------------------------------------
# prop.box-kit  상자 묶음(10 kg 상자 0.42 × 0.30 × 0.22)
# ---------------------------------------------------------------------------
BX, BZ, BH = 0.42, 0.30, 0.22
TWINE = K.mix('straw', 'wood', 0.25)


def carton(node, at, yaw=0.0):
    x, y, z = at
    node.box(BX, BZ, BH, at=at, rot=(0, yaw, 0), color=KRAFT, bevel=0.008, segs=1, jitter=0.004, vary=0.02)
    node.box(BX - 0.03, 0.01, 0.002, at=(x, y + BH, z), rot=(0, yaw, 0), color=K.shade(KRAFT, 0.72), bevel=0.0, jitter=0.0)
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    for side in (-1, 1):
        ox = side * (BX / 2 + 0.001)
        node.box(0.004, 0.09, 0.03, at=(x + ox * c, y + BH * 0.62, z - ox * s), rot=(0, yaw, 0), color='#4a3a2c', bevel=0.0,
                 jitter=0.0)


def twine(node, y0, y1):
    """상자 더미를 열십자로 감은 끈과 매듭."""
    h = y1 - y0
    node.box(0.012, BZ + 0.012, 0.005, at=(0, y1, 0), color=TWINE, bevel=0.0, jitter=0.0)
    node.box(BX + 0.012, 0.012, 0.005, at=(0, y1, 0), color=TWINE, bevel=0.0, jitter=0.0)
    for s in (-1, 1):
        node.box(0.012, 0.006, h, at=(0, y0, s * (BZ / 2 + 0.003)), color=TWINE, bevel=0.0, jitter=0.0)
        node.box(0.006, 0.012, h, at=(s * (BX / 2 + 0.003), y0, 0), color=TWINE, bevel=0.0, jitter=0.0)
    node.sphere(0.022, at=(0, y1 + 0.012, 0), color=TWINE, n=8, rings=5, scale=(1.3, 0.6, 1.0), jitter=0.0)
    for s in (-1, 1):
        node.box(0.01, 0.004, 0.07, at=(s * 0.03, y1 + 0.004, 0.02), rot=(-80, s * 25, 0), color=TWINE, bevel=0.0, jitter=0.0)


bk = kit.group('prop.box-kit', extras={'box': [BX, BZ, BH]})
flat = bk.state('flat', default=True)
for i in range(3):
    yaw = (i - 1) * 3
    flat.box(0.86, 0.58, 0.012, at=(0.01 * i - 0.01, 0.012 * i, 0.008 * i), rot=(0, yaw, 0), color=KRAFT, shade=1.0 - 0.04 * i,
             bevel=0.003, segs=1, jitter=0.0)
    for fx in (-0.22, 0.0, 0.22):
        flat.box(0.004, 0.58, 0.0124, at=(0.01 * i - 0.01 + fx, 0.012 * i, 0.008 * i), rot=(0, yaw, 0),
                 color=K.shade(KRAFT, 0.8), bevel=0.0, jitter=0.0)
flat.lathe([(0.0, 0.036), (0.055, 0.036), (0.07, 0.05), (0.07, 0.09), (0.055, 0.10), (0.0, 0.10)], at=(0.25, 0.0, 0.12),
           n=10, color=TWINE)
folded = bk.state('folded')
for i in range(3):
    carton(folded, (0.0, BH * i, 0.0), yaw=(i - 1) * 4)
stringed = bk.state('string')
for i in range(3):
    carton(stringed, (0.0, BH * i, 0.0))
twine(stringed, 0.0, BH * 3)


# ---------------------------------------------------------------------------
# prop.parcel-box  소포 상자
# ---------------------------------------------------------------------------
pb = kit.part('prop.parcel-box', extras={'size': [0.36, 0.26, 0.22]})
pb.box(0.36, 0.26, 0.22, color=K.mix(KRAFT, 'wood', 0.15), bevel=0.008, segs=1, jitter=0.004)
TAPE = K.mix('straw', 'paper', 0.45)
pb.box(0.37, 0.05, 0.004, at=(0, 0.22, 0), color=TAPE, bevel=0.0, jitter=0.0)
for s in (-1, 1):
    pb.box(0.004, 0.05, 0.08, at=(s * 0.182, 0.142, 0), color=TAPE, bevel=0.0, jitter=0.0)
pb.box(0.012, 0.272, 0.006, at=(0.08, 0.22, 0), color='#b8553a', bevel=0.0, jitter=0.0)
for s in (-1, 1):
    pb.box(0.012, 0.006, 0.222, at=(0.08, 0.0, s * 0.133), color='#b8553a', bevel=0.0, jitter=0.0)
pb.box(0.12, 0.09, 0.002, at=(-0.08, 0.224, 0.06), color=PAPER, bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.name-stake  모종 이름표(말뚝 + 이름표 판) · .ribbon 파란 띠
# ---------------------------------------------------------------------------
st = kit.part('prop.name-stake', extras={'height': 0.39, 'tip': -0.04})
st.ground_ao = False
st.box(0.024, 0.016, 0.31, color='wood-light', bevel=0.004, segs=1, jitter=0.003)
st.prism([(-0.012, 0.0), (0.0, -0.04), (0.012, 0.0)], 0.016, color='wood-light', bevel=0.0, jitter=0.0)
st.box(0.13, 0.010, 0.085, at=(0, 0.30, 0.0), color=K.mix('paper', 'vinyl', 0.4), bevel=0.003, segs=1, jitter=0.0)
lab = st.part('label', at=(0, 0.3075, 0.0052), extras={'canvas': [0.12, 0.07]})
lab.ground_ao = False
lab.plate(0.12, 0.07, color=PAPER, thick=0.0015)
rib = hidden(st.part('ribbon', at=(0, 0.25, 0)))
rib.ground_ao = False
rib.box(0.034, 0.026, 0.024, color=BLUE, bevel=0.004, segs=1, jitter=0.0)
for s in (-1, 1):
    rib.box(0.016, 0.005, 0.075, at=(s * 0.01, -0.07, 0.015), rot=(0, 0, s * 14), color=BLUE, bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.youth-notebook  청년 수첩 0.13 × 0.18(손에 들었을 때 읽히도록 실물보다 조금 크다)
# ---------------------------------------------------------------------------
NB_W, NB_D = 0.13, 0.18
COVER = '#b88a5a'
yb = kit.group('prop.youth-notebook', extras={'size': [NB_W, NB_D, 0.016]})
cl = yb.state('closed', default=True)
cl.box(NB_W, NB_D, 0.003, color=COVER, bevel=0.0, jitter=0.0)
cl.box(NB_W - 0.006, NB_D - 0.008, 0.010, at=(0.002, 0.003, 0), color=PAPER, bevel=0.0, jitter=0.0)
cl.box(NB_W, NB_D, 0.003, at=(0, 0.013, 0), color=COVER, bevel=0.0, jitter=0.0)
cl.box(0.006, NB_D, 0.016, at=(-NB_W / 2, 0.0, 0), color=K.shade(COVER, 0.8), bevel=0.0, jitter=0.0)
cl.box(0.01, NB_D + 0.003, 0.0165, at=(0.045, -0.0003, 0), color='#3b3532', bevel=0.0, jitter=0.0)
op = yb.state('open')
for s in (-1, 1):
    op.box(NB_W, NB_D, 0.003, at=(s * (NB_W / 2 + 0.002), 0, 0), color=COVER, bevel=0.0, jitter=0.0)
    op.box(NB_W - 0.01, NB_D - 0.012, 0.006, at=(s * (NB_W / 2 + 0.002), 0.003, 0), color=PAPER, bevel=0.0, jitter=0.0)
op.box(0.008, NB_D - 0.012, 0.004, at=(0, 0.006, 0), color=K.shade(PAPER, 0.8), bevel=0.0, jitter=0.0)
page = op.part('page', at=(NB_W / 2 + 0.002, 0.0092, 0.0))
page.ground_ao = False
lie_plate(page, NB_W - 0.02, NB_D - 0.024, color=PAPER, thick=0.001)


# ---------------------------------------------------------------------------
# prop.onion-box  나무 살 상자 0.5 × 0.35 × 0.3, 안에 양파. .lid 경첩 = 뒤 위 모서리
# ---------------------------------------------------------------------------
OB_W, OB_D, OB_H = 0.50, 0.35, 0.30
ob = kit.part('prop.onion-box', extras={'size': [OB_W, OB_D, OB_H]})
SLAT = 'wood-light'
for sx in (-1, 1):
    for sz in (-1, 1):
        ob.box(0.035, 0.035, 0.28, at=(sx * (OB_W / 2 - 0.0175), 0, sz * (OB_D / 2 - 0.0175)), color='wood', bevel=0.004, segs=1,
               jitter=0.004)
ob.box(OB_W - 0.02, OB_D - 0.02, 0.014, at=(0, 0.004, 0), color='wood', bevel=0.003, segs=1, jitter=0.0)
for y in (0.03, 0.16):
    for s in (-1, 1):
        ob.box(OB_W, 0.014, 0.10, at=(0, y, s * (OB_D / 2 - 0.004)), color=SLAT, bevel=0.004, segs=1, jitter=0.004, tilt=0.6)
        ob.box(0.014, OB_D - 0.03, 0.10, at=(s * (OB_W / 2 - 0.004), y, 0), color=SLAT, bevel=0.004, segs=1, jitter=0.004,
               tilt=0.6)
for i, (x, z, r) in enumerate(((-0.15, -0.08, 0.052), (-0.04, -0.09, 0.05), (0.08, -0.07, 0.054), (0.17, -0.08, 0.048),
                               (-0.16, 0.07, 0.05), (-0.05, 0.08, 0.053), (0.06, 0.07, 0.05), (0.17, 0.08, 0.051),
                               (0.0, 0.0, 0.05))):
    ob.sphere(r, at=(x, 0.205 + 0.015 * (i % 2), z), color='onion', n=8, rings=6, scale=(1, 0.85, 1),
              shade=0.95 + 0.03 * (i % 3))
lid = ob.part('lid', at=(0, 0.28, -OB_D / 2), extras={'hinge': 'x', 'openDeg': -70})
lid.ground_ao = False
for i, z in enumerate((0.058, 0.175, 0.292)):
    lid.box(OB_W, 0.105, 0.014, at=(0, 0.0, z), color=SLAT, shade=0.97 + 0.03 * i, bevel=0.004, segs=1, jitter=0.004)
for s in (-1, 1):
    lid.box(0.03, OB_D - 0.02, 0.012, at=(s * 0.2, 0.014, OB_D / 2), color='wood', bevel=0.003, segs=1, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.truck  상인 1톤 트럭(길이 z 4.5, 폭 1.8, 높이 2.0). 앞 = 캡
# ---------------------------------------------------------------------------
TR_W, TR_L = 1.74, 4.50
CAB = '#86a0b4'
TL2 = TR_L / 2
tr = kit.part('prop.truck', extras={'length': TR_L, 'width': TR_W, 'height': 2.0})
CZ0 = TL2 - 1.45
TW0, TW1 = (TL2 - 0.04, 1.06), (TL2 - 0.30, 1.86)
side_body(tr, [(CZ0, 0.42), (TL2, 0.42), (TL2 + 0.02, 0.86), TW0, TW1, (TL2 - 0.45, 1.98), (CZ0 + 0.05, 1.98), (CZ0, 1.90)],
          TR_W - 0.06, CAB, bevel=0.05, jitter=0.002)
tr.box(TR_W - 0.02, 1.48, 0.16, at=(0, 0.32, TL2 - 0.72), color='#5a5a58', bevel=0.03, segs=1, jitter=0.0)
slope_glass(tr, TW0, TW1, TR_W - 0.26)
for s in (-1, 1):
    tr.box(0.02, 0.62, 0.56, at=(s * ((TR_W - 0.06) / 2 + 0.004), 1.22, TL2 - 0.80), color=GLASS, bevel=0.0, jitter=0.0)
    tr.box(0.012, 0.012, 0.9, at=(s * ((TR_W - 0.06) / 2 + 0.003), 0.5, CZ0 + 0.2), color=K.shade(CAB, 0.8), bevel=0.0,
           jitter=0.0)
    tr.box(0.24, 0.03, 0.12, at=(s * 0.6, 0.62, TL2 + 0.02), color=LAMP, bevel=0.01, segs=1, jitter=0.0)
    tr.box(0.05, 0.06, 0.18, at=(s * (TR_W / 2 + 0.1), 1.28, TL2 - 0.34), color=DARK, bevel=0.01, segs=1, jitter=0.0)
    tr.box(0.14, 0.02, 0.02, at=(s * (TR_W / 2 + 0.03), 1.42, TL2 - 0.34), color=DARK, bevel=0.0, jitter=0.0)
tr.box(1.0, 0.03, 0.16, at=(0, 0.48, TL2 + 0.02), color=DARK, bevel=0.01, segs=1, jitter=0.0)
# 짐칸
BZ0, BZ1 = -TL2, CZ0 - 0.06
BZC, BL = (BZ0 + BZ1) / 2, BZ1 - BZ0
tr.box(0.9, BL, 0.2, at=(0, 0.40, BZC), color='#3e3d3b', bevel=0.0, jitter=0.0)
tr.box(TR_W, BL, 0.08, at=(0, 0.64, BZC), color='#8f8b84', bevel=0.02, segs=1, jitter=0.0)
GATE = K.mix(CAB, 'concrete', 0.35)
for s in (-1, 1):
    tr.box(0.04, BL, 0.36, at=(s * (TR_W / 2 - 0.02), 0.72, BZC), color=GATE, bevel=0.012, segs=1, jitter=0.0)
    for kk in range(1, 3):
        tr.box(0.046, 0.02, 0.36, at=(s * (TR_W / 2 - 0.02), 0.72, BZ0 + BL * kk / 3), color=K.shade(GATE, 0.85), bevel=0.0,
               jitter=0.0)
    tr.box(0.2, 0.03, 0.1, at=(s * 0.7, 0.46, BZ0 - 0.015), color=TAIL, bevel=0.0, jitter=0.0)
tr.box(TR_W, 0.04, 0.36, at=(0, 0.72, BZ0 + 0.02), color=GATE, bevel=0.012, segs=1, jitter=0.0)
tr.box(TR_W, 0.06, 0.70, at=(0, 0.72, BZ1 - 0.03), color='#5a5a58', bevel=0.015, segs=1, jitter=0.0)
for z in (TL2 - 0.62, -TL2 + 0.95):
    for x in (-0.72, 0.72):
        wheel(tr, x, z, 0.30, 0.22)
tr.extras['bed'] = [-(TR_W / 2 - 0.05), 0.72, BZ0 + 0.05, TR_W / 2 - 0.05, BZ1 - 0.07]


# ---------------------------------------------------------------------------
# prop.tractor  트랙터(길이 z 2.6, 폭 1.4, 높이 1.8). 앞 = 보닛, 뒤 = 로터리
# ---------------------------------------------------------------------------
TRC = K.mix('sack', 'rust', 0.45)
tc = kit.part('prop.tractor', extras={'length': 2.6, 'width': 1.4, 'height': 1.8, 'exhaust': [0.22, 1.66, 0.74]})
tc.box(0.40, 1.0, 0.2, at=(0, 0.26, 0.6), color='#3e3d3b', bevel=0.0, jitter=0.0)
tc.box(0.62, 1.0, 0.52, at=(0, 0.48, 0.6), color=TRC, bevel=0.06, jitter=0.002)
tc.box(0.5, 0.04, 0.34, at=(0, 0.54, 1.1), color='#3e3d3b', bevel=0.01, segs=1, jitter=0.0)
for s in (-1, 1):
    tc.box(0.1, 0.03, 0.08, at=(s * 0.2, 0.90, 1.105), color=LAMP, bevel=0.01, segs=1, jitter=0.0)
tc.box(0.9, 0.1, 0.1, at=(0, 0.25, 0.85), color='#3e3d3b', bevel=0.0, jitter=0.0)
tc.box(0.66, 0.72, 0.36, at=(0, 0.36, -0.14), color='#3e3d3b', bevel=0.03, segs=1, jitter=0.0)
rod(tc, (0.22, 0.95, 0.74), (0.22, 1.58, 0.74), 0.035, color=IRON)
rod(tc, (0.22, 1.56, 0.74), (0.22, 1.66, 0.74), 0.045, color=IRON)
# 운전석·운전대
tc.box(0.46, 0.40, 0.1, at=(0, 0.92, -0.30), color='#3e3d3b', bevel=0.03, segs=1, jitter=0.0)
tc.box(0.46, 0.08, 0.36, at=(0, 0.98, -0.50), color='#3e3d3b', bevel=0.03, segs=1, jitter=0.0)
rod(tc, (0, 0.98, 0.30), (0, 1.34, 0.10), 0.028, color=IRON, n=6)
torus(tc, 0.17, 0.016, at=(0, 1.35, 0.095), n=14, m=5, color='#2b2a28', rot=(-30, 0, 0))
# 뒤 흙받기
for s in (-1, 1):
    tc.box(0.36, 0.95, 0.04, at=(s * 0.55, 1.12, -0.55), color=TRC, bevel=0.015, segs=1, jitter=0.0)
    tc.box(0.04, 0.95, 0.28, at=(s * 0.37, 0.86, -0.55), color=TRC, bevel=0.012, segs=1, jitter=0.0)
# 바퀴: 뒤 큰 바퀴 r 0.55, 앞 작은 바퀴 r 0.3
for s in (-1, 1):
    tc.cyl(0.55, 0.32, at=(s * 0.55, 0.55, -0.55), axis='x', color=TIRE, n=16, bevel=0.04, jitter=0.0)
    tc.cyl(0.30, 0.03, at=(s * 0.72, 0.55, -0.55), axis='x', color='crate', n=12, bevel=0.008, jitter=0.0)
    tc.cyl(0.30, 0.20, at=(s * 0.48, 0.30, 0.85), axis='x', color=TIRE, n=14, bevel=0.03, jitter=0.0)
    tc.cyl(0.15, 0.02, at=(s * 0.585, 0.30, 0.85), axis='x', color='crate', n=10, bevel=0.006, jitter=0.0)
# 뒤 로터리(덮개·칼날 축·연결 틀)
tc.box(1.36, 0.36, 0.2, at=(0, 0.32, -1.28), color=TRC, bevel=0.04, segs=1, jitter=0.0)
tc.cyl(0.15, 1.24, at=(0, 0.22, -1.29), axis='x', color=DARK, n=10, bevel=0.01, jitter=0.0)
tc.box(0.14, 0.28, 0.2, at=(0, 0.40, -1.04), color=DARK, bevel=0.02, segs=1, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.cauldron-pair  아궁이(시멘트 벽돌)와 가마솥 둘
# ---------------------------------------------------------------------------
ST_H = 0.56
cp = kit.part('prop.cauldron-pair', extras={'size': [1.4, 0.7, 0.9], 'fireL': [-0.34, 0.14, 0.36], 'fireR': [0.34, 0.14, 0.36]})
STOVE = K.mix('concrete', 'soil-dry', 0.3)
cp.box(1.40, 0.70, ST_H, color=STOVE, bevel=0.03, segs=1, jitter=0.004)
for y in (0.19, 0.38):
    cp.box(1.402, 0.702, 0.008, at=(0, y, 0), color=K.shade(STOVE, 0.88), bevel=0.0, jitter=0.0)
for s in (-1, 1):
    cp.prism([(-0.14, 0.0), (0.14, 0.0), (0.14, 0.14), (0.1, 0.22), (0.0, 0.25), (-0.1, 0.22), (-0.14, 0.14)], 0.02,
             at=(s * 0.34, 0.04, 0.351), color='#1f1c1a', bevel=0.0, jitter=0.0, ao=False)
    cp.box(0.36, 0.012, 0.12, at=(s * 0.34, 0.31, 0.352), color=K.shade(STOVE, 0.62), bevel=0.0, jitter=0.0)
    # 가마솥: 아궁이에 묻힌 몸통 + 넓은 전
    cp.lathe([(0.0, 0.40), (0.2, 0.42), (0.28, 0.50), (0.29, ST_H), (0.33, ST_H + 0.012), (0.33, ST_H + 0.03),
              (0.285, ST_H + 0.04), (0.0, ST_H + 0.04)], at=(s * 0.34, 0.0, 0.0), n=16, color=IRON)
cp.box(0.06, 0.6, 0.02, at=(0, ST_H, 0), color=K.shade(STOVE, 0.85), bevel=0.0, jitter=0.0)
cp.cyl(0.06, 0.38, at=(0.0, ST_H, -0.29), n=8, color=DARK, bevel=0.0, jitter=0.0)
cp.cyl(0.075, 0.04, at=(0.0, ST_H + 0.36, -0.29), n=8, color=DARK, bevel=0.006, jitter=0.0)
for s, nm in ((-1, 'lid-l'), (1, 'lid-r')):
    ld = cp.part(nm, at=(s * 0.34, ST_H + 0.04, 0.0), extras={'rattle': True})
    ld.ground_ao = False
    ld.lathe([(0.0, 0.0), (0.30, 0.0), (0.30, 0.012), (0.24, 0.06), (0.12, 0.095), (0.0, 0.10)], n=16, color=K.shade(IRON, 1.12))
    ld.lathe([(0.0, 0.095), (0.035, 0.095), (0.045, 0.13), (0.03, 0.145), (0.0, 0.145)], n=8, color=K.shade(IRON, 0.85))


# ---------------------------------------------------------------------------
# prop.jar  가공 병(양파즙). .label 이름표(캔버스, hidden)
# ---------------------------------------------------------------------------
jar = kit.part('prop.jar', extras={'height': 0.2})
AMBER = K.mix('onion', 'crate', 0.35)
jar.lathe([(0.0, 0.0), (0.042, 0.0), (0.048, 0.01), (0.05, 0.13), (0.04, 0.16), (0.03, 0.17)], n=12,
          ring_colors=[K.shade(AMBER, 0.8), K.shade(AMBER, 0.8), AMBER, K.mix(AMBER, 'paper', 0.2), K.mix(AMBER, 'paper', 0.35),
                       K.mix(AMBER, 'paper', 0.35)])
jar.lathe([(0.0, 0.168), (0.033, 0.168), (0.034, 0.2), (0.0, 0.2)], n=12, color='tin')
jl = hidden(jar.part('label', at=(0, 0.045, 0.0495), extras={'canvas': [0.06, 0.05]}))
jl.ground_ao = False
jl.plate(0.06, 0.05, color=PAPER, thick=0.0015)


# ---------------------------------------------------------------------------
# prop.boundary-stake  경계 말뚝(끝 = 원점)
# ---------------------------------------------------------------------------
bs = kit.part('prop.boundary-stake', extras={'height': 1.0})
bs.box(0.05, 0.05, 0.80, at=(0, 0.06, 0), color='wood-light', bevel=0.006, segs=1, jitter=0.004, tilt=0.8)
bs.box(0.052, 0.052, 0.14, at=(0, 0.86, 0), color='#c0392b', bevel=0.006, segs=1, jitter=0.0)
bs.prism([(-0.025, 0.06), (0.0, 0.0), (0.025, 0.06)], 0.05, color='wood-light', bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.lend-string  이랑 표식 끈(짧은 말뚝 + 이웃 끈)
# ---------------------------------------------------------------------------
ls = kit.part('prop.lend-string', extras={'color': 'pal.neighbor-1'})
ls.box(0.03, 0.03, 0.30, color='wood-light', bevel=0.004, segs=1, jitter=0.004, tilt=1.5)
ls.cyl(0.024, 0.025, at=(0, 0.22, 0), n=8, color='neighbor-1', bevel=0.0, jitter=0.0)
ls.box(0.012, 0.012, 0.22, at=(0.024, 0.0, 0.0), rot=(0, 0, -12), color='neighbor-1', bevel=0.0, jitter=0.0)
ls.strip([(0.03, 0.0), (0.13, 0.05), (0.27, 0.04), (0.40, 0.09)], 0.014, color='neighbor-1', lift=0.005)


# ---------------------------------------------------------------------------
# prop.seed-envelopes  씨앗 봉투 6(.1~.6, 누운 캔버스 판) + .stalk 마른 꽃대
# ---------------------------------------------------------------------------
se = kit.group('prop.seed-envelopes', extras={'count': 6})
ENV = K.mix(KRAFT, 'paper', 0.3)
for i in range(6):
    x = -0.12 + 0.12 * (i % 3)
    z = -0.085 + 0.17 * (i // 3)
    env = se.part(str(i + 1), at=(x, 0.0, z), yaw=(i * 37 % 11) - 5)
    env.ground_ao = False
    lie_plate(env, 0.09, 0.13, color=ENV, thick=0.004)
    if i > 0:
        hidden(env)
sk = se.part('stalk', at=(0.0, 0.0, 0.24))
sk.ground_ao = False
rod(sk, (-0.22, 0.008, 0.0), (0.02, 0.012, 0.0), 0.005, color=K.mix('straw', 'leaf-dry', 0.4), n=6)
sk.blob(0.04, at=(0.055, 0.04, 0.0), color=K.mix('straw', 'concrete', 0.45), subdiv=2, noise_amp=0.2)


# ---------------------------------------------------------------------------
# prop.seed-company-box  씨앗 회사 상자(색 봉투 묶음). 글자·상표 없음
# ---------------------------------------------------------------------------
sc = kit.part('prop.seed-company-box', extras={'size': [0.33, 0.225, 0.125]})
SCW = K.mix('paper', 'vinyl', 0.5)
SCG = '#4f9a5a'
sc.box(0.32, 0.22, 0.10, color=SCW, bevel=0.006, segs=1, jitter=0.0)
sc.box(0.322, 0.222, 0.035, at=(0, 0.03, 0), color=SCG, bevel=0.0, jitter=0.0)
for i, col in enumerate(('#e5743f', SCG, '#d9a63e', BLUE, '#c0392b')):
    sc.box(0.05, 0.13, 0.003, at=(-0.11 + 0.055 * i, 0.100, 0.01), color=col, bevel=0.0, jitter=0.0)
sl = sc.part('lid', at=(0, 0.104, -0.112), extras={'hinge': 'x', 'openDeg': -60})
sl.ground_ao = False
sl.box(0.33, 0.225, 0.02, at=(0, 0.0, 0.1125), color=SCW, bevel=0.005, segs=1, jitter=0.0)
sl.box(0.20, 0.08, 0.003, at=(0.045, 0.02, 0.15), color=SCG, bevel=0.0, jitter=0.0)
sl.box(0.08, 0.08, 0.003, at=(-0.1, 0.02, 0.15), color='#e5743f', bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# prop.coop-band  마을 띠(prop.onion-sack 허리 y 0.25 둘레, 자루 실측 반폭 x 0.147 · z -0.163..0.175)
# ---------------------------------------------------------------------------
CB = '#4f8a6a'
CB_Y = 0.25
cb = kit.part('prop.coop-band', extras={'fit': 'prop.onion-sack'})
cb.ground_ao = False
nseg = 16
ring = [(0.150, 0.170, CB_Y - 0.026), (0.158, 0.178, CB_Y - 0.026), (0.158, 0.178, CB_Y + 0.026), (0.150, 0.170, CB_Y + 0.026)]
verts, faces = [], []
for (rx, rz, y) in ring:
    for i in range(nseg):
        a = math.tau * i / nseg
        verts.append((rx * math.sin(a), y, rz * math.cos(a) + 0.006))
for kk in range(4):
    for i in range(nseg):
        j = (i + 1) % nseg
        a0, a1 = kk * nseg, ((kk + 1) % 4) * nseg
        faces.append([a0 + i, a0 + j, a1 + j, a1 + i])
cb.mesh(verts, faces, color=CB, _fix_normals=True, jitter=0.0, sharp=60)
cb.box(0.012, 0.004, 0.06, at=(0.03, CB_Y - 0.075, 0.186), rot=(-4, 0, 0), color=CB, bevel=0.0, jitter=0.0)
cb.box(0.07, 0.004, 0.09, at=(0.03, CB_Y - 0.16, 0.188), rot=(-4, 0, 0), color=PAPER, bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# 박경작 손 부속(연결점 좌표계, mm). 출처: ch.park 손 점군의 볼록 껍질(머리 주석)
# ---------------------------------------------------------------------------
R_WRAP = [(-92, -81, -15), (-91, -52, 1), (-85, -29, 5), (-84, -26, -15), (-79, -79, -29), (-77, -60, 28), (-72, -82, 3),
          (-71, -48, -30), (-64, -29, 31), (-61, -81, 54), (-55, -82, -42), (-53, -55, 59), (-50, -63, -43),
          (-49, -31, 51), (-49, -23, -38), (-44, -78, 72), (-26, -38, 71), (-22, -81, -51), (-17, -64, 78),
          (-8, -20, -38), (-4, -82, 63), (1, -70, -31), (13, -72, -15), (16, -60, 65), (17, -82, 18), (23, -76, 44),
          (25, -60, 0), (26, -36, -9)]
R_GLOVE = [(-94, -159, -8), (-94, -79, -12), (-90, -46, 4), (-88, -140, -36), (-86, -115, -36), (-79, -108, 46),
           (-79, -19, -16), (-78, -36, 20), (-76, -181, 14), (-71, -156, -30), (-66, -135, 66), (-62, -171, 51),
           (-62, -2, 5), (-58, -180, -1), (-55, -111, 79), (-51, -34, 51), (-49, -125, -57), (-29, -59, 79),
           (-28, -182, 37), (-26, -38, 71), (-19, -170, -22), (-12, -119, -51), (-7, 68, -29), (4, -156, 28),
           (5, -134, -34), (5, 56, -54), (7, -164, 7), (16, -60, 65), (17, 75, 3), (26, -89, 43), (29, 49, -57),
           (35, -102, 22), (39, 55, 30), (49, 3, -44), (55, 47, -31), (61, 37, 21), (62, 13, 11), (66, 5, -13),
           (70, 30, -16)]
R_THUMB = [(-26, -99, 55), (-25, -108, 37), (-21, -109, 66), (-16, -122, 37), (-16, -102, 22), (-7, -126, 51),
           (-3, -120, 75), (1, -117, 23), (2, -29, 62), (8, -6, 56), (12, -119, 83), (12, -79, 78), (13, -130, 36),
           (24, -132, 54), (24, -7, 58), (29, -23, -6), (36, -124, 31), (39, -110, 27), (40, -50, 64), (41, -125, 64),
           (41, -8, 7), (45, -7, 42), (57, -51, 21), (58, -54, 56)]
L_GLOVE = [(-68, 18, 0), (-63, 26, -27), (-45, 31, -51), (-39, -116, 8), (-36, -116, -20), (-33, 32, 41), (-33, 55, 30),
           (-32, -63, 42), (-21, 32, -56), (-18, -163, 18), (-14, -159, -28), (-12, 74, 0), (-10, -64, 73), (-4, 55, 28),
           (1, 65, -31), (5, -94, -57), (7, -181, 64), (8, -102, 80), (10, 61, 7), (13, -60, 83), (15, -27, 72),
           (16, -128, -49), (16, 59, -15), (17, -143, 80), (37, -114, 87), (44, -185, -3), (46, -41, 63), (58, -191, 27),
           (58, -21, -26), (60, -172, -18), (60, -114, 80), (62, -158, 83), (67, -181, 3), (68, -49, 40),
           (77, -132, -40), (79, -44, 17), (87, -108, -24), (88, -169, 4), (88, -95, 29), (94, -145, 23),
           (95, -137, -14), (97, -95, 1)]
L_THUMB = [(-73, -56, 26), (-67, -35, 37), (-62, -128, 34), (-55, -26, 5), (-53, 5, 27), (-47, -118, 86), (-47, -37, 60),
           (-32, -17, 59), (-30, -48, -2), (-20, 12, 48), (-14, -138, 61), (-6, -135, 38), (5, -47, 62), (9, -128, 68),
           (23, -113, 17), (30, -126, 45), (37, -102, 46)]


def hull(node, pts_mm, pad, color, cuff=None, cuff_y=None, **kw):
    """mm 점들의 볼록 껍질을 바깥으로 pad(m)만큼 부풀린 메시. cuff_y보다 높은 꼭짓점은 cuff 색."""
    bm = bmesh.new()
    vs = [bm.verts.new(Vector((x / 1000.0, y / 1000.0, z / 1000.0))) for (x, y, z) in pts_mm]
    bmesh.ops.convex_hull(bm, input=vs)
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.verts.index_update()
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    verts = []
    for v in bm.verts:
        n = v.normal if (v.co - c).dot(v.normal) >= 0 else -v.normal
        verts.append(tuple(v.co + n * pad))
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    cols = [cuff if (cuff is not None and cuff_y is not None and p[1] > cuff_y) else color for p in verts]
    kw.setdefault('jitter', 0.0)
    kw.setdefault('sharp', 80)
    return node.mesh(verts, faces, vcols=cols, _fix_normals=True, **kw)


CLOTH = K.mix('paper', 'straw', 0.15)
wrap = kit.part('acc.park.hand-wrap', extras={'socket': 'socket.hand.r'})
wrap.ground_ao = False
hull(wrap, R_WRAP, 0.006, CLOTH)

GLOVE = K.mix('paper', 'concrete', 0.15)
CUFF = '#c25a3c'
gl = kit.group('acc.park.gloves')
for side, G, T in (('r', R_GLOVE, R_THUMB), ('l', L_GLOVE, L_THUMB)):
    g = gl.part(side, extras={'socket': f'socket.hand.{side}'})
    g.ground_ao = False
    hull(g, G, 0.006, GLOVE, cuff=CUFF, cuff_y=0.022)
    hull(g, T, 0.006, GLOVE)


# ---------------------------------------------------------------------------
# 리뷰(GLB에는 영향 없음)
# ---------------------------------------------------------------------------
ROWS = [
    ['prop.van', 'prop.truck', 'prop.tractor'],
    ['prop.cauldron-pair', 'prop.onion-box', 'prop.box-kit', 'prop.parcel-box', 'prop.boundary-stake', 'prop.lend-string',
     'prop.homi', 'prop.jar'],
    ['prop.name-stake', 'prop.youth-notebook', 'prop.seed-company-box', 'prop.seed-envelopes', 'prop.coop-band',
     'acc.park.hand-wrap', 'acc.park.gloves'],
    ['prop.bill', 'prop.postman-note', 'trace.meeting-board', 'prop.clinic-card', 'prop.notice-note', 'prop.timesheet'],
]


def subtree(k, nid):
    o = k.nodes[nid].obj
    return [x for x in [o] + list(o.children_recursive) if x.type == 'MESH' and not x.hide_render]


def set_hidden(k, show_hidden_parts, show_states):
    for nid in k.order:
        n = k.nodes[nid]
        n.obj.hide_render = False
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
        boxes = []
        for nid in row:
            k.nodes[nid].obj.location = (0, 0, 0)
        bpy.context.view_layer.update()
        for nid in row:
            boxes.append(k._visible_bounds(subtree(k, nid)))
        depth = max(mx.y - mn.y for (mn, mx) in boxes)
        x = 0.0
        for nid, (mn, mx) in zip(row, boxes):
            k.nodes[nid].obj.location = (x - mn.x, yb - depth / 2 - (mn.y + mx.y) / 2, -mn.z)
            x += (mx.x - mn.x) + (0.6 if ri == 0 else 0.1)
        yb -= depth + (0.5 if ri == 0 else 0.15)
    bpy.context.view_layer.update()


def after(k):
    import bpy
    set_hidden(k, False, False)
    bpy.context.view_layer.update()
    for i, nm in enumerate(('vehicles', 'props', 'small', 'paper')):
        objs = [o for nid in ROWS[i] for o in subtree(k, nid)]
        k.render(K.View(nm, 20, 26), objs=objs, filename=f'kit-farm-life-{nm}.png')
    # 부품 동작: 문 열림·뚜껑 열림·솥뚜껑 들썩·숨긴 부품 켬
    moves = []
    o = k.nodes['prop.van.door'].obj
    off = k.nodes['prop.van.door'].extras['openOffset']
    moves.append((o, o.location.copy(), o.rotation_euler.copy()))
    o.location = o.location + K.gv(*off)
    for nid in ('prop.onion-box.lid', 'prop.seed-company-box.lid'):
        o = k.nodes[nid].obj
        moves.append((o, o.location.copy(), o.rotation_euler.copy()))
        o.rotation_euler.x = math.radians(k.nodes[nid].extras['openDeg'])
    o = k.nodes['prop.cauldron-pair.lid-r'].obj
    moves.append((o, o.location.copy(), o.rotation_euler.copy()))
    o.location.z += 0.03
    o.rotation_euler.y = math.radians(10)
    set_hidden(k, True, False)
    bpy.context.view_layer.update()
    ids = ['prop.van', 'prop.onion-box', 'prop.seed-company-box', 'prop.cauldron-pair', 'prop.jar', 'prop.name-stake',
           'prop.seed-envelopes']
    objs = [x for nid in ids for x in subtree(k, nid)]
    k.render(K.View('parts', -35, 28), objs=objs, filename='kit-farm-life-parts.png')
    for (o, loc, rot) in moves:
        o.location, o.rotation_euler = loc, rot
    set_hidden(k, False, False)
    bpy.context.view_layer.update()
    context(k)


def context(k):
    """kit-farm 원시 GLB 위에 연출 명세 좌표로 소품을 놓고(차량은 길 위 ±90°) 박경작·인형과 축척을 본다."""
    import bpy
    kits = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(k.args.out))))
    farm = os.path.join(kits, 'kit-farm', 'work', 'kit-farm.raw.glb')
    vill = os.path.join(kits, 'kit-villagers', 'work', 'kit-villagers.raw.glb')
    cmp_dir = k.args.compare_dir or os.path.join(kits, '_compare')
    park = os.path.join(cmp_dir, 'ch.park.plain.glb')
    sack = os.path.join(cmp_dir, 'prop.onion-sack.plain.glb')
    if not os.path.exists(farm):
        print('CONTEXT skip: no kit-farm.raw.glb')
        return
    place = {
        'prop.van': ((-4.4, 0, 3.6), 90), 'prop.truck': ((3.0, 0, 3.6), -90), 'prop.tractor': ((-4.6, 0, 0.3), 90),
        'prop.cauldron-pair': ((4.6, 0, 1.8), -60), 'prop.homi': ((0.4, -0.03, 1.0), 200),
        'prop.onion-box': ((0.3, 0, 1.4), 0), 'prop.box-kit': ((-0.4, 0, 1.6), 10),
        'prop.boundary-stake': ((2.2, -0.1, -0.4), 0), 'prop.parcel-box': ((1.0, 0, 1.6), 20),
        'prop.seed-company-box': ((-0.9, 0, 1.0), -10), 'prop.coop-band': ((1.6, 0, 1.5), 0),
    }
    saved = {}
    for nid in k.order:
        if k.nodes[nid].parent is None:
            o = k.nodes[nid].obj
            saved[o] = (o.location.copy(), o.rotation_euler.copy())
            if nid not in place:
                for c in [o] + list(o.children_recursive):
                    c.hide_render = True
    for nid, (at, yaw) in place.items():
        o = k.nodes[nid].obj
        o.location = K.gv(*at)
        o.rotation_euler = (0, 0, math.radians(yaw))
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
    load(park, (0.9, 0, 1.2), 200)
    load(sack, (1.6, 0, 1.5), 0)
    load(sack, (1.95, 0, 1.45), 30)
    if os.path.exists(vill):
        for nid, at, yaw in (('npc.worker', (-3.3, 0, 2.6), 160), ('npc.neighbor-1', (4.0, 0, 2.4), 210),
                             ('npc.farmer', (-3.6, 0, 1.0), 60)):
            for r in load(vill, None, 0.0, keep={nid}):
                if r.get('id') == nid:
                    r.location = K.gv(*at)
                    r.rotation_euler.z = math.radians(yaw)
    bpy.context.view_layer.update()
    k.render(K.View('context', 25, 30, target=(0.0, 0.4, 1.0), span=(12.5, 7.8)), filename='kit-farm-life-context.png')
    truck = k.nodes['prop.truck'].obj
    truck.hide_render = True
    for c in truck.children_recursive:
        c.hide_render = True
    k.render(K.View('context-close', 25, 24, target=(0.7, 0.5, 1.4), span=(3.4, 2.1)),
             filename='kit-farm-life-context-close.png')
    for o in imported:
        bpy.data.objects.remove(o, do_unlink=True)
    for o, (loc, rot) in saved.items():
        o.location, o.rotation_euler = loc, rot
    set_hidden(k, False, False)
    bpy.context.view_layer.update()


kit.finish(review=[K.View('overview', 25, 35)], before_review=arrange,
           lineups=[('states', ['prop.box-kit', 'prop.youth-notebook'])], after_review=after)
