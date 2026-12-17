// render-events-a(2~5번 사건, stage.market·stage.nursery, 해당 흔적)가 함께 쓰는 보조 함수.
// 기본 내보내기가 없어 자동 등록(registry.ts)에서 조용히 빠진다. 공용 엔진 파일을 고치지 않고 StageContext만 쓴다.
// 근거: docs/web/02-render.md 5절(사건 모듈), docs/assets/02-asset-list.md 3절(키트 규약: extras.state·hidden, 캔버스 판 UV).
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  ConeGeometry,
  DoubleSide,
  Matrix4,
  type Mesh,
  Mesh as MeshClass,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
  Box3,
} from 'three';
import type { StageContext, V3 } from '../api.ts';
import { PartsBuilder } from '../geom.ts';
import { imagePath, stableId } from '../loader.ts';
import { ease } from '../timeline.ts';

const DEG = Math.PI / 180;

// ───────────────────────── 키트 노드

/**
 * 키트 규약(02-asset-list 3절)에 맞춰 처음 상태를 정한다. GLB에는 보이는 채로 들어 있는
 * extras.hidden 노드와 기본이 아닌 상태 변형(extras.state, default 아님)을 숨긴다.
 */
export function prepKit<T extends Object3D>(root: T): T {
  root.traverse((o) => {
    const ud = o.userData as { hidden?: unknown; state?: unknown; default?: unknown };
    if (ud.hidden === true) o.visible = false;
    else if (o !== root && typeof ud.state === 'string' && ud.default !== true) o.visible = false;
  });
  return root;
}

/** ctx.add + prepKit */
export function kit(ctx: StageContext, id: string, at?: V3, opts?: { readonly rotY?: number; readonly scale?: number; readonly parent?: Object3D }): Object3D {
  return prepKit(ctx.add(id, at, opts));
}

/**
 * 키트 노드가 있으면 그 복제(prepKit), 없으면 코드로 만든 형상(공용 kit 재질)을 놓는다.
 * 흔적을 다시 그릴 때 그 칸의 사건이 해당 키트를 받지 않았어도 기본 도형 대체(fallbacks 기록) 대신 알아볼 모습을 둔다.
 */
export function kitOr(
  ctx: StageContext,
  id: string,
  at: V3,
  opts: { readonly rotY?: number; readonly scale?: number; readonly parent?: Object3D },
  build: (b: PartsBuilder) => PartsBuilder,
): Object3D {
  const probe = ctx.instance(id, { required: false });
  if (!isFallback(probe)) return prepKit(ctx.add(probe, at, opts));
  const m = new MeshClass(ctx.own(build(new PartsBuilder()).build()), ctx.materials.kit);
  m.name = id;
  m.userData.id = id;
  m.userData.parts = true;
  m.castShadow = true;
  m.receiveShadow = true;
  return ctx.add(m, at, opts);
}

/** 하위 노드 찾기(안정 ID) */
export function part(root: Object3D, id: string): Object3D | null {
  let found: Object3D | null = null;
  root.traverse((o) => {
    if (!found && stableId(o) === id) found = o;
  });
  return found;
}

/** '<ID>.<상태>' 변형 중 하나만 보인다(extras.state가 있는 자식). 찾았는지 돌려준다. */
export function showState(root: Object3D, state: string): boolean {
  const id = stableId(root);
  let found = false;
  root.traverse((o) => {
    const s = (o.userData as { state?: unknown }).state;
    if (o === root || typeof s !== 'string' || stableId(o) !== `${id}.${s}`) return;
    o.visible = s === state;
    if (o.visible) found = true;
  });
  return found;
}

/** 대체 도형(에셋 없음)인지 */
export function isFallback(obj: Object3D): boolean {
  return !!obj.userData.fallback;
}

/** 보이는 메시만 모은 월드 경계(Box3.setFromObject는 숨은 상태 변형까지 넣는다) */
export function visibleBox(obj: Object3D): Box3 {
  const box = new Box3();
  const tmp = new Box3();
  obj.updateWorldMatrix(true, true);
  const walk = (o: Object3D): void => {
    if (!o.visible) return;
    const m = o as Mesh;
    if (m.isMesh) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      box.union(tmp);
    }
    for (const c of o.children) walk(c);
  };
  walk(obj);
  return box;
}

/** 물체가 점을 바라보게(방위만) */
export function faceTo(obj: Object3D, x: number, z: number): void {
  obj.rotation.y = Math.atan2(x - obj.position.x, z - obj.position.z);
}

/** 방위(도) */
export function headingTo(from: V3 | Vector3, to: V3 | Vector3): number {
  const [fx, fz] = from instanceof Vector3 ? [from.x, from.z] : [from[0], from[2]];
  const [tx, tz] = to instanceof Vector3 ? [to.x, to.z] : [to[0], to[2]];
  return Math.atan2(tx - fx, tz - fz) / DEG;
}

export const v3 = (p: V3): Vector3 => new Vector3(p[0], p[1], p[2]);

// ───────────────────────── 나무 인형(kit-villagers)

/** 나무 인형 하나. 앞으로 숙일 수 있게 회전 순서를 YXZ로 둔다. variant는 npc.worker·npc.farmer의 a·b·c */
export function peg(ctx: StageContext, id: string, at: V3, rotY: number, variant?: string, parent?: Object3D): Object3D {
  const o = kit(ctx, id, at, { rotY, ...(parent ? { parent } : {}) });
  o.rotation.order = 'YXZ';
  if (variant) showState(o, variant);
  // 그림자 패스 그리기 호출을 줄인다: 몸통(가장 큰 메시)만 그림자를 드리운다(팔·모자는 받기만).
  let body: Mesh | null = null;
  let best = -1;
  o.traverse((c) => {
    const m = c as Mesh;
    if (!m.isMesh) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const r = m.geometry.boundingSphere!.radius * Math.max(m.scale.x, m.scale.y, m.scale.z);
    if (r > best) {
      best = r;
      body = m;
    }
  });
  o.traverse((c) => {
    const m = c as Mesh;
    if (m.isMesh) m.castShadow = m === body;
  });
  return o;
}

/** 인형 팔(어깨 원점). rotation.x 음수가 앞으로 든다. */
export function pegArm(o: Object3D, side: 'l' | 'r'): Object3D | null {
  return part(o, `${stableId(o)}.arm-${side}`);
}

/** 인형이 통통 뛰듯 걸어서 옮긴다(나무 인형다운 이동). 끝 위치는 정확히 to */
export async function hop(ctx: StageContext, o: Object3D, to: V3, seconds: number, opts: { readonly height?: number; readonly face?: boolean } = {}): Promise<void> {
  const from = o.position.clone();
  const target = v3(to);
  if (opts.face !== false && from.distanceTo(target) > 0.05) o.rotation.y = Math.atan2(target.x - from.x, target.z - from.z);
  const steps = Math.max(1, Math.round(from.distanceTo(target) / 0.28));
  const h = opts.height ?? 0.05;
  const armL = pegArm(o, 'l');
  const armR = pegArm(o, 'r');
  await ctx.tween(
    seconds,
    (k) => {
      o.position.lerpVectors(from, target, k);
      o.position.y = from.y + (k < 1 ? Math.abs(Math.sin(k * steps * Math.PI)) * h : 0);
      const swing = k < 1 ? Math.sin(k * steps * Math.PI) * 0.45 : 0;
      if (armL) armL.rotation.x = swing;
      if (armR) armR.rotation.x = -swing;
    },
    ease.linear,
  );
  o.position.copy(target);
  if (armL) armL.rotation.x = 0;
  if (armR) armR.rotation.x = 0;
}

/** 허리 숙이기(인형 전체를 발 기준으로 앞으로 기울임, 도) */
export function bendTo(ctx: StageContext, o: Object3D, deg: number, seconds: number): Promise<void> {
  const from = o.rotation.x;
  return ctx.tween(seconds, (k) => (o.rotation.x = from + (deg * DEG - from) * k));
}

// ───────────────────────── 박경작 자세 보조

/**
 * 등을 대고 눕기(park-rig PARK_POSES['pose.lie']: 루트 X −90°, y +0.163, 발이 원점·머리는 −Z).
 * park.ts의 pose('lie')는 루트 회전을 하지 않아 여기서 루트를 돌린다. 되돌리기는 parkUpright.
 */
export function parkLie(ctx: StageContext, feet: V3, headingDeg: number): void {
  const r = ctx.park.root;
  r.rotation.order = 'YXZ';
  ctx.park.place(feet[0], feet[2], headingDeg);
  r.rotation.x = -Math.PI / 2;
  r.position.y = feet[1] + 0.163;
}

/** 눕기·올라서기를 되돌린다(다음 사건 전에 반드시) */
export function parkUpright(ctx: StageContext): void {
  const r = ctx.park.root;
  r.rotation.x = 0;
  r.rotation.z = 0;
  r.position.y = 0;
}

/** 박경작 손의 무대 좌표 */
export function handPoint(ctx: StageContext, side: 'hand.r' | 'hand.l' = 'hand.r'): Vector3 {
  const p = ctx.park.socket(side).getWorldPosition(new Vector3());
  return ctx.stageRoot.worldToLocal(p);
}

/** 박경작 머리 위(말풍선·입김) 무대 좌표 */
export function headPoint(ctx: StageContext): Vector3 {
  const p = ctx.park.socket('head').getWorldPosition(new Vector3());
  return ctx.stageRoot.worldToLocal(p);
}

/**
 * 물체를 소켓(손·머리 등)에 붙은 것처럼 그린다. 물체는 흔적 층·사건 층에 두어 층을 비울 때 함께 사라지게 하고,
 * 그리기 직전(onBeforeRender)에 소켓의 월드 행렬을 따른다. 소켓 조상 중 하나라도 숨으면 그리지 않는다.
 */
export function followSocket(obj: Object3D, socket: Object3D): void {
  obj.position.set(0, 0, 0);
  obj.quaternion.identity();
  obj.updateMatrixWorld(true);
  const inv = new Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const rel = new Matrix4().multiplyMatrices(inv, m.matrixWorld);
    m.matrixWorldAutoUpdate = false;
    m.frustumCulled = false;
    m.castShadow = false;
    m.onBeforeRender = () => {
      let shown = true;
      let a: Object3D | null = socket;
      while (a) {
        if (!a.visible) shown = false;
        a = a.parent;
      }
      if (shown && obj.visible) m.matrixWorld.multiplyMatrices(socket.matrixWorld, rel);
      else m.matrixWorld.makeScale(0, 0, 0);
    };
  });
}

/**
 * 3B 흔적 오른손 천(acc.park.hand-wrap, 소켓 hand.r 기준 모델). 층에 두고 손을 따라 그린다(층을 비우면 함께 사라짐).
 * 주 무대 흔적(traces/hands.ts)과 다른 무대(5번 육묘장, 7번 회의) 사건 모듈이 같이 쓴다.
 */
export function handWrap(ctx: StageContext): Object3D | null {
  let wrap = ctx.instance('acc.park.hand-wrap', { required: false });
  if (wrap.userData.fallback) {
    const g = new PartsBuilder()
      .cyl(0.045, 0.045, 0.06, [-0.03, -0.05, 0.02], '#efe6d6', { seg: 10 })
      .box([0.02, 0.05, 0.012], [-0.01, -0.09, 0.05], '#e4d8c3', {})
      .build();
    wrap = new MeshClass(ctx.own(g), ctx.materials.kit);
  }
  prepKit(wrap);
  wrap.name = 'trace.blistered-hands';
  wrap.userData.id = 'trace.blistered-hands';
  ctx.layer.add(wrap);
  followSocket(wrap, ctx.park.socket('hand.r'));
  return wrap;
}

/**
 * 밤 장면에서 작은 대상 소품이 읽히도록 재질을 복제해 은은한 자체 발광을 더한다(빛 개수는 그대로).
 * 복제 재질은 사건이 끝날 때 해제한다.
 */
export function nightReadable(ctx: StageContext, obj: Object3D, color: string, intensity: number): void {
  obj.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const src = m.material as MeshStandardMaterial;
    if (!src || !(src as MeshStandardMaterial).isMeshStandardMaterial) return;
    const c = ctx.own(src.clone());
    c.emissive.set(color);
    c.emissiveIntensity = intensity;
    m.material = c;
  });
}

// ───────────────────────── 캔버스 판(글자 없는 그림: 도장·막대·선)

export interface CanvasSurface {
  readonly texture: CanvasTexture;
  readonly material: MeshStandardMaterial;
  redraw(): void;
}

/**
 * 캔버스 질감 재질. 키트 캔버스 판(extras.uv 'unit')은 glTF 규약이라 flipY false로 둔다(gltf: true).
 * 시험 환경(document 없음)에서는 null.
 */
export function canvasSurface(
  ctx: StageContext,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { readonly gltf?: boolean; readonly transparent?: boolean; readonly emissive?: string; readonly emissiveIntensity?: number } = {},
): CanvasSurface | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const texture = ctx.own(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = !opts.gltf;
  texture.anisotropy = 4;
  const material = ctx.own(
    new MeshStandardMaterial({
      map: texture,
      roughness: 0.92,
      metalness: 0,
      transparent: !!opts.transparent,
      depthWrite: !opts.transparent,
      side: DoubleSide,
      ...(opts.emissive ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.3, emissiveMap: texture } : {}),
    }),
  );
  const redraw = () => {
    g.clearRect(0, 0, w, h);
    draw(g, w, h);
    texture.needsUpdate = true;
  };
  redraw();
  return { texture, material, redraw };
}

/** 물체의 모든 메시 재질을 바꾼다(복제본의 재질만 바뀌고 키트 원본은 그대로다). */
export function paint(node: Object3D, material: MeshStandardMaterial): void {
  node.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.material = material;
  });
}

/** 종이 바탕(빈 줄) */
export function drawPaper(g: CanvasRenderingContext2D, w: number, h: number, lines = 7): void {
  g.fillStyle = '#f3e3c4';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120, 96, 80, 0.35)';
  g.lineWidth = Math.max(1, w / 128);
  for (let i = 1; i <= lines; i++) {
    const y = (h * (i + 0.6)) / (lines + 1.6);
    g.beginPath();
    g.moveTo(w * 0.12, y);
    g.lineTo(w * 0.88, y);
    g.stroke();
  }
}

/** 붉은 도장 자국(동그라미 안에 짧은 획, 글자 없음) */
export function drawStamp(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, alpha = 1): void {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = '#c0392b';
  g.fillStyle = 'rgba(192, 57, 43, 0.18)';
  g.lineWidth = r * 0.18;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = r * 0.16;
  g.beginPath();
  g.moveTo(cx - r * 0.45, cy - r * 0.2);
  g.lineTo(cx + r * 0.45, cy - r * 0.2);
  g.moveTo(cx, cy - r * 0.55);
  g.lineTo(cx, cy + r * 0.55);
  g.moveTo(cx - r * 0.4, cy + r * 0.3);
  g.lineTo(cx + r * 0.4, cy + r * 0.3);
  g.stroke();
  g.restore();
}

/**
 * 물체(종이 판) 윗면에 덧그림 판을 놓는다. 무대 좌표로 놓아 층(ctx.layer)에 넣는다.
 * 노드 자신은 건드리지 않으므로 층을 비우면 덧그림만 사라진다(장부 흔적 멱등).
 */
export function overlayOn(ctx: StageContext, node: Object3D, material: MeshStandardMaterial | MeshBasicMaterial, lift = 0.002, inset = 0.92): Mesh | null {
  node.updateWorldMatrix(true, true);
  const nodeInv = new Matrix4().copy(node.matrixWorld).invert();
  const box = new Box3();
  const tmp = new Box3();
  node.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmp.copy(m.geometry.boundingBox!).applyMatrix4(new Matrix4().multiplyMatrices(nodeInv, m.matrixWorld));
    box.union(tmp);
  });
  if (box.isEmpty()) return null;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const geo = ctx.own(new PlaneGeometry(size.x * inset, size.z * inset));
  geo.rotateX(-Math.PI / 2);
  const plane = new MeshClass(geo, material);
  plane.name = `overlay:${stableId(node)}`;
  plane.raycast = () => {};
  plane.renderOrder = 2;
  ctx.stageRoot.updateWorldMatrix(true, false);
  const rel = new Matrix4().copy(ctx.stageRoot.matrixWorld).invert().multiply(node.matrixWorld).multiply(new Matrix4().makeTranslation(center.x, box.max.y + lift, center.z));
  // 층이 무대 뿌리 바로 아래라는 전제(사건·흔적 층 모두 그렇다)
  rel.decompose(plane.position, plane.quaternion, plane.scale);
  ctx.layer.add(plane);
  return plane;
}

// ───────────────────────── 질감 데칼(장화 자국·바퀴 자국)

const textureCache = new Map<string, Promise<Texture | null>>();

/**
 * 그림 에셋(tex.*) 하나. StageContext에 질감 통로가 없어 같은 경로(앱 base + assets/images/...)로 직접 받는다.
 * 로더가 L3 묶음에서 이미 받아 브라우저 캐시에 있다. 모듈 캐시로 한 번만 만들며 해제하지 않는다(작은 알파 그림 2장).
 */
export function loadTexture(ctx: StageContext, id: string): Promise<Texture | null> {
  const viaCtx = (ctx as unknown as { texture?: (id: string) => Texture | null }).texture;
  if (typeof viaCtx === 'function') {
    const t = viaCtx.call(ctx, id);
    if (t) return Promise.resolve(t);
  }
  if (typeof document === 'undefined') return Promise.resolve(null);
  let p = textureCache.get(id);
  if (!p) {
    const url = `${import.meta.env.BASE_URL}assets/${imagePath(id)}`;
    p = new Promise<Texture | null>((resolve) => {
      new TextureLoader().load(
        url,
        (t) => {
          t.colorSpace = SRGBColorSpace;
          t.anisotropy = 4;
          resolve(t);
        },
        undefined,
        () => {
          console.warn(`[stage] ${id} 질감을 받지 못해 데칼을 생략합니다.`);
          resolve(null);
        },
      );
    });
    textureCache.set(id, p);
  }
  return p;
}

/** 알파 질감(흰색 무늬) × 색 데칼 재질. 질감이 오기 전에는 숨긴다(사각형이 보이지 않게). */
export function decalMaterial(ctx: StageContext, textureId: string, color: string, opacity: number): MeshStandardMaterial {
  const mat = ctx.own(
    new MeshStandardMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  mat.visible = false;
  void loadTexture(ctx, textureId).then((t) => {
    if (!t) return;
    mat.map = t;
    mat.needsUpdate = true;
    mat.visible = true;
  });
  return mat;
}

/** 땅 위 평면(데칼). 크기 w × d, 방위(도) */
export function groundQuad(ctx: StageContext, material: MeshStandardMaterial | MeshBasicMaterial, at: V3, w: number, d: number, rotYDeg = 0, geometry?: PlaneGeometry): Mesh {
  const geo = geometry ?? ctx.own(new PlaneGeometry(1, 1));
  if (!geometry) geo.rotateX(-Math.PI / 2);
  const m = new MeshClass(geo, material);
  m.position.set(at[0], at[1], at[2]);
  m.rotation.y = rotYDeg * DEG;
  m.scale.set(w, 1, d);
  m.raycast = () => {};
  m.renderOrder = 1;
  m.receiveShadow = true;
  ctx.layer.add(m);
  return m;
}

// ───────────────────────── 빛(손전등 원뿔: 빛 개수를 늘리지 않는 가짜 빛)

/**
 * 손전등 빛 원뿔. 점광원·스포트라이트를 더하면 모든 재질 셰이더가 다시 만들어지므로(02-render 3.3절)
 * 더하기 혼합 원뿔과 땅의 빛 웅덩이로 그린다. 원점이 꼭짓점이고 +Z로 뻗는다.
 */
export function beamCone(ctx: StageContext, length = 2.6, angleDeg = 25, color = '#ffe6b0', strength = 0.28): Mesh {
  const r = Math.tan((angleDeg / 2) * DEG) * length;
  const geo = ctx.own(new ConeGeometry(r, length, 20, 4, true));
  geo.translate(0, -length / 2, 0);
  geo.rotateX(-Math.PI / 2);
  // 꼭짓점 쪽이 밝고 끝으로 갈수록 어두워진다(더하기 혼합에서 검정 = 빛 없음)
  const p = geo.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getZ(i) / length));
    const k = Math.pow(1 - t, 1.6);
    c[i * 3] = k;
    c[i * 3 + 1] = k;
    c[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new BufferAttribute(c, 3));
  const mat = ctx.own(
    new MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false }),
  );
  const m = new MeshClass(geo, mat);
  m.name = 'fx.flashlight';
  m.renderOrder = 5;
  return fxOnly(m);
}

/**
 * 빛줄기·빛 웅덩이 같은 효과 메시를 선택 대상 경계·외곽선·클릭에서 뺀다.
 * visualBounds는 noOutline을 보지 않으므로 outlineHull 표시를 함께 단다(외곽선 껍질 목록에는 들어가지 않는다).
 */
export function fxOnly<T extends Mesh>(m: T): T {
  m.userData.noOutline = true;
  m.userData.outlineHull = true;
  m.raycast = () => {};
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/** 둥근 빛 웅덩이(땅 위, 더하기 혼합) */
export function lightPool(ctx: StageContext, radius: number, color = '#ffd89a', strength = 0.45): Mesh {
  const geo = ctx.own(new PlaneGeometry(radius * 2, radius * 2, 1, 1));
  geo.rotateX(-Math.PI / 2);
  const surface = canvasSurface(ctx, 64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const mat = ctx.own(
    new MeshBasicMaterial({ color, transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, ...(surface ? { map: surface.texture } : {}) }),
  );
  const m = new MeshClass(geo, mat);
  m.name = 'fx.light-pool';
  m.renderOrder = 4;
  return fxOnly(m);
}

// ───────────────────────── 입자

export interface PuffOptions {
  readonly up?: number;
  readonly spread?: number;
  readonly size?: number;
  readonly life?: number;
  readonly gravity?: number;
  readonly alpha?: number;
  readonly grow?: number;
  readonly floor?: number | null;
  readonly drift?: number;
}

/** 흙먼지·가루·김 같은 작은 입자 한 줌(무대 좌표) */
export function puff(ctx: StageContext, at: V3 | Vector3, n: number, color: string, o: PuffOptions = {}): void {
  const [x, y, z] = at instanceof Vector3 ? [at.x, at.y, at.z] : at;
  const spread = o.spread ?? 0.3;
  const up = o.up ?? 0.4;
  ctx.emit(n, (_i, p) => {
    p.x = x + (Math.random() - 0.5) * spread;
    p.y = y + Math.random() * 0.05;
    p.z = z + (Math.random() - 0.5) * spread;
    p.vx = (Math.random() - 0.5) * 0.35 + (o.drift ?? 0);
    p.vy = up * (0.6 + Math.random() * 0.6);
    p.vz = (Math.random() - 0.5) * 0.35;
    p.life = (o.life ?? 0.7) * (0.8 + Math.random() * 0.4);
    p.size = (o.size ?? 0.04) * (0.8 + Math.random() * 0.5);
    p.grow = o.grow ?? 1.6;
    p.color = color;
    p.alpha = o.alpha ?? 0.8;
    p.gravity = o.gravity ?? 0.3;
    p.drag = 1.4;
    p.floor = o.floor === undefined ? 0.02 : o.floor;
  });
}

/** 입김(머리 앞에서 하얗게 피었다 사라짐) */
export function breath(ctx: StageContext, at: Vector3, dir: Vector3): void {
  ctx.emit(6, (_i, p) => {
    p.x = at.x + dir.x * 0.08 + (Math.random() - 0.5) * 0.03;
    p.y = at.y - 0.02 + (Math.random() - 0.5) * 0.03;
    p.z = at.z + dir.z * 0.08 + (Math.random() - 0.5) * 0.03;
    p.vx = dir.x * 0.22 + (Math.random() - 0.5) * 0.05;
    p.vy = 0.07 + Math.random() * 0.05;
    p.vz = dir.z * 0.22 + (Math.random() - 0.5) * 0.05;
    p.life = 1.1 + Math.random() * 0.4;
    p.size = 0.05;
    p.grow = 3.2;
    p.color = '#f4f6fa';
    p.alpha = 0.5;
    p.gravity = -0.02;
    p.drag = 0.9;
    p.floor = null;
  });
}

/** 박경작 입김(현재 머리 방향) */
export function parkBreath(ctx: StageContext): void {
  const head = headPoint(ctx);
  const yaw = ctx.park.root.rotation.y;
  breath(ctx, head, new Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
}

/** 반짝임(서리·물방울·동전). 직사각형 영역 안 */
export function sparkle(ctx: StageContext, center: V3, size: readonly [number, number], n: number, color: string, y = 0.3): void {
  ctx.emit(n, (_i, p) => {
    p.x = center[0] + (Math.random() - 0.5) * size[0];
    p.y = y + Math.random() * 0.06;
    p.z = center[2] + (Math.random() - 0.5) * size[1];
    p.vx = 0;
    p.vy = 0.02;
    p.vz = 0;
    p.life = 0.5 + Math.random() * 0.5;
    p.size = 0.035 + Math.random() * 0.02;
    p.grow = 0.4;
    p.color = color;
    p.alpha = 1;
    p.gravity = 0;
    p.drag = 0;
    p.floor = null;
  });
}

/** 종이 펄럭(국소 축 회전, 도). 끝에서 원래 각으로 */
export function flutter(ctx: StageContext, obj: Object3D, axis: 'x' | 'z', deg: number, seconds: number, waves = 2): Promise<void> {
  const base = obj.rotation[axis];
  return ctx
    .tween(seconds, (k) => (obj.rotation[axis] = base + Math.sin(k * Math.PI * waves) * Math.sin(k * Math.PI) * deg * DEG), ease.linear)
    .then(() => {
      obj.rotation[axis] = base;
    });
}

/** 포물선 이동(무대 좌표, 높이 h) */
export function arcTo(ctx: StageContext, obj: Object3D, to: V3 | Vector3, height: number, seconds: number): Promise<void> {
  const a = obj.position.clone();
  const b = to instanceof Vector3 ? to.clone() : v3(to);
  return ctx.tween(
    seconds,
    (k) => {
      obj.position.lerpVectors(a, b, k);
      obj.position.y += Math.sin(Math.PI * k) * height;
    },
    ease.inOut,
  );
}

export const deg = (d: number): number => d * DEG;
