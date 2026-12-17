// 판 뒤의 하늘 그림(2:1 띠)과 화면 막. 둘 다 화면 공간 사각형 하나씩이다(드로 콜 1씩).
// 하늘 그림의 지평선(위에서 약 58%)을 무대 판의 뒤 가장자리 조금 위에 맞추고, 가로는 화면을 덮게 늘린다.
// 세로 화면에서 그림이 모자라면 위는 거울로 이어 붙여 흐리게, 아래는 어둡게 녹여 채운다(과도한 확대를 막는다).
import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture, Vector2, Vector3 } from 'three';

/** 그림 아래에서 지평선까지 비율(위에서 58%) */
export const SKY_HORIZON_FROM_BOTTOM = 0.42;

const vertex = /* glsl */ `
  void main() {
    gl_Position = vec4( position.xy, 0.9999, 1.0 );
  }
`;

const skyFragment = /* glsl */ `
  uniform sampler2D mapA;
  uniform sampler2D mapB;
  uniform float hasA;
  uniform float hasB;
  uniform float mixK;
  uniform vec3 colA;
  uniform vec3 colB;
  uniform vec2 resolution;
  uniform float horizonPx;
  uniform float imgW;
  uniform float offsetX;
  uniform float hv;
  uniform vec3 star;      // x, y(px), 밝기
  uniform float starSize; // px
  uniform float dim;      // 0~1 흐림(창이 열렸을 때)

  // 그림 밖은 가장자리 줄을 늘이면 세로 줄무늬가 생긴다. 위는 그림을 거울로 이어 붙인 뒤 아주 흐린 밉맵 색(가로 3텍셀)으로 녹이고,
  // 아래(판 밑)는 따뜻하게 어둡게 가라앉혀 판이 탁자 위 모형처럼 떠 보이게 한다.
  vec3 sampleSky( sampler2D map, float has, vec3 fallback, float u, float v ) {
    if ( has < 0.5 ) return fallback;
    float vm = v > 1.0 ? 2.0 - v : v;
    vec2 uv = vec2( clamp( u, 0.001, 0.999 ), clamp( vm, 0.002, 0.998 ) );
    vec3 c = texture2D( map, uv ).rgb;
    vec3 top = texture2D( map, vec2( uv.x, 0.9 ), 9.0 ).rgb;
    vec3 bottom = texture2D( map, vec2( uv.x, 0.05 ), 9.0 ).rgb * vec3( 0.62, 0.55, 0.5 );
    c = mix( c, top, smoothstep( 1.0, 1.35, v ) );
    c = mix( c, bottom, 1.0 - smoothstep( 0.0, 0.14, v ) );
    return c;
  }

  void main() {
    vec2 frag = gl_FragCoord.xy;
    float u = ( frag.x - ( resolution.x - imgW ) * 0.5 - offsetX ) / imgW;
    float imgH = imgW * 0.5;
    float v = ( frag.y - horizonPx ) / imgH + hv;
    vec3 a = sampleSky( mapA, hasA, colA, u, v );
    vec3 b = sampleSky( mapB, hasB, colB, u, v );
    vec3 c = mix( a, b, mixK );
    if ( star.z > 0.001 ) {
      vec2 d = frag - star.xy;
      float r = length( d ) / starSize;
      float core = exp( -r * r * 6.0 );
      float halo = exp( -r * 1.6 ) * 0.35;
      float spike = ( exp( -abs( d.x ) / ( starSize * 0.08 ) ) * exp( -abs( d.y ) / ( starSize * 1.4 ) )
                    + exp( -abs( d.y ) / ( starSize * 0.08 ) ) * exp( -abs( d.x ) / ( starSize * 1.4 ) ) ) * 0.5;
      c += vec3( 1.0, 0.92, 0.72 ) * ( core * 1.6 + halo + spike ) * star.z;
    }
    c = mix( c, c * 0.55, dim );
    gl_FragColor = vec4( c, 1.0 );
    #include <colorspace_fragment>
  }
`;

const curtainFragment = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  void main() {
    // 종이 결: 아주 약한 잡음
    float n = fract( sin( dot( floor( gl_FragCoord.xy * 0.5 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    gl_FragColor = vec4( color * ( 0.97 + n * 0.03 ), opacity );
    #include <colorspace_fragment>
  }
`;

export class SkyBackdrop {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private current: Texture | null = null;
  private currentColor = new Color('#8a6a78');

  constructor() {
    this.material = new ShaderMaterial({
      name: 'sky.backdrop',
      vertexShader: vertex,
      fragmentShader: skyFragment,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      uniforms: {
        mapA: { value: null },
        mapB: { value: null },
        hasA: { value: 0 },
        hasB: { value: 0 },
        mixK: { value: 0 },
        colA: { value: new Color('#8a6a78') },
        colB: { value: new Color('#8a6a78') },
        resolution: { value: new Vector2(1, 1) },
        horizonPx: { value: 0 },
        imgW: { value: 1 },
        offsetX: { value: 0 },
        hv: { value: SKY_HORIZON_FROM_BOTTOM },
        star: { value: new Vector3(0, 0, 0) },
        starSize: { value: 10 },
        dim: { value: 0 },
      },
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.name = 'sky.backdrop';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.matrixAutoUpdate = false;
  }

  /** 하늘 교차 시작. 다음 mix(k) 호출로 0→1 보간한다. */
  beginCross(next: Texture | null, nextColor: string): void {
    const u = this.material.uniforms;
    u.mapA!.value = this.current;
    u.hasA!.value = this.current ? 1 : 0;
    (u.colA!.value as Color).copy(this.currentColor);
    u.mapB!.value = next;
    u.hasB!.value = next ? 1 : 0;
    (u.colB!.value as Color).set(nextColor);
    u.mixK!.value = 0;
    this.current = next;
    this.currentColor.set(nextColor);
  }

  mix(k: number): void {
    this.material.uniforms.mixK!.value = Math.max(0, Math.min(1, k));
  }

  /** 바로 바꾼다. */
  set(tex: Texture | null, color: string): void {
    this.beginCross(tex, color);
    this.mix(1);
  }

  get texture(): Texture | null {
    return this.current;
  }

  /**
   * 화면에 맞춘다. 단위는 그리기 버퍼 px(아래가 0).
   * horizonPx: 그림 지평선을 둘 높이, parallax: −1~1(카메라 방위에 따른 미세 이동)
   */
  layout(width: number, height: number, horizonPx: number, parallax: number): void {
    const u = this.material.uniforms;
    (u.resolution!.value as Vector2).set(width, height);
    const hv = SKY_HORIZON_FROM_BOTTOM;
    // 지평선 위 하늘이 화면 위끝까지 덮을 만큼, 다만 화면 폭의 2.2배를 넘지 않게
    const needForTop = ((height - horizonPx) / (1 - hv)) * 2;
    const imgW = Math.min(width * 2.2, Math.max(width * 1.12, needForTop * 0.85));
    u.imgW!.value = imgW;
    u.horizonPx!.value = horizonPx;
    u.offsetX!.value = Math.max(-1, Math.min(1, parallax)) * (imgW - width) * 0.45;
  }

  /** 도입의 별. x·y는 그리기 버퍼 px(아래가 0), brightness 0이면 끈다. */
  setStar(x: number, y: number, brightness: number, sizePx: number): void {
    const u = this.material.uniforms;
    (u.star!.value as Vector3).set(x, y, brightness);
    u.starSize!.value = sizePx;
  }

  setDim(k: number): void {
    this.material.uniforms.dim!.value = k;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/** 화면 전체를 덮는 종이색 막(전환·로드 대기·움직임 줄이기 전환) */
export class Curtain {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(color = '#efe2c8') {
    this.material = new ShaderMaterial({
      name: 'stage.curtain',
      vertexShader: vertex.replace('0.9999', '-0.9999'),
      fragmentShader: curtainFragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      uniforms: { color: { value: new Color(color) }, opacity: { value: 0 } },
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.name = 'stage.curtain';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100000;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  get opacity(): number {
    return this.material.uniforms.opacity!.value as number;
  }

  set opacity(v: number) {
    const k = Math.max(0, Math.min(1, v));
    this.material.uniforms.opacity!.value = k;
    this.mesh.visible = k > 0.001;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
