// 선택 대상 강조(docs/scenes/02-staging.md '표식과 강조'). 가리키기는 흰 외곽선 1 px, 미리보기는 금빛(#f2c14e) 2 px.
// 뒷면만 그리는 껍질 메시를 화면 공간 법선 방향으로 px만큼 밀어 그린다(후처리 없이 대상마다 드로 콜 1).
// 결과의 좋고 나쁨을 색으로 암시하지 않는다(세 대상 같은 규칙).
import {
  BackSide,
  Color,
  type InstancedMesh,
  Mesh,
  type Object3D,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
} from 'three';

const vertex = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  uniform vec2 resolution;
  uniform float width;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 local = vec4( transformed, 1.0 );
    vec3 n = objectNormal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      n = mat3( instanceMatrix ) * n;
    #endif
    vec4 clip = projectionMatrix * modelViewMatrix * local;
    vec3 viewN = normalize( normalMatrix * n );
    vec2 dir = normalize( ( projectionMatrix * vec4( viewN, 0.0 ) ).xy + 1e-6 );
    clip.xy += dir * width * 2.0 / resolution * clip.w;
    // 원래 면보다 약간 뒤에 두어 앞면을 덮지 않게 한다.
    clip.z += 0.0004 * clip.w;
    gl_Position = clip;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  void main() {
    gl_FragColor = vec4( color, opacity );
    #include <colorspace_fragment>
  }
`;

export type HighlightLevel = 'none' | 'hover' | 'preview';

export const HIGHLIGHT_STYLE: Readonly<Record<Exclude<HighlightLevel, 'none'>, { color: string; width: number }>> = {
  hover: { color: '#ffffff', width: 1.25 },
  preview: { color: '#f2c14e', width: 2.4 },
};

export class OutlineMaterials {
  readonly hover: ShaderMaterial;
  readonly preview: ShaderMaterial;
  private readonly all: ShaderMaterial[] = [];

  constructor() {
    this.hover = this.make(HIGHLIGHT_STYLE.hover.color, HIGHLIGHT_STYLE.hover.width);
    this.preview = this.make(HIGHLIGHT_STYLE.preview.color, HIGHLIGHT_STYLE.preview.width);
  }

  /** 그리기 버퍼 크기(px) */
  setResolution(w: number, h: number, pixelRatio: number): void {
    for (const m of this.all) {
      (m.uniforms.resolution!.value as Vector2).set(w, h);
      m.uniforms.width!.value = (m.userData.baseWidth as number) * pixelRatio;
    }
  }

  private make(color: string, width: number): ShaderMaterial {
    const m = new ShaderMaterial({
      name: 'stage.outline',
      vertexShader: vertex,
      fragmentShader: fragment,
      side: BackSide,
      fog: false,
      toneMapped: false,
      uniforms: { color: { value: new Color(color) }, opacity: { value: 1 }, resolution: { value: new Vector2(1280, 720) }, width: { value: width } },
    });
    m.userData.baseWidth = width;
    this.all.push(m);
    return m;
  }

  dispose(): void {
    for (const m of this.all) m.dispose();
  }
}

/**
 * 대상 하나의 외곽선. 대상 아래 보이는 메시마다 같은 형상을 쓰는 껍질 메시를 자식으로 붙인다.
 * 형상은 공유하므로 해제하지 않는다.
 */
export class TargetOutline {
  private readonly hulls: Mesh[] = [];
  private level: HighlightLevel = 'none';
  private readonly materials: OutlineMaterials;

  constructor(roots: readonly Object3D[], materials: OutlineMaterials) {
    this.materials = materials;
    const meshes: Mesh[] = [];
    for (const root of roots) {
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh || m.userData.noOutline || m.userData.hit || m.userData.outlineHull) return;
        meshes.push(m);
      });
    }
    for (const m of meshes) {
      let hull: Mesh;
      if ((m as InstancedMesh).isInstancedMesh) {
        const src = m as InstancedMesh;
        const inst = new (src.constructor as typeof InstancedMesh)(src.geometry, materials.hover, src.count);
        inst.instanceMatrix = src.instanceMatrix;
        hull = inst;
      } else if ((m as { isSkinnedMesh?: boolean }).isSkinnedMesh) {
        // 인물은 대상이 아니지만, 대상으로 쓰일 때는 같은 뼈대를 공유한다.
        const s = m as unknown as SkinnedMesh;
        const sk = new SkinnedMesh(s.geometry, materials.hover);
        sk.bind(s.skeleton, s.bindMatrix);
        hull = sk;
      } else {
        hull = new Mesh(m.geometry, materials.hover);
      }
      hull.name = `${m.name}:outline`;
      hull.userData.outlineHull = true;
      hull.userData.noOutline = true;
      hull.raycast = () => {};
      hull.castShadow = false;
      hull.receiveShadow = false;
      hull.visible = false;
      hull.renderOrder = 1;
      m.add(hull);
      this.hulls.push(hull);
    }
  }

  get current(): HighlightLevel {
    return this.level;
  }

  set(level: HighlightLevel): void {
    if (level === this.level) return;
    this.level = level;
    const mat = level === 'preview' ? this.materials.preview : this.materials.hover;
    for (const h of this.hulls) {
      h.material = mat;
      h.visible = level !== 'none';
    }
  }

  dispose(): void {
    for (const h of this.hulls) h.removeFromParent();
    this.hulls.length = 0;
  }
}
