// 같은 노드 이름의 기본 도형(K10). GLB가 없거나 실패하면 이 형상으로 그린다.
// 키트와 같은 꼭짓점 색 × 붓결 재질을 써서 키트가 도착하기 전에도 한 무대로 보이게 한다.
// 상태 변형은 '<ID>.<상태>' 자식(userData.id)으로 만들어 키트와 같은 방법으로 바꾼다.
import { Group, Mesh, type Material, type Object3D } from 'three';
import { PartsBuilder, type V3 } from './geom.ts';
import type { SharedMaterials } from './materials.ts';

type B = PartsBuilder;

function node(id: string, child?: Object3D): Group {
  const g = new Group();
  g.name = id;
  g.userData.id = id;
  g.userData.fallback = true;
  if (child) g.add(child);
  return g;
}

function mesh(b: B, mat: Material, id?: string, shadow = false): Mesh {
  const m = new Mesh(b.build(), mat);
  if (id) {
    m.name = id;
    m.userData.id = id;
  }
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 나무 인형 몸(원기둥 몸·구 머리, 키 1.6). 팔은 어깨 원점의 자식 */
export function pegFigure(id: string, mats: SharedMaterials, hat: string, vest: string, boots: string): Group {
  const g = node(id);
  const body = new PartsBuilder()
    .cyl(0.13, 0.16, 0.72, [0, 0.62, 0], vest, { seg: 12 })
    .cyl(0.07, 0.08, 0.26, [-0.07, 0.13, 0], '#d9bf98', { seg: 8 })
    .cyl(0.07, 0.08, 0.26, [0.07, 0.13, 0], '#d9bf98', { seg: 8 })
    .box([0.11, 0.1, 0.2], [-0.07, 0.05, 0.03], boots, { round: 0.03 })
    .box([0.11, 0.1, 0.2], [0.07, 0.05, 0.03], boots, { round: 0.03 })
    .cyl(0.05, 0.06, 0.08, [0, 1.02, 0], '#d9bf98', { seg: 8 })
    .sphere(0.13, [0, 1.2, 0], '#d9bf98', { seg: 12 })
    .cyl(0.2, 0.2, 0.02, [0, 1.32, 0], hat, { seg: 14 })
    .cyl(0.1, 0.12, 0.12, [0, 1.38, 0], hat, { seg: 12 });
  g.add(mesh(body, mats.kit, `${id}.body`, true));
  for (const side of ['l', 'r'] as const) {
    const x = side === 'l' ? 0.17 : -0.17;
    const arm = node(`${id}.arm-${side}`);
    arm.position.set(x, 0.92, 0);
    arm.add(mesh(new PartsBuilder().cyl(0.045, 0.04, 0.5, [0, -0.25, 0], '#d9bf98', { seg: 8 }), mats.kit, undefined, true));
    g.add(arm);
  }
  return g;
}

const NEIGHBOR_COLORS: Readonly<Record<string, [string, string]>> = {
  'npc.neighbor-1': ['#b8553a', '#9a6a52'],
  'npc.neighbor-2': ['#3f6f8f', '#7a8a6a'],
  'npc.neighbor-3': ['#6f7f3a', '#8e6a5b'],
};

/** 무대 소품 크기(배치용 근사). 기본 도형이 없는 ID는 이 크기의 상자다. */
const GENERIC_SIZE: Readonly<Record<string, V3>> = {
  'prop.mailbox': [0.3, 1.1, 0.25],
};

/**
 * ID의 기본 도형. 모르는 ID는 0.5 m 상자(팔레트 나무색)다.
 * 반환 객체의 원점은 바닥 중앙이고 userData.id = id, userData.fallback = true다.
 */
export function buildFallback(id: string, mats: SharedMaterials): Object3D {
  const kit = mats.kit;
  switch (id) {
    case 'bld.shed': {
      // 함석지붕 판자 창고(3.0 × 2.0 × 2.6). 문은 왼쪽(x −0.3), 정면 +Z
      const g = node(id);
      const walls = new PartsBuilder()
        .box([3.0, 0.12, 2.05], [0, 0.06, 0], '#9a948a', { round: 0.03 })
        .box([2.8, 1.9, 1.85], [0, 1.07, 0], '#8e6a5b', { round: 0.04 })
        .box([2.84, 0.08, 1.89], [0, 1.95, 0], '#583c2b', { round: 0.02 })
        .box([0.1, 1.9, 0.1], [-1.38, 1.07, 0.9], '#583c2b')
        .box([0.1, 1.9, 0.1], [1.38, 1.07, 0.9], '#583c2b')
        // 박공
        .box([2.6, 0.5, 1.8], [0, 2.18, 0], '#8e6a5b', { round: 0.03, scale: [1, 1, 1] });
      g.add(mesh(walls, kit, 'bld.shed.walls', true));
      const roof = new PartsBuilder()
        .box([1.75, 0.06, 2.25], [-0.72, 2.4, 0], '#945f47', { rot: [0, 0, 0.5], round: 0.015 })
        .box([1.75, 0.06, 2.25], [0.72, 2.4, 0], '#945f47', { rot: [0, 0, -0.5], round: 0.015 })
        .box([0.12, 0.08, 2.3], [0, 2.78, 0], '#7d7f80', { round: 0.02 });
      g.add(mesh(roof, kit, 'bld.shed.roof', true));
      const door = node('bld.shed.door');
      door.position.set(-0.9, 0.12, 0.93);
      door.add(mesh(new PartsBuilder().box([1.1, 1.6, 0.06], [0.55, 0.8, 0], '#6e4f3c', { round: 0.02 }).box([1.0, 0.08, 0.07], [0.55, 1.1, 0.01], '#583c2b').box([1.0, 0.08, 0.07], [0.55, 0.45, 0.01], '#583c2b'), kit, undefined, true));
      g.add(door);
      return g;
    }
    case 'bld.cold-store': {
      const g = node(id);
      g.add(mesh(new PartsBuilder()
        .box([1.8, 0.1, 1.6], [0, 0.05, 0], '#9a948a')
        .box([1.7, 1.75, 1.5], [0, 0.97, 0], '#9aa3a8', { round: 0.05 })
        .box([1.8, 0.1, 1.6], [0, 1.9, 0], '#7d7f80', { round: 0.03 })
        .box([0.5, 0.3, 0.35], [0.45, 1.6, -0.55], '#7d7f80', { round: 0.03 }), kit, 'bld.cold-store.body', true));
      const door = node('bld.cold-store.door');
      door.position.set(-0.4, 0.1, 0.76);
      door.add(mesh(new PartsBuilder().box([0.8, 1.55, 0.06], [0.4, 0.78, 0], '#b4bcc0', { round: 0.02 }).box([0.06, 0.25, 0.05], [0.7, 0.85, 0.04], '#7d7f80'), kit));
      g.add(door);
      return g;
    }
    case 'bld.neighbor': {
      const g = node(id);
      g.add(mesh(new PartsBuilder()
        .box([2.4, 0.15, 1.8], [0, 0.075, 0], '#9a948a')
        .box([2.3, 1.55, 1.7], [0, 0.92, 0], '#e6d8bf', { round: 0.04 })
        .box([2.6, 0.12, 2.0], [0, 1.74, 0], '#583c2b', { round: 0.03 })
        .box([1.55, 0.08, 2.2], [-0.62, 2.02, 0], '#3f5568', { rot: [0, 0, 0.42], round: 0.02 })
        .box([1.55, 0.08, 2.2], [0.62, 2.02, 0], '#3f5568', { rot: [0, 0, -0.42], round: 0.02 })
        .box([0.5, 1.2, 0.06], [0.55, 0.75, 0.86], '#6e4f3c', { round: 0.02 }), kit, 'bld.neighbor.body', true));
      // 창(앞벽 왼쪽, (4.2, 1.35, −2.18) = 집 중심 기준 (−0.5, 1.35, 0.92))
      const win = node('bld.neighbor.window');
      win.position.set(-0.5, 1.15, 0.87);
      win.add(mesh(new PartsBuilder().box([0.62, 0.5, 0.05], [0, 0.2, 0], '#583c2b', { round: 0.015 }), kit));
      const glass = new Mesh(new PartsBuilder().box([0.52, 0.4, 0.02], [0, 0.2, 0.02], '#ffd9a8', { ao: 0 }).build(), mats.glow);
      glass.name = 'bld.neighbor.window.glass';
      win.add(glass);
      g.add(win);
      const shutter = node('bld.neighbor.shutter');
      shutter.position.set(-0.5, 1.15, 0.9);
      shutter.add(mesh(new PartsBuilder().box([0.56, 0.44, 0.04], [0, 0.2, 0.02], '#7c8a6a', { round: 0.015 }), kit));
      // 열린 상태: 창 옆으로 밀려 있다(x +0.6)
      shutter.position.x += 0.6;
      shutter.userData.openX = shutter.position.x;
      shutter.userData.closedX = -0.5;
      g.add(shutter);
      return g;
    }
    case 'bld.wondumak': {
      const g = node(id);
      const b = new PartsBuilder();
      for (const [x, z] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]] as const) b.box([0.1, 2.4, 0.1], [x, 1.2, z], '#6e4f3c', { round: 0.02 });
      b.box([1.6, 0.1, 1.6], [0, 0.9, 0], '#c39a74', { round: 0.02 })
        .box([1.5, 0.06, 0.06], [0, 0.6, 0.72], '#583c2b')
        .box([1.9, 0.14, 1.9], [0, 2.42, 0], '#d8b073', { round: 0.05 })
        .cone(1.3, 0.45, [0, 2.7, 0], '#c9a95c', { seg: 4, rot: [0, Math.PI / 4, 0] });
      g.add(mesh(b, kit, 'bld.wondumak.body', true));
      return g;
    }
    case 'prop.shed-bench': {
      const b = new PartsBuilder().box([1.1, 0.06, 0.36], [0, 0.42, 0], '#c39a74', { round: 0.015 });
      for (const x of [-0.45, 0.45]) b.box([0.06, 0.4, 0.3], [x, 0.2, 0], '#8e6a5b');
      return node(id, mesh(b, kit, undefined, true));
    }
    case 'prop.ledger': {
      const g = node(id);
      g.add(mesh(new PartsBuilder().box([0.26, 0.04, 0.34], [0, 0.02, 0], '#5b4a3a', { round: 0.01 }), kit));
      const page = node('prop.ledger.page');
      page.add(mesh(new PartsBuilder().box([0.24, 0.006, 0.32], [0, 0.043, 0], '#f3e3c4', { round: 0.002, jitter: 0 }), kit));
      g.add(page);
      return g;
    }
    case 'prop.address-book': {
      const g = node(id);
      const thin = node('prop.address-book.thin');
      thin.add(mesh(new PartsBuilder().box([0.16, 0.02, 0.22], [0, 0.01, 0], '#3f6f8f', { round: 0.005 }), kit));
      const thick = node('prop.address-book.thick');
      thick.add(mesh(new PartsBuilder().box([0.17, 0.07, 0.23], [0, 0.035, 0], '#3f6f8f', { round: 0.01 }), kit));
      thick.visible = false;
      g.add(thin, thick);
      return g;
    }
    case 'prop.path-post': {
      return node(id, mesh(new PartsBuilder().box([0.1, 1.3, 0.1], [0, 0.65, 0], '#8e6a5b', { round: 0.015, rot: [0, 0, 0.02] }).box([0.04, 0.04, 0.16], [0, 1.0, 0.08], '#583c2b'), kit, undefined, true));
    }
    case 'prop.seedling-tray': {
      const g = node(id);
      const tray = new PartsBuilder().box([0.6, 0.08, 0.32], [0, 0.04, 0], '#2f3b55', { round: 0.01 });
      g.add(mesh(tray, kit, undefined, false));
      const full = node('prop.seedling-tray.full');
      const leaves = new PartsBuilder();
      for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) leaves.cone(0.022, 0.16, [-0.26 + i * 0.047, 0.16, -0.11 + j * 0.073], j % 2 ? '#7fa04a' : '#6f8f3f', { seg: 4, jitter: 0.05 });
      full.add(mesh(leaves, kit));
      const empty = node('prop.seedling-tray.empty');
      empty.add(mesh(new PartsBuilder().box([0.56, 0.02, 0.28], [0, 0.085, 0], '#493735', { round: 0.005 }), kit));
      empty.visible = false;
      g.add(full, empty);
      return g;
    }
    case 'prop.barley-basket': {
      const b = new PartsBuilder()
        .cyl(0.26, 0.2, 0.3, [0, 0.15, 0], '#c9a95c', { seg: 14 })
        .cyl(0.27, 0.27, 0.04, [0, 0.3, 0], '#a8864f', { seg: 14 })
        .sphere(0.22, [0, 0.27, 0], '#d6c07a', { seg: 10, scale: [1, 0.35, 1], jitter: 0.03 })
        .box([0.04, 0.3, 0.04], [0.24, 0.42, 0], '#8e6a5b', { rot: [0, 0, 0.6] });
      return node(id, mesh(b, kit, undefined, true));
    }
    case 'prop.mailbox':
      return node(id, mesh(new PartsBuilder().box([0.06, 1.0, 0.06], [0, 0.5, 0], '#583c2b').box([0.28, 0.2, 0.22], [0, 1.08, 0], '#b8553a', { round: 0.03 }), kit, undefined, true));
    case 'sign.price-sheet':
      return node(id); // 캔버스 평면은 farm.ts가 만든다.
    case 'trace.fertilizer-empty-sacks': {
      const b = new PartsBuilder();
      for (let i = 0; i < 5; i++) b.box([0.62, 0.035, 0.42], [(i % 2) * 0.04 - 0.02, 0.02 + i * 0.036, (i % 3) * 0.03], i % 2 ? '#ece6da' : '#dcd6c8', { round: 0.012, rot: [0, (i - 2) * 0.12, 0], jitter: 0.03 });
      b.box([0.05, 0.05, 0.5], [0.0, 0.2, 0], '#d8b073', { rot: [0, 0.3, 0] });
      return node(id, mesh(b, kit, undefined, false));
    }
    case 'prop.fertilizer': {
      // 글자 없는 비료 포대 더미(높이 0.8, 바닥 1.2 × 0.9). 층 노드 .tier1(맨 위)~.tier3, .pallet
      const g = node(id);
      const sack = (b: B, x: number, y: number, z: number, r: number) => b.box([0.52, 0.17, 0.34], [x, y, z], '#eef0f0', { round: 0.07, rot: [0, r, 0], jitter: 0.02 });
      const pallet = node('prop.fertilizer.pallet');
      pallet.add(mesh(new PartsBuilder().box([1.2, 0.1, 0.9], [0, 0.05, 0], '#c39a74', { round: 0.01 }), kit, undefined, true));
      g.add(pallet);
      const tiers: [string, number, number][] = [['prop.fertilizer.tier3', 0.19, 4], ['prop.fertilizer.tier2', 0.36, 4], ['prop.fertilizer.tier1', 0.53, 3]];
      for (const [tid, y, n] of tiers) {
        const b = new PartsBuilder();
        for (let i = 0; i < n; i++) {
          const x = n === 4 ? (i % 2 ? 0.27 : -0.27) : (i - 1) * 0.3;
          const z = n === 4 ? (i < 2 ? -0.19 : 0.19) : 0;
          sack(b, x, y, z, ((i * 7) % 5) * 0.03 - 0.06);
          b.box([0.3, 0.012, 0.2], [x, y + 0.086, z], '#3f6f8f', { round: 0.004, jitter: 0 });
        }
        const t = node(tid, mesh(b, kit, undefined, true));
        g.add(t);
      }
      return g;
    }
    case 'prop.compost': {
      // 볏짚 섞인 퇴비 더미와 쇠스랑(폭 1.3, 높이 1.25)
      const g = node(id);
      const b = new PartsBuilder()
        .sphere(0.62, [0, 0.0, 0], '#4a3326', { seg: 14, scale: [1.05, 0.72, 0.9], jitter: 0.06, ao: 0.1 })
        .sphere(0.4, [0.2, 0.22, 0.1], '#5a4030', { seg: 10, scale: [1, 0.7, 1], jitter: 0.08 });
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39;
        b.box([0.32, 0.025, 0.025], [Math.cos(a) * 0.35, 0.3 + (i % 3) * 0.06, Math.sin(a) * 0.3], '#d8b073', { rot: [0, a, 0.3 * ((i % 2) - 0.5)], round: 0.008 });
      }
      g.add(mesh(b, kit, 'prop.compost.heap', true));
      const fork = node('prop.compost.fork');
      fork.position.set(0.45, 0, 0.1);
      fork.rotation.z = -0.25;
      fork.add(mesh(new PartsBuilder().cyl(0.02, 0.02, 1.1, [0, 0.75, 0], '#8e6a5b', { seg: 6 }).box([0.22, 0.03, 0.03], [0, 0.22, 0], '#7d7f80').box([0.02, 0.18, 0.02], [-0.08, 0.12, 0], '#7d7f80').box([0.02, 0.18, 0.02], [0, 0.12, 0], '#7d7f80').box([0.02, 0.18, 0.02], [0.08, 0.12, 0], '#7d7f80'), kit, undefined, true));
      g.add(fork);
      return g;
    }
    case 'prop.onion-sack': {
      const b = new PartsBuilder()
        .sphere(0.24, [0, 0.24, 0], '#e5743f', { seg: 12, scale: [1, 1.05, 0.85], jitter: 0.04 })
        .cyl(0.06, 0.1, 0.1, [0, 0.5, 0], '#c55f33', { seg: 8 });
      return node(id, mesh(b, kit, undefined, true));
    }
    case 'ch.postman': {
      const g = node(id);
      const b = new PartsBuilder()
        .cyl(0.25, 0.25, 0.08, [0, 0.25, 0.5], '#2a2a2a', { rot: [0, 0, Math.PI / 2], seg: 14 })
        .cyl(0.25, 0.25, 0.08, [0, 0.25, -0.5], '#2a2a2a', { rot: [0, 0, Math.PI / 2], seg: 14 })
        .box([0.3, 0.3, 0.9], [0, 0.45, 0], '#c8322a', { round: 0.08 })
        .box([0.45, 0.2, 0.4], [0, 0.65, -0.45], '#7d7f80', { round: 0.03 })
        .cyl(0.12, 0.14, 0.5, [0, 0.95, -0.05], '#2f3b55', { seg: 10 })
        .sphere(0.13, [0, 1.3, -0.05], '#d1a585', { seg: 10 })
        .sphere(0.15, [0, 1.36, -0.05], '#c8322a', { seg: 10, scale: [1, 0.8, 1] })
        .box([0.5, 0.04, 0.04], [0, 0.85, 0.42], '#2a2a2a');
      g.add(mesh(b, kit, undefined, true));
      const rack = node('socket.rack');
      rack.position.set(0, 0.76, -0.45);
      g.add(rack);
      return g;
    }
    case 'deco.persimmon': {
      // 감나무(높이 2.8). 계절 상태 .autumn(주황 감)·.bare(빈 가지)·.bud(새잎)·.summer(짙은 잎)
      const g = node(id);
      const trunk = new PartsBuilder()
        .cyl(0.09, 0.14, 1.3, [0, 0.65, 0], '#583c2b', { seg: 8, jitter: 0.03 })
        .cyl(0.05, 0.08, 0.9, [0.25, 1.55, 0.05], '#583c2b', { seg: 6, rot: [0, 0, -0.55] })
        .cyl(0.05, 0.08, 0.85, [-0.22, 1.6, -0.05], '#583c2b', { seg: 6, rot: [0, 0, 0.6] })
        .cyl(0.04, 0.06, 0.7, [0.02, 1.85, 0.2], '#583c2b', { seg: 6, rot: [0.5, 0, 0] });
      g.add(mesh(trunk, kit, 'deco.persimmon.trunk', true));
      const crown = (leaf: string, fruit: string | null, scale: number) => {
        const b = new PartsBuilder();
        const blobs: [number, number, number, number][] = [[0, 2.15, 0, 0.62], [0.5, 1.95, 0.1, 0.45], [-0.48, 2.0, -0.05, 0.46], [0.05, 2.5, -0.1, 0.42], [0.1, 1.9, 0.42, 0.4]];
        for (const [x, y, z, r] of blobs) b.sphere(r * scale, [x, y, z], leaf, { seg: 9, jitter: 0.08, ao: 0.25 });
        if (fruit) for (let i = 0; i < 12; i++) {
          const a = i * 2.39;
          const [x, y, z, r] = blobs[i % blobs.length]!;
          b.sphere(0.06, [x + Math.cos(a) * r * 0.85, y - 0.1 + Math.sin(i) * r * 0.5, z + Math.sin(a) * r * 0.85], fruit, { seg: 6, ao: 0 });
        }
        return b;
      };
      const autumn = node('deco.persimmon.autumn', mesh(crown('#b88a3a', '#e5743f', 0.8), kit, undefined, true));
      const bare = node('deco.persimmon.bare', mesh(new PartsBuilder().cyl(0.025, 0.035, 0.7, [0.45, 2.1, 0.1], '#583c2b', { rot: [0, 0, -0.8], seg: 5 }).cyl(0.025, 0.035, 0.7, [-0.4, 2.15, 0], '#583c2b', { rot: [0, 0, 0.8], seg: 5 }).cyl(0.02, 0.03, 0.6, [0, 2.35, -0.2], '#583c2b', { rot: [-0.5, 0, 0], seg: 5 }), kit, undefined, true));
      const bud = node('deco.persimmon.bud', mesh(crown('#a9c46a', null, 0.6), kit, undefined, true));
      const summer = node('deco.persimmon.summer', mesh(crown('#3f5f2e', null, 1.0), kit, undefined, true));
      bare.visible = false;
      bud.visible = false;
      summer.visible = false;
      g.add(autumn, bare, bud, summer);
      return g;
    }
    case 'ch.youth':
      return pegFigure(id, mats, '#3f6f8f', '#e6eef0', '#3a3a3a');
    case 'npc.peg':
      return pegFigure(id, mats, '#d9bf98', '#c39a74', '#583c2b');
    default:
      break;
  }
  if (id.startsWith('npc.')) {
    const [hat, vest] = NEIGHBOR_COLORS[id] ?? ['#8e6a5b', '#c39a74'];
    return pegFigure(id, mats, hat, vest, hat);
  }
  const size = GENERIC_SIZE[id] ?? [0.5, 0.5, 0.5];
  return node(id, mesh(new PartsBuilder().box(size, [0, size[1] / 2, 0], '#c39a74', { round: 0.04 }), kit, undefined, true));
}

/** 상태 변형 묶음(키트 규칙: 한 묶음에서 하나만 보인다) */
export const VARIANT_GROUPS: Readonly<Record<string, readonly string[]>> = {
  'prop.seedling-tray': ['full', 'empty'],
  'deco.persimmon': ['autumn', 'bare', 'bud', 'summer'],
  'prop.address-book': ['thin', 'thick'],
  'prop.box-kit': ['flat', 'folded', 'string'],
  'prop.youth-notebook': ['closed', 'open'],
  'prop.collect-sack': ['folded', 'full'],
};
