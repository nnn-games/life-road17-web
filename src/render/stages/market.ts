// 2번 사건 소형 무대 `stage.market` (docs/scenes/02-staging.md 1절 소형 무대 표)
// 둥근 판 위에 시장 고정 소품(kit-market.static), 뒤 (0, −1.3)에 양파 망 더미(prop.onion-sack 40개 인스턴스, 높이 1.6).
// 계약서·상자·도장·시세판·상인은 사건 모듈(events/price.ts)이 놓는다(대상과 상태가 사건에 묶여 있다).
import { Box3, Group, InstancedMesh, Matrix4, type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { defineStage, type StageContext } from '../api.ts';
import { prepKit, part } from '../events/support-a.ts';
import { PartsBuilder } from '../geom.ts';
import { Mesh as MeshClass } from 'three';

/** 망 더미 중심(바닥)·크기(폭 x, 깊이 z, 높이 y). stage.market.set extras의 pile·pileSize와 같다. */
const PILE = { at: [0, 0, -1.3] as const, width: 2.2, depth: 1.0, height: 1.6, count: 40 };

function rand(i: number, k: number): number {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 키트 원판이 없을 때의 판 */
function boardFallback(ctx: StageContext, root: Object3D): void {
  const board = new PartsBuilder()
    .cyl(3.2, 3.2, 0.32, [0, -0.16, 0], '#7a5640', { seg: 40, ao: 0.3 })
    .cyl(3.08, 3.08, 0.02, [0, 0.005, 0], '#d8c3a0', { seg: 40, ao: 0 });
  const mesh = new MeshClass(ctx.own(board.build()), ctx.materials.kit);
  mesh.name = 'stage.market.board';
  mesh.receiveShadow = true;
  root.add(mesh);
}

/**
 * 양파 망 40개를 한 번의 그리기 호출로 쌓는다(망 lod1 형상을 눕혀 층마다 하나씩 줄이는 더미).
 * 형상·재질은 로더 소유라 해제하지 않고, 인스턴스 버퍼만 무대가 떠날 때 해제한다.
 */
function sackPile(ctx: StageContext): Object3D | null {
  const sack = ctx.instance('prop.onion-sack', { required: false });
  if (sack.userData.fallback) return null;
  const lod = part(sack, 'prop.onion-sack.lod1') ?? part(sack, 'prop.onion-sack.lod0') ?? sack;
  let mesh: Mesh | null = null;
  lod.traverse((o) => {
    if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh;
  });
  if (!mesh) return null;
  const m = mesh as Mesh;
  sack.updateMatrixWorld(true);
  // 망 하나의 형상 좌표 → 더미 좌표: 원래 노드 변환을 그대로 쓰고 바닥 중앙을 원점으로 맞춘다.
  const base = new Matrix4().copy(m.matrixWorld);
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  const box = new Box3().copy(m.geometry.boundingBox!).applyMatrix4(base);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  // 가장 긴 수평 축이 x가 되도록 눕힌다(서 있는 망이면 z축으로 90°).
  const lie = size.y > Math.max(size.x, size.z) ? new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2) : new Quaternion();
  const lying = size.y > Math.max(size.x, size.z) ? new Vector3(size.y, size.x, size.z) : size.clone();
  const toOrigin = new Matrix4().makeTranslation(-center.x, -center.y, -center.z);
  const inst = new InstancedMesh(m.geometry, m.material, PILE.count);
  inst.name = 'stage.market.sack-pile';
  inst.userData.id = 'stage.market.sack-pile';
  inst.castShadow = true;
  inst.receiveShadow = true;
  // 층 수: 높이 1.6을 넘지 않게, 폭·깊이는 층마다 줄인다.
  const layerH = lying.y * 0.82;
  const layers = Math.max(2, Math.min(6, Math.floor(PILE.height / layerH)));
  const q = new Quaternion();
  const yaw = new Quaternion();
  const t = new Vector3();
  const s = new Vector3(1, 1, 1);
  const mat = new Matrix4();
  let n = 0;
  for (let L = 0; L < layers && n < PILE.count; L++) {
    const w = PILE.width - L * lying.x * 0.45;
    const d = PILE.depth - L * lying.z * 0.5;
    const nx = Math.max(1, Math.floor(w / (lying.x * 0.92)));
    const nz = Math.max(1, Math.floor(d / (lying.z * 0.9)));
    for (let iz = 0; iz < nz && n < PILE.count; iz++) {
      for (let ix = 0; ix < nx && n < PILE.count; ix++) {
        const x = PILE.at[0] + (ix - (nx - 1) / 2) * (w / nx) + (rand(n, 1) - 0.5) * 0.05;
        const z = PILE.at[2] + (iz - (nz - 1) / 2) * (d / nz) + (rand(n, 2) - 0.5) * 0.05 + L * 0.04;
        const y = lying.y / 2 + L * layerH;
        yaw.setFromAxisAngle(new Vector3(0, 1, 0), (rand(n, 3) - 0.5) * 0.35);
        q.copy(yaw).multiply(lie);
        t.set(x, y, z);
        mat.compose(t, q, s).multiply(toOrigin).multiply(base);
        inst.setMatrixAt(n++, mat);
      }
    }
  }
  inst.count = n;
  inst.instanceMatrix.needsUpdate = true;
  ctx.own({ dispose: () => inst.dispose() });
  return inst;
}

export default defineStage({
  id: 'stage.market',
  assets: ['kit-stage', 'kit-market', 'kit-villagers', 'kit-farm-life', 'prop.onion-sack'],
  backEdge: -2.6,
  release: ['kit-market'],
  // 망 더미 앞 노점 처마 등(stage.market.set lamps의 가운데)
  lamp: [0, 1.85, -0.6],
  build(ctx) {
    const root = new Group();
    root.name = 'stage.market';
    root.userData.id = 'stage.market';
    const disc = ctx.instance('stage.disc', { required: false });
    if (disc.userData.fallback) boardFallback(ctx, root);
    else root.add(prepKit(disc));
    const statics = ctx.instance('kit-market.static', { required: false });
    if (!statics.userData.fallback) root.add(prepKit(statics));
    const set = ctx.instance('stage.market.set', { required: false });
    if (!set.userData.fallback) root.add(prepKit(set));
    const pile = sackPile(ctx);
    if (pile) root.add(pile);
    return root;
  },
});
