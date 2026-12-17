// 1장 무대: 렌더러·밭·조명·따라가는 카메라·부딪힘·길찾기·프레임 순서. 이야기 진행은 chapter.ts가 맡는다.
// createWorld()는 WebGL 확인을 마친 뒤에만 부른다(main.ts). 소리는 앱의 AudioDirector(StageSoundSink)로만 낸다.
import {
  BoxGeometry, DirectionalLight, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, type Object3D, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace,
  Vector3, WebGLRenderer,
} from 'three';
import type { StageSoundSink } from '../app/contracts.ts';
import { AssetSource } from '../render/assets.ts';
import { EnvController } from '../render/env.ts';
import { FarmStage } from '../render/farm.ts';
import { PartsBuilder } from '../render/geom.ts';
import { AssetLoader } from '../render/loader.ts';
import { createSharedMaterials } from '../render/materials.ts';
import { ParkController } from '../render/park.ts';
import { AmbientField, ParticlePool } from '../render/particles.ts';
import { SkyBackdrop } from '../render/sky.ts';
import { lerp, Timeline } from '../render/timeline.ts';
import { clampDelta, GAME_CONTEXT_ATTRIBUTES, pixelRatioFor } from '../render/viewport.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}
type Circle = readonly [x: number, z: number, r: number];

interface Shot {
  readonly target: Vector3;
  az: number;
  el: number;
  dist: number;
}

/** 건물·작업대·원두막·모종 상자 [x0, x1, z0, z1] */
const BOXES: readonly (readonly [number, number, number, number])[] = [
  [-5.9, -2.9, -4, -2.05],
  [-3.75, -2.85, -1.85, -1.4],
  [-2.45, -0.55, -4, -2.45],
  // 창고와 저온 창고 사이 틈(건물 뒤로 빠지지 않게)
  [-2.95, -2.4, -4, -2.3],
  [3.4, 6, -4, -2.3],
  [4.05, 5.6, -0.65, 0.85],
  [-3.85, -0.35, 2.68, 3.02],
];
const R = 0.2;
const X_MIN = -5.4;
const X_MAX = 5.4;
const Z_MIN = -3.5;
const Z_MAX = 3.6;
const CELL = 0.2;
const COLS = Math.round((X_MAX - X_MIN) / CELL) + 1;
const ROWS = Math.round((Z_MAX - Z_MIN) / CELL) + 1;
const STRAW_CAP = 900;
const GRAIN_CAP = 1300;
const COVER_CAP = 900;

export function createWorld(canvas: HTMLCanvasElement, sound: StageSoundSink) {
  const assetBase = `${import.meta.env.BASE_URL}assets/`;
  const renderer = new WebGLRenderer({ canvas, ...GAME_CONTEXT_ATTRIBUTES });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 90);
  const sky = new SkyBackdrop();
  const ambient = new AmbientField();
  const particles = new ParticlePool();
  // 환경 조명만으로는 인물 얼굴이 어두워 카메라 쪽에서 약한 빛을 더한다.
  const fill = new DirectionalLight('#ffe3bd', 1.1);
  scene.add(sky.mesh, ambient.points, particles.points, fill, fill.target);
  const materials = createSharedMaterials();
  const loader = new AssetLoader(assetBase, materials);
  const assets = new AssetSource(loader, materials);
  const env = new EnvController({ scene, renderer, sky, ambient, loader, materials });
  const farm = new FarmStage({ assets, loader, materials });
  const park = new ParkController({ loader, materials, sound });
  scene.add(farm.root, park.root);
  const timeline = new Timeline();

  // ── 흙 위에 남는 것: 퇴비 짚 부스러기와 비료 알갱이. 종류마다 InstancedMesh 하나에 용량을 미리 잡는다.
  const bitGeo = new BoxGeometry(1, 1, 1);
  const strawMat = new MeshStandardMaterial({ color: '#7d6136', roughness: 1 });
  const grainMat = new MeshStandardMaterial({ color: '#fffaf0', roughness: 1 });
  const coverMat = new MeshStandardMaterial({ color: '#d8bf86', roughness: 1 });
  const straw = new InstancedMesh(bitGeo, strawMat, STRAW_CAP);
  const grain = new InstancedMesh(bitGeo, grainMat, GRAIN_CAP);
  const cover = new InstancedMesh(bitGeo, coverMat, COVER_CAP);
  for (const m of [straw, grain, cover]) {
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
  }
  const tmpM = new Matrix4();
  const tmpV = new Vector3();
  const tmpS = new Vector3();
  /** 이랑 z 줄에 부스러기를 뿌린다. 같은 씨앗이면 같은 모양(이어 하기에서 다시 그릴 때) */
  /** compost: 짚 부스러기, fertilizer: 흰 알갱이, cover: 보리를 덮은 옅은 짚 */
  function scatter(z: number, kind: 'compost' | 'fertilizer' | 'cover', seed: number): void {
    const mesh = kind === 'compost' ? straw : kind === 'cover' ? cover : grain;
    const cap = kind === 'compost' ? STRAW_CAP : kind === 'cover' ? COVER_CAP : GRAIN_CAP;
    const n = kind === 'compost' ? 55 : kind === 'cover' ? 260 : 160;
    let r = (seed * 9301 + 49297) % 233280;
    const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n && mesh.count < cap; i++) {
      const off = (rnd() - 0.5) * (kind === 'cover' ? 0.36 : 0.3);
      tmpV.set((rnd() - 0.5) * 6.2, 0.15 - Math.abs(off) * 0.35, z + off);
      if (kind === 'compost') tmpS.set(0.03 + rnd() * 0.04, 0.01, 0.012);
      else if (kind === 'cover') tmpS.set(0.06 + rnd() * 0.06, 0.008, 0.01);
      else tmpS.set(0.024, 0.02, 0.024);
      tmpM.makeRotationY(rnd() * 3.14).scale(tmpS).setPosition(tmpV);
      mesh.setMatrixAt(mesh.count++, tmpM);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  function clearScatter(): void {
    straw.count = 0;
    grain.count = 0;
    cover.count = 0;
  }

  // ── 손에 들거나 등에 진 짐. 처음 한 번 만들어 다시 쓴다.
  const loads = new Map<string, Object3D>();
  function makeLoad(item: 'fertilizer' | 'compost' | 'fork' | 'barley' | 'tray'): Object3D {
    const have = loads.get(item);
    if (have) return have;
    let o: Object3D;
    if (item === 'barley') o = assets.instance('prop.barley-basket');
    else if (item === 'tray') o = assets.instance('prop.seedling-tray');
    else {
      const b = new PartsBuilder();
      if (item === 'fertilizer') {
        b.box([0.52, 0.2, 0.32], [0, 0, 0], '#e9e2d0', { round: 0.07 });
        b.box([0.22, 0.21, 0.33], [0, 0, 0], '#5d8a63', { round: 0.05 });
      } else if (item === 'fork') {
        b.box([0.035, 1.25, 0.035], [0, 0.1, 0], '#8a6342');
        for (const x of [-0.09, -0.03, 0.03, 0.09]) b.box([0.016, 0.26, 0.016], [x, -0.62, 0], '#5b5c5e');
        b.box([0.22, 0.03, 0.03], [0, -0.49, 0], '#5b5c5e');
      } else {
        // 지게: 등에 붙는 두 기둥과 가로대, 그 위에 퇴비를 담은 소쿠리
        for (const x of [-0.16, 0.16]) b.box([0.045, 1.05, 0.045], [x, -0.08, 0.02], '#7b573f');
        for (const y of [-0.42, -0.1, 0.22]) b.box([0.36, 0.035, 0.035], [0, y, 0.02], '#6b4a34');
        b.box([0.5, 0.24, 0.4], [0, 0.12, -0.2], '#a8834f', { round: 0.08 });
        b.sphere(0.24, [0, 0.26, -0.2], '#3f2c21', { scale: [1.0, 0.45, 0.78], jitter: 0.15 });
        b.sphere(0.1, [0.08, 0.36, -0.16], '#8d7040', { scale: [1.4, 0.4, 1], jitter: 0.25 });
      }
      const m = new Mesh(b.build(), materials.kit);
      m.castShadow = true;
      o = m;
    }
    loads.set(item, o);
    return o;
  }

  function puff(at: Vector3, color: string, n: number, spread: number, up = 1.2, size = 0.035): void {
    particles.emit(n, (_i, p) => {
      p.x = at.x + (Math.random() - 0.5) * spread;
      p.y = at.y;
      p.z = at.z + (Math.random() - 0.5) * 0.8;
      p.vx = (Math.random() - 0.5) * 0.8;
      p.vy = up * Math.random();
      p.vz = (Math.random() - 0.5) * 0.5;
      p.life = 0.7 + Math.random() * 0.4;
      p.size = size;
      p.grow = 1;
      p.color = color;
      p.alpha = 0.95;
      p.gravity = 2.8;
      p.drag = 0;
      p.floor = 0.1;
    });
  }

  // ── 카메라 ──────────────────────────────────────────
  const follow: Shot = { target: new Vector3(0, 0.8, 0), az: 18, el: 31, dist: 9.2 };
  const view: Shot = { target: new Vector3(-0.5, 1, 0), az: 34, el: 16, dist: 17 };
  let shot: Shot | null = null;
  let reduced = false;
  let cut = false;
  /** 세로로 긴 화면일수록 1. 멀리서 보고, 그림을 아래로 내려 땅 끝이 덜 보이게 한다. */
  let tall = 0;
  const DROP = 0.17;
  let width = 1;
  let height = 1;

  /** 대화·장면용 구도. free()를 부르면 다시 인물을 따라간다. 움직임 줄이기에서는 바로 자른다. */
  function frameOn(at: Vector3, az = view.az, dist = 5.2, el = 17): void {
    shot = { target: at.clone(), az, el, dist };
    if (reduced) cut = true;
  }
  function free(): void {
    shot = null;
    if (reduced) cut = true;
  }

  function updateCamera(dt: number): void {
    const p = park.position;
    // 오른쪽 원두막·이웃집에 가리지 않게 걷는 자리에 따라 방위를 돌리되, 무대 밖 빈 곳이 보이지 않게 묶는다.
    follow.target.set(Math.max(-3.2, Math.min(3.2, p.x * 0.85)), 0.75, Math.max(-1.6, Math.min(1.4, p.z * 0.8 - 0.2)));
    follow.az = Math.max(-4, Math.min(34, 16 - p.x * 5));
    const to = shot ?? follow;
    const k = cut ? 1 : 1 - Math.exp(-dt * (shot ? 2.6 : 3.4));
    cut = false;
    view.target.lerp(to.target, k);
    view.az = lerp(view.az, to.az, k);
    // 세로 화면은 조금 더 내려다보아 하늘이 화면 절반을 차지하지 않게 한다.
    view.el = lerp(view.el, to.el + 9 * tall, k);
    view.dist = lerp(view.dist, to.dist * (1 + 0.6 * tall), k);
    const a = (view.az * Math.PI) / 180;
    const e = (view.el * Math.PI) / 180;
    camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(view.dist).add(view.target);
    camera.lookAt(view.target);
    camera.updateMatrixWorld();
    fill.position.copy(camera.position);
    fill.target.position.copy(view.target);
  }

  const projV = new Vector3();
  /** 월드 좌표 → 캔버스 CSS px */
  function project(v: Vector3): Point {
    const q = projV.copy(v).project(camera);
    return { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
  }
  /** 캔버스 CSS px → 땅(y=0) 위의 점. 하늘을 가리키면 null */
  const rayO = new Vector3();
  const rayD = new Vector3();
  function groundAt(x: number, y: number): Vector3 | null {
    rayO.setFromMatrixPosition(camera.matrixWorld);
    rayD.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(rayO).normalize();
    if (rayD.y > -1e-4) return null;
    const t = -rayO.y / rayD.y;
    return new Vector3(rayO.x + rayD.x * t, 0, rayO.z + rayD.z * t);
  }

  // ── 부딪힘·길찾기 ───────────────────────────────────
  function collide(p: Vector3, circles: readonly Circle[]): void {
    for (const [x0, x1, z0, z1] of BOXES) {
      const left = p.x - (x0 - R);
      const right = x1 + R - p.x;
      const back = p.z - (z0 - R);
      const front = z1 + R - p.z;
      if (left <= 0 || right <= 0 || back <= 0 || front <= 0) continue;
      const m = Math.min(left, right, back, front);
      if (m === left) p.x -= left;
      else if (m === right) p.x += right;
      else if (m === back) p.z -= back;
      else p.z += front;
    }
    for (const [cx, cz, r] of circles) {
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d < r + R && d > 0.001) {
        const k = (r + R) / d;
        p.x = cx + (p.x - cx) * k;
        p.z = cz + (p.z - cz) * k;
      }
    }
    p.x = Math.max(X_MIN, Math.min(X_MAX, p.x));
    p.z = Math.max(Z_MIN, Math.min(Z_MAX, p.z));
  }

  const cellX = (i: number) => X_MIN + (i % COLS) * CELL;
  const cellZ = (i: number) => Z_MIN + Math.floor(i / COLS) * CELL;
  const probe = new Vector3();
  const openAt = (x: number, z: number, circles: readonly Circle[]) => {
    collide(probe.set(x, 0, z), circles);
    return Math.hypot(probe.x - x, probe.z - z) < 0.03;
  };
  /** 건물·상자만으로 정한 통과 격자(한 번만 만든다). 움직이는 원은 찾을 때 따로 본다. */
  const staticFree = Uint8Array.from({ length: COLS * ROWS }, (_, i) => (openAt(cellX(i), cellZ(i), []) ? 1 : 0));
  const cellOf = (x: number, z: number) =>
    Math.max(0, Math.min(COLS - 1, Math.round((x - X_MIN) / CELL))) + COLS * Math.max(0, Math.min(ROWS - 1, Math.round((z - Z_MIN) / CELL)));
  const prev = new Int32Array(COLS * ROWS);
  const queue = new Int32Array(COLS * ROWS);

  /** 눌러서 걷기용 길찾기(격자 너비 우선, 목표 칸에 닿으면 멈춘다). 갈 수 없으면 가장 가까운 곳까지 간다. */
  function findPath(from: Vector3, to: Vector3, circles: readonly Circle[]): Vector3[] {
    const blocked = (i: number) => {
      if (!staticFree[i]) return true;
      const x = cellX(i);
      const z = cellZ(i);
      for (const [cx, cz, r] of circles) if (Math.hypot(x - cx, z - cz) < r + R) return true;
      return false;
    };
    prev.fill(-2);
    const start = cellOf(from.x, from.z);
    const goal = cellOf(to.x, to.z);
    prev[start] = -1;
    queue[0] = start;
    let head = 0;
    let tail = 1;
    let best = start;
    let bestD = Infinity;
    while (head < tail) {
      const i = queue[head++]!;
      const d = Math.hypot(cellX(i) - to.x, cellZ(i) - to.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
      if (i === goal) break;
      const x = i % COLS;
      if (x > 0 && prev[i - 1] === -2 && !blocked(i - 1)) (prev[i - 1] = i), (queue[tail++] = i - 1);
      if (x < COLS - 1 && prev[i + 1] === -2 && !blocked(i + 1)) (prev[i + 1] = i), (queue[tail++] = i + 1);
      if (i >= COLS && prev[i - COLS] === -2 && !blocked(i - COLS)) (prev[i - COLS] = i), (queue[tail++] = i - COLS);
      if (i < COLS * (ROWS - 1) && prev[i + COLS] === -2 && !blocked(i + COLS)) (prev[i + COLS] = i), (queue[tail++] = i + COLS);
    }
    const cells: Vector3[] = [];
    for (let i = best; i !== -1; i = prev[i]!) cells.unshift(new Vector3(cellX(i), 0, cellZ(i)));
    if (bestD < CELL && openAt(to.x, to.z, circles)) cells.push(new Vector3(to.x, 0, to.z));
    // 곧게 갈 수 있는 구간은 한 번에 잇는다.
    const clear = (a: Vector3, b: Vector3) => {
      const n = Math.ceil(a.distanceTo(b) / 0.15);
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        if (!openAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, circles)) return false;
      }
      return true;
    };
    const path: Vector3[] = [];
    let here = new Vector3(from.x, 0, from.z);
    let k = 0;
    while (k < cells.length) {
      let far = k;
      for (let j = cells.length - 1; j > k; j--)
        if (clear(here, cells[j]!)) {
          far = j;
          break;
        }
      here = cells[far]!;
      path.push(here);
      k = far + 1;
    }
    return path;
  }

  // ── 프레임 ──────────────────────────────────────────
  function resize(): void {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(pixelRatioFor(devicePixelRatio));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    tall = Math.max(0, Math.min(1, (1.25 / camera.aspect - 1) / 1.5));
    camera.setViewOffset(width, height, 0, -DROP * tall * height, width, height);
    camera.updateProjectionMatrix();
    const h = height * renderer.getPixelRatio();
    particles.setViewportHeight(h);
    ambient.setViewportHeight(h);
  }
  addEventListener('resize', resize);
  const dprQuery = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
  dprQuery.addEventListener('change', resize);
  resize();

  let lost = false;
  const lostListeners = new Set<(lost: boolean) => void>();
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    for (const f of lostListeners) f(true);
  };
  const onRestored = () => {
    lost = false;
    resize();
    for (const f of lostListeners) f(false);
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  let running = false;
  /** 메뉴가 열린 동안 시간표·인물·입자를 멈춘다(그림은 계속 그린다). */
  let paused = false;
  /**
   * 프레임 순서: 시간표 → 입력·진행(update) → 인물·입자 → 카메라 → DOM 겹층(late, 이 프레임 카메라로 투영) → 렌더
   */
  function startLoop(update: (dt: number) => void, late: (dt: number) => void): void {
    let last = performance.now();
    running = true;
    renderer.setAnimationLoop((t: number) => {
      const dt = clampDelta((t - last) / 1000);
      last = t;
      if (lost) return;
      const step = paused ? 0 : dt;
      timeline.update(step);
      update(step);
      park.update(step);
      particles.update(step);
      ambient.update(step);
      updateCamera(step);
      late(step);
      const pr = renderer.getPixelRatio();
      const H = height * pr;
      const slope = Math.tan((view.el * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360);
      sky.layout(width * pr, H, H * (Math.min(0.72, 0.5 + 0.12 * slope) - DROP * tall), view.target.x / 10 + (view.az - 16) / 50);
      renderer.render(scene, camera);
    });
  }

  return {
    renderer, scene, camera, sky, particles, ambient, materials, loader, assets, env, farm, park, timeline, view,
    scatter, clearScatter, makeLoad, puff, frameOn, free, project, groundAt, collide, findPath, startLoop,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    get running() {
      return running;
    },
    get paused() {
      return paused;
    },
    set paused(v: boolean) {
      paused = v;
    },
    setReducedMotion(on: boolean): void {
      reduced = on;
      env.setReducedMotion(on);
      particles.density = on ? 0.15 : 1;
      if (on) cut = true;
    },
    /** 카메라를 곧바로 목표 구도에 놓는다(장면 전환·이어 하기). */
    snap(): void {
      cut = true;
    },
    onContextLost(f: (lost: boolean) => void): () => void {
      lostListeners.add(f);
      return () => lostListeners.delete(f);
    },
    /** 확정 연출에서 처음 쓰는 재질을 미리 컴파일한다. 숨긴 것은 잠시 보이게 한 뒤 되돌린다. */
    async precompile(hidden: readonly Object3D[]): Promise<void> {
      const was = hidden.map((o) => o.visible);
      for (const o of hidden) o.visible = true;
      updateCamera(1);
      try {
        await renderer.compileAsync(scene, camera);
      } finally {
        hidden.forEach((o, i) => (o.visible = was[i]!));
      }
    },
    dispose(): void {
      renderer.setAnimationLoop(null);
      running = false;
      removeEventListener('resize', resize);
      dprQuery.removeEventListener('change', resize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      timeline.skipAll();
      farm.dispose();
      park.dispose();
      sky.dispose();
      particles.dispose();
      ambient.dispose();
      bitGeo.dispose();
      strawMat.dispose();
      grainMat.dispose();
      coverMat.dispose();
      renderer.dispose();
    },
  };
}

export type World = ReturnType<typeof createWorld>;
