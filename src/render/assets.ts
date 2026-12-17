// 에셋 ID → 장면 물체. Tripo·단일 GLB(models/<id>.glb) → 키트 노드(kit-*.glb 안의 같은 ID) → 기본 도형 순으로 찾는다.
// 키트에서 옮겨 쓰는 소품은 원점(바닥 중앙)에 있으므로 호출 쪽이 배치한다. 지형·고정 건물처럼 키트 좌표에 구운 노드는
// userData.baked = true로 표시하고 위치를 그대로 둔다.
import { Box3, type Mesh, type Object3D, Vector3 } from 'three';
import { buildFallback } from './fallbacks.ts';
import { type AssetLoader, isKitId, stableId } from './loader.ts';
import type { SharedMaterials } from './materials.ts';

/** 그림자를 드리우는 물체(인물·건물·차량·큰 소품). 작은 소품·포기·흔적은 받기만 한다. */
export function castsShadow(id: string): boolean {
  if (/^(bld|ch|npc)\./.test(id)) return true;
  return [
    'deco.persimmon',
    'prop.fertilizer',
    'prop.compost',
    'prop.van',
    'prop.truck',
    'prop.tractor',
    'prop.well-rig',
    'prop.cauldron-pair',
    'prop.sorter',
    'prop.price-board',
    'prop.onion-sack',
    'stage.wall',
    'prop.shed-bench',
    'prop.path-post',
  ].includes(id);
}

export class AssetSource {
  private readonly loader: AssetLoader;
  private readonly materials: SharedMaterials;
  private readonly kitIndex = new Map<string, Object3D>();
  private indexedKits = new Set<string>();
  /** 기본 도형으로 대체한 ID(디버그·평가용) */
  readonly fallbacks = new Set<string>();

  constructor(loader: AssetLoader, materials: SharedMaterials) {
    this.loader = loader;
    this.materials = materials;
  }

  /** 키트 색인을 새로 만든다(키트를 새로 받은 뒤). */
  reindex(): void {
    for (const id of this.loader.loaded) {
      if (!isKitId(id) || this.indexedKits.has(id)) continue;
      const m = this.loader.getModel(id);
      if (!m) continue;
      this.indexedKits.add(id);
      m.template.traverse((o) => {
        const sid = stableId(o);
        if (sid && sid !== id && !this.kitIndex.has(sid)) this.kitIndex.set(sid, o);
      });
    }
  }

  /** 키트에서 해제한 모델의 색인을 지운다. */
  forgetKit(kitId: string): void {
    if (!this.indexedKits.delete(kitId)) return;
    const m = this.loader.getModel(kitId);
    if (!m) {
      // 템플릿이 이미 해제됐다면 색인 전체를 다시 만든다.
      this.kitIndex.clear();
      this.indexedKits = new Set();
      this.reindex();
      return;
    }
    m.template.traverse((o) => {
      const sid = stableId(o);
      if (this.kitIndex.get(sid) === o) this.kitIndex.delete(sid);
    });
  }

  hasKitNode(id: string): boolean {
    this.reindex();
    return this.kitIndex.has(id);
  }

  /** 키트 노드 복제. 없으면 null */
  kitNode(id: string): Object3D | null {
    this.reindex();
    const src = this.kitIndex.get(id);
    if (!src) return null;
    const obj = src.clone(true);
    obj.userData = { ...src.userData, id, assetId: id };
    // 형상이 노드 원점 근처면 옮겨 쓰는 소품, 멀리 있으면 키트 좌표에 구운 노드
    const box = new Box3();
    const saved = obj.position.clone();
    obj.position.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    box.setFromObject(obj, false);
    const c = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3());
    if (Math.hypot(c.x, c.z) > 0.9) {
      obj.userData.baked = true;
      obj.position.copy(saved);
    } else if (Math.hypot(saved.x, saved.z) > 0.01 && (src.parent === null || src.parent.parent === null)) {
      // 최상위 노드가 이미 배치 좌표를 갖고 있으면 그 좌표를 쓴다(고정 건물).
      obj.userData.baked = true;
      obj.position.copy(saved);
    }
    this.prepare(obj, id);
    return obj;
  }

  /**
   * ID의 물체. 단일 GLB → 키트 노드 → 기본 도형.
   * required가 false면 대체 도형을 쓰더라도 대체 목록에 넣지 않는다(장식).
   */
  instance(id: string, opts: { required?: boolean } = {}): Object3D {
    const model = this.loader.instantiate(id);
    if (model) {
      model.userData.id = id;
      model.userData.single = true;
      this.prepare(model, id);
      return model;
    }
    const kit = this.kitNode(id);
    if (kit) return kit;
    if (opts.required !== false) this.fallbacks.add(id);
    const fb = buildFallback(id, this.materials);
    this.prepare(fb, id);
    return fb;
  }

  /** 단일 GLB가 있으면 그 모델, 없으면 null(키트·대체를 보지 않는다) */
  model(id: string): Object3D | null {
    const m = this.loader.instantiate(id);
    if (!m) return null;
    m.userData.id = id;
    this.prepare(m, id);
    return m;
  }

  private prepare(obj: Object3D, id: string): void {
    const cast = castsShadow(id);
    obj.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.castShadow = cast || m.castShadow;
      m.receiveShadow = true;
    });
  }
}
