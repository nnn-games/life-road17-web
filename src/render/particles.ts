// 입자. 한 Points(드로 콜 1)에 모든 일회성 입자를 담는 풀과, 환경 프리셋의 떠다니는 입자(먼지·포자·반딧불)를 둔다.
// 크기는 m 단위로 받아 직교 카메라의 화면 배율로 px을 정한다. 움직임 줄이기에서는 수를 15%로 줄이고 깜빡임을 끈다.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import type { AmbientParticleKind } from './presets.ts';

const vertex = /* glsl */ `
  attribute float size;
  attribute vec4 pcolor;
  uniform float viewportH;
  varying vec4 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4( position, 1.0 );
    gl_Position = projectionMatrix * mv;
    // 직교 카메라에서는 w = 1이라 값이 그대로이고, 원근 카메라에서는 거리만큼 작아진다.
    gl_PointSize = max( 1.0, size * projectionMatrix[1][1] * viewportH * 0.5 / gl_Position.w );
    vColor = pcolor;
  }
`;

const fragment = /* glsl */ `
  varying vec4 vColor;
  void main() {
    float d = length( gl_PointCoord - 0.5 );
    float a = vColor.a * smoothstep( 0.5, 0.15, d );
    if ( a < 0.004 ) discard;
    gl_FragColor = vec4( vColor.rgb, a );
    #include <colorspace_fragment>
  }
`;

function makeMaterial(additive: boolean): ShaderMaterial {
  return new ShaderMaterial({
    name: additive ? 'fx.points.add' : 'fx.points',
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    toneMapped: false,
    fog: false,
    uniforms: { viewportH: { value: 720 } },
  });
}

export interface ParticleInit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 수명(초) */
  life: number;
  /** 지름(m) */
  size: number;
  /** 끝 크기 배율 */
  grow: number;
  color: string;
  alpha: number;
  /** 중력 가속도(m/s², 아래로 양수) */
  gravity: number;
  /** 공기 저항(1/s) */
  drag: number;
  /** 바닥(y)에 닿으면 멈춘다. null이면 통과 */
  floor: number | null;
}

const DEFAULT_INIT: ParticleInit = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 0.05, grow: 1, color: '#ffffff', alpha: 1, gravity: 0, drag: 0, floor: null,
};

/** 일회성 입자 풀 */
export class ParticlePool {
  readonly points: Points;
  private readonly max: number;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly siz: Float32Array;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly base: Float32Array; // size, grow, alpha, gravity, drag, floor
  private readonly material: ShaderMaterial;
  private live = 0;
  private cursor = 0;
  /** 입자 수 배율(움직임 줄이기 0.15) */
  density = 1;
  private readonly tmp = new Color();

  constructor(max = 1200) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.siz = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1);
    this.life = new Float32Array(max).fill(0);
    this.base = new Float32Array(max * 6);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('pcolor', new BufferAttribute(this.col, 4));
    g.setAttribute('size', new BufferAttribute(this.siz, 1));
    this.material = makeMaterial(false);
    this.points = new Points(g, this.material);
    this.points.name = 'fx.pool';
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  get active(): number {
    return this.live;
  }

  setViewportHeight(px: number): void {
    this.material.uniforms.viewportH!.value = px;
  }

  /** n개를 낸다. init(i, p)로 각 입자를 채운다. 움직임 줄이기에서는 수가 줄어든다. */
  emit(n: number, init: (i: number, p: ParticleInit) => void): void {
    const count = Math.max(n > 0 ? 1 : 0, Math.round(n * this.density));
    for (let k = 0; k < count; k++) {
      const p: ParticleInit = { ...DEFAULT_INIT };
      init(k, p);
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = p.vx;
      this.vel[i * 3 + 1] = p.vy;
      this.vel[i * 3 + 2] = p.vz;
      this.age[i] = 0;
      this.life[i] = Math.max(0.05, p.life);
      this.tmp.set(p.color);
      this.col[i * 4] = this.tmp.r;
      this.col[i * 4 + 1] = this.tmp.g;
      this.col[i * 4 + 2] = this.tmp.b;
      this.col[i * 4 + 3] = 0;
      const b = i * 6;
      this.base[b] = p.size;
      this.base[b + 1] = p.grow;
      this.base[b + 2] = p.alpha;
      this.base[b + 3] = p.gravity;
      this.base[b + 4] = p.drag;
      this.base[b + 5] = p.floor === null ? -1e9 : p.floor;
      this.siz[i] = p.size;
    }
  }

  clear(): void {
    this.age.fill(1);
    this.life.fill(0);
    this.col.fill(0);
    this.live = 0;
    this.markDirty();
  }

  update(dt: number): void {
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const age = this.age[i]! + dt / life;
      if (age >= 1) {
        this.life[i] = 0;
        this.col[i * 4 + 3] = 0;
        this.siz[i] = 0;
        continue;
      }
      live++;
      this.age[i] = age;
      const b = i * 6;
      const drag = Math.max(0, 1 - this.base[b + 4]! * dt);
      const v = i * 3;
      this.vel[v] = this.vel[v]! * drag;
      this.vel[v + 1] = (this.vel[v + 1]! - this.base[b + 3]! * dt) * drag;
      this.vel[v + 2] = this.vel[v + 2]! * drag;
      this.pos[v] = this.pos[v]! + this.vel[v]! * dt;
      this.pos[v + 1] = this.pos[v + 1]! + this.vel[v + 1]! * dt;
      this.pos[v + 2] = this.pos[v + 2]! + this.vel[v + 2]! * dt;
      const floor = this.base[b + 5]!;
      if (this.pos[v + 1]! < floor) {
        this.pos[v + 1] = floor;
        this.vel[v] = 0;
        this.vel[v + 1] = 0;
        this.vel[v + 2] = 0;
      }
      // 처음 10% 나타나고 마지막 35% 사라진다.
      const fade = Math.min(1, age / 0.1) * Math.min(1, (1 - age) / 0.35);
      this.col[i * 4 + 3] = this.base[b + 2]! * fade;
      this.siz[i] = this.base[b]! * (1 + (this.base[b + 1]! - 1) * age);
    }
    if (live > 0 || this.live > 0) this.markDirty();
    this.live = live;
    this.points.visible = live > 0;
  }

  private markDirty(): void {
    const g = this.points.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('pcolor').needsUpdate = true;
    g.getAttribute('size').needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

interface AmbientSpec {
  readonly count: number;
  readonly color: string;
  readonly size: number;
  readonly alpha: number;
  /** 상자 범위(x, y, z 최소·최대) */
  readonly box: readonly [number, number, number, number, number, number];
  readonly drift: number;
  readonly blink: boolean;
  readonly additive: boolean;
}

const AMBIENT: Readonly<Record<Exclude<AmbientParticleKind, 'none'>, AmbientSpec>> = {
  dust: { count: 40, color: '#ffd8a0', size: 0.035, alpha: 0.55, box: [-5.5, 0.2, -3.5, 5.5, 2.6, 3.2], drift: 0.12, blink: false, additive: true },
  spore: { count: 60, color: '#e8ecd8', size: 0.03, alpha: 0.5, box: [-4, 0.1, -2, 4, 1.4, 2.8], drift: 0.08, blink: false, additive: false },
  'dry-dust': { count: 30, color: '#e8c98a', size: 0.04, alpha: 0.45, box: [-5.5, 0.05, -3, 5.5, 1.2, 3.2], drift: 0.25, blink: false, additive: false },
  firefly: { count: 12, color: '#e9ff8a', size: 0.06, alpha: 0.95, box: [2.6, 0.3, -1.4, 6, 2.0, 2.2], drift: 0.15, blink: true, additive: true },
  'frost-glint': { count: 50, color: '#f2f8ff', size: 0.025, alpha: 0.9, box: [-3.3, 0.08, -1.4, 3.3, 0.35, 2.4], drift: 0, blink: true, additive: true },
};

/** 환경 프리셋의 떠다니는 입자. 상자 안을 돌고 경계를 넘으면 반대편으로 돌아온다. */
export class AmbientField {
  readonly points: Points;
  private readonly max = 64;
  private readonly pos = new Float32Array(64 * 3);
  private readonly col = new Float32Array(64 * 4);
  private readonly siz = new Float32Array(64);
  private readonly phase = new Float32Array(64);
  private readonly materialNormal = makeMaterial(false);
  private readonly materialAdd = makeMaterial(true);
  private spec: AmbientSpec | null = null;
  private count = 0;
  private time = 0;
  private reduced = false;
  /** 0~1 전체 불투명도(환경 교차) */
  opacity = 1;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('pcolor', new BufferAttribute(this.col, 4));
    g.setAttribute('size', new BufferAttribute(this.siz, 1));
    this.points = new Points(g, this.materialNormal);
    this.points.name = 'fx.ambient';
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    this.points.visible = false;
  }

  setViewportHeight(px: number): void {
    this.materialNormal.uniforms.viewportH!.value = px;
    this.materialAdd.uniforms.viewportH!.value = px;
  }

  setKind(kind: AmbientParticleKind, reduced: boolean): void {
    this.reduced = reduced;
    this.spec = kind === 'none' ? null : AMBIENT[kind];
    const s = this.spec;
    if (!s) {
      this.count = 0;
      this.points.visible = false;
      return;
    }
    this.points.material = s.additive ? this.materialAdd : this.materialNormal;
    this.count = Math.min(this.max, Math.max(1, Math.round(s.count * (reduced ? 0.15 : 1))));
    const c = new Color(s.color);
    for (let i = 0; i < this.max; i++) {
      const on = i < this.count;
      this.pos[i * 3] = s.box[0] + Math.random() * (s.box[3] - s.box[0]);
      this.pos[i * 3 + 1] = s.box[1] + Math.random() * (s.box[4] - s.box[1]);
      this.pos[i * 3 + 2] = s.box[2] + Math.random() * (s.box[5] - s.box[2]);
      this.col[i * 4] = c.r;
      this.col[i * 4 + 1] = c.g;
      this.col[i * 4 + 2] = c.b;
      this.col[i * 4 + 3] = on ? s.alpha : 0;
      this.siz[i] = on ? s.size * (0.7 + Math.random() * 0.6) : 0;
      this.phase[i] = Math.random() * Math.PI * 2;
    }
    this.points.geometry.setDrawRange(0, this.count);
    this.points.visible = true;
    this.markDirty();
  }

  update(dt: number): void {
    const s = this.spec;
    if (!s || this.count === 0) return;
    this.time += dt;
    for (let i = 0; i < this.count; i++) {
      const ph = this.phase[i]!;
      if (s.drift > 0 && !this.reduced) {
        const v = i * 3;
        this.pos[v] = this.pos[v]! + Math.sin(this.time * 0.3 + ph) * s.drift * dt + s.drift * 0.4 * dt;
        this.pos[v + 1] = this.pos[v + 1]! + Math.cos(this.time * 0.45 + ph * 1.3) * s.drift * 0.6 * dt;
        this.pos[v + 2] = this.pos[v + 2]! + Math.sin(this.time * 0.25 + ph * 0.7) * s.drift * 0.5 * dt;
        if (this.pos[v]! > s.box[3]) this.pos[v] = s.box[0];
        if (this.pos[v + 1]! > s.box[4]) this.pos[v + 1] = s.box[1];
        if (this.pos[v + 1]! < s.box[1]) this.pos[v + 1] = s.box[4];
        if (this.pos[v + 2]! > s.box[5]) this.pos[v + 2] = s.box[2];
        if (this.pos[v + 2]! < s.box[2]) this.pos[v + 2] = s.box[5];
      }
      const blink = s.blink && !this.reduced ? Math.max(0, Math.sin(this.time * 1.7 + ph * 3)) ** 3 : 1;
      this.col[i * 4 + 3] = s.alpha * blink * this.opacity;
    }
    this.markDirty();
  }

  private markDirty(): void {
    const g = this.points.geometry;
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('pcolor').needsUpdate = true;
    g.getAttribute('size').needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.materialNormal.dispose();
    this.materialAdd.dispose();
  }
}
