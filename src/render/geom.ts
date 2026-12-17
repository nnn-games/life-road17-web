// 코드로 만드는 키트풍 형상. 여러 부품을 꼭짓점 색으로 칠해 메시 하나로 병합한다(드로 콜 절약).
// 키트 GLB와 같은 규칙: 모서리 둥글림, 위치 해시로 정한 작은 흔들림, 면 명도 흩뜨림, 바닥 쪽 AO, 상자 투영 UV(1 m = 0.5 반복).
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KIT_UV_REPEAT, PAL, type PalName } from './materials.ts';

export { KIT_UV_REPEAT };

export type V3 = readonly [number, number, number];

export interface PartOptions {
  /** 오일러 회전(라디안, XYZ) */
  readonly rot?: V3;
  /** 균일하지 않은 축척(구·원기둥 찌그러뜨리기) */
  readonly scale?: V3;
  /** 바닥 AO 세기(0~1). 기본 0.18 */
  readonly ao?: number;
  /** 흔들림 비율(크기 대비). 기본 0.008 */
  readonly jitter?: number;
}

function hash3(x: number, y: number, z: number): number {
  // 위치 해시(같은 위치의 꼭짓점은 같은 흔들림 → 이음매 없음)
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function colorOf(c: PalName | string): Color {
  return new Color(Object.hasOwn(PAL, c) ? PAL[c as PalName] : c);
}

/** 부품을 모아 꼭짓점 색 메시 하나로 만든다. */
export class PartsBuilder {
  private readonly parts: BufferGeometry[] = [];

  /** 둥근 상자. size는 폭·높이·깊이, pos는 중심 */
  box(size: V3, pos: V3, color: PalName | string, opts: PartOptions & { readonly round?: number } = {}): this {
    const r = Math.min(opts.round ?? 0.025, Math.min(...size) * 0.45);
    const g = r > 0.002 ? new RoundedBoxGeometry(size[0], size[1], size[2], 2, r) : new RoundedBoxGeometry(size[0], size[1], size[2], 1, 0.001);
    return this.add(g, pos, color, opts);
  }

  cyl(radiusTop: number, radiusBottom: number, height: number, pos: V3, color: PalName | string, opts: PartOptions & { readonly seg?: number } = {}): this {
    return this.add(new CylinderGeometry(radiusTop, radiusBottom, height, opts.seg ?? 10, 1), pos, color, opts);
  }

  cone(radius: number, height: number, pos: V3, color: PalName | string, opts: PartOptions & { readonly seg?: number } = {}): this {
    return this.add(new ConeGeometry(radius, height, opts.seg ?? 8, 1), pos, color, opts);
  }

  sphere(radius: number, pos: V3, color: PalName | string, opts: PartOptions & { readonly seg?: number } = {}): this {
    const seg = opts.seg ?? 10;
    return this.add(new SphereGeometry(radius, seg, Math.max(4, Math.round(seg * 0.7))), pos, color, opts);
  }

  /** 얇은 판(위를 보는 평면). 양면 재질과 함께 쓴다. */
  plane(w: number, d: number, pos: V3, color: PalName | string, opts: PartOptions = {}): this {
    const g = new PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    return this.add(g, pos, color, opts);
  }

  get count(): number {
    return this.parts.length;
  }

  private add(g: BufferGeometry, pos: V3, color: PalName | string, opts: PartOptions): this {
    const m = new Matrix4().compose(
      new Vector3(...pos),
      new Quaternion().setFromEuler(new Euler(...(opts.rot ?? [0, 0, 0]))),
      new Vector3(...(opts.scale ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    // 색·AO·흔들림
    const p = g.getAttribute('position');
    const base = colorOf(color);
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const sizeY = Math.max(0.001, bb.max.y - bb.min.y);
    const maxDim = Math.max(bb.max.x - bb.min.x, sizeY, bb.max.z - bb.min.z);
    const jitter = (opts.jitter ?? 0.008) * maxDim;
    const ao = opts.ao ?? 0.18;
    const colors = new Float32Array(p.count * 3);
    const tmp = new Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const h = hash3(x, y, z);
      if (jitter > 0) {
        p.setXYZ(i, x + (h - 0.5) * jitter, y + (hash3(z, x, y) - 0.5) * jitter, z + (hash3(y, z, x) - 0.5) * jitter);
      }
      const up = (y - bb.min.y) / sizeY;
      const shade = (1 - ao * (1 - Math.min(1, up * 2.2))) * (0.96 + h * 0.08);
      tmp.copy(base).multiplyScalar(shade);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.computeVertexNormals();
    this.parts.push(g);
    return this;
  }

  /** 병합한 형상(상자 투영 UV 포함). 부품이 없으면 빈 형상 */
  build(): BufferGeometry {
    const list = this.parts;
    // 색·법선·위치만 남기고 UV는 다시 만든다.
    for (const g of list) {
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    }
    const indexed = list.every((g) => g.index);
    const merged = mergeGeometries(indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g)), false) ?? new BufferGeometry();
    for (const g of list) g.dispose();
    this.parts.splice(0);
    boxProjectUv(merged);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }
}

/** 상자 투영 UV(1 m = 0.5 반복, 키트와 같은 부호화). 붓결 질감을 텍셀 밀도 일정하게 입힌다. */
export function boxProjectUv(g: BufferGeometry, metersPerRepeat = 2): void {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  if (!p || !n) return;
  const uv = new Float32Array(p.count * 2);
  const k = 1 / metersPerRepeat;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = p.getX(i);
      v = p.getZ(i);
    } else if (ax >= az) {
      u = p.getZ(i);
      v = p.getY(i);
    } else {
      u = p.getX(i);
      v = p.getY(i);
    }
    uv[i * 2] = 0.5 + (u * k) / KIT_UV_REPEAT;
    uv[i * 2 + 1] = 0.5 + (v * k) / KIT_UV_REPEAT;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
}
