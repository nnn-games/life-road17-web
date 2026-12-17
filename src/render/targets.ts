// 현재 사건의 선택 대상. 선택 영역(hit: 경계 상자 + 0.15 m, 최소 0.6 m 정육면체)·외곽선 강조·표식 위치·화면 투영을 맡는다.
// 메시의 userData.choice와 DOM 단추의 data-choice는 같은 대상 ID다(K6).
import {
  Box3,
  type BufferGeometry,
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Ray,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CameraRig } from './camera.ts';
import { overlapFraction, type Rect } from './framing.ts';
import { HIGHLIGHT_STYLE, type HighlightLevel, type OutlineMaterials, TargetOutline } from './outline.ts';

export type V3 = readonly [number, number, number];

/** 사건 모듈이 대상 하나를 설명하는 값 */
export interface TargetSpec {
  /** 보이는 물체. 외곽선과 경계 계산에 쓴다. */
  readonly object: Object3D;
  /** 외곽선을 더 그릴 물체(바구니와 이랑처럼 묶인 대상) */
  readonly extra?: readonly Object3D[];
  /** 선택 영역을 직접 정할 때(무대 좌표 = 대상 물체의 부모 기준 중심·크기 m). 없으면 경계 + 0.15 m, 최소 0.6 m */
  readonly hit?: { readonly center: V3; readonly size: V3 };
  /** 표식 위치(무대 좌표). 없으면 경계 꼭대기 위 0.3 m */
  readonly label?: V3;
  /** 땅 위 사각 틀 강조(이랑처럼 외곽선이 어울리지 않는 대상). 무대 좌표 중심·폭·깊이 */
  readonly frame?: { readonly center: V3; readonly width: number; readonly depth: number };
  /** 박경작이 바라보거나 다가갈 점(무대 좌표). 없으면 경계 중심(바닥 높이) */
  readonly focus?: V3;
}

export interface TargetMeasure {
  readonly targetId: string;
  /** 표식 점(CSS px) */
  readonly x: number;
  readonly y: number;
  /** 화면 안에 있고 다른 물체·UI에 절반 넘게 가리지 않았는지 */
  readonly visible: boolean;
  /** 투영 경계 상자(CSS px) */
  readonly rect: Rect;
  /** 투영 최소 변(px) */
  readonly minSide: number;
  /** 다른 물체 또는 UI 인셋에 가린 비율(0~1, 표본 추정) */
  readonly occlusion: number;
}

interface Entry {
  readonly id: string;
  readonly index: number;
  readonly spec: TargetSpec;
  readonly hit: Mesh;
  readonly outline: TargetOutline;
  readonly frame: Mesh<BufferGeometry> | null;
  readonly roots: readonly Object3D[];
}

const MIN_HIT = 0.6;
const HIT_PAD = 0.15;

export class TargetSet {
  readonly group = new Group();
  private readonly entries = new Map<string, Entry>();
  private readonly rig: CameraRig;
  private readonly outlineMaterials: OutlineMaterials;
  private readonly hitGeometry = new BoxGeometry(1, 1, 1);
  private readonly hitMaterial = new MeshBasicMaterial({ visible: false });
  private readonly frameMaterials: Record<'hover' | 'preview', MeshBasicMaterial>;
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private hoverId: string | null = null;
  private previewId: string | null = null;
  private occluders: () => readonly Object3D[] = () => [];
  private cache: { at: number; list: TargetMeasure[] } | null = null;

  constructor(rig: CameraRig, outlineMaterials: OutlineMaterials) {
    this.rig = rig;
    this.outlineMaterials = outlineMaterials;
    this.group.name = 'stage.targets';
    this.frameMaterials = {
      hover: new MeshBasicMaterial({ color: new Color(HIGHLIGHT_STYLE.hover.color), transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }),
      preview: new MeshBasicMaterial({ color: new Color(HIGHLIGHT_STYLE.preview.color), transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false }),
    };
  }

  /** 가림 계산에 쓸 물체 목록 함수(현재 무대의 큰 물체) */
  setOccluders(fn: () => readonly Object3D[]): void {
    this.occluders = fn;
  }

  get ids(): string[] {
    return [...this.entries.keys()];
  }

  get size(): number {
    return this.entries.size;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  spec(id: string): TargetSpec | null {
    return this.entries.get(id)?.spec ?? null;
  }

  /** 대상 바꾸기. 옛 선택 영역과 외곽선은 모두 지운다(9번 C처럼 대상이 바뀌어도 옛 영역이 남지 않게). */
  set(list: readonly { id: string; index: number; spec: TargetSpec }[]): void {
    this.clear();
    for (const { id, index, spec } of list) {
      const roots = [spec.object, ...(spec.extra ?? [])];
      for (const r of roots) {
        r.traverse((o) => {
          o.userData.choice = id;
        });
      }
      const hit = new Mesh(this.hitGeometry, this.hitMaterial);
      hit.name = `hit:${id}`;
      hit.userData.hit = true;
      hit.userData.choice = id;
      hit.userData.noOutline = true;
      hit.visible = false;
      this.group.add(hit);
      const frame = spec.frame ? this.makeFrame(spec.frame) : null;
      if (frame) this.group.add(frame);
      const outline = new TargetOutline(roots, this.outlineMaterials);
      this.entries.set(id, { id, index, spec, hit, outline, frame, roots });
    }
    this.refreshHits();
    this.applyHighlight();
  }

  clear(): void {
    for (const e of this.entries.values()) {
      e.outline.dispose();
      e.hit.removeFromParent();
      if (e.frame) {
        e.frame.geometry.dispose();
        e.frame.removeFromParent();
      }
      for (const r of e.roots) {
        r.traverse((o) => {
          delete o.userData.choice;
        });
      }
    }
    this.entries.clear();
    this.hoverId = null;
    this.previewId = null;
    this.cache = null;
  }

  /** 대상 물체가 움직인 뒤(무대 미끄러짐 등) 선택 영역을 다시 맞춘다. */
  refreshHits(): void {
    const box = new Box3();
    const center = new Vector3();
    const size = new Vector3();
    for (const e of this.entries.values()) {
      if (e.spec.hit) {
        center.set(...e.spec.hit.center);
        size.set(...e.spec.hit.size);
        const parent = e.spec.object.parent;
        if (parent) {
          parent.updateWorldMatrix(true, false);
          center.applyMatrix4(parent.matrixWorld);
        }
      } else {
        visualBounds(e.roots, box);
        box.getCenter(center);
        box.getSize(size);
        size.addScalar(HIT_PAD * 2);
      }
      size.set(Math.max(MIN_HIT, size.x), Math.max(MIN_HIT, size.y), Math.max(MIN_HIT, size.z));
      e.hit.position.copy(center);
      e.hit.scale.copy(size);
      e.hit.updateMatrixWorld(true);
    }
    this.cache = null;
  }

  setHover(id: string | null): void {
    this.hoverId = id && this.entries.has(id) ? id : null;
    this.applyHighlight();
  }

  setPreview(id: string | null): void {
    this.previewId = id && this.entries.has(id) ? id : null;
    this.applyHighlight();
  }

  get hovered(): string | null {
    return this.hoverId;
  }

  get previewed(): string | null {
    return this.previewId;
  }

  /** CSS px(캔버스 기준) 위치의 대상. 선택 영역이 겹치면 가까운 쪽. 빗나가면 화면 경계 상자 + pad px로 한 번 더 본다(터치). */
  hitTest(x: number, y: number, pad = 0): string | null {
    if (this.entries.size === 0) return null;
    const vp = this.rig.viewport;
    this.ndc.set((x / vp.width) * 2 - 1, -(y / vp.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.rig.camera);
    const hits = this.raycaster.intersectObjects([...this.entries.values()].map((e) => e.hit), false);
    const first = hits[0];
    if (first) return first.object.userData.choice as string;
    if (pad <= 0) return null;
    let best: string | null = null;
    let bestD = Infinity;
    for (const m of this.measure(true)) {
      const r = m.rect;
      if (x < r.x - pad || x > r.x + r.width + pad || y < r.y - pad || y > r.y + r.height + pad) continue;
      const d = Math.hypot(x - (r.x + r.width / 2), y - (r.y + r.height / 2));
      if (d < bestD) {
        bestD = d;
        best = m.targetId;
      }
    }
    return best;
  }

  /** 박경작이 바라볼 점 */
  focusOf(id: string, out = new Vector3()): Vector3 | null {
    const e = this.entries.get(id);
    if (!e) return null;
    if (e.spec.focus) return out.set(...e.spec.focus);
    const box = visualBounds(e.roots, new Box3());
    box.getCenter(out);
    out.y = 0;
    return out;
  }

  /** 대상 투영·가림 측정. fresh가 아니면 250 ms 동안 캐시한다(UI가 매 프레임 부른다). */
  measure(fresh = false, now = performance.now()): TargetMeasure[] {
    if (!fresh && this.cache && now - this.cache.at < 250) return this.cache.list;
    const list: TargetMeasure[] = [];
    const vp = this.rig.viewport;
    const safe = this.rig.frame.safe;
    const occluders = this.occluders();
    const box = new Box3();
    const p = { x: 0, y: 0, z: 0 };
    const corner = new Vector3();
    for (const e of this.entries.values()) {
      visualBounds(e.roots, box);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        this.rig.project(corner, p);
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
      const rect: Rect = { x: minX, y: minY, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) };
      const label = e.spec.label ? corner.set(...e.spec.label) : corner.set((box.min.x + box.max.x) / 2, box.max.y + 0.3, (box.min.z + box.max.z) / 2);
      if (e.spec.label && e.spec.object.parent) {
        // 무대가 미끄러질 때 따라가도록 부모 이동을 더한다.
        e.spec.object.parent.updateWorldMatrix(true, false);
        label.applyMatrix4(e.spec.object.parent.matrixWorld);
      }
      this.rig.project(label, p);
      const inset = 1 - overlapFraction(rect, safe);
      const offscreen = 1 - overlapFraction(rect, { x: 0, y: 0, width: vp.width, height: vp.height });
      const objects = sampleOcclusion(this.rig, e.roots, box, occluders);
      const occlusion = Math.min(1, Math.max(inset, offscreen, objects));
      list.push({
        targetId: e.id,
        x: p.x,
        y: p.y,
        visible: occlusion < 0.5 && rect.width > 0,
        rect,
        minSide: Math.min(rect.width, rect.height),
        occlusion,
      });
    }
    this.cache = { at: now, list };
    return list;
  }

  invalidate(): void {
    this.cache = null;
  }

  private applyHighlight(): void {
    for (const e of this.entries.values()) {
      const level: HighlightLevel = e.id === this.previewId ? 'preview' : e.id === this.hoverId ? 'hover' : 'none';
      e.outline.set(level);
      if (e.frame) {
        e.frame.visible = level !== 'none';
        if (level !== 'none') e.frame.material = this.frameMaterials[level];
      }
    }
  }

  private makeFrame(f: NonNullable<TargetSpec['frame']>): Mesh<BufferGeometry> {
    // 네 변을 얇은 띠로 만든 사각 틀(땅 위 2 cm)
    const t = 0.05;
    const g = new BoxGeometry(1, 1, 1);
    const parts: BoxGeometry[] = [];
    const add = (w: number, d: number, x: number, z: number) => {
      const b = g.clone();
      b.scale(w, 0.02, d);
      b.translate(x, 0, z);
      parts.push(b);
    };
    add(f.width + t, t, 0, -f.depth / 2);
    add(f.width + t, t, 0, f.depth / 2);
    add(t, f.depth, -f.width / 2, 0);
    add(t, f.depth, f.width / 2, 0);
    const merged = mergeGeometries(parts, false) ?? new BoxGeometry(0.01, 0.01, 0.01);
    for (const b of parts) b.dispose();
    g.dispose();
    const mesh = new Mesh(merged, this.frameMaterials.hover);
    mesh.position.set(f.center[0], f.center[1] + 0.02, f.center[2]);
    mesh.visible = false;
    mesh.renderOrder = 2;
    mesh.userData.noOutline = true;
    mesh.raycast = () => {};
    return mesh;
  }

  dispose(): void {
    this.clear();
    this.hitGeometry.dispose();
    this.hitMaterial.dispose();
    this.frameMaterials.hover.dispose();
    this.frameMaterials.preview.dispose();
    this.group.removeFromParent();
  }
}

/** 보이는 메시만으로 월드 경계 상자(선택 영역·외곽선·숨긴 노드 제외) */
export function visualBounds(roots: readonly Object3D[], out: Box3): Box3 {
  out.makeEmpty();
  const tmp = new Box3();
  for (const r of roots) {
    r.updateWorldMatrix(true, true);
    r.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m.userData.hit || m.userData.outlineHull) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      out.union(tmp);
    });
  }
  if (out.isEmpty()) {
    const p = new Vector3();
    roots[0]?.getWorldPosition(p);
    out.setFromCenterAndSize(p, new Vector3(0.4, 0.4, 0.4));
  }
  return out;
}

/**
 * 대상 상자 위 3×3 점에서 카메라 쪽으로 쏜 광선이 큰 물체에 먼저 닿는 비율.
 * 1차로 가리개의 경계 상자를 보고, 닿으면 실제 삼각형으로 다시 본다(처마 같은 빈 공간을 가림으로 세지 않는다).
 */
function sampleOcclusion(rig: CameraRig, roots: readonly Object3D[], box: Box3, occluders: readonly Object3D[]): number {
  if (occluders.length === 0) return 0;
  const cam = rig.camera;
  const dir = new Vector3();
  cam.getWorldDirection(dir);
  const ray = new Ray();
  const hitT = new Vector3();
  const list: { box: Box3; object: Object3D }[] = [];
  const own = new Set(roots);
  for (const o of occluders) {
    if (own.has(o) || !o.visible) continue;
    let isOwn = false;
    o.traverseAncestors((a) => {
      if (own.has(a)) isOwn = true;
    });
    if (isOwn) continue;
    const b = visualBounds([o], new Box3());
    if (!b.isEmpty()) list.push({ box: b, object: o });
  }
  if (list.length === 0) return 0;
  const caster = new Raycaster();
  let total = 0;
  let hidden = 0;
  const center = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const right = rig.right(new Vector3());
  const up = new Vector3().crossVectors(right, dir).normalize().negate();
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const pt = center
        .clone()
        .addScaledVector(right, ((i - 1) / 2.4) * Math.max(size.x, size.z))
        .addScaledVector(up, ((j - 1) / 2.4) * size.y);
      ray.origin.copy(pt).addScaledVector(dir, -40);
      ray.direction.copy(dir);
      const tTarget = ray.intersectBox(box, hitT) ? ray.origin.distanceTo(hitT) : null;
      if (tTarget === null) continue;
      total++;
      for (const o of list) {
        if (o.box.containsPoint(pt)) continue;
        if (!ray.intersectBox(o.box, hitT) || ray.origin.distanceTo(hitT) >= tTarget - 0.05) continue;
        caster.set(ray.origin, ray.direction);
        caster.far = tTarget - 0.05;
        if (caster.intersectObject(o.object, true).some((h) => h.object.visible)) {
          hidden++;
          break;
        }
      }
    }
  }
  return total === 0 ? 0 : hidden / total;
}
