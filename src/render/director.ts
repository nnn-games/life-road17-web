// 무대 연출자(StageDirector 구현). 받은 보기만 그리며 게임 상태를 소유하지 않는다.
// 프레임: 앱 루프가 update(dt) → render()를 부른다. 시간은 update(dt)로만 흐른다(메뉴·탭 숨김에 멈춤).
// 수명: 이 객체가 만든 장면·형상·재질·질감·리스너는 dispose()에서 모두 해제한다(렌더러는 앱 소유).
// Promise는 reject하지 않으며 dispose되면 곧 resolve한다.
import {
  Group,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type {
  ConfirmPresentation,
  StageEventView,
  StageMotionOptions,
  StageSoundSink,
  WindowAnchors,
  WindowFeedback,
} from '../app/contracts.ts';
import type { ChoiceIndex, EndingKind } from '../data/types.ts';
import type { TraceView } from '../game/traces.ts';
import type { EndingResult, PendingWindow } from '../game/types.ts';
import {
  type BubbleKind,
  MAIN_FARM,
  type StageContext,
  type StageEventModule,
  type StageFrom,
  type StageId,
  type StageSetModule,
  type StageWindowModule,
  type TraceInfo,
  type V3,
} from './api.ts';
import { AssetSource } from './assets.ts';
import { farmBaseline, seasonOfSlot } from './baseline.ts';
import { aboveOf, BubbleSet } from './bubbles.ts';
import { CameraRig } from './camera.ts';
import { EnvController } from './env.ts';
import { FARM_MARKS, FarmStage, findById, setVariant, SHED_LAMP_AT } from './farm.ts';
import { mergeTraces, newTraceKeys, traceKey } from './trace-keys.ts';
import { genericEvent, genericStage } from './generic.ts';
import { AssetLoader, type AssetDebugOptions, bundle, prefetchBundleFor } from './loader.ts';
import { createSharedMaterials, type SharedMaterials } from './materials.ts';
import { OutlineMaterials } from './outline.ts';
import { ParkController } from './park.ts';
import { AmbientField, type ParticleInit, ParticlePool } from './particles.ts';
import { type CameraPresetId, type EnvPresetId, FX_ENV } from './presets.ts';
import { stageRegistry, type Registry } from './registry.ts';
import { Curtain, SkyBackdrop } from './sky.ts';
import { TargetSet, type TargetSpec } from './targets.ts';
import { ease, lerp, parallel, type Run, Timeline } from './timeline.ts';

type Disposable = { dispose(): void };

export interface DirectorHost {
  readonly renderer: import('three').WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly assetBase: string;
  readonly sound: StageSoundSink;
  readonly debug?: AssetDebugOptions;
  /** 시험용: 등록부 바꿔 끼우기 */
  readonly registry?: Registry;
}

/** 무대 하나(주 무대 또는 소형 무대)의 뿌리와 층 */
interface StageMount {
  readonly id: StageId;
  /** 전환 때 미끄러지는 뿌리 */
  readonly root: Group;
  readonly layer: Group;
  readonly previewLayer: Group;
  readonly traceLayer: Group;
  readonly module: StageSetModule | null;
  /** 무대 물체 자원(소형 무대를 떠날 때 해제) */
  readonly owned: Disposable[];
  readonly traceOwned: Disposable[];
  readonly backEdge: number;
  /** 지금 그려진 흔적 키(id@n) */
  drawn: Set<string>;
}

interface EventState {
  readonly view: StageEventView;
  readonly module: StageEventModule;
  readonly mount: StageMount;
  readonly owned: Disposable[];
  readonly specs: Map<string, TargetSpec>;
  readonly camera: CameraPresetId;
  readonly env: EnvPresetId;
}

type BusyKind = 'enter' | 'confirm' | 'ending' | 'intro' | 'window' | null;
type Transition = 'none' | 'cut' | 'season' | 'revisit' | 'stage-in' | 'stage-out' | 'stage-swap' | 'continue';

const SLIDE = 14;
const SLIDE_SECONDS = 1.2;
const SEASON_SECONDS = 1.5;
const PREVIEW_RETURN = 0.15;
const SMALL_STAGE_HOME: readonly [number, number, number] = [-0.2, 1.1, 20];
const FARM_BACK_EDGE = -4.0;
const TOUCH_PAD = 18;
const MOUSE_PAD = 4;

function disposeAll(list: Disposable[]): void {
  for (const r of list.splice(0)) {
    try {
      r.dispose();
    } catch (error) {
      console.warn('[stage] 해제 실패', error);
    }
  }
}

/** 층의 자식을 떼어 낸다(자원 해제는 owned 목록이 맡는다). */
function emptyLayer(layer: Object3D): void {
  for (const c of [...layer.children]) c.removeFromParent();
}

export class StageDirectorImpl {
  private readonly host: DirectorHost;
  private readonly scene = new Scene();
  private readonly world = new Group();
  private readonly materials: SharedMaterials;
  private readonly loader: AssetLoader;
  private readonly assets: AssetSource;
  private readonly rig = new CameraRig();
  private readonly sky = new SkyBackdrop();
  private readonly curtain = new Curtain();
  private readonly ambient = new AmbientField();
  private readonly particles = new ParticlePool();
  private readonly env: EnvController;
  private readonly outlineMaterials = new OutlineMaterials();
  private readonly targets: TargetSet;
  private readonly farm: FarmStage;
  private readonly park: ParkController;
  private readonly bubbles: BubbleSet;
  private readonly timeline = new Timeline();
  private readonly registry: Registry;
  private readonly mainMount: StageMount;
  private active: StageMount;
  private current: EventState | null = null;
  private traces: readonly TraceView[] = [];
  private from: StageFrom = null;
  private seq = 0;
  private activeRun: Run | null = null;
  private busy: BusyKind = null;
  private previewRun: Run | null = null;
  private previewOwned: Disposable[] = [];
  private previewId: string | null = null;
  private parkBase: { x: number; z: number; rotY: number } | null = null;
  private interactive = false;
  private reduced = false;
  private disposed = false;
  private contextLost = false;
  private frozen = false;
  private loadPromise: Promise<void> | null = null;
  private windowOpen: PendingWindow | null = null;
  private windowModule: StageWindowModule | null = null;
  private windowCtx: StageContext | null = null;
  private canvasFilter = '';
  private backEdge = FARM_BACK_EDGE;
  private readonly star = { x: 0.7, y: 0.86, b: 0 };
  private transition: Transition = 'none';
  private readonly pickListeners = new Set<(id: string) => void>();
  private readonly hoverListeners = new Set<(id: string | null) => void>();
  private hoverId: string | null = null;
  private down: { x: number; y: number; t: number; id: number; touch: boolean } | null = null;
  private readonly cleanups: (() => void)[] = [];
  private resolveDisposed: () => void = () => {};
  private readonly disposedPromise: Promise<void>;
  private viewW = 1;
  private viewH = 1;
  private readonly tmp = new Vector3();
  private readonly lampTmp = new Vector3();

  constructor(host: DirectorHost) {
    this.host = host;
    this.disposedPromise = new Promise((r) => (this.resolveDisposed = r));
    this.registry = host.registry ?? stageRegistry();
    const r = host.renderer;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = NeutralToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.setClearColor('#efe2c8', 1);

    this.materials = createSharedMaterials();
    this.loader = new AssetLoader(host.assetBase, this.materials, host.debug ?? {});
    this.assets = new AssetSource(this.loader, this.materials);
    this.scene.name = 'stage.scene';
    this.world.name = 'stage.world';
    this.scene.add(this.sky.mesh, this.world, this.curtain.mesh, this.ambient.points, this.particles.points);
    this.env = new EnvController({ scene: this.scene, renderer: r, sky: this.sky, ambient: this.ambient, loader: this.loader, materials: this.materials });
    this.targets = new TargetSet(this.rig, this.outlineMaterials);
    this.scene.add(this.targets.group);
    this.farm = new FarmStage({ assets: this.assets, loader: this.loader, materials: this.materials });
    this.park = new ParkController({ loader: this.loader, materials: this.materials, sound: this.safeSound });
    this.bubbles = new BubbleSet(this.scene);
    this.mainMount = this.makeMount(MAIN_FARM, null, FARM_BACK_EDGE);
    this.mainMount.root.add(this.farm.root);
    this.world.add(this.mainMount.root);
    this.active = this.mainMount;
    this.targets.setOccluders(() => (this.active === this.mainMount ? this.farm.occluders() : []));
    this.rig.setFollow(() => this.park.root.getWorldPosition(this.tmp));
    this.curtain.opacity = 1;
    this.env.set('env.dusk');
    this.rig.set('cam.farm.intro');
    this.bindInput();
  }

  // ───────────────────────── 공개 메서드(StageDirector)

  load(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (!this.loadPromise) this.loadPromise = this.guard(this.doLoad());
    return this.loadPromise;
  }

  showTitle(): void {
    if (this.disposed) return;
    const seq = this.begin('title');
    void this.guard(this.doTitle(seq));
  }

  showIntro(): void {
    if (this.disposed) return;
    const seq = this.begin('intro');
    void this.guard(this.doIntro(seq));
  }

  setEvent(view: StageEventView, opts: StageMotionOptions): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const seq = this.begin(null);
    return this.guard(this.doSetEvent(view, opts, seq));
  }

  previewChoice(targetId: string | null): void {
    if (this.disposed) return;
    const id = targetId && this.targets.has(targetId) ? targetId : null;
    if (id === this.previewId) return;
    this.previewId = id;
    this.targets.setPreview(id);
    const ev = this.current;
    if (!ev || this.busy === 'confirm' || this.busy === 'ending') return;
    void this.guard(this.runPreview(ev, id));
  }

  setInteractive(enabled: boolean): void {
    if (this.disposed) return;
    this.interactive = enabled;
    if (!enabled) this.setHover(null);
  }

  playConfirm(p: ConfirmPresentation): Promise<void> {
    if (this.disposed) return Promise.resolve();
    return this.guard(this.doConfirm(p));
  }

  skipStaging(): void {
    if (this.disposed) return;
    this.activeRun?.skip();
  }

  showWindow(w: PendingWindow | null): void {
    if (this.disposed) return;
    void this.guard(this.doWindow(w));
  }

  showEnding(ending: EndingResult, traces: readonly TraceView[], opts: StageMotionOptions): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const seq = this.begin('ending');
    return this.guard(this.doEnding(ending, traces, opts, seq));
  }

  setReducedMotion(reduce: boolean): void {
    if (this.disposed) return;
    this.reduced = reduce;
    this.env.setReducedMotion(reduce);
    this.rig.drift = reduce ? 0 : this.rig.drift;
    if (reduce) this.activeRun?.skip();
  }

  onPick(listener: (targetId: string) => void): () => void {
    this.pickListeners.add(listener);
    return () => this.pickListeners.delete(listener);
  }

  onHover(listener: (targetId: string | null) => void): () => void {
    this.hoverListeners.add(listener);
    return () => this.hoverListeners.delete(listener);
  }

  update(dt: number): void {
    if (this.disposed) return;
    const t = this.frozen ? 0 : dt;
    this.timeline.update(t);
    this.park.update(t);
    this.rig.update(t);
    this.particles.update(t);
    this.ambient.update(t);
    // 전등은 지금 무대를 따라간다(전환 중 미끄러지는 무대와 함께 움직인다).
    const lampAt = this.active === this.mainMount ? SHED_LAMP_AT : this.active.module?.lamp;
    this.env.setLamp(lampAt ? this.active.root.localToWorld(this.lampTmp.set(lampAt[0], lampAt[1], lampAt[2])) : null);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.viewW = w;
    this.viewH = h;
    this.host.renderer.setSize(w, h, false);
    const pr = this.host.renderer.getPixelRatio();
    this.rig.setViewport(w, h);
    this.outlineMaterials.setResolution(w, h, pr);
    this.particles.setViewportHeight(h * pr);
    this.ambient.setViewportHeight(h * pr);
    this.targets.invalidate();
  }

  render(): void {
    if (this.disposed || this.contextLost) return;
    const r = this.host.renderer;
    const pr = r.getPixelRatio();
    const W = this.viewW * pr;
    const H = this.viewH * pr;
    // 하늘 지평선을 현재 무대 받침의 뒤 가장자리에 맞춘다(화면 수평 이동만 있으므로 z만 본다).
    const p = this.rig.project(this.tmp.set(0, 0, this.backEdge));
    const horizon = Math.max(H * 0.12, Math.min(H * 0.92, (this.viewH - p.y) * pr));
    const pose = this.rig.currentPose;
    this.sky.layout(W, H, horizon, (pose.target.x / 12) + (pose.azimuth - 25) / 40);
    this.sky.setStar(this.star.x * W, this.star.y * H, this.star.b, Math.max(10, H * 0.03));
    r.render(this.scene, this.rig.camera);
  }

  setInsets(insets: { top: number; right: number; bottom: number; left: number }): void {
    if (this.disposed) return;
    const clean = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
    this.rig.setInsets({ top: clean(insets.top), right: clean(insets.right), bottom: clean(insets.bottom), left: clean(insets.left) });
    this.targets.invalidate();
  }

  getTargetScreenPositions(): {
    targetId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    occluded: number;
    visible: boolean;
    rect: { x: number; y: number; width: number; height: number };
  }[] {
    if (this.disposed || !this.current || this.targets.size === 0) return [];
    return this.targets.measure().map((m) => ({
      targetId: m.targetId,
      x: m.x,
      y: m.y,
      width: m.rect.width,
      height: m.rect.height,
      occluded: Math.round(m.occlusion * 100) / 100,
      visible: m.visible,
      rect: m.rect,
    }));
  }

  getDebugState() {
    const failedModels = this.loader.failed.filter((id) => !/^(sky|tex|face|sort|ui)\./.test(id));
    const fallbacks = [...new Set([...this.assets.fallbacks, ...failedModels])].sort();
    const drawn = [...this.active.drawn].map((k) => k.split('@')[0]!);
    return {
      stage: this.active.id,
      env: this.env.current,
      camera: this.rig.preset,
      busy: this.busy === 'enter' || this.busy === 'confirm' || this.busy === 'ending',
      loaded: [...this.loader.loaded].sort(),
      fallbacks,
      traces: [...new Set(drawn)],
      // 확장(개발·평가용)
      event: this.current?.view.eventId ?? null,
      phase: this.busy,
      from: this.from,
      transition: this.transition,
      preview: this.previewId,
      hover: this.hoverId,
      interactive: this.interactive,
      reducedMotion: this.reduced,
      contextLost: this.contextLost,
      window: this.windowOpen?.kind ?? null,
      kitNodes: [...this.farm.fromKit].sort(),
      park: {
        real: this.park.isReal,
        clip: this.park.clipName,
        posture: this.park.posture,
        x: Math.round(this.park.position.x * 100) / 100,
        z: Math.round(this.park.position.z * 100) / 100,
      },
      targets: this.targets.ids,
      curtain: Math.round(this.curtain.opacity * 100) / 100,
      runs: this.timeline.activeRuns,
    };
  }

  windowFeedback(feedback: WindowFeedback): void {
    if (this.disposed || !this.windowModule || !this.windowCtx) return;
    try {
      this.windowModule.feedback?.(this.windowCtx, feedback);
    } catch (error) {
      console.warn('[stage] 창 반응 실패', error);
    }
  }

  getWindowAnchors(): WindowAnchors {
    const empty: WindowAnchors = { sack: null, crate: null, table: null, sky: null };
    if (this.disposed || !this.windowModule?.anchors || !this.windowCtx) return empty;
    try {
      return this.windowModule.anchors(this.windowCtx);
    } catch {
      return empty;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.seq++;
    this.timeline.skipAll();
    this.resolveDisposed();
    for (const c of this.cleanups.splice(0)) c();
    this.pickListeners.clear();
    this.hoverListeners.clear();
    if (this.windowOpen) this.host.canvas.style.filter = this.canvasFilter;
    disposeAll(this.previewOwned);
    if (this.current) disposeAll(this.current.owned);
    this.current = null;
    for (const m of new Set([this.active, this.mainMount])) this.unmount(m, true);
    this.targets.dispose();
    this.outlineMaterials.dispose();
    this.park.dispose();
    this.farm.dispose();
    this.bubbles.dispose();
    this.env.dispose();
    this.sky.dispose();
    this.curtain.dispose();
    this.particles.dispose();
    this.ambient.dispose();
    this.loader.dispose();
    this.materials.dispose();
    this.scene.clear();
  }

  /** 시험·실험실용: 진행 중 연출 Run 수 */
  get pendingRuns(): number {
    return this.timeline.activeRuns;
  }

  /** 실험실용: 현재 사건 대상 명세 */
  targetIds(): string[] {
    return this.targets.ids;
  }

  /** 실험실·평가용: 렌더러 통계 */
  info(): { calls: number; triangles: number; geometries: number; textures: number; programs: number } {
    const r = this.host.renderer;
    return {
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      geometries: r.info.memory.geometries,
      textures: r.info.memory.textures,
      programs: r.info.programs?.length ?? 0,
    };
  }

  /** 실험실용: 환경·카메라 즉시 바꾸기(보기 비교) */
  setLook(env: EnvPresetId | null, camera: CameraPresetId | null): void {
    if (this.disposed) return;
    if (env) {
      this.env.set(env);
      if (this.active === this.mainMount) this.farm.setEnvSoil(env === 'env.rain' ? 'wet' : env === 'env.dry' ? 'cracked' : 'normal');
    }
    if (camera) this.rig.set(camera);
    this.targets.invalidate();
  }

  // ───────────────────────── 불러오기

  private async doLoad(): Promise<void> {
    const l0 = bundle('L0');
    const l1 = bundle('L1');
    await this.loader.preload(l0?.required ?? []);
    if (this.disposed) return;
    this.env.set(this.env.current);
    await this.loader.preload([...(l1?.required ?? []), ...(l1?.optional ?? []), 'tex.soil-cracked']);
    if (this.disposed) return;
    this.materials.setKitPaint(this.loader.getTexture('tex.kit-paint'));
    this.farm.build(this.loader.getTexture('tex.soil'), this.loader.getTexture('tex.soil-cracked'), this.loader.getTexture('tex.paper'));
    this.park.build();
    this.mainMount.root.add(this.park.root);
    this.park.place(FARM_MARKS.home[0], FARM_MARKS.home[1], FARM_MARKS.homeFacing);
  }

  // ───────────────────────── 타이틀·도입

  private async doTitle(seq: number): Promise<void> {
    await this.load();
    if (seq !== this.seq || this.disposed) return;
    this.from = 'title';
    this.leaveEvent();
    await this.returnToMain(null);
    this.resetFarm('plant');
    this.drawTracesNow(this.mainMount, [], { slot: 1, eventId: null, ending: null });
    this.env.set('env.dusk');
    this.rig.set('cam.title');
    this.rig.drift = this.reduced ? 0 : 1.5;
    this.star.b = 0;
    this.park.place(-1.0, 0.7, 200);
    const run = this.timeline.begin('title');
    this.activeRun = run;
    if (this.registry.title) await this.safely('title', () => this.registry.title!.show(this.context(run, this.mainMount, 'event', null)));
    this.fadeCurtain(0, 0.6);
    run.finish();
    if (this.activeRun === run) this.activeRun = null;
  }

  private async doIntro(seq: number): Promise<void> {
    await this.load();
    if (seq !== this.seq || this.disposed) return;
    this.from = 'intro';
    this.leaveEvent();
    await this.returnToMain(null);
    this.resetFarm('plant');
    this.drawTracesNow(this.mainMount, [], { slot: 1, eventId: null, ending: null });
    this.env.set('env.dusk');
    this.fadeCurtain(0, 0.5);
    const run = this.timeline.begin('intro');
    this.activeRun = run;
    this.busy = 'intro';
    if (this.reduced) run.skip();
    this.rig.drift = 0;
    this.park.place(FARM_MARKS.shedDoor[0], FARM_MARKS.shedDoor[1] + 0.2, 160);
    const ctx = this.context(run, this.mainMount, 'event', null);
    ctx.signal('sfx.star.rise', { pan: 0.4, delay: 0.1 });
    await parallel(
      this.rig.to('cam.farm.intro', run, 1.0),
      // 별: 하늘 그림 위쪽 끝에서 2.0 s 동안 떠오른다.
      run.tween(2.0, (k) => {
        this.star.y = lerp(0.97, 0.86, k);
        this.star.b = k;
      }, ease.out),
      (async () => {
        await run.wait(0.6);
        const home = new Vector3(FARM_MARKS.home[0], 0, FARM_MARKS.home[1]);
        const mid = new Vector3(-2.6, 0, 0.55);
        await this.park.walk([mid, home], run, { duration: 3.5, facing: FARM_MARKS.homeFacing });
      })(),
      this.registry.intro ? this.safely('intro', () => this.registry.intro!.show(ctx)) : null,
    );
    run.finish();
    if (this.activeRun === run) {
      this.activeRun = null;
      this.busy = null;
    }
  }

  // ───────────────────────── 사건 진입

  private async doSetEvent(view: StageEventView, opts: StageMotionOptions, seq: number): Promise<void> {
    await this.load();
    if (seq !== this.seq || this.disposed) return;
    const module = this.registry.events.get(view.eventId) ?? genericEvent(view.eventId);
    const stageId = module.stage || MAIN_FARM;
    const camera: CameraPresetId = module.camera ?? (stageId === MAIN_FARM ? 'cam.farm.field' : 'cam.stage.round');
    const envId: EnvPresetId = (typeof module.env === 'function' ? module.env(view) : module.env) ?? FX_ENV[view.fx] ?? 'env.dusk';
    const from = this.from;

    // 1) 에셋(늦으면 종이 막)
    const stageModule = stageId === MAIN_FARM ? null : (this.registry.stages.get(stageId) ?? genericStage(stageId));
    const needed = [...(module.assets ?? []), ...(stageModule?.assets ?? [])];
    await this.ensureAssets(needed, seq);
    if (seq !== this.seq || this.disposed) return;

    const run = this.timeline.begin(`enter:${view.eventId}`);
    this.activeRun = run;
    this.busy = 'enter';
    const instant = opts.instant || this.reduced;
    if (instant) run.skip();

    // 2) 앞 사건 정리와 전환 고르기
    const prev = this.active;
    const prevRows = [...this.farm.onions.states];
    this.leaveEvent();
    const mount = stageId === MAIN_FARM ? this.mainMount : prev.id === stageId ? prev : this.mountStage(stageModule!, run);
    const transition: Transition =
      view.resumed || from === null || from === 'title' || from === 'ending'
        ? 'cut'
        : from === 'intro' && mount === this.mainMount
          ? 'continue'
          : prev === mount
            ? mount === this.mainMount
              ? 'season'
              : 'none'
            : prev === this.mainMount
              ? 'stage-in'
              : mount === this.mainMount
                ? 'revisit'
                : 'stage-swap';
    this.transition = transition;

    // 3) 무대 상태와 대상(끝 상태로 즉시)
    if (mount === this.mainMount) this.resetFarm(view.eventId);
    this.placePark(mount);
    const owned: Disposable[] = [];
    const evState: EventState = { view, module, mount, owned, specs: new Map(), camera, env: envId };
    this.current = evState;
    this.traces = view.traces;
    const setupCtx = this.context(run, mount, 'event', evState);
    const specs = (await this.safely(`${view.eventId}.setup`, () => module.setup(setupCtx, view))) ?? [];
    if (seq !== this.seq || this.disposed) return;
    const list: { id: string; index: number; spec: TargetSpec }[] = [];
    for (const t of view.targets) {
      const spec = specs[t.index] ?? this.placeholderTarget(setupCtx, t.targetId, t.index);
      evState.specs.set(t.targetId, spec);
      list.push({ id: t.targetId, index: t.index, spec });
    }
    // 흔적: 저장된 선택에서 다시 그린다. 새로 보이는 흔적만 내려앉힌다.
    const before = new Set(mount.drawn);
    const newKeys = newTraceKeys(view.traces, before, !!view.resumed);
    const traceRun = transition === 'season' || transition === 'revisit' ? run : this.timeline.begin('trace');
    if (traceRun !== run) traceRun.skip();
    const traceDone = this.drawTraces(mount, view.traces, traceRun, { slot: view.slot, eventId: view.eventId, ending: null }, newKeys);
    this.targets.set(list);
    const newRows = [...this.farm.onions.states];

    // 4) 전환(움직임 줄이기·복원은 종이 막 0.3 s 뒤 끝 상태)
    if (instant && transition !== 'none' && transition !== 'continue') this.curtainFlash();
    switch (transition) {
      case 'cut':
      case 'none':
      case 'continue':
        if (prev !== mount) {
          prev.root.visible = false;
          mount.root.position.set(0, 0, 0);
        }
        mount.root.visible = true;
        this.active = mount;
        this.backEdge = mount.backEdge;
        this.env.set(envId);
        // 도입에서 이어 갈 때는 사건 모듈이 도입 구도에서 카메라를 옮긴다.
        if (transition !== 'continue') this.rig.set(camera);
        else this.fadeStar(1.0);
        break;
      case 'season': {
        if (mount === this.mainMount && !run.skipping) {
          this.farm.onions.set(Object.fromEntries(prevRows.map((s, i) => [i + 1, s])));
        }
        await parallel(
          this.env.to(envId, run, SEASON_SECONDS),
          this.rig.to(camera, run, SEASON_SECONDS * 0.8),
          mount === this.mainMount ? this.farm.onions.sweep(Object.fromEntries(newRows.map((s, i) => [i + 1, s])), run, SEASON_SECONDS) : null,
        );
        break;
      }
      case 'stage-in':
      case 'stage-swap':
        await parallel(this.slide(prev, mount, 1, run), this.env.to(envId, run, SLIDE_SECONDS), this.rig.to(camera, run, SLIDE_SECONDS));
        break;
      case 'revisit': {
        await parallel(this.slide(prev, mount, -1, run), this.env.to(envId, run, SLIDE_SECONDS), this.rig.to('cam.farm.intro', run, SLIDE_SECONDS));
        this.farm.onions.set(Object.fromEntries(prevRows.map((s, i) => [i + 1, s])));
        if (run.skipping) this.farm.onions.set(Object.fromEntries(newRows.map((s, i) => [i + 1, s])));
        await run.wait(0.8);
        await parallel(this.rig.to(camera, run, SEASON_SECONDS), this.farm.onions.sweep(Object.fromEntries(newRows.map((s, i) => [i + 1, s])), run, SEASON_SECONDS));
        break;
      }
    }
    if (seq !== this.seq || this.disposed) return;
    await traceDone;
    if (traceRun !== run) traceRun.finish();
    if (prev !== mount) this.finishLeave(prev);
    this.env.setShadowExtent(mount === this.mainMount ? 8.5 : 4.6);
    this.targets.refreshHits();

    // 5) 진입 연출
    if (module.enter) await this.safely(`${view.eventId}.enter`, () => module.enter!(this.context(run, mount, 'event', evState), view));
    if (seq !== this.seq || this.disposed) return;
    if (this.rig.preset !== camera) await this.rig.to(camera, run, 0.8);
    if (this.star.b > 0) this.fadeStar(0.8);
    this.targets.refreshHits();
    this.parkBase = { x: this.park.position.x, z: this.park.position.z, rotY: this.park.root.rotation.y };
    this.from = `event:${view.eventId}`;
    run.finish();
    if (this.activeRun === run) {
      this.activeRun = null;
      this.busy = null;
    }
    // 같은 대상을 다시 미리 보던 중이면 강조를 유지한다.
    this.targets.setPreview(this.previewId);
    this.prefetch(view.slot);
  }

  /** 모듈이 대상 하나를 빠뜨렸을 때(진행이 막히지 않게) */
  private placeholderTarget(ctx: StageContext, targetId: string, index: number): TargetSpec {
    console.warn(`[stage] ${targetId}: 대상 물체가 없어 기본 도형을 둡니다.`);
    const obj = ctx.add(ctx.instance(`placeholder.${targetId}`, { required: false }), [-1.5 + index * 1.5, 0, 1.8]);
    return { object: obj };
  }

  // ───────────────────────── 미리보기·확정

  private async runPreview(ev: EventState, id: string | null): Promise<void> {
    this.previewRun?.finish();
    disposeAll(this.previewOwned);
    emptyLayer(ev.mount.previewLayer);
    if (this.busy === 'enter' || this.busy === 'window') return;
    const run = this.timeline.begin('preview');
    this.previewRun = run;
    if (this.reduced) run.skip();
    // 박경작을 제자리로(0.15 s)
    const base = this.parkBase;
    if (base) {
      const fromPos = this.park.position.clone();
      const fromRot = this.park.root.rotation.y;
      const toPos = new Vector3(base.x, 0, base.z);
      if (fromPos.distanceToSquared(toPos) > 1e-4 || Math.abs(fromRot - base.rotY) > 1e-3) {
        this.park.play('idle', 0.1);
        await run.tween(PREVIEW_RETURN, (k) => {
          this.park.root.position.lerpVectors(fromPos, toPos, k);
          this.park.root.rotation.y = lerp(fromRot, base.rotY, k);
        });
      }
    }
    if (run.finished || this.current !== ev) return;
    const index = id ? ((ev.view.targets.find((t) => t.targetId === id)?.index ?? null) as ChoiceIndex | null) : null;
    if (ev.module.preview) await this.safely(`${ev.view.eventId}.preview`, () => ev.module.preview!(this.context(run, ev.mount, 'preview', ev), id, index));
    if (this.previewRun === run) this.previewRun = null;
    run.finish();
  }

  private async doConfirm(p: ConfirmPresentation): Promise<void> {
    const ev = this.current;
    if (!ev) return;
    // 진입 연출이 남아 있으면 끝 상태로
    if (this.busy === 'enter') this.activeRun?.skip();
    this.previewRun?.finish();
    this.previewRun = null;
    disposeAll(this.previewOwned);
    emptyLayer(ev.mount.previewLayer);
    this.setHover(null);
    this.previewId = null;
    this.targets.setPreview(null);
    const run = this.timeline.begin(`confirm:${ev.view.eventId}`);
    this.activeRun = run;
    this.busy = 'confirm';
    if (p.reducedMotion || this.reduced) run.skip();
    const index = (ev.view.targets.find((t) => t.targetId === p.targetId)?.index ?? 0) as ChoiceIndex;
    if (run.live) this.safeSound.sceneEffect('confirm-duck');
    const ctx = this.context(run, ev.mount, 'event', ev);
    if (ev.module.confirm) await this.safely(`${ev.view.eventId}.confirm`, () => ev.module.confirm!(ctx, p, index));
    if (this.disposed || this.current !== ev) {
      run.finish();
      return;
    }
    // 새 흔적
    const all = mergeTraces(this.traces, p.tracesAdded);
    this.traces = all;
    const newKeys = new Set(p.tracesAdded.map(traceKey));
    await this.applyTraces(ev.mount, p.tracesAdded, all, run, { slot: ev.view.slot, eventId: ev.view.eventId, ending: null }, newKeys);
    if (run.live) this.safeSound.sceneEffect('confirm-duck-end');
    this.targets.refreshHits();
    run.finish();
    if (this.activeRun === run) {
      this.activeRun = null;
      this.busy = null;
    }
  }

  // ───────────────────────── 일·쉼 창

  private async doWindow(w: PendingWindow | null): Promise<void> {
    if (w) {
      if (this.windowOpen) return;
      this.windowOpen = w;
      this.setHover(null);
      this.previewRun?.finish();
      this.from = w.kind === 'work' ? 'window:work' : 'window:rest';
      const module = this.registry.windows.get(w.kind) ?? null;
      this.windowModule = module;
      if (module) {
        await this.load();
        const run = this.timeline.begin(`window:${w.kind}`);
        if (this.reduced) run.skip();
        const ctx = this.context(run, this.active, 'event', this.current);
        this.windowCtx = ctx;
        this.busy = 'window';
        await this.safely(`window.${w.kind}.open`, () => module.open(ctx, w));
        run.finish();
        return;
      }
      // 기본: 무대를 멈추고 흐리게
      this.frozen = true;
      this.env.setDim(0.6);
      this.canvasFilter = this.host.canvas.style.filter;
      this.host.canvas.style.filter = 'blur(3px) saturate(0.85)';
      return;
    }
    if (!this.windowOpen) return;
    const kind = this.windowOpen.kind;
    this.windowOpen = null;
    const module = this.windowModule;
    const ctx = this.windowCtx;
    this.windowModule = null;
    this.windowCtx = null;
    if (module && ctx) {
      const run = this.timeline.begin(`window-close:${kind}`);
      if (this.reduced) run.skip();
      await this.safely(`window.${kind}.close`, () => module.close(this.context(run, this.active, 'event', this.current)));
      run.finish();
      if (this.busy === 'window') this.busy = null;
      return;
    }
    this.frozen = false;
    this.env.setDim(0);
    this.host.canvas.style.filter = this.canvasFilter;
  }

  // ───────────────────────── 결말

  private async doEnding(ending: EndingResult, traces: readonly TraceView[], opts: StageMotionOptions, seq: number): Promise<void> {
    await this.load();
    if (seq !== this.seq || this.disposed) return;
    if (this.windowOpen) await this.doWindow(null);
    const run = this.timeline.begin('ending');
    this.activeRun = run;
    this.busy = 'ending';
    if (opts.instant || this.reduced) run.skip();
    const lastEvent = this.current?.view.eventId ?? null;
    const prev = this.active;
    this.leaveEvent();
    if (prev !== this.mainMount) {
      this.placePark(this.mainMount);
      await parallel(this.slide(prev, this.mainMount, -1, run), this.rig.to('cam.farm.intro', run, SLIDE_SECONDS));
      this.finishLeave(prev);
    }
    this.backEdge = FARM_BACK_EDGE;
    this.env.setShadowExtent(8.5);
    const broken = ending.base === 'broken';
    // 멈춘 길은 그 사건의 계절, 나머지는 다음 가을
    this.resetFarm(broken ? lastEvent : 'plant');
    if (!broken) this.farm.setSeason('autumn');
    else this.farm.setSeason(seasonOfSlot(Math.max(1, ending.step)));
    this.traces = traces;
    const ctx = this.context(run, this.mainMount, 'event', null);
    await parallel(this.env.to('env.dusk', run, SEASON_SECONDS), this.rig.to('cam.farm.intro', run, 1.0));
    await this.drawTraces(this.mainMount, traces, run, { slot: 11, eventId: null, ending: ending.kind }, new Set());
    if (this.registry.ending) await this.safely('ending', () => this.registry.ending!.play(ctx, ending, traces));
    else await this.defaultEnding(ctx, ending.kind, ending.base);
    run.finish();
    if (this.activeRun === run) {
      this.activeRun = null;
      this.busy = null;
    }
  }

  /** 결말 모듈이 없을 때의 기본 구성(4절 표의 밭·박경작 열만) */
  private async defaultEnding(ctx: StageContext, kind: EndingKind, base: 'hope' | 'survive' | 'broken'): Promise<void> {
    const farm = this.farm;
    const all = (s: Parameters<FarmStage['onions']['setAll']>[0]) => Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, s]));
    if (base === 'hope' || kind === 'secret') {
      this.park.place(-2.0, 2.2, 200);
      await farm.onions.sweep(all('seedling'), ctx.run, 1.5);
    } else if (base === 'survive') {
      for (const t of farm.seedlingTrays) setVariant(t, 'empty');
      this.park.place(-1.6, 1.4, 160);
      await this.park.pose('carry', ctx.run, 0.3);
      await this.park.walk([new Vector3(-0.6, 0, 2.3)], ctx.run, { duration: 2.0 });
    } else {
      for (const t of farm.seedlingTrays) setVariant(t, 'empty');
      this.park.place(5.2, 2.85, 205);
      await parallel(
        ctx.tween(1.5, (k) => farm.onions.setWeeds(k), ease.out),
        this.park.pose('sit', ctx.run, 0.4),
      );
      ctx.signal('sfx.door.rattle', { pan: -0.7 });
    }
  }

  // ───────────────────────── 무대 관리

  private makeMount(id: StageId, module: StageSetModule | null, backEdge: number): StageMount {
    const root = new Group();
    root.name = `stage:${id}`;
    const layer = new Group();
    layer.name = `${id}.layer`;
    const previewLayer = new Group();
    previewLayer.name = `${id}.preview`;
    const traceLayer = new Group();
    traceLayer.name = `${id}.traces`;
    root.add(layer, traceLayer);
    layer.add(previewLayer);
    return { id, root, layer, previewLayer, traceLayer, module, owned: [], traceOwned: [], backEdge, drawn: new Set() };
  }

  private mountStage(module: StageSetModule, run: Run): StageMount {
    const mount = this.makeMount(module.id, module, module.backEdge ?? -2.6);
    const ctx = this.context(run, mount, 'stage', null);
    const content = (() => {
      try {
        return module.build(ctx);
      } catch (error) {
        console.warn(`[stage] ${module.id} 무대를 만들지 못해 기본 판으로 대체합니다.`, error);
        return genericStage(module.id).build(ctx);
      }
    })();
    mount.root.add(content);
    mount.root.visible = false;
    this.world.add(mount.root);
    return mount;
  }

  /** 앞 무대를 떠난 뒤 정리(소형 무대는 해제) */
  private finishLeave(prev: StageMount): void {
    if (prev === this.mainMount) {
      prev.root.visible = false;
      prev.root.position.set(0, 0, 0);
      return;
    }
    this.unmount(prev, false);
  }

  private unmount(m: StageMount, all: boolean): void {
    disposeAll(m.traceOwned);
    emptyLayer(m.traceLayer);
    emptyLayer(m.previewLayer);
    for (const c of [...m.layer.children]) if (c !== m.previewLayer) c.removeFromParent();
    if (m === this.mainMount && !all) return;
    disposeAll(m.owned);
    m.root.removeFromParent();
    if (m.module?.release) for (const id of m.module.release) {
      this.assets.forgetKit(id);
      this.loader.release(id);
    }
  }

  /** 박경작을 무대로 옮긴다. */
  private placePark(mount: StageMount): void {
    if (this.park.root.parent !== mount.root) mount.root.add(this.park.root);
    if (mount === this.mainMount) {
      if (this.from !== 'intro') this.park.place(FARM_MARKS.home[0], FARM_MARKS.home[1], FARM_MARKS.homeFacing);
    } else {
      this.park.place(SMALL_STAGE_HOME[0], SMALL_STAGE_HOME[1], SMALL_STAGE_HOME[2]);
    }
    this.park.setVisible(true);
  }

  private async returnToMain(run: Run | null): Promise<void> {
    if (this.active === this.mainMount) {
      this.mainMount.root.visible = true;
      return;
    }
    const prev = this.active;
    this.placePark(this.mainMount);
    if (run) await this.slide(prev, this.mainMount, -1, run);
    else {
      this.mainMount.root.position.set(0, 0, 0);
      this.mainMount.root.visible = true;
      this.active = this.mainMount;
    }
    this.finishLeave(prev);
    this.backEdge = FARM_BACK_EDGE;
  }

  /** dir 1: 새 무대가 오른쪽에서 들어온다. −1: 왼쪽에서 */
  private async slide(from: StageMount, to: StageMount, dir: 1 | -1, run: Run): Promise<void> {
    const right = this.rig.right(new Vector3());
    const fromStart = from.root.position.clone();
    to.root.visible = true;
    if (!to.root.parent) this.world.add(to.root);
    this.active = to;
    const edgeFrom = this.backEdge;
    const apply = (k: number) => {
      from.root.position.copy(fromStart).addScaledVector(right, -SLIDE * dir * k);
      to.root.position.copy(right).multiplyScalar(SLIDE * dir * (1 - k));
      this.backEdge = lerp(edgeFrom, to.backEdge, k);
    };
    apply(0);
    if (run.live) this.safeSound.signal('sfx.step.wood', { gainDb: -12 });
    await run.tween(SLIDE_SECONDS, apply, ease.inOut);
    apply(1);
    from.root.visible = false;
  }

  /** 주 무대를 사건 기본 상태로 */
  private resetFarm(eventId: string | null): void {
    const b = farmBaseline(eventId);
    this.farm.reset();
    this.farm.setSeason(b.season);
    const rows: Record<number, Parameters<FarmStage['onions']['set']>[0][number]> = {};
    for (let i = 1; i <= 8; i++) rows[i] = b.rows?.[i] ?? b.onions;
    this.farm.onions.set(rows);
    this.farm.onions.setWeeds(b.weeds);
    if (b.soil) this.farm.setSoil(b.soil);
    this.farm.setEnvSoil(b.envSoil);
    for (const t of this.farm.seedlingTrays) {
      t.visible = b.trays !== 'hidden';
      setVariant(t, b.trays === 'empty' ? 'empty' : 'full');
    }
  }

  private leaveEvent(): void {
    this.previewRun?.finish();
    this.previewRun = null;
    disposeAll(this.previewOwned);
    this.previewId = null;
    this.setHover(null);
    this.targets.clear();
    this.bubbles.clear();
    const ev = this.current;
    if (!ev) return;
    if (ev.module.exit) {
      const run = this.timeline.begin('exit');
      run.skip();
      try {
        ev.module.exit(this.context(run, ev.mount, 'event', ev));
      } catch (error) {
        console.warn(`[stage] ${ev.view.eventId}.exit 실패`, error);
      }
      run.finish();
    }
    emptyLayer(ev.mount.previewLayer);
    for (const c of [...ev.mount.layer.children]) if (c !== ev.mount.previewLayer) c.removeFromParent();
    disposeAll(ev.owned);
    this.current = null;
  }

  // ───────────────────────── 흔적

  private drawTracesNow(mount: StageMount, traces: readonly TraceView[], info: Omit<TraceInfo, 'all' | 'stageId' | 'isNew'>): void {
    const run = this.timeline.begin('trace');
    run.skip();
    void this.drawTraces(mount, traces, run, info, new Set());
    run.finish();
  }

  /** 흔적 층을 비우고 전부 다시 그린다. */
  private async drawTraces(
    mount: StageMount,
    traces: readonly TraceView[],
    run: Run,
    info: Omit<TraceInfo, 'all' | 'stageId' | 'isNew'>,
    newKeys: ReadonlySet<string>,
  ): Promise<void> {
    disposeAll(mount.traceOwned);
    emptyLayer(mount.traceLayer);
    mount.drawn = new Set();
    await this.applyTraces(mount, traces, traces, run, info, newKeys);
  }

  private async applyTraces(
    mount: StageMount,
    list: readonly TraceView[],
    all: readonly TraceView[],
    run: Run,
    info: Omit<TraceInfo, 'all' | 'stageId' | 'isNew'>,
    newKeys: ReadonlySet<string>,
  ): Promise<void> {
    const jobs: Promise<unknown>[] = [];
    for (const tr of list) {
      const m = this.registry.traces.get(tr.id);
      mount.drawn.add(traceKey(tr));
      if (!m) continue;
      const ctx = this.context(run, mount, 'trace', this.current);
      const full: TraceInfo = { ...info, all, stageId: mount.id, isNew: newKeys.has(traceKey(tr)) };
      jobs.push(this.safely(`trace ${tr.id}`, () => m.apply(ctx, tr, full)));
    }
    await Promise.all(jobs);
  }

  // ───────────────────────── 연출 도구(StageContext)

  private context(run: Run, mount: StageMount, kind: 'event' | 'preview' | 'trace' | 'stage', ev: EventState | null): StageContext {
    const self = this;
    const layer = kind === 'trace' ? mount.traceLayer : kind === 'preview' ? mount.previewLayer : kind === 'stage' ? mount.root : mount.layer;
    const owned = kind === 'trace' ? mount.traceOwned : kind === 'preview' ? this.previewOwned : kind === 'stage' ? mount.owned : (ev?.owned ?? mount.owned);
    const sound = this.safeSound;
    const toV = (v: V3 | Vector3) => (v instanceof Vector3 ? v.clone() : new Vector3(v[0], v[1], v[2]));
    const ctx: StageContext = {
      run,
      get instant() {
        return run.skipping || self.reduced;
      },
      get reducedMotion() {
        return self.reduced;
      },
      wait: (s) => run.wait(s),
      tween: (s, apply, easing) => run.tween(s, apply, easing),
      parallel,
      signal(id, opts) {
        if (run.live) sound.signal(id, opts);
      },
      sound,
      panOf(point) {
        const p = toV(point as V3 | Vector3);
        mount.root.localToWorld(p);
        p.project(self.rig.camera);
        return Math.max(-1, Math.min(1, p.x));
      },
      scene: this.scene,
      camera3: this.rig.camera,
      stageId: mount.id,
      stageRoot: mount.root,
      layer,
      traceLayer: mount.traceLayer,
      farm: mount === this.mainMount ? this.farm : null,
      park: this.park,
      view: ev?.view ?? null,
      from: this.from,
      get traces() {
        return self.traces;
      },
      hasTrace: (id) => self.traces.some((t) => t.id === id),
      materials: this.materials,
      instance: (id, opts) => self.assets.instance(id, opts ?? {}),
      add(idOrObj, at, opts = {}) {
        const obj = typeof idOrObj === 'string' ? self.assets.instance(idOrObj) : idOrObj;
        if (at) obj.position.set(at[0], at[1], at[2]);
        if (opts.rotY !== undefined) obj.rotation.y = (opts.rotY * Math.PI) / 180;
        if (opts.scale !== undefined) obj.scale.multiplyScalar(opts.scale);
        (opts.parent ?? layer).add(obj);
        return obj;
      },
      node(id) {
        if (id === 'ch.park') return self.park.root;
        return findById(mount.layer, id) ?? findById(mount.traceLayer, id) ?? (mount === self.mainMount ? self.farm.node(id) : findById(mount.root, id));
      },
      target: (id) => ev?.specs.get(id) ?? self.targets.spec(id),
      focusOf: (id) => self.targets.focusOf(id),
      setVariant(target, state) {
        const obj = typeof target === 'string' ? ctx.node(target) : target;
        if (obj) setVariant(obj, state);
      },
      own(resource) {
        owned.push(resource);
        return resource;
      },
      cameraTo: (id, seconds = 0.8, o = {}) =>
        self.rig.to(id, run, seconds, {
          ...(o.target ? { target: toV(o.target) } : {}),
          ...(o.width !== undefined ? { width: o.width } : {}),
          ...(o.height !== undefined ? { height: o.height } : {}),
          ...(o.azimuth !== undefined ? { azimuth: o.azimuth } : {}),
          ...(o.elevation !== undefined ? { elevation: o.elevation } : {}),
        }),
      envTo: (id, seconds = 1.0) => self.env.to(id, run, seconds),
      skyTo: (skyId, color, seconds = 0.6) => self.env.crossSky(skyId, color, run, seconds),
      async sunScale(k, seconds = 0.8) {
        const from = self.sunK;
        await run.tween(seconds, (t) => {
          self.sunK = lerp(from, k, t);
          self.env.setSunScale(self.sunK);
        });
      },
      shake(amount, seconds) {
        if (run.live && !self.reduced) self.rig.shake(amount, seconds);
      },
      moveTo(obj, to, seconds, easing = ease.inOut) {
        const a = obj.position.clone();
        const b = toV(to);
        return run.tween(seconds, (k) => obj.position.lerpVectors(a, b, k), easing);
      },
      scaleTo(obj, scale, seconds, easing = ease.inOut) {
        const a = obj.scale.clone();
        const b = typeof scale === 'number' ? new Vector3(scale, scale, scale) : toV(scale);
        return run.tween(seconds, (k) => obj.scale.lerpVectors(a, b, k), easing);
      },
      rotateTo(obj, deg, seconds, easing = ease.inOut) {
        const a = obj.rotation.y;
        const b = (deg * Math.PI) / 180;
        return run.tween(seconds, (k) => (obj.rotation.y = lerp(a, b, k)), easing);
      },
      async settle(obj, seconds = 0.3) {
        const y = obj.position.y;
        if (run.skipping) return;
        obj.position.y = y + 0.35;
        await run.tween(seconds, (k) => (obj.position.y = y + 0.35 * (1 - k)), ease.outBack);
        obj.position.y = y;
      },
      async popIn(obj, seconds = 0.25) {
        const s = obj.scale.clone();
        obj.visible = true;
        if (run.skipping) return;
        await run.tween(seconds, (k) => obj.scale.copy(s).multiplyScalar(Math.max(0.001, k)), ease.outBack);
        obj.scale.copy(s);
      },
      async popOut(obj, seconds = 0.2) {
        const s = obj.scale.clone();
        await run.tween(seconds, (k) => obj.scale.copy(s).multiplyScalar(Math.max(0.001, 1 - k)), ease.in);
        obj.visible = false;
        obj.scale.copy(s);
      },
      bob(obj, height, seconds) {
        const y = obj.position.y;
        return run.tween(seconds, (k) => (obj.position.y = y + height * k), ease.pulse).then(() => {
          obj.position.y = y;
        });
      },
      particles: this.particles,
      emit(n, init) {
        if (!run.live) return;
        const count = self.reduced ? Math.ceil(n * 0.15) : n;
        self.particles.emit(count, (i: number, p: ParticleInit) => {
          init(i, p);
          // 무대 좌표 → 월드(미끄러지는 중인 무대)
          p.x += mount.root.position.x;
          p.z += mount.root.position.z;
        });
      },
      bubble(kind: BubbleKind, anchor, seconds) {
        const size = Math.max(0.3, Math.min(0.62, self.rig.currentPose.height * 0.085));
        const at =
          anchor instanceof Vector3 || Array.isArray(anchor)
            ? () => mount.root.localToWorld(toV(anchor as V3))
            : () => (anchor === self.park.root ? self.park.socket('head').getWorldPosition(new Vector3()).add(new Vector3(0, 0.28, 0)) : aboveOf(anchor as Object3D, 0.2));
        return self.bubbles.show(kind, at, seconds, size, run);
      },
    };
    return ctx;
  }

  private sunK = 1;

  // ───────────────────────── 입력

  private bindInput(): void {
    const c = this.host.canvas;
    const pos = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!this.canPick()) return this.setHover(null);
      const p = pos(e);
      this.setHover(this.targets.hitTest(p.x, p.y, MOUSE_PAD));
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const p = pos(e);
      this.down = { x: p.x, y: p.y, t: performance.now(), id: e.pointerId, touch: e.pointerType !== 'mouse' };
    };
    const onUp = (e: PointerEvent) => {
      const d = this.down;
      this.down = null;
      if (!d || d.id !== e.pointerId) return;
      const p = pos(e);
      const moved = Math.hypot(p.x - d.x, p.y - d.y);
      if (moved > (d.touch ? 22 : 10) || performance.now() - d.t > 900) return;
      if (!this.canPick()) return;
      const id = this.targets.hitTest(p.x, p.y, d.touch ? TOUCH_PAD : MOUSE_PAD);
      if (!id) return;
      for (const l of [...this.pickListeners]) {
        try {
          l(id);
        } catch (error) {
          console.warn('[stage] 선택 구독 실패', error);
        }
      }
    };
    const onLeave = () => this.setHover(null);
    const onLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    const onRestored = () => {
      this.contextLost = false;
      // 렌더러 설정은 JS 속성이라 남는다. 질감·형상은 다음 그리기에서 다시 올라간다.
      this.targets.invalidate();
    };
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointerleave', onLeave);
    c.addEventListener('pointercancel', onLeave);
    c.addEventListener('webglcontextlost', onLost);
    c.addEventListener('webglcontextrestored', onRestored);
    this.cleanups.push(() => {
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointerleave', onLeave);
      c.removeEventListener('pointercancel', onLeave);
      c.removeEventListener('webglcontextlost', onLost);
      c.removeEventListener('webglcontextrestored', onRestored);
      c.style.cursor = '';
    });
  }

  private canPick(): boolean {
    return this.interactive && !!this.current && this.busy === null && !this.windowOpen && this.targets.size > 0;
  }

  private setHover(id: string | null): void {
    if (id === this.hoverId) return;
    this.hoverId = id;
    this.targets.setHover(id);
    if (!this.disposed) this.host.canvas.style.cursor = id ? 'pointer' : '';
    for (const l of [...this.hoverListeners]) {
      try {
        l(id);
      } catch (error) {
        console.warn('[stage] 가리키기 구독 실패', error);
      }
    }
  }

  // ───────────────────────── 보조

  /** 새 장면 흐름 시작: 진행 중인 연출을 끝 상태로 넘기고 순번을 올린다. */
  private begin(from: StageFrom): number {
    this.activeRun?.finish();
    this.activeRun = null;
    if (this.busy !== 'window') this.busy = null;
    if (from) this.from = from;
    return ++this.seq;
  }

  /** reject하지 않고 dispose되면 곧 끝나는 Promise */
  private guard<T>(p: Promise<T>): Promise<void> {
    return Promise.race([
      p.then(
        () => undefined,
        (error: unknown) => {
          if (!this.disposed) console.error('[stage] 연출 오류', error);
        },
      ),
      this.disposedPromise,
    ]);
  }

  private async safely<T>(label: string, fn: () => T | Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      if (!this.disposed) console.warn(`[stage] ${label} 실패`, error);
      return null;
    }
  }

  private readonly safeSound: StageSoundSink = {
    signal: (id, opts) => this.trySound(() => this.host.sound.signal(id, opts)),
    sceneAmbience: (id, opts) => this.trySound(() => this.host.sound.sceneAmbience(id, opts)),
    sceneMusic: (id, opts) => this.trySound(() => this.host.sound.sceneMusic(id, opts)),
    sceneEffect: (id) => this.trySound(() => this.host.sound.sceneEffect(id)),
    clearScene: () => this.trySound(() => this.host.sound.clearScene()),
  };

  private trySound(fn: () => void): void {
    if (this.disposed) return;
    try {
      fn();
    } catch (error) {
      console.warn('[stage] 소리 신호 실패', error);
    }
  }

  private async ensureAssets(ids: readonly string[], seq: number): Promise<void> {
    const missing = ids.filter((id) => !this.loader.hasModel(id) && !this.loader.getTexture(id) && !this.loader.didFail(id));
    if (missing.length === 0) return;
    let shown = false;
    const timer = setTimeout(() => {
      if (seq !== this.seq || this.disposed) return;
      shown = true;
      this.fadeCurtain(1, 0.25);
    }, 350);
    await this.loader.preload(missing);
    clearTimeout(timer);
    if (shown) this.fadeCurtain(0, 0.35, 0.1);
  }

  private prefetch(slot: number): void {
    const id = prefetchBundleFor(slot);
    const b = id ? bundle(id) : null;
    if (!b) return;
    void this.loader.preload([...b.required, ...b.optional]).catch(() => {});
  }

  private curtainRun: Run | null = null;

  private fadeCurtain(to: number, seconds: number, delay = 0): void {
    this.curtainRun?.finish();
    const run = this.timeline.begin('curtain');
    this.curtainRun = run;
    const from = this.curtain.opacity;
    void (async () => {
      if (delay > 0) await run.wait(delay);
      await run.tween(seconds, (k) => (this.curtain.opacity = lerp(from, to, k)), ease.inOut);
      run.finish();
    })();
  }

  /** 움직임 줄이기·복원 전환: 종이색 막을 덮었다가 0.3 s에 걷는다. */
  private curtainFlash(): void {
    this.curtainRun?.finish();
    this.curtain.opacity = 1;
    this.fadeCurtain(0, 0.3, 0.05);
  }

  private fadeStar(seconds: number): void {
    const run = this.timeline.begin('star');
    const from = this.star.b;
    void run.tween(seconds, (k) => (this.star.b = from * (1 - k)), ease.inOut).then(() => run.finish());
  }
}
