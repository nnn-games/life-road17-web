// 주 무대(박경작의 밭). docs/scenes/02-staging.md '주 무대 배치' 좌표대로 받침·이랑·둑·길·건물·소품을 놓는다.
// kit-farm·kit-farm-deco·kit-onion-plants가 있으면 그 노드를, 없으면 같은 ID의 기본 도형을 쓴다.
// 상태(이랑 포기·흙·창·감나무·값 종이)는 reset()으로 기본값으로 돌리고 사건 모듈과 흔적이 다시 정한다.
import {
  BufferAttribute,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshStandardMaterial as MSM,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  type Texture,
  Vector3,
} from 'three';
import { type AssetSource } from './assets.ts';
import { VARIANT_GROUPS } from './fallbacks.ts';
import { boxProjectUv, KIT_UV_REPEAT, PartsBuilder } from './geom.ts';
import { type AssetLoader, stableId } from './loader.ts';
import type { SharedMaterials } from './materials.ts';
import { OnionField, proceduralLeafProto, ROW_COUNT, rowZ } from './onions.ts';
import { PriceSheet } from './price-sheet.ts';
import { ease, type Run } from './timeline.ts';

export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

/** 무대 표식(연출 명세 좌표, m) */
export const FARM_MARKS = {
  /** 박경작의 사건 시작 자리: 5·6번 이랑 사이 고랑, 방위 20° */
  home: [0.0, 1.0] as V2,
  homeFacing: 20,
  /** 창고 문 앞 */
  shedDoor: [-4.6, -1.75] as V2,
  compost: [1.2, -2.6] as V2,
  bank: [0.6, 2.85] as V2,
  pathPost: [3.8, 2.85] as V2,
  wondumakPost: [4.05, 0.9] as V2,
  yardLeft: [-4.75, 0.4] as V2,
  yardRight: [4.8, 1.75] as V2,
  fertilizer: [-4.6, -1.2] as V2,
  barleyBasket: [3.55, -0.75] as V2,
  emptySacks: [-4.6, -1.2] as V2,
  bench: [-3.3, -1.6] as V2,
} as const;

/** 고정 배치(키트 노드가 원점에 있으면 이 좌표로 옮긴다) */
export const FARM_LAYOUT: Readonly<Record<string, { pos: V3; rotY?: number }>> = {
  'bld.shed': { pos: [-4.3, 0, -3.05] },
  'bld.cold-store': { pos: [-1.5, 0, -3.1] },
  'bld.neighbor': { pos: [4.7, 0, -3.1] },
  'bld.wondumak': { pos: [4.8, 0, 0.1] },
  'deco.persimmon': { pos: [2.8, 0, -3.3] },
  'prop.shed-bench': { pos: [-3.3, 0, -1.6] },
  'prop.ledger': { pos: [-3.5, 0.45, -1.6], rotY: 12 },
  'prop.address-book': { pos: [-3.05, 0.45, -1.62], rotY: -8 },
  'prop.path-post': { pos: [3.8, 0.18, 2.85] },
  'prop.mailbox': { pos: [-0.35, 0, -2.45] },
};

/** 모종 상자 6개(둑 위 x −3.6~−0.6) */
export const TRAY_X = [-3.6, -3.0, -2.4, -1.8, -1.2, -0.6] as const;
export const BANK = { zMin: 2.55, zMax: 3.15, height: 0.18 } as const;
export const PRICE_SHEET_POS: V3 = [-3.5, 1.45, -1.98];
/** 창고 앞 처마 밑 전등(02-staging env.frost-night '창고 전등'). 앞벽에서 0.5 m 앞 */
export const SHED_LAMP_AT: V3 = [-3.9, 2.3, -1.45];
/**
 * 단일 GLB 창고(bld.shed, Tripo 생성)는 앞벽에 빈 게시 종이가 텍스처로 그려져 있다.
 * 값 종이를 그 자리에 조금 크게 덮어 종이가 두 장으로 보이지 않게 한다(1280×720 cam.farm.shed에서 맞춘 값).
 */
const SHED_NOTICE_FIT = { dx: -0.19, dy: -0.26, scale: 1.25 } as const;

export type SoilState = 'bare' | 'rich' | 'buried' | 'wet' | 'cracked';
export type Season = 'autumn' | 'winter' | 'spring' | 'summer';

/**
 * 흙 상태별 배율. 흙 색은 키트 꼭짓점 색(팔레트 soil)이나 기본 도형 색이 정하고, 흙 질감은 밝기 결만 더한다
 * (soilPatch). 그래서 배율은 1 근처다.
 */
const SOIL_TINT: Readonly<Record<SoilState, readonly [number, number, number]>> = {
  bare: [1, 1, 1],
  rich: [0.62, 0.55, 0.52],
  buried: [1.12, 1.06, 1.0],
  wet: [0.78, 0.76, 0.8],
  cracked: [1.22, 1.14, 1.02],
};
/** 기본 도형 흙 색(키트가 없을 때). 팔레트 soil보다 조금 밝은 붉은 갈색 */
const FALLBACK_SOIL = '#8a5f4f';
const GROUND_BASE = { normal: '#9a6c56', wet: '#7a5e54', cracked: '#b09074' } as const;
/** tex.soil 평균 휘도(선형). 실제 값은 받은 뒤 다시 잰다. */
const DEFAULT_SOIL_LUM = 0.063;

/** 흙 질감을 밝기 결(평균 1)로만 쓰는 패치. 색은 꼭짓점 색·재질 색이 정한다. */
function soilPatch(mat: MeshStandardMaterial, mean: { value: number }): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSoilMean = mean;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSoilMean;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 soilTex = texture2D( map, vMapUv );
          float soilLum = dot( soilTex.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( uSoilMean, 1e-3 );
          diffuseColor.rgb *= mix( 1.0, clamp( soilLum, 0.2, 2.5 ), 0.8 );
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => 'soil.v2';
}

/** 질감 평균 휘도(선형). 브라우저에서만 잰다(캔버스 1×1 축소). */
function meanLuminance(tex: Texture | null): number {
  const img = tex?.image as CanvasImageSource | undefined;
  if (!img || typeof document === 'undefined') return DEFAULT_SOIL_LUM;
  try {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return DEFAULT_SOIL_LUM;
    g.drawImage(img, 0, 0, 4, 4);
    const d = g.getImageData(0, 0, 4, 4).data;
    let sum = 0;
    const lin = (v: number) => Math.pow(v / 255, 2.2);
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * lin(d[i]!) + 0.7152 * lin(d[i + 1]!) + 0.0722 * lin(d[i + 2]!);
    const m = sum / 16;
    return m > 0.005 ? m : DEFAULT_SOIL_LUM;
  } catch {
    return DEFAULT_SOIL_LUM;
  }
}

export interface FarmDeps {
  readonly assets: AssetSource;
  readonly loader: AssetLoader;
  readonly materials: SharedMaterials;
}

export class FarmStage {
  readonly root = new Group();
  readonly onions = new OnionField();
  readonly priceSheet = new PriceSheet();
  private readonly deps: FarmDeps;
  private readonly nodes = new Map<string, Object3D>();
  private readonly trays: Object3D[] = [];
  private readonly rowMeshes: Mesh[] = [];
  private readonly rowMaterials: MeshStandardMaterial[] = [];
  private readonly groundMaterial: MeshStandardMaterial;
  private readonly bankTop: MeshStandardMaterial;
  private readonly owned: { dispose(): void }[] = [];
  private soilTex: Texture | null = null;
  private crackedTex: Texture | null = null;
  private soilLum = DEFAULT_SOIL_LUM;
  private crackedLum = DEFAULT_SOIL_LUM;
  private readonly soil: SoilState[] = Array.from({ length: ROW_COUNT }, () => 'bare' as SoilState);
  private envSoil: 'normal' | 'wet' | 'cracked' = 'normal';
  private grass: InstancedMesh | null = null;
  private built = false;
  /** 키트로 만든 노드 ID(나머지는 기본 도형) */
  readonly fromKit = new Set<string>();

  constructor(deps: FarmDeps) {
    this.deps = deps;
    this.root.name = 'scene.02.farm';
    this.root.userData.id = 'scene.02.farm';
    this.groundMaterial = this.own(new MeshStandardMaterial({ name: 'soil.ground', color: GROUND_BASE.normal, roughness: 0.96, metalness: 0, vertexColors: true }));
    this.groundMaterial.userData.soilMean = { value: DEFAULT_SOIL_LUM };
    soilPatch(this.groundMaterial, this.groundMaterial.userData.soilMean as { value: number });
    this.bankTop = this.own(new MeshStandardMaterial({ name: 'soil.bank', color: '#8a9a5a', roughness: 0.95, metalness: 0, vertexColors: true }));
  }

  get isBuilt(): boolean {
    return this.built;
  }

  /** 받침·지형·건물을 만든다. 다시 부르면 지우고 새로 만든다(키트가 늦게 도착했을 때). */
  build(soil: Texture | null, cracked: Texture | null, paper: Texture | null): void {
    this.clearBuilt();
    this.soilTex = soil;
    this.crackedTex = cracked;
    this.soilLum = meanLuminance(soil);
    this.crackedLum = meanLuminance(cracked);
    // 흙: 1 m = 0.25 반복(키트 UV 부호화 기준 repeat 16 × 0.5)
    if (soil) soil.repeat.set(KIT_UV_REPEAT * 0.5, KIT_UV_REPEAT * 0.5);
    if (cracked) cracked.repeat.set(KIT_UV_REPEAT * 0.5, KIT_UV_REPEAT * 0.5);
    this.groundMaterial.map = soil;
    this.groundMaterial.needsUpdate = true;
    this.buildGround();
    this.buildRows();
    for (const [id, l] of Object.entries(FARM_LAYOUT)) this.place(id, l.pos, l.rotY);
    for (let i = 0; i < TRAY_X.length; i++) {
      const tray = this.deps.assets.instance('prop.seedling-tray');
      tray.position.set(TRAY_X[i]!, BANK.height, 2.85);
      tray.rotation.y = ((i * 37) % 7 - 3) * 0.02;
      this.root.add(tray);
      this.trays.push(tray);
    }
    // 값 종이(캔버스). 창고 앞벽에서 2 cm 앞. 창고 모델마다 앞벽 깊이가 달라 실제 벽면을 광선으로 찾는다.
    this.priceSheet.setPaper(paper);
    const fit = this.nodes.get('bld.shed')?.userData.single ? SHED_NOTICE_FIT : { dx: 0, dy: 0, scale: 1 };
    const sx = PRICE_SHEET_POS[0] + fit.dx;
    const sy = PRICE_SHEET_POS[1] + fit.dy;
    const wallZ = this.frontWallZ(sx, sy) ?? PRICE_SHEET_POS[2];
    this.priceSheet.mesh.position.set(sx, sy, wallZ + 0.02);
    this.priceSheet.mesh.scale.setScalar(fit.scale);
    this.root.add(this.priceSheet.mesh);
    this.nodes.set('sign.price-sheet', this.priceSheet.mesh);
    this.onions.useKit(this.deps.loader);
    this.root.add(this.onions.group);
    this.buildGrassEdge();
    this.built = true;
    this.reset();
  }

  /** 창고 앞벽 z(x·y 지점에서 −z로 쏜 광선이 처음 닿는 면). 창고가 없으면 null */
  private frontWallZ(x: number, y: number): number | null {
    const shed = this.nodes.get('bld.shed');
    if (!shed) return null;
    this.root.updateMatrixWorld(true);
    const ray = new Raycaster(new Vector3(x, y, 2), new Vector3(0, 0, -1), 0, 8);
    const hit = ray.intersectObject(shed, true).find((h) => (h.object as Mesh).isMesh && h.object.visible);
    return hit && hit.point.z > -3.5 && hit.point.z < -1.0 ? hit.point.z : null;
  }

  /** 노드 찾기(키트 ID) */
  node(id: string): Object3D | null {
    const direct = this.nodes.get(id);
    if (direct) return direct;
    let found: Object3D | null = null;
    this.root.traverse((o) => {
      if (!found && stableId(o) === id) found = o;
    });
    return found;
  }

  get seedlingTrays(): readonly Object3D[] {
    return this.trays;
  }

  /** 가림 계산용 큰 물체 */
  occluders(): Object3D[] {
    return ['bld.shed', 'bld.cold-store', 'bld.neighbor', 'bld.wondumak', 'deco.persimmon'].map((id) => this.nodes.get(id)).filter((o): o is Object3D => !!o);
  }

  /** 모든 상태를 기본값(1번 사건 전 가을 해 질 녘)으로 */
  reset(): void {
    this.onions.setAll('none');
    this.onions.setWeeds(0);
    this.onions.restoreAll();
    this.onions.setShape('barley', null);
    for (let i = 1; i <= ROW_COUNT; i++) this.soil[i - 1] = 'bare';
    this.applySoil();
    for (const t of this.trays) {
      setVariant(t, 'full');
      t.visible = true;
    }
    this.setSeason('autumn');
    this.setWindowClosed(false, null);
    this.priceSheet.set({ thisYear: 'empty', nextLine: 0, glow: 0 });
    const door = this.node('bld.shed.door');
    if (door) door.rotation.y = 0;
  }

  setSeason(season: Season): void {
    const tree = this.nodes.get('deco.persimmon');
    if (!tree) return;
    setVariant(tree, season === 'autumn' ? 'autumn' : season === 'winter' ? 'bare' : season === 'spring' ? 'bud' : 'summer');
  }

  /** 이랑 흙 상태(1~8) */
  setSoil(states: Readonly<Partial<Record<number, SoilState>>>): void {
    for (const [k, v] of Object.entries(states)) {
      const i = Number(k);
      if (i >= 1 && i <= ROW_COUNT && v) this.soil[i - 1] = v;
    }
    this.applySoil();
  }

  /** 환경의 흙 재질(젖은 흙·갈라진 흙) */
  setEnvSoil(state: 'normal' | 'wet' | 'cracked'): void {
    this.envSoil = state;
    this.applySoil();
  }

  get soilStates(): readonly SoilState[] {
    return this.soil;
  }

  /** 이웃집 덧창. closed면 창을 덮는다. */
  async setWindowClosed(closed: boolean, run: Run | null, seconds = 0.5): Promise<void> {
    const shutter = this.node('bld.neighbor.shutter');
    if (!shutter) return;
    const openX = (shutter.userData.openX as number | undefined) ?? shutter.position.x;
    const closedX = (shutter.userData.closedX as number | undefined) ?? shutter.position.x - 0.6;
    shutter.userData.openX = openX;
    shutter.userData.closedX = closedX;
    const to = closed ? closedX : openX;
    shutter.userData.closed = closed;
    const glass = this.node('bld.neighbor.window.glass');
    if (!run || run.skipping) {
      shutter.position.x = to;
      if (glass) glass.visible = !closed;
      return;
    }
    const from = shutter.position.x;
    await run.tween(seconds, (k) => (shutter.position.x = from + (to - from) * k), ease.inOut);
    if (glass) glass.visible = !closed;
  }

  get windowClosed(): boolean {
    return !!this.node('bld.neighbor.shutter')?.userData.closed;
  }

  private applySoil(): void {
    for (let i = 0; i < this.rowMaterials.length; i++) {
      const m = this.rowMaterials[i]!;
      const state = this.soil[i] ?? 'bare';
      const cracked = this.envSoil === 'cracked' && state !== 'rich';
      const map = cracked && this.crackedTex ? this.crackedTex : this.soilTex;
      if (m.map !== map) {
        if (!m.map !== !map) m.needsUpdate = true;
        m.map = map;
      }
      (m.userData.soilMean as { value: number }).value = map === this.crackedTex ? this.crackedLum : this.soilLum;
      const t = SOIL_TINT[cracked ? 'cracked' : state];
      m.color.setRGB(t[0], t[1], t[2]);
      if (this.envSoil === 'wet') m.color.multiply(new Color(0.8, 0.78, 0.8));
      if (m.userData.fallbackColor) m.color.multiply(m.userData.fallbackColor as Color);
    }
    const gmap = this.envSoil === 'cracked' && this.crackedTex ? this.crackedTex : this.soilTex;
    if (this.groundMaterial.map !== gmap) {
      if (!this.groundMaterial.map !== !gmap) this.groundMaterial.needsUpdate = true;
      this.groundMaterial.map = gmap;
    }
    (this.groundMaterial.userData.soilMean as { value: number }).value = gmap === this.crackedTex ? this.crackedLum : this.soilLum;
    this.groundMaterial.color.set(GROUND_BASE[this.envSoil]);
  }

  private place(id: string, pos: V3, rotY = 0): void {
    const obj = this.deps.assets.instance(id, { required: id !== 'deco.persimmon' && id !== 'prop.mailbox' });
    if (!obj.userData.baked) {
      obj.position.set(...pos);
      obj.rotation.y = (rotY * Math.PI) / 180;
    }
    if (!obj.userData.fallback) this.fromKit.add(id);
    this.root.add(obj);
    this.nodes.set(id, obj);
  }

  private buildGround(): void {
    const kitBoard = this.deps.assets.kitNode('board.farm');
    if (kitBoard) {
      this.root.add(kitBoard);
      this.nodes.set('board.farm', kitBoard);
      this.fromKit.add('board.farm');
      for (const id of ['terrain.neighbor-rows', 'terrain.bank', 'path.edge']) {
        const n = this.deps.assets.kitNode(id);
        if (n) {
          this.root.add(n);
          this.nodes.set(id, n);
          this.fromKit.add(id);
        }
      }
      const statics = this.deps.assets.kitNode('kit-farm.static');
      if (statics) this.root.add(statics);
      // 받침 윗면 흙 질감: pal.soil 재질은 흙 재질로
      kitBoard.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && /soil/.test((m.material as MSM).name ?? '')) m.material = this.groundMaterial;
      });
      if (this.nodes.has('terrain.bank') && this.nodes.has('path.edge')) return;
    }
    if (!kitBoard) {
      // 나무 받침(12 × 8 × 0.4)과 흙 윗면
      const frame = new PartsBuilder()
        .box([12.2, 0.4, 8.2], [0, -0.21, 0], '#583c2b', { round: 0.06, ao: 0.35 })
        .box([12.36, 0.08, 8.36], [0, -0.38, 0], '#3e2a22', { round: 0.03 });
      const board = new Mesh(frame.build(), this.deps.materials.kit);
      board.name = 'board.farm';
      board.userData.id = 'board.farm';
      board.receiveShadow = true;
      this.root.add(board);
      this.nodes.set('board.farm', board);
      const top = new PlaneGeometry(12, 8, 24, 16);
      top.rotateX(-Math.PI / 2);
      jitterGround(top);
      boxProjectUv(top);
      addGroundColors(top);
      const ground = new Mesh(top, this.groundMaterial);
      ground.name = 'board.farm.top';
      ground.receiveShadow = true;
      ground.position.y = 0.002;
      this.owned.push(top);
      this.root.add(ground);
      // 이웃 밭 두 이랑
      const nb = new PartsBuilder();
      for (const z of [-1.7, -1.2]) nb.box([2.1, 0.11, 0.32], [4.75, 0.05, z], '#ffffff', { round: 0.05, jitter: 0.02, ao: 0.3 });
      const neighborRows = new Mesh(nb.build(), this.groundMaterial);
      neighborRows.name = 'terrain.neighbor-rows';
      neighborRows.userData.id = 'terrain.neighbor-rows';
      neighborRows.receiveShadow = true;
      this.owned.push(neighborRows.geometry);
      this.root.add(neighborRows);
      this.nodes.set('terrain.neighbor-rows', neighborRows);
    }
    // 둑(높이 0.18)과 가장자리 길
    const bank = new PartsBuilder()
      .box([11.6, BANK.height, BANK.zMax - BANK.zMin], [0, BANK.height / 2, (BANK.zMin + BANK.zMax) / 2], '#ffffff', { round: 0.07, jitter: 0.015, ao: 0.35 });
    const bankMesh = new Mesh(bank.build(), this.bankTop);
    bankMesh.name = 'terrain.bank';
    bankMesh.userData.id = 'terrain.bank';
    bankMesh.receiveShadow = true;
    this.owned.push(bankMesh.geometry);
    this.root.add(bankMesh);
    this.nodes.set('terrain.bank', bankMesh);
    const path = new PartsBuilder().box([12, 0.02, 0.75], [0, 0.01, 3.62], '#c39a74', { round: 0.01, jitter: 0.004, ao: 0 });
    for (let i = 0; i < 9; i++) path.box([0.3 + (i % 3) * 0.1, 0.012, 0.08], [-5.2 + i * 1.3, 0.022, 3.45 + (i % 2) * 0.32], '#a88964', { round: 0.004, ao: 0 });
    const pathMesh = new Mesh(path.build(), this.deps.materials.kit);
    pathMesh.name = 'path.edge';
    pathMesh.userData.id = 'path.edge';
    pathMesh.receiveShadow = true;
    this.root.add(pathMesh);
    this.nodes.set('path.edge', pathMesh);
  }

  private buildRows(): void {
    const kitRows = this.deps.assets.kitNode('terrain.rows');
    const rowsGroup = kitRows ?? new Group();
    rowsGroup.name = 'terrain.rows';
    rowsGroup.userData.id = 'terrain.rows';
    for (let i = 1; i <= ROW_COUNT; i++) {
      const mat = this.own(new MeshStandardMaterial({ name: `soil.row.${i}`, map: this.soilTex, roughness: 0.96, metalness: 0, vertexColors: true }));
      mat.userData.soilMean = { value: this.soilLum };
      soilPatch(mat, mat.userData.soilMean as { value: number });
      this.rowMaterials.push(mat);
      let row = kitRows ? findById(kitRows, `row.${i}`) : null;
      if (row) {
        row.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) {
            if (!m.geometry.getAttribute('color')) mat.vertexColors = false;
            m.material = mat;
            m.receiveShadow = true;
            this.rowMeshes.push(m);
          }
        });
        this.fromKit.add(`row.${i}`);
      } else {
        const b = new PartsBuilder().box([6.6, 0.12, 0.34], [0, 0.06, 0], '#ffffff', { round: 0.055, jitter: 0.012, ao: 0.4 });
        mat.userData.fallbackColor = new Color(FALLBACK_SOIL);
        const m = new Mesh(b.build(), mat);
        m.name = `row.${i}`;
        m.userData.id = `row.${i}`;
        m.position.set(0, 0, rowZ(i));
        m.receiveShadow = true;
        this.owned.push(m.geometry);
        rowsGroup.add(m);
        this.rowMeshes.push(m);
        row = m;
      }
      this.nodes.set(`row.${i}`, row);
    }
    this.root.add(rowsGroup);
    this.nodes.set('terrain.rows', rowsGroup);
  }

  /** 받침 가장자리 풀(kit-farm-deco의 deco.grass-edge, 없으면 잎 원형 인스턴스) */
  private buildGrassEdge(): void {
    const deco = this.deps.assets.kitNode('deco.grass-edge');
    if (deco) {
      this.root.add(deco);
      this.nodes.set('deco.grass-edge', deco);
      return;
    }
    const geo = proceduralLeafProto(6);
    this.owned.push(geo);
    const mat = this.own(new MeshStandardMaterial({ name: 'deco.grass', color: '#7d8a46', roughness: 0.9, metalness: 0, side: DoubleSide }));
    const spots: [number, number][] = [];
    for (let i = 0; i < 70; i++) {
      const t = i / 70;
      // 뒤 가장자리·양옆·둑 앞
      if (i < 22) spots.push([-5.9 + t * (70 / 22) * 11.8, -3.88]);
      else if (i < 34) spots.push([-5.88, -3.6 + ((i - 22) / 12) * 6.0]);
      else if (i < 46) spots.push([5.88, -3.6 + ((i - 34) / 12) * 6.0]);
      else spots.push([-5.8 + ((i - 46) / 24) * 11.6, 3.18]);
    }
    const inst = new InstancedMesh(geo, mat, spots.length);
    const m4 = new Matrix4();
    const q = new Quaternion();
    const s = new Vector3();
    const p = new Vector3();
    spots.forEach(([x, z], i) => {
      const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const h = 0.14 + r * 0.16;
      q.setFromAxisAngle(new Vector3(0, 1, 0), r * 6.28);
      inst.setMatrixAt(i, m4.compose(p.set(x + (r - 0.5) * 0.15, z > 3 ? BANK.height - 0.02 : 0, z + (r - 0.5) * 0.1), q, s.set(h * 1.5, h, h * 1.5)));
    });
    inst.name = 'deco.grass-edge';
    inst.receiveShadow = true;
    this.grass = inst;
    this.root.add(inst);
  }

  private own<T extends { dispose(): void }>(r: T): T {
    this.owned.push(r);
    return r;
  }

  private clearBuilt(): void {
    for (const child of [...this.root.children]) {
      if (child === this.onions.group || child === this.priceSheet.mesh) continue;
      child.removeFromParent();
    }
    this.onions.group.removeFromParent();
    this.priceSheet.mesh.removeFromParent();
    // 기본 도형 형상은 우리가 만든 것이라 해제한다(키트 복제본의 형상은 캐시 소유).
    for (const o of this.nodes.values()) disposeFallback(o);
    for (const t of this.trays) disposeFallback(t);
    this.nodes.clear();
    this.trays.length = 0;
    this.rowMeshes.length = 0;
    for (const m of this.rowMaterials) m.dispose();
    this.rowMaterials.length = 0;
    this.grass?.dispose();
    this.grass = null;
    this.fromKit.clear();
    this.built = false;
  }

  dispose(): void {
    this.clearBuilt();
    for (const r of this.owned) r.dispose();
    this.owned.length = 0;
    this.onions.dispose();
    this.priceSheet.dispose();
    this.root.removeFromParent();
  }
}

/** 기본 도형이면 형상을 해제한다. */
export function disposeFallback(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    let fb = false;
    o.traverseAncestors((a) => {
      if (a.userData.fallback) fb = true;
    });
    if (fb || o.userData.fallback) m.geometry.dispose();
  });
}

export function findById(root: Object3D, id: string): Object3D | null {
  let found: Object3D | null = null;
  root.traverse((o) => {
    if (!found && stableId(o) === id) found = o;
  });
  return found;
}

/** '<ID>.<상태>' 자식 중 하나만 보이게 한다. 묶음 표에 없는 ID는 같은 접두어 형제 모두를 묶음으로 본다. */
export function setVariant(root: Object3D, state: string): boolean {
  const id = stableId(root);
  const group = VARIANT_GROUPS[id];
  const want = `${id}.${state}`;
  let found = false;
  root.traverse((o) => {
    const sid = stableId(o);
    if (!sid.startsWith(`${id}.`)) return;
    const suffix = sid.slice(id.length + 1);
    if (group && !group.includes(suffix)) return;
    if (sid === want) {
      o.visible = true;
      found = true;
    } else if (group) o.visible = false;
  });
  return found;
}

function jitterGround(g: PlaneGeometry): void {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const edge = Math.abs(x) > 5.9 || Math.abs(z) > 3.9;
    if (edge) continue;
    p.setY(i, (Math.sin(x * 2.1 + z * 1.3) + Math.sin(x * 4.7 - z * 3.1) * 0.5) * 0.008);
  }
  g.computeVertexNormals();
}

/** 받침 윗면 꼭짓점 색(가장자리 살짝 어둡게, 마당 쪽 밝게) */
function addGroundColors(g: PlaneGeometry): void {
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const edge = Math.min(6 - Math.abs(x), 4 - Math.abs(z));
    const k = 0.82 + Math.min(1, edge / 0.8) * 0.18;
    const yard = z < -1.6 || Math.abs(x) > 3.5 ? 1.06 : 1;
    colors[i * 3] = k * yard;
    colors[i * 3 + 1] = k * yard * 0.98;
    colors[i * 3 + 2] = k * yard * 0.95;
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
}
