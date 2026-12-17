// render-events-b(6~10번 사건·일쉼 창·결말) 공용 도우미. 기본 내보내기가 없으므로 연출 모듈로 등록되지 않는다.
// 키트 노드 정리(숨김·상태·LOD), 상태 자식 고르기, 캔버스 면, 코드 도형, 자원 묶음을 맡는다.
import {
  CanvasTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { StageContext, V3 } from '../../api.ts';
import { findById } from '../../farm.ts';
import { PartsBuilder } from '../../geom.ts';
import { stableId } from '../../loader.ts';

export type Disposable = { dispose(): void };
/** 자원을 맡기는 함수(ctx.own 또는 창·결말의 자체 묶음) */
export type Own = <T extends Disposable>(resource: T) => T;

/** 창·결말처럼 사건 수명 밖에서 쓰는 자원 묶음 */
export class Bin {
  private readonly items: Disposable[] = [];
  readonly own: Own = (r) => {
    this.items.push(r);
    return r;
  };
  dispose(): void {
    for (const r of this.items.splice(0)) {
      try {
        r.dispose();
      } catch {
        // 이미 해제된 자원
      }
    }
  }
}

/**
 * 키트 노드 정리. 런타임 로더가 아직 extras.hidden·기본이 아닌 상태·lod ≥ 1 노드를 숨기지 않으므로 여기서 숨긴다.
 * (docs/assets/02-asset-list.md 3절 반출 규칙)
 */
export function prep<T extends Object3D>(obj: T): T {
  obj.traverse((o) => {
    const u = o.userData as { hidden?: unknown; state?: unknown; default?: unknown; lod?: unknown };
    if (u.hidden === true) o.visible = false;
    if (typeof u.state === 'string' && u.default !== true) o.visible = false;
    if (typeof u.lod === 'number' && u.lod >= 1) o.visible = false;
  });
  return obj;
}

/** 작은 소품은 그림자를 드리우지 않는다(그림자 패스 드로 콜 절약). 크기가 손바닥만 한 것에만 쓴다. */
export function noShadow<T extends Object3D>(obj: T): T {
  obj.traverse((o) => {
    o.castShadow = false;
  });
  return obj;
}

/** 키트 ID로 하위 노드 찾기 */
export function sub(root: Object3D | null | undefined, id: string): Object3D | null {
  return root ? findById(root, id) : null;
}

/** 직속 자식 중 userData.state가 있는 것 하나만 보이게 한다. */
export function showState(root: Object3D | null | undefined, state: string): boolean {
  if (!root) return false;
  let found = false;
  for (const c of root.children) {
    const s = c.userData.state;
    if (typeof s !== 'string') continue;
    c.visible = s === state;
    if (c.visible) found = true;
  }
  return found;
}

/** 물체 ID */
export const idOf = (o: Object3D): string => stableId(o);

/** 부품으로 만든 메시 하나(공용 키트 재질) */
export function partsMesh(own: Own, ctx: StageContext, name: string, build: (b: PartsBuilder) => void, opts: { double?: boolean; cast?: boolean } = {}): Mesh {
  const b = new PartsBuilder();
  build(b);
  const m = new Mesh(own(b.build()), opts.double ? ctx.materials.kitDouble : ctx.materials.kit);
  m.name = name;
  m.userData.id = name;
  m.castShadow = opts.cast ?? false;
  m.receiveShadow = true;
  return m;
}

export interface Surface {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  readonly material: MeshStandardMaterial;
  /** 다시 그린 뒤 부른다. */
  update(): void;
}

/**
 * 키트의 캔버스 면(extras.canvas, uv 'unit')에 그림을 입힌다. glTF UV는 v 0이 위이므로 flipY를 끈다.
 * 글자는 굽지 않는다(그림·획만).
 */
export function surface(
  own: Own,
  node: Object3D | null | undefined,
  px: readonly [number, number],
  opts: { emissive?: string; emissiveIntensity?: number; exclude?: Object3D | null } = {},
): Surface | null {
  if (!node || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = px[0];
  canvas.height = px[1];
  const g = canvas.getContext('2d');
  if (!g) return null;
  const texture = own(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  const material = own(
    new MeshStandardMaterial({
      map: texture,
      roughness: 0.95,
      metalness: 0,
      side: DoubleSide,
      ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.25, emissiveMap: texture } : {}),
    }),
  );
  const skip = new Set<Object3D>();
  opts.exclude?.traverse((o) => skip.add(o));
  node.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && !skip.has(m)) m.material = material;
  });
  return {
    canvas,
    g,
    w: px[0],
    h: px[1],
    material,
    update: () => {
      texture.needsUpdate = true;
    },
  };
}

/** 손으로 그은 듯 흔들리는 선 */
export function wobbleLine(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, amp = 1.6): void {
  g.beginPath();
  g.moveTo(x0, y0);
  const n = 7;
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const j = k < n ? Math.sin(seed * 12.9 + k * 2.3) * amp : 0;
    g.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + j);
  }
  g.stroke();
}

/** 종이 바탕(얼룩 테두리) */
export function paper(g: CanvasRenderingContext2D, w: number, h: number, color = '#f3e3c4'): void {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120, 90, 60, 0.3)';
  g.lineWidth = Math.max(2, w * 0.02);
  g.strokeRect(1, 1, w - 2, h - 2);
}

/** 물체의 월드 위치 */
export function worldOf(o: Object3D, local: V3 = [0, 0, 0]): Vector3 {
  o.updateWorldMatrix(true, false);
  return o.localToWorld(new Vector3(local[0], local[1], local[2]));
}

/** 월드 점 → 무대 뿌리 좌표 */
export function toStage(ctx: StageContext, world: Vector3): Vector3 {
  ctx.stageRoot.updateWorldMatrix(true, false);
  return ctx.stageRoot.worldToLocal(world.clone());
}

/** 빈 묶음 */
/**
 * 움직이지 않는 흔적 더미의 드로 콜을 줄인다. items의 보이는 메시를 같은 기하·재질끼리 InstancedMesh 하나로 합쳐
 * 첫 물체의 부모 아래 묶음(name)으로 넣고 원래 물체는 뗀다. 기하·재질은 에셋 캐시와 공유하므로 인스턴스 행렬만 own에 맡긴다.
 * 합친 뒤에는 개별 물체를 움직일 수 없으므로 흔적(정지 상태)에만 쓴다.
 */
export function mergeInstances(own: Own, items: readonly Object3D[], name: string): Group {
  const out = group(name);
  const parent = items[0]?.parent;
  if (!parent) return out;
  parent.add(out);
  parent.updateMatrixWorld(true);
  const inv = new Matrix4().copy(parent.matrixWorld).invert();
  const buckets = new Map<string, Mesh[]>();
  for (const item of items) {
    item.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      for (let q: Object3D | null = m; q && q !== parent; q = q.parent) if (!q.visible) return;
      const key = `${m.geometry.uuid}|${m.material.uuid}`;
      const list = buckets.get(key);
      if (list) list.push(m);
      else buckets.set(key, [m]);
    });
  }
  const m4 = new Matrix4();
  for (const list of buckets.values()) {
    const first = list[0]!;
    const inst = own(new InstancedMesh(first.geometry, first.material, list.length));
    list.forEach((m, i) => inst.setMatrixAt(i, m4.multiplyMatrices(inv, m.matrixWorld)));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = first.castShadow;
    inst.receiveShadow = first.receiveShadow;
    inst.name = first.name;
    inst.renderOrder = first.renderOrder;
    inst.raycast = () => {};
    out.add(inst);
  }
  for (const item of items) item.removeFromParent();
  return out;
}

export function group(name: string): Group {
  const g = new Group();
  g.name = name;
  g.userData.id = name;
  return g;
}

/** 각도(도) → 라디안 */
export const rad = (deg: number): number => (deg * Math.PI) / 180;

/** 0~1 사이로 */
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
