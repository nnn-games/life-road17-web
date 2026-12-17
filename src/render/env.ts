// 환경 프리셋 적용. 조명·안개·노출·하늘 그림·떠다니는 입자·불빛을 한 묶음으로 보간한다(기본 1.0 s).
// 안개는 늘 켜 두고 '없음'은 거리만 멀리 둬 셰이더 재컴파일을 피한다. 그림자는 주광 하나만 드리운다(지도 1024).
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Object3D,
  PointLight,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { AssetLoader } from './loader.ts';
import type { SharedMaterials } from './materials.ts';
import type { AmbientField } from './particles.ts';
import { directionFrom, ENV_PRESETS, type EnvPreset, type EnvPresetId } from './presets.ts';
import type { SkyBackdrop } from './sky.ts';
import { ease, lerp, type Run } from './timeline.ts';

export const SHADOW_MAP_SIZE = 1024;
const SUN_DISTANCE = 22;
const NO_FOG = { near: 400, far: 800 };
/**
 * 프리셋 lamps 1일 때 전등 점광원 세기(cd, 감쇠 2). 2 m 아래 땅의 밝기가 달빛(env.frost-night 0.5)의 두 배쯤이다.
 * 전등은 늘 장면에 두고 세기만 바꾼다(빛 개수가 바뀌면 모든 재질 셰이더를 다시 만든다).
 */
const LAMP_INTENSITY = 4.5;

interface EnvState {
  sunColor: Color;
  sunIntensity: number;
  sunDir: Vector3;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
  fogColor: Color;
  fogNear: number;
  fogFar: number;
  exposure: number;
  lamps: number;
}

function stateOf(p: EnvPreset): EnvState {
  const [x, y, z] = directionFrom(p.sun.azimuth, p.sun.elevation);
  return {
    sunColor: new Color(p.sun.color),
    sunIntensity: p.sun.intensity,
    sunDir: new Vector3(x, y, z),
    hemiSky: new Color(p.hemi.sky),
    hemiGround: new Color(p.hemi.ground),
    hemiIntensity: p.hemi.intensity,
    fogColor: new Color(p.fog?.color ?? p.backdrop),
    fogNear: p.fog?.near ?? NO_FOG.near,
    fogFar: p.fog?.far ?? NO_FOG.far,
    exposure: p.exposure,
    lamps: p.lamps,
  };
}

function copyState(s: EnvState): EnvState {
  return { ...s, sunColor: s.sunColor.clone(), sunDir: s.sunDir.clone(), hemiSky: s.hemiSky.clone(), hemiGround: s.hemiGround.clone(), fogColor: s.fogColor.clone() };
}

export interface EnvDeps {
  readonly scene: Scene;
  readonly renderer: WebGLRenderer;
  readonly sky: SkyBackdrop;
  readonly ambient: AmbientField;
  readonly loader: AssetLoader;
  readonly materials: SharedMaterials;
}

export class EnvController {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly fog: Fog;
  /** 무대 전등(02-staging '창고 전등'). 위치는 무대가 정하고 세기는 프리셋 lamps를 따른다. */
  readonly lamp: PointLight;
  private lampOn = false;
  /** 주광 그림자의 중심(무대 원점) */
  readonly sunTarget = new Object3D();
  private readonly deps: EnvDeps;
  private presetId: EnvPresetId = 'env.dusk';
  private state: EnvState;
  private reduced = false;
  /** 흐림(창이 열렸을 때) */
  private dimK = 0;
  /** 추가 조정(사건 연출의 '저녁빛이 진해짐' 등). 1이면 그대로 */
  private sunScale = 1;
  private token = 0;
  /** 외부(사건 연출)가 덮어쓰는 하늘 순환 중이면 true */
  private skyOverride = false;

  constructor(deps: EnvDeps) {
    this.deps = deps;
    const p = ENV_PRESETS['env.dusk'];
    this.state = stateOf(p);
    this.sun = new DirectionalLight(p.sun.color, p.sun.intensity);
    this.sun.name = 'env.sun';
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    const cam = this.sun.shadow.camera;
    cam.left = -8.5;
    cam.right = 8.5;
    cam.top = 8.5;
    cam.bottom = -8.5;
    cam.near = 2;
    cam.far = 50;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    this.sun.target = this.sunTarget;
    this.hemi = new HemisphereLight(p.hemi.sky, p.hemi.ground, p.hemi.intensity);
    this.hemi.name = 'env.hemi';
    this.fog = new Fog(this.state.fogColor, this.state.fogNear, this.state.fogFar);
    this.lamp = new PointLight('#ffc07a', 0, 7, 2);
    this.lamp.name = 'env.lamp';
    deps.scene.add(this.sun, this.sunTarget, this.hemi, this.lamp);
    deps.scene.fog = this.fog;
    this.write(this.state);
  }

  get current(): EnvPresetId {
    return this.presetId;
  }

  get preset(): EnvPreset {
    return ENV_PRESETS[this.presetId];
  }

  /** 전등 위치(월드). null이면 끈다. 매 프레임 불러도 된다. */
  setLamp(at: Vector3 | null): void {
    if (at) this.lamp.position.copy(at);
    this.lampOn = !!at;
    this.lamp.intensity = this.lampOn ? this.state.lamps * LAMP_INTENSITY * (1 - this.dimK * 0.35) : 0;
  }

  setReducedMotion(reduce: boolean): void {
    this.reduced = reduce;
    this.deps.ambient.setKind(this.preset.particles, reduce);
  }

  /** 즉시 적용 */
  set(id: EnvPresetId): void {
    this.token++;
    const p = ENV_PRESETS[id];
    this.presetId = id;
    this.state = stateOf(p);
    this.write(this.state);
    this.deps.sky.set(this.deps.loader.getTexture(p.sky ?? '') ?? null, p.backdrop);
    this.requestSky(p);
    this.deps.ambient.setKind(p.particles, this.reduced);
  }

  /** 보간 적용. run이 없거나 건너뛰는 중이면 즉시. 같은 프리셋이면 아무것도 하지 않는다. */
  async to(id: EnvPresetId, run: Run | null, seconds = 1.0): Promise<void> {
    if (id === this.presetId && !this.skyOverride) return;
    if (!run || run.skipping || this.reduced || seconds <= 0) {
      this.set(id);
      return;
    }
    const token = ++this.token;
    const p = ENV_PRESETS[id];
    const from = copyState(this.state);
    const to = stateOf(p);
    const prevParticles = this.preset.particles;
    this.presetId = id;
    const tex = this.deps.loader.getTexture(p.sky ?? '');
    const skyChanges = !this.skyOverride && (tex !== this.deps.sky.texture || !p.sky);
    if (skyChanges) this.deps.sky.beginCross(tex, p.backdrop);
    this.skyOverride = false;
    if (!tex) this.requestSky(p);
    await run.tween(
      seconds,
      (k) => {
        if (token !== this.token) return;
        this.state = mixState(from, to, k);
        this.write(this.state);
        if (skyChanges) this.deps.sky.mix(k);
      },
      ease.inOut,
    );
    if (token === this.token) {
      this.state = to;
      this.write(to);
      if (prevParticles !== p.particles) this.deps.ambient.setKind(p.particles, this.reduced);
    }
  }

  /** 주광 세기 배율(사건 연출이 잠깐 바꾼다). 프리셋을 바꾸면 1로 돌아가지 않으니 연출이 되돌린다. */
  setSunScale(k: number): void {
    this.sunScale = k;
    this.write(this.state);
  }

  /** 창이 열린 동안 흐리게 */
  setDim(k: number): void {
    this.dimK = k;
    this.deps.sky.setDim(k);
    this.write(this.state);
  }

  /** 그림자 범위를 무대에 맞춘다(소형 무대는 작게) */
  setShadowExtent(halfSize: number): void {
    const cam = this.sun.shadow.camera;
    cam.left = -halfSize;
    cam.right = halfSize;
    cam.top = halfSize;
    cam.bottom = -halfSize;
    cam.updateProjectionMatrix();
  }

  /** 하늘 그림만 다른 것으로 교차(하늘 순환 등). 다음 to()에서 프리셋 하늘로 돌아간다. */
  async crossSky(skyId: string | null, color: string, run: Run | null, seconds = 0.6): Promise<void> {
    const tex = skyId ? (this.deps.loader.getTexture(skyId) ?? (await this.deps.loader.texture(skyId))) : null;
    this.skyOverride = true;
    this.deps.sky.beginCross(tex, color);
    if (!run || run.skipping || this.reduced) {
      this.deps.sky.mix(1);
      return;
    }
    await run.tween(seconds, (k) => this.deps.sky.mix(k), ease.inOut);
  }

  private requestSky(p: EnvPreset): void {
    if (!p.sky) return;
    const token = this.token;
    const id = p.sky;
    void this.deps.loader.texture(id).then((tex) => {
      // 그 사이 다른 환경으로 바뀌었으면 쓰지 않는다.
      if (!tex || token !== this.token || this.presetId !== p.id) return;
      if (this.deps.sky.texture === tex) return;
      this.deps.sky.set(tex, p.backdrop);
    });
  }

  private write(s: EnvState): void {
    const dim = 1 - this.dimK * 0.35;
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = s.sunIntensity * this.sunScale * dim;
    this.sun.position.copy(s.sunDir).multiplyScalar(SUN_DISTANCE).add(this.sunTarget.position);
    this.hemi.color.copy(s.hemiSky);
    this.hemi.groundColor.copy(s.hemiGround);
    this.hemi.intensity = s.hemiIntensity * dim;
    this.fog.color.copy(s.fogColor);
    this.fog.near = s.fogNear;
    this.fog.far = s.fogFar;
    this.deps.renderer.toneMappingExposure = s.exposure;
    this.deps.materials.setLamps(s.lamps);
    this.lamp.intensity = this.lampOn ? s.lamps * LAMP_INTENSITY * dim : 0;
  }

  dispose(): void {
    this.token++;
    this.sun.shadow.dispose();
    this.sun.removeFromParent();
    this.hemi.removeFromParent();
    this.lamp.removeFromParent();
    this.lamp.dispose();
    this.sunTarget.removeFromParent();
    this.sun.dispose();
    this.hemi.dispose();
  }
}

function mixState(a: EnvState, b: EnvState, k: number): EnvState {
  return {
    sunColor: a.sunColor.clone().lerp(b.sunColor, k),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, k),
    sunDir: a.sunDir.clone().lerp(b.sunDir, k).normalize(),
    hemiSky: a.hemiSky.clone().lerp(b.hemiSky, k),
    hemiGround: a.hemiGround.clone().lerp(b.hemiGround, k),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, k),
    fogColor: a.fogColor.clone().lerp(b.fogColor, k),
    fogNear: lerp(a.fogNear, b.fogNear, k),
    fogFar: lerp(a.fogFar, b.fogFar, k),
    exposure: lerp(a.exposure, b.exposure, k),
    lamps: lerp(a.lamps, b.lamps, k),
  };
}

/** 하늘 그림 ID 목록(미리 받기용) */
export function skyIdsOf(ids: readonly EnvPresetId[]): string[] {
  return [...new Set(ids.map((id) => ENV_PRESETS[id].sky).filter((s): s is string => !!s))];
}
