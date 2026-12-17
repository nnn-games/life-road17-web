// 에셋 로더. 모델은 assetBase + 'models/<id>.glb'(GLTFLoader + MeshoptDecoder), 그림은 images/<묶음>/<id>.webp.
// 같은 ID는 한 번만 받고 복제해 쓴다(스킨은 SkeletonUtils.clone). 실패하거나 10초 안에 오지 않으면 null로 끝내고
// 호출 쪽이 같은 노드 이름의 기본 도형으로 대체한다(K10). 늦게 도착한 결과는 버리고 해제한다(PG4).
import {
  type AnimationClip,
  type BufferGeometry,
  LinearMipmapLinearFilter,
  type Material,
  type Mesh,
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { kitMaterialFor, normalizeTripoMaterial, type SharedMaterials } from './materials.ts';

/** 필수 에셋 대기 상한(ms). 넘으면 대체 도형으로 진행한다. */
export const ASSET_TIMEOUT_MS = 10_000;

export interface LoadedModel {
  readonly id: string;
  /** 복제 원본. 직접 장면에 넣지 않는다. */
  readonly template: Object3D;
  readonly animations: readonly AnimationClip[];
  readonly skinned: boolean;
}

export interface AssetDebugOptions {
  /** 실패로 다룰 ID(개발 시험용) */
  readonly fail?: readonly string[];
  /** ID별 인위 지연(ms, 개발 시험용) */
  readonly delay?: Readonly<Record<string, number>>;
}

export type TextureKind = 'color' | 'data';

/** 에셋 ID로 그림 경로를 정한다. */
export function imagePath(id: string): string {
  const group = id.startsWith('sky.')
    ? 'sky'
    : id.startsWith('tex.')
      ? 'textures'
      : id.startsWith('face.')
        ? 'portraits'
        : id.startsWith('sort.')
          ? 'sort'
          : id.startsWith('ui.')
            ? 'ui'
            : 'textures';
  return `images/${group}/${id}.webp`;
}

export function modelPath(id: string): string {
  return `models/${id}.glb`;
}

/** 모델 ID가 키트(Blender 스크립트 제작, 텍스처 없음·pal.* 재질)인지 */
export function isKitId(id: string): boolean {
  return id.startsWith('kit-');
}

/** 노드의 안정 ID. GLTFLoader는 이름의 '.'을 지우므로 extras.id → 원래 이름 → 객체 이름 순으로 본다. */
export function stableId(obj: Object3D): string {
  const ud = obj.userData as { id?: unknown; name?: unknown };
  if (typeof ud.id === 'string') return ud.id;
  if (typeof ud.name === 'string') return ud.name;
  return obj.name;
}

export class AssetLoader {
  private readonly base: string;
  private readonly gltf: GLTFLoader;
  private readonly textureLoader = new TextureLoader();
  private readonly models = new Map<string, Promise<LoadedModel | null>>();
  private readonly textures = new Map<string, Promise<Texture | null>>();
  private readonly ready = new Map<string, LoadedModel>();
  private readonly readyTextures = new Map<string, Texture>();
  private readonly okIds = new Set<string>();
  private readonly failedIds = new Set<string>();
  /** 캐시가 소유한 GPU 자원. 장면 정리 때 해제하지 않는다. */
  private readonly sharedResources = new WeakSet<object>();
  private readonly debug: AssetDebugOptions;
  private readonly materials: SharedMaterials;
  private disposed = false;

  constructor(assetBase: string, materials: SharedMaterials, debug: AssetDebugOptions = {}) {
    this.base = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
    this.gltf = new GLTFLoader();
    this.gltf.setMeshoptDecoder(MeshoptDecoder);
    this.materials = materials;
    this.debug = debug;
  }

  get loaded(): readonly string[] {
    return [...this.okIds];
  }

  get failed(): readonly string[] {
    return [...this.failedIds];
  }

  isShared(resource: object): boolean {
    return this.sharedResources.has(resource);
  }

  /** 공유 자원으로 표시(대체 도형 캐시 등). 장면 정리에서 해제하지 않는다. */
  markShared(resource: object): void {
    this.sharedResources.add(resource);
  }

  hasModel(id: string): boolean {
    return this.ready.has(id);
  }

  getModel(id: string): LoadedModel | null {
    return this.ready.get(id) ?? null;
  }

  getTexture(id: string): Texture | null {
    return this.readyTextures.get(id) ?? null;
  }

  /** 받은 적이 있고 실패했는지 */
  didFail(id: string): boolean {
    return this.failedIds.has(id);
  }

  model(id: string): Promise<LoadedModel | null> {
    const cached = this.models.get(id);
    if (cached) return cached;
    const p = this.withTimeout(id, this.fetchModel(id)).then((m) => {
      if (m) this.ready.set(id, m);
      return m;
    });
    this.models.set(id, p);
    return p;
  }

  texture(id: string, kind: TextureKind = 'color'): Promise<Texture | null> {
    const cached = this.textures.get(id);
    if (cached) return cached;
    const p = this.withTimeout(id, this.fetchTexture(id, kind)).then((t) => {
      if (t) this.readyTextures.set(id, t);
      return t;
    });
    this.textures.set(id, p);
    return p;
  }

  /** 여러 에셋을 받는다. 모델은 확장자 없는 ID, 그림은 sky.*·tex.* 등 접두어로 구분한다. */
  async preload(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => (isImageId(id) ? this.texture(id, id === 'tex.kit-paint' ? 'data' : 'color') : this.model(id))));
  }

  /** 복제본. 모델이 없으면 null(호출 쪽이 대체 도형을 쓴다) */
  instantiate(id: string): Object3D | null {
    const m = this.ready.get(id);
    if (!m) return null;
    const obj = m.skinned ? cloneSkinned(m.template) : m.template.clone(true);
    obj.userData = { ...obj.userData, assetId: id };
    return obj;
  }

  /** 떠난 소형 무대 키트처럼 더 쓰지 않을 에셋을 해제한다. 장면에 복제본이 남아 있지 않아야 한다. */
  release(id: string): void {
    const m = this.ready.get(id);
    if (m) {
      disposeTemplate(m.template, (r) => this.sharedResources.delete(r));
      this.ready.delete(id);
      this.models.delete(id);
      this.okIds.delete(id);
    }
    const t = this.readyTextures.get(id);
    if (t) {
      t.dispose();
      this.readyTextures.delete(id);
      this.textures.delete(id);
      this.okIds.delete(id);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const m of this.ready.values()) disposeTemplate(m.template);
    for (const t of this.readyTextures.values()) t.dispose();
    this.ready.clear();
    this.readyTextures.clear();
    this.models.clear();
    this.textures.clear();
  }

  private async withTimeout<T extends object>(id: string, work: Promise<T | null>): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, ASSET_TIMEOUT_MS);
    });
    const result = await Promise.race([work, timeout]);
    clearTimeout(timer);
    if (timedOut || result === null || this.disposed) {
      if (timedOut) {
        console.warn(`[stage] ${id}: ${ASSET_TIMEOUT_MS / 1000}초 안에 받지 못해 기본 도형으로 대체합니다.`);
        // 늦게 도착하면 버린다(다음 장면에 붙지 않게).
        void work.then((late) => {
          if (late) this.discard(late);
        });
      }
      if (result && this.disposed) this.discard(result);
      this.failedIds.add(id);
      this.okIds.delete(id);
      return null;
    }
    this.okIds.add(id);
    this.failedIds.delete(id);
    return result;
  }

  private discard(item: object): void {
    if ((item as LoadedModel).template) disposeTemplate((item as LoadedModel).template);
    else if ((item as Texture).isTexture) (item as Texture).dispose();
  }

  private async simulate(id: string): Promise<boolean> {
    const delay = this.debug.delay?.[id];
    if (delay && delay > 0) await new Promise((r) => setTimeout(r, delay));
    return !(this.debug.fail?.includes(id) ?? false);
  }

  private async fetchModel(id: string): Promise<LoadedModel | null> {
    try {
      if (!(await this.simulate(id))) throw new Error('simulated failure');
      const gltf: GLTF = await this.gltf.loadAsync(this.base + modelPath(id));
      if (this.disposed) {
        disposeTemplate(gltf.scene);
        return null;
      }
      const template = gltf.scene;
      let skinned = false;
      const kit = isKitId(id);
      const replaced = new Set<Material>();
      template.traverse((o) => {
        const mesh = o as Mesh;
        if ((o as { isSkinnedMesh?: boolean }).isSkinnedMesh) skinned = true;
        if (!mesh.isMesh) return;
        const hasColors = !!mesh.geometry.getAttribute('color');
        const swap = (m: Material): Material => {
          const next = kit ? kitMaterialFor(m, this.materials, hasColors) : (normalizeTripoMaterial(m), m);
          if (next !== m) replaced.add(m);
          return next;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
      });
      for (const m of replaced) m.dispose();
      template.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        this.sharedResources.add(mesh.geometry);
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          this.sharedResources.add(m);
          for (const t of texturesOf(m)) this.sharedResources.add(t);
        }
      });
      return { id, template, animations: gltf.animations, skinned };
    } catch (error) {
      if (!this.disposed) console.warn(`[stage] ${id}: 모델을 읽지 못해 기본 도형으로 대체합니다.`, error instanceof Error ? error.message : error);
      return null;
    }
  }

  private async fetchTexture(id: string, kind: TextureKind): Promise<Texture | null> {
    try {
      if (!(await this.simulate(id))) throw new Error('simulated failure');
      const tex = await this.textureLoader.loadAsync(this.base + imagePath(id));
      if (this.disposed) {
        tex.dispose();
        return null;
      }
      tex.name = id;
      tex.colorSpace = kind === 'color' ? SRGBColorSpace : NoColorSpace;
      tex.anisotropy = 4;
      tex.minFilter = LinearMipmapLinearFilter;
      if (id.startsWith('tex.') && !id.includes('boot-print') && !id.includes('tire-track') && id !== 'tex.paper') {
        tex.wrapS = RepeatWrapping;
        tex.wrapT = RepeatWrapping;
      }
      this.sharedResources.add(tex);
      return tex;
    } catch (error) {
      if (!this.disposed) console.warn(`[stage] ${id}: 그림을 읽지 못해 생략합니다.`, error instanceof Error ? error.message : error);
      return null;
    }
  }
}

export function isImageId(id: string): boolean {
  return /^(sky|tex|face|sort|ui)\./.test(id);
}

function texturesOf(m: Material): Texture[] {
  const out: Texture[] = [];
  for (const v of Object.values(m)) if (v && typeof v === 'object' && (v as Texture).isTexture) out.push(v as Texture);
  return out;
}

/** 원본(캐시) 자원을 해제한다. */
function disposeTemplate(root: Object3D, onDispose?: (r: object) => void): void {
  const seen = new Set<object>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const geo: BufferGeometry = mesh.geometry;
    if (!seen.has(geo)) {
      seen.add(geo);
      geo.dispose();
      onDispose?.(geo);
    }
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const t of texturesOf(m)) {
        if (seen.has(t)) continue;
        seen.add(t);
        t.dispose();
        onDispose?.(t);
      }
      // 공용 키트 재질은 SharedMaterials가 소유한다.
      if (!m.name.startsWith('pal.')) {
        m.dispose();
        onDispose?.(m);
      }
    }
  });
}

/**
 * 로드 묶음(docs/assets/02-asset-list.md 5절). 다음 묶음은 앞 사건의 선택 중에 미리 받는다.
 * required는 무대가 기다리는(없으면 대체 도형) 항목, optional은 실패하면 생략한다.
 */
export interface Bundle {
  readonly id: string;
  readonly required: readonly string[];
  readonly optional: readonly string[];
}

export const BUNDLES: readonly Bundle[] = [
  { id: 'L0', required: ['sky.dusk'], optional: [] },
  {
    id: 'L1',
    required: ['kit-farm', 'kit-onion-plants', 'kit-villagers', 'ch.park', 'bld.shed', 'prop.fertilizer', 'prop.compost', 'tex.soil', 'tex.kit-paint', 'tex.paper'],
    // ch.park.poses.glb는 만들지 않는다(자세는 ch.park 클립의 정지 시각, src/render/assets/park-rig.ts).
    optional: ['kit-farm-deco'],
  },
  { id: 'L2', required: ['kit-stage', 'kit-market', 'kit-farm-life', 'prop.onion-sack'], optional: [] },
  { id: 'L3', required: ['ch.postman', 'sky.cold-morning'], optional: ['tex.boot-print', 'tex.tire-track'] },
  { id: 'L4', required: ['kit-weather'], optional: ['sky.frost-night', 'sky.dry', 'tex.soil-cracked'] },
  { id: 'L5', required: ['kit-nursery', 'ch.youth'], optional: [] },
  { id: 'L6', required: [], optional: ['sky.noon', 'sky.hail-cloud', 'sky.humid'] },
  { id: 'L7', required: ['kit-meeting'], optional: ['tex.chalkboard', 'kit-sort'] },
  { id: 'L8', required: [], optional: ['sky.noon'] },
  { id: 'L9', required: ['kit-counsel', 'kit-office'], optional: ['tex.cork'] },
  { id: 'L10', required: [], optional: ['kit-processing'] },
  { id: 'rest', required: [], optional: ['sky.hut-night'] },
];

export function bundle(id: string): Bundle | null {
  return BUNDLES.find((b) => b.id === id) ?? null;
}

/** 사건 번호(1~10)를 고르는 동안 미리 받을 묶음 */
export function prefetchBundleFor(slot: number): string | null {
  if (slot >= 1 && slot <= 7) return `L${slot + 1}`;
  if (slot === 8 || slot === 9) return 'L9';
  if (slot === 10) return 'L10';
  return null;
}
