// 공용 재질. 키트 GLB와 임시 도형은 같은 규칙(꼭짓점 색 × 붓결 질감, 거칠기 0.9, 금속 0)을 쓴다.
// docs/assets/02-asset-list.md 3절 '스타일 규칙'. Tripo 모델 재질도 거칠기 0.9 무광으로 맞춘다.
import {
  Color,
  DoubleSide,
  type Material,
  MeshStandardMaterial,
  RepeatWrapping,
  type Texture,
} from 'three';

/**
 * 키트 UV 부호화 반복 수. tools/blender/build-kit.mjs가 상자 투영 UV를 uv' = 0.5 + uv/16으로 옮겨 반출하므로
 * 런타임 질감은 repeat 16을 준다. 기본 도형(geom.ts)도 같은 부호화를 써서 한 재질·질감을 함께 쓴다.
 */
export const KIT_UV_REPEAT = 16;

/** 공용 팔레트(tools/blender/palette.json과 같은 값) */
export const PAL = {
  soil: '#6d4d46',
  'soil-dark': '#493735',
  'soil-rich': '#3e2a22',
  'soil-dry': '#a88964',
  wood: '#8e6a5b',
  'wood-dark': '#583c2b',
  'wood-light': '#c39a74',
  rust: '#945f47',
  tin: '#9aa3a8',
  metal: '#7d7f80',
  straw: '#d8b073',
  paper: '#f3e3c4',
  sack: '#e5743f',
  onion: '#b3622f',
  leaf: '#6f8f3f',
  'leaf-dark': '#3f5f2e',
  'leaf-dry': '#c9b45a',
  crate: '#d9a63e',
  concrete: '#9a948a',
  chalk: '#2f4a3e',
  navy: '#2f3b55',
  peg: '#d9bf98',
  'neighbor-1': '#b8553a',
  'neighbor-2': '#3f6f8f',
  'neighbor-3': '#6f7f3a',
  vinyl: '#e6eef0',
  glow: '#ffd9a8',
} as const;

export type PalName = keyof typeof PAL;

export function palColor(name: PalName): Color {
  return new Color(PAL[name]);
}

/** 붓결 질감의 평균 밝기(tex.kit-paint 실측 142/255). 곱했을 때 평균 밝기가 그대로가 되도록 뺀다. */
const KIT_PAINT_MEAN = 0.557;
/** 붓결 세기. 1이면 질감 명암을 그대로, 0이면 없음 */
const KIT_PAINT_STRENGTH = 0.55;

// map을 붓결(밝기 변조)로만 쓰는 패치. 같은 함수 객체를 공유해 프로그램을 한 번만 만든다.
function kitPaintPatch(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
      float kitPaint = texture2D( map, vMapUv ).r;
      diffuseColor.rgb *= 1.0 + ( kitPaint - ${KIT_PAINT_MEAN.toFixed(3)} ) * ${KIT_PAINT_STRENGTH.toFixed(2)};
    #endif`,
  );
}

export interface SharedMaterials {
  /** 키트 기본(pal.vc). 꼭짓점 색 × 붓결 */
  readonly kit: MeshStandardMaterial;
  /** 반투명 키트(pal.vc-alpha) */
  readonly kitAlpha: MeshStandardMaterial;
  /** 발광(pal.glow) */
  readonly glow: MeshStandardMaterial;
  /** 양면 키트(종이·잎처럼 얇은 면) */
  readonly kitDouble: MeshStandardMaterial;
  setKitPaint(tex: Texture | null): void;
  /** 창고 전등·창 불빛 세기(0~1) */
  setLamps(level: number): void;
  dispose(): void;
}

export function createSharedMaterials(): SharedMaterials {
  const make = (opts: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...opts });
    m.onBeforeCompile = kitPaintPatch;
    return m;
  };
  const kit = make({ name: 'pal.vc' });
  const kitDouble = make({ name: 'pal.vc-double', side: DoubleSide });
  const kitAlpha = make({ name: 'pal.vc-alpha', transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide });
  const glow = new MeshStandardMaterial({ name: 'pal.glow', color: PAL.glow, emissive: new Color(PAL.glow), emissiveIntensity: 0.2, roughness: 0.9, metalness: 0 });
  return {
    kit,
    kitAlpha,
    glow,
    kitDouble,
    setKitPaint(tex) {
      if (tex) {
        // 키트 UV 부호화(geom.ts KIT_UV_REPEAT)에 맞춰 1 m = 0.5 반복
        tex.repeat.set(KIT_UV_REPEAT, KIT_UV_REPEAT);
        tex.wrapS = RepeatWrapping;
        tex.wrapT = RepeatWrapping;
      }
      for (const m of [kit, kitAlpha, kitDouble]) {
        if (m.map === tex) continue;
        // map 유무가 바뀌면 셰이더 정의가 달라지므로 다시 컴파일하게 한다.
        m.map = tex;
        m.needsUpdate = true;
      }
    },
    setLamps(level) {
      glow.emissiveIntensity = 0.15 + Math.max(0, Math.min(1, level)) * 1.6;
    },
    dispose() {
      for (const m of [kit, kitAlpha, glow, kitDouble]) m.dispose();
    },
  };
}

/**
 * 키트 GLB의 재질을 공용 재질로 바꾼다. 이름이 pal.*이면 공용 재질, 아니면 거칠기만 맞춘다.
 * 바꾼 원래 재질은 dispose 목록으로 돌려준다.
 */
export function kitMaterialFor(original: Material, shared: SharedMaterials, hasVertexColors: boolean): Material {
  const name = original.name ?? '';
  if (name.startsWith('pal.glow')) return shared.glow;
  if (name.startsWith('pal.vc-alpha') || name.startsWith('pal.vinyl')) return shared.kitAlpha;
  if (name.startsWith('pal.') && hasVertexColors) {
    return (original as MeshStandardMaterial).side === DoubleSide ? shared.kitDouble : shared.kit;
  }
  if (name.startsWith('pal.') && original instanceof MeshStandardMaterial) {
    // 꼭짓점 색이 없는 팔레트 재질: 이름의 팔레트 색을 쓰고 붓결만 더한다.
    const key = name.slice(4) as PalName;
    const m = original.clone();
    m.vertexColors = false;
    if (Object.hasOwn(PAL, key)) m.color.set(PAL[key]);
    m.roughness = 0.9;
    m.metalness = 0;
    m.map = shared.kit.map;
    m.onBeforeCompile = kitPaintPatch;
    return m;
  }
  normalizeTripoMaterial(original);
  return original;
}

/** Tripo 모델 재질을 무광으로 맞춘다(금속 0, 거칠기 0.9, 법선·거칠기 지도 없음). */
export function normalizeTripoMaterial(m: Material): void {
  if (!(m instanceof MeshStandardMaterial)) return;
  m.metalness = 0;
  m.roughness = 0.9;
  m.metalnessMap = null;
  m.roughnessMap = null;
  m.envMapIntensity = 0;
  if (m.map) m.map.anisotropy = 4;
}

/** 같은 패치를 쓰는 다른 재질(흙 등)이 프로그램을 공유하도록 노출한다. */
export const kitPaintOnBeforeCompile = kitPaintPatch;
