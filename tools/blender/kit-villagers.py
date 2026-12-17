"""kit-villagers: 나무 인형 단역 (L1 필수).

명세: docs/assets/02-asset-list.md 3절 키트 목록(`kit-villagers`), docs/scenes/02-staging.md 1절(나무 인형 1.6 m)·2절(인물 쓰임)·6절.
원기둥 몸·구 머리의 칠한 나무 인형. 얼굴은 그리지 않고(희화화 금지, K13) 모자·조끼·앞치마와 옷 색으로 구분한다.
이웃 셋은 모자·장화를 `pal.neighbor-1~3`(장화 자국 색과 같다)으로 칠한다.

노드(모두 원점 = 발밑 바닥 중앙, 정면 +z. 옮겨 쓰는 인물이라 코드가 배치한다)
  npc.peg            민 나무 인형(옷 없음). 키 1.60
  npc.neighbor-1     이웃 1: 붉은 흙색 일모자(목 가리개)·장화, 몸빼
  npc.neighbor-2     이웃 2: 파란 야구 모자·장화, 카키 조끼
  npc.neighbor-3     이웃 3: 올리브 벙거지·장화, 앞치마
  npc.worker         일꾼(3번 승합차 6명). 몸·팔 공통, 팔에 토시. 상태 .a(기본: 노란 일모자·앞치마) · .b(분홍 벙거지·조끼)
  npc.merchant       상인: 헌팅캡, 짙은 조끼, 허리 전대, 단화
  npc.farmer         농가 인형(7번 회의 6명). 상태 .a(기본: 붉은 모자·올리브 조끼) · .b(남색 모자·베이지 조끼) · .c(벙거지·갈색 조끼)
  npc.agent          업체 사람: 짙은 남색 양복, 흰 셔츠 깃·넥타이, 단정한 머리
  각 인물의 팔  <id>.arm-l · <id>.arm-r : 어깨 원점(왼팔 +x, 오른팔 -x). x축으로 돌리면 앞으로 든다(음의 각이 앞·위).
치수: 머리 꼭대기 1.60(모자 포함 최대 약 1.65), 어깨 축 높이 1.18, 팔 길이(어깨~손끝) 0.55, 몸 반지름 약 0.16.
실행: node tools/blender/build-kit.mjs kit-villagers
"""
import math
import os
import sys

sys.dont_write_bytecode = True  # 저장소에 __pycache__를 남기지 않는다
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K  # noqa: E402

kit = K.Kit('kit-villagers')

HEAD_Y, HEAD_R = 1.46, 0.14          # 머리 중심·반지름(꼭대기 1.60)
SHOULDER_X, SHOULDER_Y = 0.20, 1.18  # 어깨 축
ARM_TILT = 6.0                       # 팔을 바깥으로 벌린 각(몸·조끼와 겹치지 않게)
SKIN = 'peg'


# ---------------------------------------------------------------------------
# 회전체 도우미(부분 회전·두께 테두리). 바깥 면이 반시계(앞면)가 되도록 감는다.
# ---------------------------------------------------------------------------
def rev(node, prof, n=12, a0=0.0, a1=360.0, color=None, cols=None, deform=None, cap_ends=True, **kw):
    """prof=[(r, y), ...]: 바닥 가운데에서 바깥으로, 위로, 다시 안쪽으로 도는 순서(바깥 면이 오른쪽).
    r=0 점은 극(한 꼭짓점). a0..a1(°, 0 = +z 정면, +x 쪽으로 증가)이 360°가 아니면 열린 띠이고, cap_ends면 두 끝을 막는다.
    a0·a1은 고리마다 다르게 줄 수 있다(목둘레 V자 등): prof 항목을 (r, y, a0, a1)로 쓴다.
    cols=고리별 색(없으면 color). deform(x, y, z, a)->(x, y, z) 꼭짓점 변형."""
    full = abs((a1 - a0) - 360.0) < 1e-6 and all(len(p) == 2 for p in prof)
    cols_n = n if full else n + 1
    verts, vc, idx = [], [], []
    for k, p in enumerate(prof):
        r, y = p[0], p[1]
        ra0, ra1 = (p[2], p[3]) if len(p) == 4 else (a0, a1)
        c = cols[k] if cols else color
        if r <= 1e-6:
            verts.append((0.0, y, 0.0)); vc.append(c); idx.append([len(verts) - 1] * cols_n)
            continue
        row = []
        for i in range(cols_n):
            a = math.radians(ra0 + (ra1 - ra0) * i / (n if full else n))
            x, yy, z = r * math.sin(a), y, r * math.cos(a)
            if deform:
                x, yy, z = deform(x, yy, z, a)
            verts.append((x, yy, z)); vc.append(c); row.append(len(verts) - 1)
        idx.append(row)
    faces = []
    segs = n
    for k in range(len(prof) - 1):
        lo, hi = idx[k], idx[k + 1]
        for i in range(segs):
            j = (i + 1) % cols_n if full else i + 1
            q = [lo[i], lo[j], hi[j], hi[i]]
            # 극에서 겹친 꼭짓점 제거
            out = []
            for v in q:
                if not out or out[-1] != v:
                    out.append(v)
            if len(out) > 1 and out[0] == out[-1]:
                out.pop()
            if len(out) >= 3:
                faces.append(out)
    if not full and cap_ends:
        for col in (0, cols_n - 1):
            ring = []
            for k in range(len(prof)):
                v = idx[k][col]
                if not ring or ring[-1] != v:
                    ring.append(v)
            if len(ring) >= 3:
                # 단면 순서의 다각형은 각이 줄어드는 쪽을 본다: 시작 끝(col 0)은 그대로, 끝(col n)은 뒤집는다
                faces.append(ring if col == 0 else list(reversed(ring)))
    kw.setdefault('jitter', 0.006)
    return node.mesh(verts, faces, vcols=vc, **kw)


# ---------------------------------------------------------------------------
# 인형 부품
# ---------------------------------------------------------------------------
def body(node, shirt, pants, boots, boot_top=0.27, belt=None, collar=None):
    """원기둥 몸(장화·바지·허리·윗옷·목)과 구 머리. 한 노드 메시. 색 경계는 1~1.5 cm 턱으로 끊는다."""
    prof = [(0.0, 0.0), (0.128, 0.0), (0.147, 0.028), (0.151, boot_top), (0.157, boot_top + 0.012),
            (0.150, boot_top + 0.024)]
    cols = [boots, boots, boots, boots, boots, pants]
    if belt:
        prof += [(0.160, 0.745), (0.166, 0.752), (0.166, 0.785), (0.161, 0.792)]
        cols += [pants, belt, belt, shirt]
    else:
        prof += [(0.160, 0.748), (0.162, 0.762)]
        cols += [pants, shirt]
    prof += [(0.163, 1.10), (0.152, 1.185), (0.108, 1.245), (0.060, 1.278), (0.0, 1.37)]
    cols += [shirt, shirt, shirt, collar or SKIN, SKIN]
    rev(node, prof, n=12, cols=cols, sharp=60)
    node.sphere(HEAD_R, at=(0, HEAD_Y, 0), color=SKIN, n=10, rings=7, jitter=0.01)
    node.profile = prof
    return prof


def r_at(prof, y):
    """몸 단면 반지름(높이 y). 옷 위에 붙이는 판을 몸 곡면에 맞출 때 쓴다."""
    pts = [(r, yy) for (r, yy) in prof if r > 1e-6]
    for (r0, y0), (r1, y1) in zip(pts, pts[1:]):
        if y0 <= y <= y1 and y1 > y0:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return pts[-1][0]


def arms(node, sleeve, cuff=None, toshi=None):
    """어깨 원점의 두 팔. 소매 → (토시) → 손목·손(나무색)."""
    for side, sx in (('l', 1.0), ('r', -1.0)):
        arm = node.part(f'arm-{side}', at=(sx * SHOULDER_X, SHOULDER_Y, 0.0))
        arm.ground_ao = False
        # 단면은 손끝(아래 극)에서 어깨(위 극)로 올라간다(바깥 면이 앞면이 되는 순서)
        if toshi:
            prof = [(0.0, -0.552), (0.049, -0.49), (0.040, -0.445), (0.046, -0.43), (0.050, -0.185), (0.048, -0.17),
                    (0.054, 0.0), (0.042, 0.04), (0.0, 0.058)]
            cols = [SKIN, SKIN, SKIN, toshi, toshi, sleeve, sleeve, sleeve, sleeve]
        elif cuff:
            prof = [(0.0, -0.552), (0.049, -0.49), (0.040, -0.445), (0.045, -0.43), (0.046, -0.40), (0.048, -0.39),
                    (0.054, 0.0), (0.042, 0.04), (0.0, 0.058)]
            cols = [SKIN, SKIN, SKIN, cuff, cuff, sleeve, sleeve, sleeve, sleeve]
        else:
            prof = [(0.0, -0.552), (0.049, -0.49), (0.040, -0.445), (0.044, -0.43), (0.054, 0.0), (0.042, 0.04),
                    (0.0, 0.058)]
            cols = [SKIN, SKIN, SKIN, sleeve, sleeve, sleeve, sleeve]
        tilt = math.radians(ARM_TILT) * sx

        def lean(x, y, z, a, t=tilt):
            # 어깨(원점) 기준으로 바깥으로 벌린다(+롤: 아래가 +x 쪽)
            return (x * math.cos(t) - y * math.sin(t), x * math.sin(t) + y * math.cos(t), z)
        rev(arm, prof, n=8, cols=cols, deform=lean, sharp=70)


def vest(node, color, bp, open_deg=24, y0=0.80, quilt=False):
    """조끼: 앞이 열린 부분 회전 띠(위로 갈수록 V자로 벌어짐). 몸 단면(bp)에서 1.4 cm 띄우고 테두리는 몸 안쪽까지 막는다."""
    o = open_deg
    rows = [(y0, 0), (0.98, 0), (1.10, 6), (1.17, 14), (1.215, 26), (1.245, 40)]
    prof = [(r_at(bp, y0) - 0.012, y0, o, 360 - o)]
    for (y, extra) in rows:
        prof.append((r_at(bp, y) + 0.014, y, o + extra, 360 - o - extra))
    prof.append((r_at(bp, 1.245) - 0.02, 1.245, o + 40, 360 - o - 40))
    cols = [color] * len(prof)
    if quilt:
        cols[2] = K.shade(color, 0.92)
    rev(node, prof, n=8, cols=cols, sharp=55)


def apron(node, color, top=0.93):
    prof = [(0.150, 0.34, -78, 78), (0.188, 0.34, -78, 78), (0.176, 0.62, -74, 74), (0.168, top - 0.03, -70, 70),
            (0.169, top, -70, 70), (0.152, top, -70, 70)]
    cols = [color, color, color, K.shade(color, 0.85), K.shade(color, 0.85), color]
    rev(node, prof, n=8, cols=cols, sharp=55)


def cap(node, color, brim=0.13):
    """야구 모자: 둥근 정수리 + 앞 챙(10° 숙임)."""
    rev(node, [(0.0, 1.505), (0.150, 1.505), (0.153, 1.548), (0.131, 1.603), (0.074, 1.634), (0.0, 1.642)], n=12, color=color)
    visor(node, color, r0=0.142, y=1.515, reach=brim, half=52, droop=0.03, thick=0.013, falloff=1.3, side=0.002)


def visor(node, color, r0, y, reach, half, droop, thick, n=6, falloff=0.6, side=0.012):
    """앞 챙(정면 ±half°). 안쪽 반지름 r0에서 앞으로 reach만큼, 끝이 droop만큼 처진다."""
    top = []
    for i in range(n + 1):
        a = math.radians(-half + 2 * half * i / n)
        c = math.cos(a)
        ri = r0
        ro = r0 + reach * max(0.0, c) ** falloff + side
        top.append(((ri * math.sin(a), y, ri * c), (ro * math.sin(a) * 1.03, y - droop * c, ro * c)))
    verts, faces = [], []
    for (pi, po) in top:
        verts += [pi, po, (pi[0], pi[1] - thick, pi[2]), (po[0], po[1] - thick, po[2])]
    for i in range(n):
        a, b = 4 * i, 4 * (i + 1)
        faces.append([a, a + 1, b + 1, b][::-1])          # 윗면(위를 본다)
        faces.append([a + 2, b + 2, b + 3, a + 3][::-1])  # 아랫면
        faces.append([a + 1, a + 3, b + 3, b + 1][::-1])  # 앞 테두리
        faces.append([a, b, b + 2, a + 2][::-1])          # 안쪽 테두리(닫힌 입체라 법선 재계산이 안정적)
    faces.append([0, 1, 3, 2][::-1])
    m = 4 * n
    faces.append([m, m + 2, m + 3, m + 1][::-1])
    node.mesh(verts, faces, color=color, _fix_normals=True, jitter=0.004, sharp=45)


def bucket(node, color, band=None):
    """벙거지(둥근 챙이 아래로 처진 천 모자)."""
    prof = [(0.0, 1.488), (0.150, 1.488), (0.232, 1.452), (0.238, 1.465), (0.158, 1.507), (0.152, 1.545),
            (0.146, 1.588), (0.112, 1.626), (0.0, 1.634)]
    cols = [color] * len(prof)
    if band:
        cols[4] = band
        cols[5] = band
    rev(node, prof, n=10, cols=cols, sharp=60)


def bonnet(node, color, flap=None):
    """일모자: 둥근 모자 + 넓은 앞 챙 + 뒤 목 가리개."""
    rev(node, [(0.0, 1.50), (0.150, 1.50), (0.153, 1.55), (0.128, 1.603), (0.07, 1.632), (0.0, 1.64)], n=12, color=color)
    visor(node, color, r0=0.144, y=1.512, reach=0.16, half=95, droop=0.04, thick=0.012, n=6)
    f = flap or K.shade(color, 0.93)
    rev(node, [(0.170, 1.30, 106, 254), (0.192, 1.30, 106, 254), (0.170, 1.40, 102, 258), (0.152, 1.512, 98, 262),
               (0.140, 1.512, 98, 262)], n=8, color=f, sharp=55)


def flatcap(node, color):
    """헌팅캡: 앞으로 늘어진 납작한 정수리 + 짧은 챙."""
    def lean(x, y, z, a):
        c = max(0.0, math.cos(a))
        return (x * 1.04, y - 0.018 * c * (y - 1.50) / 0.1, z + 0.035 * c)
    rev(node, [(0.0, 1.505), (0.152, 1.505), (0.158, 1.54), (0.140, 1.585), (0.08, 1.612), (0.0, 1.618)], n=12, color=color,
        deform=lean)
    visor(node, K.shade(color, 0.9), r0=0.15, y=1.513, reach=0.07, half=55, droop=0.02, thick=0.012)


def hair(node, color):
    """짧은 머리: 머리 구(반지름 0.14)를 0.149로 덮는 모자형 껍질. 머리선의 극각이 앞 58° → 옆 92° → 뒤 125°로 내려간다
    (이마 약 1.54, 옆 1.46, 뒷목 1.38). 단면의 y에 극각 비율 t를 담아 deform이 구면 위치로 바꾼다."""
    R = 0.149

    def onto(x, t, z, a):
        r = math.hypot(x, z)
        th = math.radians(91.5 - 33.5 * math.cos(a)) * t
        return (r * math.sin(th) * math.sin(a), HEAD_Y + r * math.cos(th), r * math.sin(th) * math.cos(a))
    rev(node, [(R - 0.012, 1.0), (R, 1.0), (R + 0.004, 0.72), (R + 0.008, 0.46), (R + 0.009, 0.22), (0.0, HEAD_Y + R + 0.009)],
        n=12, color=color,
        deform=onto, jitter=0.004, sharp=70)


# ---------------------------------------------------------------------------
# 인물
# ---------------------------------------------------------------------------
def figure(nid, shirt, pants, boots, sleeve=None, boot_top=0.27, belt=None, collar=None, cuff=None, toshi=None,
           extras=None):
    n = kit.part(nid, extras={'height': 1.6, **(extras or {})})
    body(n, shirt, pants, boots, boot_top=boot_top, belt=belt, collar=collar)
    arms(n, sleeve or shirt, cuff=cuff, toshi=toshi)
    return n


# 민 나무 인형: 칠하지 않은 나무, 발만 조금 짙게
peg = figure('npc.peg', SKIN, SKIN, K.shade('peg', 0.86), boot_top=0.18)

# 이웃 1 · 붉은 흙색 일모자와 장화, 연분홍 셔츠, 자주 몸빼
N1 = 'neighbor-1'
n1 = figure('npc.neighbor-1', '#e6cfc0', '#8c6470', N1, belt='#8c6470', extras={'boots': 'pal.neighbor-1'})
bonnet(n1, N1)

# 이웃 2 · 파란 야구 모자와 장화, 흰 셔츠, 카키 조끼
N2 = 'neighbor-2'
n2 = figure('npc.neighbor-2', '#ddd5c3', '#6e5d4c', N2, belt='#4a3e33', extras={'boots': 'pal.neighbor-2'})
cap(n2, N2)
vest(n2, '#9c9466', n2.profile)

# 이웃 3 · 올리브 벙거지와 장화, 황갈 셔츠, 앞치마
N3 = 'neighbor-3'
n3 = figure('npc.neighbor-3', '#c7a27f', '#4f5868', N3, extras={'boots': 'pal.neighbor-3'})
bucket(n3, N3)
apron(n3, '#d8c7a0')

# 일꾼 · 몸·팔(토시) 공통, 모자·조끼/앞치마는 상태 변형
wk = figure('npc.worker', '#7d8aa0', '#5e564c', '#3d3a37', toshi='#c98f86', belt='#3d3a37')
wa = wk.state('a', default=True)
bonnet(wa, '#e0bd6a')
apron(wa, '#8f9a7a')
wb = wk.state('b')
bucket(wb, '#d9a7a0', band=K.shade('#d9a7a0', 0.8))
vest(wb, '#5f7f7a', wk.profile)

# 상인 · 헌팅캡, 짙은 조끼, 허리 전대, 단화
mc = figure('npc.merchant', '#cfc5b0', '#4c4a48', '#2f2b29', boot_top=0.10, belt='#2f2b29')
flatcap(mc, '#7b6a55')
vest(mc, '#5a4a3a', mc.profile, quilt=True)
mc.box(0.25, 0.075, 0.12, at=(0.0, 0.70, 0.172), color='#3e3a36', bevel=0.012, segs=1, jitter=0.01)
mc.box(0.12, 0.01, 0.045, at=(0.0, 0.775, 0.212), color=K.shade('#3e3a36', 1.25), bevel=0.0, jitter=0.0)

# 농가 인형 · 몸·팔 공통, 모자·조끼는 상태 변형 세 가지
fm = figure('npc.farmer', '#d8cdb4', '#5c6656', '#45413d', belt='#3b352f')
fa = fm.state('a', default=True)
cap(fa, '#b0503c')
vest(fa, '#8d8f6a', fm.profile)
fb = fm.state('b')
cap(fb, '#3f5a78', brim=0.12)
vest(fb, '#c2b08a', fm.profile)
fc = fm.state('c')
bucket(fc, '#7f7a4a')
vest(fc, '#6b5547', fm.profile)

# 업체 사람 · 짙은 남색 양복(바지 같은 색), 단화, 흰 셔츠 깃과 넥타이, 단정한 머리
SUIT = 'navy'
ag = figure('npc.agent', SUIT, SUIT, '#22201f', boot_top=0.09, cuff='#ece6da', collar='#ece6da')
hair(ag, '#2b2420')
# 셔츠 V와 넥타이(가슴 앞면에 붙인 얇은 판)
SH = '#ece6da'
TIE = '#7a3434'


AGP = ag.profile


def on_chest(y, off):
    return r_at(AGP, y) + off


# 셔츠 V: 몸 곡면을 따르는 열린 띠(아래 끝이 뾰족). 넥타이: 그 위 좁은 띠
rev(ag, [(on_chest(1.02, 0.003), 1.02, -0.4, 0.4), (on_chest(1.12, 0.003), 1.12, -13, 13),
         (on_chest(1.20, 0.003), 1.20, -25, 25), (on_chest(1.245, 0.002), 1.245, -40, 40)],
    n=4, color=SH, cap_ends=False, jitter=0.0, sharp=80)
rev(ag, [(on_chest(0.905, 0.006), 0.905, -0.3, 0.3), (on_chest(0.93, 0.006), 0.93, -9, 9),
         (on_chest(1.15, 0.006), 1.15, -5.5, 5.5), (on_chest(1.165, 0.009), 1.165, -7.5, 7.5),
         (on_chest(1.205, 0.006), 1.205, -9, 9)], n=2, color=TIE, cap_ends=False, jitter=0.0, sharp=80)
# 양복 앞섶(단추 줄) 한 줄
ag.box(0.012, 0.006, 0.20, at=(0.0, 0.80, 0.165), color=K.shade(SUIT, 0.75), bevel=0.0, jitter=0.0)


# ---------------------------------------------------------------------------
# 리뷰
# ---------------------------------------------------------------------------
ORDER = ['npc.peg', 'npc.neighbor-1', 'npc.neighbor-2', 'npc.neighbor-3', 'npc.worker', 'npc.merchant', 'npc.farmer',
         'npc.agent']


def spread(k):
    """리뷰 전용: 원점에 겹친 인형을 x로 늘어세운다(GLB에는 영향 없음)."""
    for i, nid in enumerate(ORDER):
        k.nodes[nid].obj.location = K.gv((i - (len(ORDER) - 1) / 2) * 0.78, 0.0, 0.0)


def extra_views(k):
    import bpy
    # 기본이 아닌 상태 변형은 숨긴 채 그린다(finish가 리뷰 뒤 되돌려 놓았다)
    for nid in k.order:
        nd = k.nodes[nid]
        if 'state' in nd.extras and not nd.extras.get('default'):
            for o in [nd.obj] + list(nd.obj.children_recursive):
                o.hide_render = True
    # 팔 들기 확인: 농가 인형 오른팔 -150°(앞·위), 이웃 2 왼팔 -60°
    fr = k.nodes['npc.farmer.arm-r'].obj
    nl = k.nodes['npc.neighbor-2.arm-l'].obj
    fr.rotation_euler.x = math.radians(-150)   # Blender x = 게임 x. 음의 각이 앞·위(게임 three rotation.x와 같다)
    nl.rotation_euler.x = math.radians(-60)
    bpy.context.view_layer.update()
    k.render(K.View('arms', 30, 12, res=(1600, 1000)), filename='kit-villagers-arms.png')
    fr.rotation_euler.x = 0.0
    nl.rotation_euler.x = 0.0
    bpy.context.view_layer.update()
    if k.args.compare:
        cdir = k.args.compare_dir
        glbs = [(os.path.join(cdir, 'ch.youth.plain.glb'), (-3.65, 0.0, 0.0), 0.0),
                (os.path.join(cdir, 'bld.shed.plain.glb'), (-6.2, 0.0, -1.2), 0.0)]
        glbs = [g for g in glbs if os.path.exists(g[0])]
        if glbs:
            k.compare(glbs, 'compare', K.View('compare', 0, 6, res=(2000, 900)))


kit.finish(review=[K.View('34', 25, 20, res=(2000, 1000)), K.View('front', 0, 4, res=(2000, 900)),
                   K.View('back', 180, 10, res=(2000, 900)), K.View('top', 25, 60, res=(2000, 1100))],
           lineups=[('variants', ['npc.worker', 'npc.farmer'])],
           before_review=spread, after_review=extra_views)
