// 양파 포기와 밭 상태(docs/scenes/02-staging.md '양파 포기와 밭 상태'). 상태마다 InstancedMesh 하나를 쓰고
// 이랑 단위로 상태를 정한다(8줄 × 74포기 = 592). 상태가 바뀌면 왼쪽에서 오른쪽으로 1.0 s 동안 크기 0→1로 교체한다.
// 잎 원형은 kit-onion-plants의 onion.plant-proto(높이 1 정규화), 없으면 코드로 만든 잎 5장이다.
// 높이·처짐·잎끝 색은 인스턴스 축척과 재질 값(원형의 y = 뿌리 0 ~ 잎끝 1)으로 바꾼다.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { PartsBuilder } from './geom.ts';
import type { AssetLoader } from './loader.ts';
import { stableId } from './loader.ts';
import { ease, type Run } from './timeline.ts';

export type PlantState =
  | 'none'
  | 'seedling'
  | 'young'
  | 'frost-tip'
  | 'tip-scar'
  | 'dry-yellow'
  | 'hail-torn'
  | 'trimmed'
  | 'blight'
  | 'grown'
  | 'ripe'
  | 'barley';

export const ROW_COUNT = 8;
export const PLANTS_PER_COLUMN = 37;
export const ROW_X_MIN = -3.2;
export const ROW_X_MAX = 3.2;

/** 이랑 i(1~8)의 중심 z */
export function rowZ(i: number): number {
  return -1.25 + (i - 1) * 0.5;
}

interface Shape {
  readonly height: number;
  readonly spread: number;
  readonly color: string;
  readonly tip: string;
  readonly tipStart: number;
  readonly droop: number;
  /** 인스턴스마다 무작위로 눕는 정도(라디안 최대) */
  readonly tilt: number;
  /** 한 이랑의 열 수와 열당 포기 수 */
  readonly columns: number;
  readonly perColumn: number;
  readonly bulb: number;
}

export const PLANT_SHAPES: Readonly<Record<Exclude<PlantState, 'none'>, Shape>> = {
  seedling: { height: 0.13, spread: 0.75, color: '#9cc25a', tip: '#b2d06a', tipStart: 1.2, droop: 0.08, tilt: 0.12, columns: 2, perColumn: 37, bulb: 0 },
  young: { height: 0.3, spread: 0.8, color: '#6f8f3f', tip: '#7f9c48', tipStart: 0.85, droop: 0.06, tilt: 0.08, columns: 2, perColumn: 37, bulb: 0 },
  'frost-tip': { height: 0.32, spread: 0.8, color: '#6f8f3f', tip: '#e6edf2', tipStart: 0.7, droop: 0.06, tilt: 0.08, columns: 2, perColumn: 37, bulb: 0 },
  'tip-scar': { height: 0.3, spread: 0.8, color: '#6f8f3f', tip: '#8a6a3c', tipStart: 0.74, droop: 0.08, tilt: 0.08, columns: 2, perColumn: 37, bulb: 0 },
  'dry-yellow': { height: 0.28, spread: 0.85, color: '#7d8f45', tip: '#c9b45a', tipStart: 0.6, droop: 0.35, tilt: 0.18, columns: 2, perColumn: 37, bulb: 0 },
  'hail-torn': { height: 0.3, spread: 0.9, color: '#5f7f35', tip: '#8f9a5a', tipStart: 0.55, droop: 0.65, tilt: 0.9, columns: 2, perColumn: 37, bulb: 0 },
  trimmed: { height: 0.2, spread: 0.7, color: '#6a8a3c', tip: '#6a8a3c', tipStart: 1.2, droop: 0.02, tilt: 0.05, columns: 2, perColumn: 37, bulb: 0 },
  blight: { height: 0.4, spread: 0.85, color: '#66803a', tip: '#a3a596', tipStart: 0.5, droop: 0.45, tilt: 0.2, columns: 2, perColumn: 37, bulb: 0.4 },
  grown: { height: 0.45, spread: 0.85, color: '#5f7f35', tip: '#6f8f3f', tipStart: 0.9, droop: 0.18, tilt: 0.1, columns: 2, perColumn: 37, bulb: 0.6 },
  ripe: { height: 0.4, spread: 1.0, color: '#8a9a48', tip: '#c9b45a', tipStart: 0.55, droop: 1.1, tilt: 0.3, columns: 2, perColumn: 37, bulb: 1 },
  barley: { height: 0.15, spread: 0.9, color: '#8fb257', tip: '#a8c46a', tipStart: 0.8, droop: 0.12, tilt: 0.15, columns: 3, perColumn: 30, bulb: 0 },
};

/** 보리 흔적의 계절별 모습(0.15 → 0.25 → 이삭 → 누런 짚 덮개) */
export function barleyShape(stage: 'sown' | 'short' | 'tall' | 'ears' | 'straw'): Partial<Shape> {
  switch (stage) {
    case 'sown':
      return { height: 0.06, color: '#9cbf5e', tip: '#9cbf5e' };
    case 'short':
      // 양파 모종(밝은 연두·성김)과 구분되게 짙고 촘촘한 초록
      return { height: 0.15, color: '#6c9a48', tip: '#8fbb5e' };
    case 'tall':
      return { height: 0.25, color: '#7fa64a', tip: '#93b45a' };
    case 'ears':
      return { height: 0.42, color: '#86a548', tip: '#d6c374', tipStart: 0.78 };
    case 'straw':
      return { height: 0.08, spread: 1.4, color: '#c9a95c', tip: '#d8b073', droop: 1.2, tilt: 1.2 };
  }
}

function rand(i: number, salt: number): number {
  const s = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function onionPatch(shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }, mat: MeshStandardMaterial): void {
  const u = mat.userData as { tip: Color; tipStart: { value: number }; droop: { value: number } };
  shader.uniforms.uTip = { value: u.tip };
  shader.uniforms.uTipStart = u.tipStart;
  shader.uniforms.uDroop = u.droop;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uDroop;\nuniform float uTipStart;\nvarying float vTipK;')
    .replace(
      '#include <begin_vertex>',
      `vec3 transformed = vec3( position );
      float hk = clamp( position.y, 0.0, 1.0 );
      vec2 outward = position.xz;
      float olen = length( outward );
      outward = olen > 1e-4 ? outward / olen : vec2( 0.0, 1.0 );
      float bend = uDroop * hk * hk;
      transformed.xz += outward * bend * 0.75;
      transformed.y -= bend * 0.55;
      vTipK = smoothstep( uTipStart - 0.06, uTipStart + 0.06, hk );`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uTip;\nvarying float vTipK;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, uTip, vTipK );');
}

function makePlantMaterial(shape: Shape): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ name: 'onion.leaf', color: shape.color, roughness: 0.85, metalness: 0, side: DoubleSide });
  m.userData = { tip: new Color(shape.tip), tipStart: { value: shape.tipStart }, droop: { value: shape.droop } };
  m.onBeforeCompile = (shader) => onionPatch(shader as never, m);
  m.customProgramCacheKey = () => 'onion.leaf.v1';
  return m;
}

/** 코드로 만든 잎 원형(높이 1, 잎 5장, 약 40삼각형) */
export function proceduralLeafProto(leaves = 5): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const segs = 4;
  for (let l = 0; l < leaves; l++) {
    const a = (l / leaves) * Math.PI * 2 + l * 0.37;
    const lean = 0.18 + (l % 2) * 0.12;
    const len = 0.82 + ((l * 37) % 10) / 50;
    const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
    const side = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = t * len;
      const out = lean * t * t + 0.02;
      const w = 0.09 * (1 - t * 0.9);
      const cx = dir.x * out;
      const cz = dir.z * out;
      pos.push(cx - side.x * w, y, cz - side.z * w, cx + side.x * w, y, cz + side.z * w);
      const n = dir.clone().multiplyScalar(0.6).add(new Vector3(0, 0.8, 0)).normalize();
      nrm.push(n.x, n.y, n.z, n.x, n.y, n.z);
      if (s < segs) {
        const i0 = base + s * 2;
        idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function proceduralBulb(): BufferGeometry {
  return new PartsBuilder().sphere(0.5, [0, 0.5, 0], '#c87a3e', { seg: 9, scale: [1, 0.85, 1], ao: 0.3, jitter: 0.02 }).cone(0.18, 0.35, [0, 1.0, 0], '#b3622f', { seg: 6 }).build();
}

function proceduralWeed(): BufferGeometry {
  const g = proceduralLeafProto(7);
  return g;
}

/** 이랑별 인스턴스 위치(이랑 i, 열 c, 순번 j) */
function plantPosition(row: number, col: number, columns: number, j: number, perColumn: number, out: Vector3): Vector3 {
  const t = perColumn > 1 ? j / (perColumn - 1) : 0.5;
  const x = ROW_X_MIN + (ROW_X_MAX - ROW_X_MIN) * t + (rand(row * 131 + col * 17 + j, 1) - 0.5) * 0.05;
  const spacing = columns === 3 ? 0.09 : 0.075;
  const z = rowZ(row) + (col - (columns - 1) / 2) * spacing * (columns === 3 ? 1 : 2) + (rand(row * 71 + j, 2) - 0.5) * 0.03;
  return out.set(x, 0.12, z);
}

interface StateMesh {
  readonly state: Exclude<PlantState, 'none'>;
  readonly mesh: InstancedMesh;
  readonly material: MeshStandardMaterial;
  shape: Shape;
}

export class OnionField {
  readonly group = new Group();
  private readonly rows: PlantState[] = Array.from({ length: ROW_COUNT }, () => 'none' as PlantState);
  private readonly meshes = new Map<Exclude<PlantState, 'none'>, StateMesh>();
  private leafGeometry: BufferGeometry;
  private bulbGeometry: BufferGeometry;
  private weedGeometry: BufferGeometry;
  private ownsGeometry = true;
  private readonly bulbMaterial = new MeshStandardMaterial({ name: 'onion.bulb', color: '#c98a4e', roughness: 0.8, metalness: 0 });
  private readonly weedMaterial: MeshStandardMaterial;
  private bulbs: InstancedMesh | null = null;
  private weeds: InstancedMesh | null = null;
  private weedLevel = 0;
  /** 진행 중인 교체: 이랑 번호(1~8) → 0~1 */
  private readonly sweeping = new Map<number, { from: PlantState; to: PlantState; k: number }>();
  private readonly overrides = new Map<string, Partial<Shape>>();
  /** 비워 둔 포기(뽑힌 자리): "row:index" */
  private readonly removed = new Set<string>();
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly qy = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();

  constructor() {
    this.group.name = 'terrain.onions';
    this.leafGeometry = proceduralLeafProto();
    this.bulbGeometry = proceduralBulb();
    this.weedGeometry = proceduralWeed();
    this.weedMaterial = makePlantMaterial({ ...PLANT_SHAPES.young, color: '#5d7d34', tip: '#7c9a44', tipStart: 0.8, droop: 0.25 });
  }

  /** kit-onion-plants가 있으면 원형을 바꾼다. */
  useKit(loader: AssetLoader): void {
    const kit = loader.getModel('kit-onion-plants');
    if (!kit) return;
    const find = (id: string): BufferGeometry | null => {
      let g: BufferGeometry | null = null;
      kit.template.traverse((o) => {
        if (!g && (o as Mesh).isMesh && stableId(o) === id) g = normalizedGeometry(o as Mesh, id !== 'onion.bulb');
      });
      return g;
    };
    const leaf = find('onion.plant-proto');
    const bulb = find('onion.bulb');
    const weed = find('weed.clump');
    if (!leaf && !bulb && !weed) return;
    if (leaf) {
      this.leafGeometry.dispose();
      this.leafGeometry = leaf;
    }
    if (bulb) {
      this.bulbGeometry.dispose();
      this.bulbGeometry = bulb;
    }
    if (weed) {
      this.weedGeometry.dispose();
      this.weedGeometry = weed;
    }
    this.ownsGeometry = true;
    for (const sm of this.meshes.values()) sm.mesh.geometry = this.leafGeometry;
    if (this.bulbs) this.bulbs.geometry = this.bulbGeometry;
    if (this.weeds) this.weeds.geometry = this.weedGeometry;
  }

  get states(): readonly PlantState[] {
    return this.rows;
  }

  row(i: number): PlantState {
    return this.rows[i - 1] ?? 'none';
  }

  /** 상태별 모양 덮어쓰기(보리 계절 등). 즉시 반영 */
  setShape(state: Exclude<PlantState, 'none'>, patch: Partial<Shape> | null): void {
    if (patch) this.overrides.set(state, patch);
    else this.overrides.delete(state);
    const sm = this.meshes.get(state);
    if (sm) {
      sm.shape = this.shapeOf(state);
      applyShapeToMaterial(sm.material, sm.shape);
      this.writeState(state);
    }
  }

  /** 즉시 상태 바꾸기. states는 이랑 번호(1~8) → 상태 */
  set(states: Readonly<Partial<Record<number, PlantState>>>): void {
    this.sweeping.clear();
    for (const [k, v] of Object.entries(states)) {
      const i = Number(k);
      if (i >= 1 && i <= ROW_COUNT && v) this.rows[i - 1] = v;
    }
    this.rebuild();
  }

  setAll(state: PlantState): void {
    const all: Record<number, PlantState> = {};
    for (let i = 1; i <= ROW_COUNT; i++) all[i] = state;
    this.set(all);
  }

  /** 왼쪽에서 오른쪽으로 쓸며 교체(기본 1.0 s). 움직임 줄이기·건너뛰기에서는 즉시 */
  async sweep(states: Readonly<Partial<Record<number, PlantState>>>, run: Run | null, seconds = 1.0): Promise<void> {
    const changes: [number, PlantState][] = [];
    for (const [k, v] of Object.entries(states)) {
      const i = Number(k);
      if (i >= 1 && i <= ROW_COUNT && v && this.rows[i - 1] !== v) changes.push([i, v]);
    }
    if (changes.length === 0) return;
    if (!run || run.skipping || seconds <= 0) {
      this.set(Object.fromEntries(changes));
      return;
    }
    for (const [i, to] of changes) {
      this.sweeping.set(i, { from: this.rows[i - 1]!, to, k: 0 });
      this.rows[i - 1] = to;
    }
    this.rebuild();
    await run.tween(
      seconds,
      (k) => {
        for (const [i] of changes) {
          const sw = this.sweeping.get(i);
          if (sw) sw.k = k;
        }
        this.rebuildMatrices();
      },
      ease.linear,
    );
    for (const [i] of changes) this.sweeping.delete(i);
    this.rebuild();
  }

  /** 고랑 풀(0이면 없음, 1이면 0.32 m) */
  setWeeds(level: number): void {
    this.weedLevel = Math.max(0, level);
    this.rebuildWeeds();
  }

  /** 포기 일부 비우기(병든 포기 뽑기). 이랑 번호와 x 범위 */
  removeRange(row: number, xMin: number, xMax: number): void {
    const v = new Vector3();
    for (let c = 0; c < 3; c++) {
      for (let j = 0; j < PLANTS_PER_COLUMN; j++) {
        plantPosition(row, c, 2, j, PLANTS_PER_COLUMN, v);
        if (v.x >= xMin && v.x <= xMax) this.removed.add(`${row}:${c}:${j}`);
      }
    }
    this.rebuild();
  }

  restoreAll(): void {
    this.removed.clear();
    this.rebuild();
  }

  private shapeOf(state: Exclude<PlantState, 'none'>): Shape {
    return { ...PLANT_SHAPES[state], ...(this.overrides.get(state) ?? {}) };
  }

  private ensureMesh(state: Exclude<PlantState, 'none'>): StateMesh {
    let sm = this.meshes.get(state);
    if (sm) return sm;
    const shape = this.shapeOf(state);
    const material = makePlantMaterial(shape);
    const cap = ROW_COUNT * shape.columns * shape.perColumn;
    const mesh = new InstancedMesh(this.leafGeometry, material, cap);
    mesh.name = state === 'barley' ? 'barley.cover' : `onion.${state}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    const tint = new Color();
    for (let i = 0; i < cap; i++) {
      const r = rand(i, 9);
      tint.setRGB(0.88 + r * 0.2, 0.9 + r * 0.16, 0.86 + r * 0.18);
      mesh.setColorAt(i, tint);
    }
    this.group.add(mesh);
    sm = { state, mesh, material, shape };
    this.meshes.set(state, sm);
    return sm;
  }

  private rebuild(): void {
    const needed = new Set<Exclude<PlantState, 'none'>>();
    for (const s of this.rows) if (s !== 'none') needed.add(s);
    for (const sw of this.sweeping.values()) {
      if (sw.from !== 'none') needed.add(sw.from as Exclude<PlantState, 'none'>);
      if (sw.to !== 'none') needed.add(sw.to as Exclude<PlantState, 'none'>);
    }
    for (const s of needed) this.ensureMesh(s);
    this.rebuildMatrices();
    this.rebuildBulbs();
  }

  private rebuildMatrices(): void {
    for (const sm of this.meshes.values()) this.writeState(sm.state);
    this.rebuildBulbs();
  }

  private writeState(state: Exclude<PlantState, 'none'>): void {
    const sm = this.meshes.get(state);
    if (!sm) return;
    const shape = sm.shape;
    let n = 0;
    for (let row = 1; row <= ROW_COUNT; row++) {
      const sw = this.sweeping.get(row);
      const cur = this.rows[row - 1];
      let factor: ((x: number) => number) | null = null;
      if (sw && sw.to === state) factor = (x) => sweepScale(x, sw.k);
      else if (sw && sw.from === state) factor = (x) => 1 - sweepScale(x, sw.k);
      else if (cur === state && !sw) factor = () => 1;
      if (!factor) continue;
      for (let c = 0; c < shape.columns; c++) {
        for (let j = 0; j < shape.perColumn; j++) {
          if (state !== 'barley' && this.removed.has(`${row}:${c}:${j}`)) continue;
          const p = plantPosition(row, c, shape.columns, j, shape.perColumn, this.v);
          const f = factor(p.x);
          if (f <= 0.001) continue;
          const seed = row * 1000 + c * 100 + j;
          const h = shape.height * (0.85 + rand(seed, 3) * 0.3) * f;
          const sp = shape.spread * (0.85 + rand(seed, 4) * 0.3);
          const yaw = rand(seed, 5) * Math.PI * 2;
          const tiltA = (rand(seed, 6) - 0.5) * 2 * shape.tilt;
          this.q.setFromAxisAngle(this.s.set(Math.cos(yaw), 0, Math.sin(yaw)), tiltA);
          this.q.multiply(this.qy.setFromAxisAngle(this.s.set(0, 1, 0), yaw));
          this.s.set(sp * h, h, sp * h);
          this.m4.compose(p, this.q, this.s);
          sm.mesh.setMatrixAt(n++, this.m4);
        }
      }
    }
    sm.mesh.count = n;
    sm.mesh.instanceMatrix.needsUpdate = true;
    if (sm.mesh.instanceColor) sm.mesh.instanceColor.needsUpdate = true;
    sm.mesh.visible = n > 0;
  }

  private rebuildBulbs(): void {
    let total = 0;
    const list: { p: Vector3; s: number }[] = [];
    for (let row = 1; row <= ROW_COUNT; row++) {
      const state = this.rows[row - 1]!;
      if (state === 'none' || state === 'barley') continue;
      const shape = this.shapeOf(state);
      if (shape.bulb <= 0) continue;
      const sw = this.sweeping.get(row);
      for (let c = 0; c < shape.columns; c++) {
        for (let j = 0; j < shape.perColumn; j++) {
          if (this.removed.has(`${row}:${c}:${j}`)) continue;
          const p = plantPosition(row, c, shape.columns, j, shape.perColumn, new Vector3());
          const f = sw ? sweepScale(p.x, sw.k) : 1;
          if (f <= 0.001) continue;
          list.push({ p, s: 0.075 * shape.bulb * f * (0.85 + rand(row * 97 + j, 7) * 0.3) });
          total++;
        }
      }
    }
    if (total === 0) {
      if (this.bulbs) this.bulbs.visible = false;
      return;
    }
    if (!this.bulbs || this.bulbs.instanceMatrix.count < total) {
      this.bulbs?.removeFromParent();
      this.bulbs?.dispose();
      this.bulbs = new InstancedMesh(this.bulbGeometry, this.bulbMaterial, ROW_COUNT * 2 * PLANTS_PER_COLUMN);
      this.bulbs.name = 'onion.bulb';
      this.bulbs.receiveShadow = true;
      this.bulbs.frustumCulled = false;
      this.group.add(this.bulbs);
    }
    let n = 0;
    for (const { p, s } of list) {
      this.m4.compose(this.v.set(p.x, p.y - s * 0.45, p.z), this.q.identity(), this.s.set(s, s, s));
      this.bulbs.setMatrixAt(n++, this.m4);
    }
    this.bulbs.count = n;
    this.bulbs.instanceMatrix.needsUpdate = true;
    this.bulbs.visible = true;
  }

  private rebuildWeeds(): void {
    const level = this.weedLevel;
    if (level <= 0) {
      if (this.weeds) this.weeds.visible = false;
      return;
    }
    const per = 16;
    const furrows = ROW_COUNT + 1;
    if (!this.weeds) {
      this.weeds = new InstancedMesh(this.weedGeometry, this.weedMaterial, furrows * per);
      this.weeds.name = 'weed.clump';
      this.weeds.receiveShadow = true;
      this.weeds.frustumCulled = false;
      this.group.add(this.weeds);
    }
    let n = 0;
    for (let f = 0; f < furrows; f++) {
      const z = rowZ(1) - 0.25 + f * 0.5;
      for (let j = 0; j < per; j++) {
        const seed = f * 100 + j;
        const x = ROW_X_MIN + (ROW_X_MAX - ROW_X_MIN) * ((j + rand(seed, 11)) / per);
        const h = (0.1 + rand(seed, 12) * 0.22) * level;
        this.m4.compose(this.v.set(x, 0.02, z + (rand(seed, 13) - 0.5) * 0.12), this.q.setFromAxisAngle(this.s.set(0, 1, 0), rand(seed, 14) * 6.28), this.s.set(h * 1.4, h, h * 1.4));
        this.weeds.setMatrixAt(n++, this.m4);
      }
    }
    this.weeds.count = n;
    this.weeds.instanceMatrix.needsUpdate = true;
    this.weeds.visible = true;
  }

  /** 그려진 인스턴스 수(성능 측정용) */
  get instanceCount(): number {
    let n = 0;
    for (const sm of this.meshes.values()) n += sm.mesh.visible ? sm.mesh.count : 0;
    return n;
  }

  dispose(): void {
    for (const sm of this.meshes.values()) {
      sm.mesh.removeFromParent();
      sm.mesh.dispose();
      sm.material.dispose();
    }
    this.meshes.clear();
    this.bulbs?.dispose();
    this.weeds?.dispose();
    if (this.ownsGeometry) {
      this.leafGeometry.dispose();
      this.bulbGeometry.dispose();
      this.weedGeometry.dispose();
    }
    this.bulbMaterial.dispose();
    this.weedMaterial.dispose();
    this.group.removeFromParent();
  }
}

/** 쓸기 진행 k(0~1)에서 x 위치 포기의 크기(0~1). 앞머리 폭은 0.3 */
export function sweepScale(x: number, k: number): number {
  const t = (x - ROW_X_MIN) / (ROW_X_MAX - ROW_X_MIN);
  const front = k * 1.3 - 0.3;
  return Math.max(0, Math.min(1, (front - t) / 0.3 + 1));
}

function applyShapeToMaterial(m: MeshStandardMaterial, shape: Shape): void {
  m.color.set(shape.color);
  const u = m.userData as { tip: Color; tipStart: { value: number }; droop: { value: number } };
  u.tip.set(shape.tip);
  u.tipStart.value = shape.tipStart;
  u.droop.value = shape.droop;
}

/** 키트 원형을 높이 1·바닥 원점으로 정규화한 복사본 */
function normalizedGeometry(mesh: Mesh, unitHeight: boolean): BufferGeometry {
  const g = mesh.geometry.clone();
  // 양자화된 속성은 정규화 해제된 float로 바꿔 둔다(인스턴싱 셰이더가 position.y를 0~1로 쓴다).
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    if (a && (a.normalized || !(a.array instanceof Float32Array))) {
      const out = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) {
        out[i * 3] = a.getX(i);
        out[i * 3 + 1] = a.getY(i);
        out[i * 3 + 2] = a.getZ(i);
      }
      g.setAttribute(name, new BufferAttribute(out, 3));
    }
  }
  mesh.updateWorldMatrix(true, false);
  g.applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  if (unitHeight) g.scale(1 / h, 1 / h, 1 / h);
  g.computeBoundingSphere();
  return g;
}
