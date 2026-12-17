// Web Audio 소리 연출자(docs/assets/02-audio.md 2·3·6·7절). 게임 상태는 읽지 않고 앱·무대·놀이가 보낸 신호만 낸다.
// 그래프: music ─ 문(멈춤) ─ 덕킹 ┐
//         amb ── 문 ─ 덕킹 ─ 먹먹함 이득 ─ 저역 통과 ┼→ master → 안전 리미터 → 출력
//         sfx ── 문 ───────────────────────┤
//         ui ──────────────────────────────┘
// 첫 사용자 입력(unlock) 전에는 AudioContext를 만들지 않는다. 자막은 소리가 꺼지거나 막혀도 신호 시각에 낸다.
import type { AmbienceId, AudioCue, AudioDirector, CaptionKey, SoundSignalOptions } from '../app/contracts.ts';
import { DEFAULT_SETTINGS, type AudioSettings } from '../save/settings.ts';
import {
  AMBIENCE,
  AUDIO_CUE_ACTIONS,
  CHANNEL_VOICES,
  CUES,
  DUAL_GAIN_DB,
  DUAL_PAN,
  EFFECT_CAPTIONS,
  FROGS_OFF_FADE,
  GROUP_ORDER,
  LATE_LOOP_FADE,
  MUFFLE,
  NONE_ID,
  PAN_SCALE,
  RESUME_FADE,
  SCENE_CLEAR_FADE,
  SCENE_EFFECTS,
  SCENE_REVERT_FADE,
  SETTINGS_TIME_CONSTANT,
  captionFor,
  groupIndex,
  maxVoicesFor,
  type Channel,
  type CueDef,
  type LoadGroup,
  type SceneEffectId,
} from './cues.ts';
import { SoundLoader, type Fetcher } from './loader.ts';
import type { AudioManifest } from './manifest.ts';
import {
  DUCK_IDLE,
  EMPTY_MIX,
  PendingQueue,
  SceneTokens,
  VoiceGate,
  calibrationOffset,
  clamp,
  dbToGain,
  duckStep,
  eagerDecodeIds,
  groupIds,
  groupsToKeep,
  keepDecodedIds,
  lateDecision,
  musicTransition,
  parseSignalId,
  playWindow,
  resolveMix,
  sweepAt,
  varyParams,
  type DuckBus,
  type DuckLevel,
  type DuckSource,
  type GateVoice,
  type MixPlan,
  type MixState,
  type PlanLayer,
  type SignalRef,
} from './rules.ts';

export interface DirectorDeps {
  readonly assetBase: string;
  readonly manifest: AudioManifest;
  /** 목록 검사에서 빠진 항목(경고 한 번) */
  readonly manifestProblems?: readonly string[];
  readonly createContext?: () => AudioContext;
  readonly fetch?: Fetcher;
  /** ms 시계 */
  readonly now?: () => number;
  /** 소리 전용 비결정 난수(게임 난수와 무관) */
  readonly random?: () => number;
  readonly log?: Pick<Console, 'warn'>;
}

/** 시험·개발용 상태 보기(JSON으로 옮길 수 있는 값만) */
export interface AudioDebugState {
  readonly contexts: number;
  readonly state: string;
  readonly unlocked: boolean;
  readonly hidden: boolean;
  readonly paused: boolean;
  readonly sampleRate: number | null;
  readonly settings: AudioSettings;
  readonly buses: Readonly<Record<'master' | Channel, { readonly target: number; readonly value: number | null }>>;
  readonly gates: Readonly<Record<'music' | 'amb' | 'sfx', number | null>>;
  readonly ducks: Readonly<Record<DuckBus, number>>;
  readonly muffle: { readonly gain: number | null; readonly filterHz: number | null };
  readonly mix: MixState;
  readonly plan: { readonly bed: string | null; readonly layers: readonly PlanLayer[]; readonly music: string | null };
  readonly sceneToken: number;
  readonly clock: number;
  readonly voices: readonly {
    readonly vid: number;
    readonly id: string;
    readonly channel: Channel;
    readonly role: string;
    readonly token: number | null;
    readonly stopping: boolean;
    readonly frozen: boolean;
    readonly position: number | null;
  }[];
  /** 지금 소스 노드가 있는(재생 중이거나 곧 재생할) 목소리 수 */
  readonly activeSources: number;
  readonly pending: number;
  readonly nodes: number;
  readonly hint: LoadGroup | null;
  readonly prefetchAllowed: boolean;
  readonly calibration: number;
  readonly loader: ReturnType<SoundLoader['stats']> & { readonly manifestSignals: number };
  readonly stats: Readonly<Record<string, number>>;
  readonly warnings: readonly string[];
}

export type AudioDirectorImpl = AudioDirector & { getDebugState(): AudioDebugState };

type Role = 'oneshot' | 'scene-loop' | 'spot' | 'bed' | 'layer' | 'music';

interface Voice {
  readonly vid: number;
  readonly id: string;
  readonly cue: string;
  readonly channel: Channel;
  readonly role: Role;
  readonly token: number | null;
  readonly buffer: AudioBuffer;
  readonly loop: { readonly start: number; readonly end: number } | null;
  readonly rate: number;
  level: number;
  readonly gain: GainNode;
  readonly panner: StereoPannerNode | null;
  src: AudioBufferSourceNode | null;
  srcWhen: number;
  srcOffset: number;
  /** 한 번 재생에서 srcWhen 이후 남은 내용(s). 반복이면 null */
  srcRemaining: number | null;
  stopping: boolean;
  frozen: { readonly pos: number; readonly remaining: number | null } | null;
  duck: DuckSource | null;
  /** 바탕·층이면 그 ID */
  readonly slot: string | null;
}

interface VoiceSpec {
  readonly id: string;
  readonly cue: string;
  readonly channel: Channel;
  readonly role: Role;
  readonly token: number | null;
  readonly buffer: AudioBuffer;
  readonly loop: { readonly start: number; readonly end: number } | null;
  readonly offset: number;
  readonly duration: number | null;
  readonly rate: number;
  readonly level: number;
  readonly pan: number | null;
  readonly sweep: readonly number[] | null;
  readonly when: number;
  readonly fadeIn: number;
  readonly fadeEnd: number | null;
  readonly slot: string | null;
}

type PendingItem =
  | { readonly kind: 'signal'; readonly id: string; readonly ref: SignalRef; readonly opts: SoundSignalOptions | undefined }
  | { readonly kind: 'spot'; readonly id: string; readonly bed: string; readonly min: number; readonly max: number }
  | { readonly kind: 'stop'; readonly vid: number; readonly fade: number };

interface Transition {
  ambOut?: number;
  ambIn?: number;
  ambDelay?: number;
  /** clearScene의 약한 기본값(같은 묶음의 명시 값이 이긴다) */
  weakAmb?: number;
  frogsFade?: number;
  musFade?: number;
  baseFade?: number;
}

interface Bus {
  readonly input: GainNode;
  readonly gate: GainNode | null;
  readonly duck: GainNode | null;
}

const PAUSABLE: ReadonlySet<Channel> = new Set<Channel>(['music', 'amb', 'sfx']);
/** 예약 원샷을 실제 시각보다 이만큼 먼저 꺼내 AudioContext 시각으로 정확히 예약한다(s) */
const LOOKAHEAD = 0.03;
const TICK_MS = 15;
/** 멈출 때 끊김 없이 내리는 시간(s) */
const PAUSE_CUT = 0.03;
const STEAL_FADE = 0.02;
const UNLOCK_TIMEOUT_MS = 600;
/** 타이틀 조작 가능 뒤 G0을 받기 시작하는 지연(ms) */
const TITLE_IDLE_MS = 1500;
/** 디코딩 PCM 상한(5절 48 MB)보다 조금 낮게 정리를 시작한다. */
const PCM_SOFT_LIMIT = 44 * 1024 * 1024;
/** holdMusic: 막 시작한 음악(이 시간 안)을 별 뒤로 미룬다(s) */
const MUSIC_YOUNG = 1.5;

const defaultContext = (): AudioContext => {
  const w = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error('Web Audio API를 지원하지 않는 브라우저');
  return new Ctor({ latencyHint: 'interactive' });
};

const sanitizeSettings = (s: AudioSettings): AudioSettings => {
  const unit = (v: number, d: number): number => (Number.isFinite(v) ? clamp(v, 0, 1) : d);
  return {
    enabled: s.enabled !== false,
    master: unit(s.master, DEFAULT_SETTINGS.audio.master),
    music: unit(s.music, DEFAULT_SETTINGS.audio.music),
    ambience: unit(s.ambience, DEFAULT_SETTINGS.audio.ambience),
    effects: unit(s.effects, DEFAULT_SETTINGS.audio.effects),
  };
};

export function createDirector(deps: DirectorDeps): AudioDirectorImpl {
  return new WebAudioDirector(deps);
}

class WebAudioDirector implements AudioDirectorImpl {
  private readonly deps: DirectorDeps;
  private readonly nowMs: () => number;
  private readonly random: () => number;
  private readonly loader: SoundLoader;
  private readonly warned = new Set<string>();
  private readonly captionListeners = new Set<(key: CaptionKey) => void>();
  private readonly gate = new VoiceGate();
  private readonly tokens = new SceneTokens();
  private readonly pending = new PendingQueue<PendingItem>();
  private readonly voices = new Map<number, Voice>();
  private readonly lastVariant = new Map<string, string>();
  private readonly stats: Record<string, number> = {
    started: 0,
    dropped: 0,
    skippedLate: 0,
    tooSoon: 0,
    cueFull: 0,
    channelFull: 0,
    stolen: 0,
    captions: 0,
    hiddenDropped: 0,
    sceneCleared: 0,
  };

  private ctx: AudioContext | null = null;
  private contexts = 0;
  private master: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private muffleGain: GainNode | null = null;
  private muffleFilter: BiquadFilterNode | null = null;
  private buses: Record<Channel, Bus> | null = null;
  private nodes = 0;

  private disposed = false;
  private unlocked = false;
  private hidden = false;
  private paused = false;
  private settings: AudioSettings = DEFAULT_SETTINGS.audio;
  private calib = 0;

  // 장면 시계: 메뉴 멈춤·탭 숨김 동안 서지 않는다.
  private clock = 0;
  private clockAt: number;
  private tickTimer: ReturnType<typeof setTimeout> | null = null;

  // 장면 조합
  private mix: MixState = EMPTY_MIX;
  private plan: MixPlan = resolveMix(EMPTY_MIX);
  private transition: Transition = {};
  private reconcileQueued = false;
  private captionedMusic: string | null = null;
  private bed: { id: string | null; voices: Voice[]; finished: boolean; waiting: boolean; startAt: number; fadeIn: number } = {
    id: null,
    voices: [],
    finished: false,
    waiting: false,
    startAt: 0,
    fadeIn: 1,
  };
  private readonly layers = new Map<string, { voices: Voice[]; gainDb: number; waiting: boolean }>();
  private music: { id: string | null; voice: Voice | null; finished: boolean; waiting: boolean } = { id: null, voice: null, finished: false, waiting: false };
  private musicHoldUntil = 0;
  private duckLevel: Record<DuckBus, DuckLevel> = { music: DUCK_IDLE, amb: DUCK_IDLE };
  private readonly signalDucks = new Map<number, DuckSource>();

  // 불러오기 묶음
  private hint = 0;
  private prefetchAllowed = false;
  private titleTimer: ReturnType<typeof setTimeout> | null = null;
  private trickleStarted = false;
  private vidSeq = 1;

  constructor(deps: DirectorDeps) {
    this.deps = deps;
    this.nowMs = deps.now ?? (() => performance.now());
    this.random = deps.random ?? Math.random;
    this.clockAt = this.nowMs();
    const fetcher: Fetcher = deps.fetch ?? ((url) => fetch(url));
    this.loader = new SoundLoader(deps.manifest, deps.assetBase, fetcher, (key, message, detail) => this.warnOnce(key, message, detail));
    if (deps.manifestProblems?.length) {
      this.warnOnce('manifest-problems', `[LifeRoad17] 소리 목록 항목 ${deps.manifestProblems.length}개를 건너뜁니다`, deps.manifestProblems);
    }
  }

  // ───────────────────────── 계약: AudioDirector

  unlock(): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false);
    let ctx: AudioContext;
    try {
      if (!this.ctx) {
        const nav = (typeof navigator !== 'undefined' ? navigator : undefined) as (Navigator & { audioSession?: { type: string } }) | undefined;
        try {
          // 기기 무음 설정을 따른다(iOS·iPadOS 17+). 지원하지 않으면 건너뛴다.
          if (nav?.audioSession) nav.audioSession.type = 'ambient';
        } catch {
          /* 무시 */
        }
        this.ctx = (this.deps.createContext ?? defaultContext)();
        this.contexts++;
        this.buildGraph(this.ctx);
      }
      ctx = this.ctx;
      // 첫 제스처 안에서 무음 한 프레임을 내고 재개를 요청한다(이 줄까지가 동기 실행이다).
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.onended = () => silent.disconnect();
      silent.start(0);
    } catch (error) {
      this.warnOnce('unlock-create', '[LifeRoad17] 소리를 준비하지 못해 무음으로 진행합니다', error);
      return Promise.resolve(false);
    }
    const resume = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, UNLOCK_TIMEOUT_MS));
    return Promise.race([resume.catch(() => undefined), timeout]).then(() => {
      if (this.disposed || this.ctx !== ctx) return false;
      const ok = ctx.state === 'running';
      if (!ok) {
        this.warnOnce('unlock-blocked', '[LifeRoad17] 브라우저가 소리 재생을 막아 무음으로 진행합니다. 다음 입력에서 다시 시도합니다.');
        return false;
      }
      if (!this.unlocked) {
        this.unlocked = true;
        this.onUnlocked();
      }
      this.syncRunState();
      return true;
    });
  }

  setAmbience(id: AmbienceId, opts?: { readonly fadeSeconds?: number }): void {
    if (this.disposed) return;
    const def = AMBIENCE[id];
    if (!def) {
      this.warnOnce(`ambience:${String(id)}`, `[LifeRoad17] 알 수 없는 환경 단계: ${String(id)}`);
      return;
    }
    if (id === 'title') this.scheduleTitlePrefetch();
    if (this.mix.base === id) return;
    const fade = opts?.fadeSeconds ?? def.fade ?? 1.0;
    this.mix = { ...this.mix, base: id, cueMusic: null, frogs: 'on' };
    this.transition.ambOut = fade;
    this.transition.ambIn = fade;
    this.transition.ambDelay = 0;
    this.transition.baseFade = def.fade ?? 1.0;
    if (opts?.fadeSeconds !== undefined) this.transition.musFade = opts.fadeSeconds;
    else delete this.transition.musFade;
    if (def.bed) this.setHintFromScene(def.bed);
    this.queueReconcile();
  }

  cue(id: AudioCue): void {
    if (this.disposed) return;
    const action = AUDIO_CUE_ACTIONS[id];
    if (id === 'preview' || id === 'confirm') this.allowPrefetch();
    if (!action) return;
    if (action.signal) this.signal(action.signal);
    if (action.sequence) for (const [sid, delay] of action.sequence) this.signal(sid, { delay });
    if (action.music && this.mix.cueMusic !== action.music) {
      this.mix = { ...this.mix, cueMusic: action.music };
      delete this.transition.musFade;
      this.queueReconcile();
    }
  }

  apply(settings: AudioSettings): void {
    if (this.disposed) return;
    this.settings = sanitizeSettings(settings);
    this.applyGains();
    this.syncRunState();
  }

  setHidden(hidden: boolean): void {
    if (this.disposed || hidden === this.hidden) return;
    this.syncClock();
    this.hidden = hidden;
    if (hidden) {
      // 숨긴 동안의 예약 원샷과 산발음은 버리고, 복귀 때 몰아서 내지 않는다.
      this.stats.hiddenDropped = (this.stats.hiddenDropped ?? 0) + this.pending.dropWhere((p) => p.value.kind !== 'stop');
    } else {
      this.clockAt = this.nowMs();
      this.scheduleSpots(this.bed.id);
    }
    this.syncRunState();
    this.ensureTick();
  }

  setPaused(paused: boolean): void {
    if (this.disposed || paused === this.paused) return;
    this.syncClock();
    this.paused = paused;
    const ctx = this.ctx;
    if (ctx && this.buses) {
      const t = ctx.currentTime;
      if (paused) {
        for (const ch of PAUSABLE) {
          const g = this.buses[ch].gate;
          if (g) this.rampParam(g.gain, 0, PAUSE_CUT, t);
        }
        for (const v of [...this.voices.values()]) if (PAUSABLE.has(v.channel)) this.freeze(v, t + PAUSE_CUT);
      } else {
        for (const v of this.voices.values()) if (v.frozen) this.thaw(v, t);
        for (const ch of PAUSABLE) {
          const g = this.buses[ch].gate;
          if (g) {
            g.gain.cancelScheduledValues(t);
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(1, t + RESUME_FADE);
          }
        }
      }
    }
    if (!paused) this.clockAt = this.nowMs();
    this.ensureTick();
  }

  onCaption(listener: (key: CaptionKey) => void): () => void {
    this.captionListeners.add(listener);
    return () => this.captionListeners.delete(listener);
  }

  // ───────────────────────── 계약: StageSoundSink

  signal(id: string, opts?: SoundSignalOptions): void {
    if (this.disposed || typeof id !== 'string') return;
    const ref = parseSignalId(id);
    const cue = CUES[ref.base];
    if (!cue) {
      this.warnOnce(`unknown:${ref.base}`, `[LifeRoad17] 알 수 없는 소리 신호라 무시합니다: ${id}`);
      return;
    }
    if (cue.playable === false) return;
    this.raiseHint(ref.base);
    const delay = Number.isFinite(opts?.delay) ? clamp(opts?.delay as number, 0, 120) : 0;
    const token = cue.channel === 'ui' ? null : this.tokens.current;
    const now = this.syncClock();
    if (cue.holdMusic && !this.hidden) this.holdMusicFor(ref.base, now + delay);
    if (delay > LOOKAHEAD) {
      if (this.hidden) {
        this.stats.hiddenDropped = (this.stats.hiddenDropped ?? 0) + 1;
        return;
      }
      this.pending.add({ kind: 'signal', id, ref, opts }, now + delay, token);
      // 예약 시각 전에 준비되도록 미리 받는다.
      if (this.ctx && this.unlocked) void this.loader.load(this.ctx, ref.base, false);
      this.ensureTick();
      return;
    }
    this.fire(ref, id, opts, now + delay, token);
  }

  sceneAmbience(id: string | null, opts?: { readonly fadeSeconds?: number }): void {
    if (this.disposed) return;
    const next = this.validScene(id, 'amb');
    if (next === undefined) return;
    if (next !== null && next !== NONE_ID) this.setHintFromScene(next);
    this.mix = { ...this.mix, sceneAmb: next };
    const fade = opts?.fadeSeconds ?? 1.0;
    this.transition.ambOut = fade;
    this.transition.ambIn = fade;
    this.transition.ambDelay = 0;
    this.queueReconcile();
  }

  sceneMusic(id: string | null, opts?: { readonly fadeSeconds?: number }): void {
    if (this.disposed) return;
    const next = this.validScene(id, 'music');
    if (next === undefined) return;
    // null은 단계 기본 음악으로: 장면 덮어쓰기와 앱 신호(고비·숨은 결말) 덮어쓰기를 함께 푼다.
    this.mix = next === null ? { ...this.mix, sceneMus: null, cueMusic: null } : { ...this.mix, sceneMus: next };
    if (opts?.fadeSeconds !== undefined) this.transition.musFade = opts.fadeSeconds;
    else delete this.transition.musFade;
    this.queueReconcile();
  }

  sceneEffect(id: string): void {
    if (this.disposed) return;
    if (!SCENE_EFFECTS.includes(id as SceneEffectId)) {
      this.warnOnce(`effect:${id}`, `[LifeRoad17] 알 수 없는 장면 소리 효과라 무시합니다: ${id}`);
      return;
    }
    const effect = id as SceneEffectId;
    const cap = EFFECT_CAPTIONS[effect];
    if (cap) this.emitCaption(cap);
    switch (effect) {
      case 'hail-muffle':
        this.muffle();
        return;
      case 'frogs-off':
        this.mix = { ...this.mix, frogs: 'off' };
        this.transition.frogsFade = FROGS_OFF_FADE;
        break;
      case 'frogs-absent':
        this.mix = { ...this.mix, frogs: 'absent' };
        this.transition.frogsFade = SCENE_REVERT_FADE;
        break;
      case 'frogs-on':
        this.mix = { ...this.mix, frogs: 'on' };
        this.transition.frogsFade = 1.0;
        break;
      case 'cooler-bed':
        this.mix = { ...this.mix, cooler: true };
        break;
      case 'confirm-duck':
        this.mix = { ...this.mix, confirmDuck: true };
        break;
      case 'confirm-duck-end':
        this.mix = { ...this.mix, confirmDuck: false };
        break;
    }
    this.queueReconcile();
  }

  clearScene(): void {
    if (this.disposed) return;
    this.tokens.next();
    this.stats.sceneCleared = (this.stats.sceneCleared ?? 0) + 1;
    // 예약 원샷과 유지 시간 정지 예약을 지운다(장면 반복음은 아래에서 함께 끈다).
    this.pending.dropWhere((p) => p.token !== null);
    for (const v of [...this.voices.values()]) {
      if (v.token !== null && !this.tokens.isCurrent(v.token)) this.stopVoice(v, SCENE_CLEAR_FADE);
    }
    this.resetMuffle();
    this.mix = { ...this.mix, sceneAmb: null, sceneMus: null, frogs: 'on', cooler: false, confirmDuck: false };
    this.transition.weakAmb = SCENE_REVERT_FADE;
    this.queueReconcile();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.tickTimer !== null) clearTimeout(this.tickTimer);
    if (this.titleTimer !== null) clearTimeout(this.titleTimer);
    this.tickTimer = null;
    this.titleTimer = null;
    this.pending.clear();
    for (const v of [...this.voices.values()]) this.killVoice(v);
    this.voices.clear();
    this.signalDucks.clear();
    this.layers.clear();
    this.captionListeners.clear();
    this.loader.dispose();
    const graph: (AudioNode | null)[] = [this.master, this.limiter, this.muffleGain, this.muffleFilter];
    if (this.buses) for (const b of Object.values(this.buses)) graph.push(b.input, b.gate, b.duck);
    for (const n of graph) {
      if (!n) continue;
      try {
        n.disconnect();
      } catch {
        /* 이미 끊김 */
      }
      this.nodes--;
    }
    this.buses = null;
    this.master = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  // ───────────────────────── 시험·개발용 보기

  getDebugState(): AudioDebugState {
    const ctx = this.ctx;
    const t = ctx?.currentTime ?? 0;
    const bus = (target: number, node: GainNode | null | undefined) => ({ target, value: node ? node.gain.value : null });
    const s = this.settings;
    const voices = [...this.voices.values()].map((v) => ({
      vid: v.vid,
      id: v.id,
      channel: v.channel,
      role: v.role,
      token: v.token,
      stopping: v.stopping,
      frozen: v.frozen !== null,
      position: v.frozen ? v.frozen.pos : v.src ? this.positionOf(v, t).pos : null,
    }));
    return {
      contexts: this.contexts,
      state: ctx?.state ?? 'none',
      unlocked: this.unlocked,
      hidden: this.hidden,
      paused: this.paused,
      sampleRate: ctx?.sampleRate ?? null,
      settings: s,
      buses: {
        master: bus(s.enabled ? s.master : 0, this.master),
        music: bus(s.music, this.buses?.music.input),
        amb: bus(s.ambience, this.buses?.amb.input),
        sfx: bus(s.effects, this.buses?.sfx.input),
        ui: bus(s.effects, this.buses?.ui.input),
      },
      gates: {
        music: this.buses?.music.gate?.gain.value ?? null,
        amb: this.buses?.amb.gate?.gain.value ?? null,
        sfx: this.buses?.sfx.gate?.gain.value ?? null,
      },
      ducks: { music: this.duckLevel.music.db, amb: this.duckLevel.amb.db },
      muffle: { gain: this.muffleGain?.gain.value ?? null, filterHz: this.muffleFilter?.frequency.value ?? null },
      mix: this.mix,
      plan: { bed: this.plan.bed, layers: this.plan.layers, music: this.plan.music },
      sceneToken: this.tokens.current,
      clock: this.syncClock(),
      voices,
      activeSources: [...this.voices.values()].filter((v) => v.src !== null).length,
      pending: this.pending.size,
      nodes: this.nodes,
      hint: GROUP_ORDER[this.hint] ?? null,
      prefetchAllowed: this.prefetchAllowed,
      calibration: this.calib,
      loader: { ...this.loader.stats(), manifestSignals: Object.keys(this.deps.manifest.signals).length },
      stats: { ...this.stats },
      warnings: [...this.warned],
    };
  }

  // ───────────────────────── 그래프

  private buildGraph(ctx: AudioContext): void {
    const gain = (value = 1): GainNode => {
      const g = ctx.createGain();
      g.gain.value = value;
      this.nodes++;
      return g;
    };
    const master = gain(0);
    const limiter = ctx.createDynamicsCompressor();
    this.nodes++;
    limiter.threshold.value = -6;
    limiter.ratio.value = 20;
    limiter.knee.value = 0;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    master.connect(limiter);
    limiter.connect(ctx.destination);

    const muffleGain = gain(1);
    const muffleFilter = ctx.createBiquadFilter();
    this.nodes++;
    muffleFilter.type = 'lowpass';
    muffleFilter.frequency.value = Math.min(MUFFLE.toHz, ctx.sampleRate / 2 - 100);
    muffleFilter.Q.value = Math.SQRT1_2;
    muffleGain.connect(muffleFilter);
    muffleFilter.connect(master);

    const make = (ch: Channel): Bus => {
      const input = gain(0);
      const gate = PAUSABLE.has(ch) ? gain(this.paused ? 0 : 1) : null;
      const duck = ch === 'music' || ch === 'amb' ? gain(dbToGain(this.duckLevel[ch].db)) : null;
      let tail: AudioNode = input;
      for (const n of [gate, duck]) {
        if (n) {
          tail.connect(n);
          tail = n;
        }
      }
      tail.connect(ch === 'amb' ? muffleGain : master);
      return { input, gate, duck };
    };
    this.buses = { music: make('music'), amb: make('amb'), sfx: make('sfx'), ui: make('ui') };
    this.master = master;
    this.limiter = limiter;
    this.muffleGain = muffleGain;
    this.muffleFilter = muffleFilter;
    this.applyGains();
  }

  private applyGains(): void {
    const ctx = this.ctx;
    if (!ctx || !this.buses || !this.master) return;
    const s = this.settings;
    // 곧 suspend할 때(끔·전체 0·숨김)는 시간이 멈춰 램프가 진행되지 않으므로 값을 바로 넣는다.
    const live = ctx.state === 'running' && !this.hidden && this.audible();
    const set = (param: AudioParam, value: number): void => {
      const t = ctx.currentTime;
      param.cancelScheduledValues(t);
      if (live) param.setTargetAtTime(value, t, SETTINGS_TIME_CONSTANT);
      else param.value = value;
    };
    set(this.master.gain, s.enabled ? s.master : 0);
    set(this.buses.music.input.gain, s.music);
    set(this.buses.amb.input.gain, s.ambience);
    set(this.buses.sfx.input.gain, s.effects);
    set(this.buses.ui.input.gain, s.effects);
  }

  /** 켬·전체·숨김에 따라 suspend/resume(6절 2·4) */
  private syncRunState(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked) return;
    const want = !this.hidden && this.audible();
    if (want && ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().then(
        () => this.applyGains(),
        () => undefined,
      );
    } else if (!want && ctx.state === 'running') {
      void ctx.suspend().catch(() => undefined);
    }
  }

  private audible(): boolean {
    return this.settings.enabled && this.settings.master > 0;
  }

  private canPlay(channel: Channel): boolean {
    return this.ctx !== null && this.unlocked && !this.hidden && this.audible() && (channel === 'ui' || !this.paused);
  }

  private onUnlocked(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.loader.empty) this.warnOnce('manifest-empty', '[LifeRoad17] 소리 목록이 비어 있어 무음으로 진행합니다');
    if (this.titleTimer !== null) {
      clearTimeout(this.titleTimer);
      this.titleTimer = null;
    }
    // 지연 보정 파일을 먼저 디코딩한다(5절).
    void this.loader.load(ctx, 'sys.calibrate', true).then((buf) => {
      if (!buf || this.disposed) return;
      this.calib = calibrationOffset(buf.getChannelData(0), buf.sampleRate);
      this.loader.release('sys.calibrate');
    });
    this.refreshGroups();
    this.queueReconcile();
  }

  // ───────────────────────── 장면 시계와 예약

  private syncClock(): number {
    const t = this.nowMs();
    if (!this.paused && !this.hidden) this.clock += Math.max(0, t - this.clockAt) / 1000;
    this.clockAt = t;
    return this.clock;
  }

  private ensureTick(): void {
    if (this.disposed || this.tickTimer !== null || this.pending.size === 0 || this.paused || this.hidden) return;
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null;
      this.tick();
    }, TICK_MS);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = this.syncClock();
    for (const p of this.pending.takeDue(now, LOOKAHEAD)) {
      const item = p.value;
      if (!this.tokens.isCurrent(p.token)) continue;
      if (item.kind === 'signal') this.fire(item.ref, item.id, item.opts, p.due, p.token);
      else if (item.kind === 'spot') this.fireSpot(item, p.due);
      else {
        const v = this.voices.get(item.vid);
        if (v) this.stopVoice(v, item.fade);
      }
    }
    this.ensureTick();
  }

  // ───────────────────────── 원샷

  private fire(ref: SignalRef, id: string, opts: SoundSignalOptions | undefined, due: number, token: number | null): void {
    const cue = CUES[ref.base] as CueDef;
    const cap = captionFor(id);
    if (cap) this.emitCaption(cap);
    if (!this.canPlay(cue.channel)) {
      this.stats.dropped = (this.stats.dropped ?? 0) + 1;
      return;
    }
    const ctx = this.ctx as AudioContext;
    if (!this.loader.entry(ref.base)) {
      this.warnMissing(ref.base);
      return;
    }
    const buf = this.loader.buffer(ref.base);
    if (buf) {
      this.play(ref, id, opts, buf, due, token);
      return;
    }
    if (this.loader.isFailed(ref.base)) return;
    void this.loader.load(ctx, ref.base, true).then((b) => {
      if (this.disposed || !b) return;
      const now = this.syncClock();
      if (lateDecision(due, now) === 'skip' || !this.tokens.isCurrent(token) || !this.canPlay(cue.channel)) {
        this.stats.skippedLate = (this.stats.skippedLate ?? 0) + 1;
        return;
      }
      this.play(ref, id, opts, b, now, token);
    });
  }

  private play(
    ref: SignalRef,
    id: string,
    opts: SoundSignalOptions | undefined,
    buffer: AudioBuffer,
    due: number,
    token: number | null,
    as: Role = 'oneshot',
  ): void {
    const ctx = this.ctx;
    const entry = this.loader.entry(ref.base);
    if (!ctx || !entry) return;
    const cue = CUES[ref.base] as CueDef;
    let offset: number;
    let duration: number | null;
    let region: string | null = null;
    let loop: Voice['loop'] = null;
    let role: Role = as;
    let fadeEnd: number | null = null;
    let hold: number | null = null;
    if (cue.kind === 'loop' && entry.loop) {
      const virtual = ref.region ? cue.signalLoop?.virtual?.[ref.region] : undefined;
      if (virtual) {
        offset = entry.loop.start;
        duration = virtual.duration;
        fadeEnd = virtual.fadeOut;
        region = ref.region;
      } else if (ref.region !== null && ref.region !== 'main') {
        this.warnOnce(`region:${id}`, `[LifeRoad17] 소리 구간이 없어 무시합니다: ${id}`);
        return;
      } else {
        offset = entry.loop.start;
        duration = null;
        loop = entry.loop;
        role = 'scene-loop';
        hold = cue.signalLoop?.hold ?? null;
      }
    } else {
      const w = playWindow(entry, ref.region, this.calib, this.random, this.lastVariant.get(ref.base));
      if (!w) {
        this.warnOnce(`region:${id}`, `[LifeRoad17] 소리 구간이 없어 무시합니다: ${id}`);
        return;
      }
      offset = w.offset;
      duration = w.duration;
      region = w.region;
    }
    const now = ctx.currentTime;
    const admit = this.gate.check(this.gateVoices(), id, ref.base, cue.channel, now, maxVoicesFor(ref.base), CHANNEL_VOICES[cue.channel]);
    if (!admit.ok) {
      const key = admit.reason === 'too-soon' ? 'tooSoon' : admit.reason === 'cue-full' ? 'cueFull' : 'channelFull';
      this.stats[key] = (this.stats[key] ?? 0) + 1;
      return;
    }
    for (const vid of admit.steal) {
      const victim = this.voices.get(vid);
      if (victim) {
        this.stats.stolen = (this.stats.stolen ?? 0) + 1;
        this.stopVoice(victim, STEAL_FADE);
      }
    }
    this.gate.note(id, now);
    if (region) this.lastVariant.set(ref.base, region);
    const vary = cue.vary ? varyParams(this.random) : { rate: 1, gainDb: 0 };
    const gainDb = (cue.gainDb ?? 0) + (Number.isFinite(opts?.gainDb) ? (opts?.gainDb as number) : 0) + vary.gainDb;
    let pan: number | null = null;
    let sweep: number[] | null = null;
    if (opts?.pan !== undefined && Number.isFinite(opts.pan)) pan = clamp(opts.pan, -1, 1) * PAN_SCALE;
    else {
      const path = cue.sweep?.[region ?? 'main'];
      if (path) sweep = path.map((x) => clamp(x, -1, 1) * PAN_SCALE);
    }
    const when = now + Math.max(0, due - this.clock);
    const v = this.createVoice({
      id,
      cue: ref.base,
      channel: cue.channel,
      role,
      token,
      buffer,
      loop,
      offset,
      duration,
      rate: vary.rate,
      level: dbToGain(gainDb),
      pan,
      sweep,
      when,
      fadeIn: 0,
      fadeEnd,
      slot: null,
    });
    this.stats.started = (this.stats.started ?? 0) + 1;
    if (cue.duck) {
      const d: DuckSource = { key: `sig:${v.vid}`, ...cue.duck };
      v.duck = d;
      this.signalDucks.set(v.vid, d);
      this.updateDucks();
    }
    if (hold !== null) this.pending.add({ kind: 'stop', vid: v.vid, fade: cue.signalLoop?.fadeOut ?? 1.0 }, this.clock + hold, token);
    this.ensureTick();
  }

  private gateVoices(): GateVoice[] {
    const out: GateVoice[] = [];
    for (const v of this.voices.values()) {
      if (v.stopping) continue;
      out.push({ vid: v.vid, cue: v.cue, channel: v.channel, started: v.srcWhen, stealable: v.role === 'oneshot' || v.role === 'spot' || v.role === 'scene-loop' });
    }
    return out;
  }

  /** 도입 별·희망 결말 새 칸: 막 시작한(또는 곧 시작할) 음악을 별이 끝난 뒤 2.0 s 페이드인으로 미룬다. */
  private holdMusicFor(base: string, due: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked) return;
    const len = this.loader.entry(base)?.duration ?? 3.5;
    const at = ctx.currentTime + Math.max(0, due - this.clock) + len;
    this.musicHoldUntil = Math.max(this.musicHoldUntil, at);
    const mv = this.music.voice;
    if (mv && !mv.stopping && mv.srcWhen > ctx.currentTime - MUSIC_YOUNG && this.music.id) {
      const id = this.music.id;
      this.stopVoice(mv, 0.1);
      this.music.voice = null;
      const fadeIn = CUES[id]?.music?.fadeIn ?? 1.0;
      this.startMusic(id, fadeIn, 0);
    }
  }

  // ───────────────────────── 산발음

  private scheduleSpots(bedId: string | null): void {
    this.pending.dropWhere((p) => p.value.kind === 'spot');
    if (!bedId || this.hidden) return;
    const spots = CUES[bedId]?.bed?.spots;
    if (!spots) return;
    const now = this.syncClock();
    for (const s of spots) {
      this.pending.add({ kind: 'spot', id: s.id, bed: bedId, min: s.min, max: s.max }, now + s.min + this.random() * (s.max - s.min), null);
    }
    this.ensureTick();
  }

  private fireSpot(item: Extract<PendingItem, { kind: 'spot' }>, due: number): void {
    if (this.bed.id !== item.bed) return;
    // 다음 산발음
    this.pending.add(item, due + item.min + this.random() * (item.max - item.min), null);
    if (!this.canPlay('amb') || this.bed.voices.length === 0) return;
    const ref = parseSignalId(item.id);
    const buf = this.loader.buffer(ref.base);
    if (!buf) {
      if (this.ctx && this.loader.entry(ref.base)) void this.loader.load(this.ctx, ref.base, false);
      return;
    }
    // 팬 ±0.6, 음량 −4~0 dB(4절 환경)
    this.play(ref, item.id, { pan: this.random() * 2 - 1, gainDb: -4 * this.random() }, buf, due, null, 'spot');
  }

  // ───────────────────────── 장면 조합 적용

  private queueReconcile(): void {
    if (this.reconcileQueued || this.disposed) return;
    this.reconcileQueued = true;
    queueMicrotask(() => this.reconcile());
  }

  private reconcile(): void {
    this.reconcileQueued = false;
    if (this.disposed) return;
    const plan = resolveMix(this.mix);
    this.plan = plan;
    const tr = this.transition;
    this.transition = {};
    // 음악 자막(고비)은 소리 상태와 무관하게 바뀌는 순간 낸다.
    if (plan.music !== this.captionedMusic) {
      this.captionedMusic = plan.music;
      const cap = plan.music ? CUES[plan.music]?.captions?.['*'] : undefined;
      if (cap) this.emitCaption(cap);
    }
    if (this.ctx && this.unlocked) {
      this.applyBed(plan.bed, tr);
      this.applyLayers(plan.layers, tr);
      this.applyMusic(plan.music, tr);
    }
    this.updateDucks();
    if (this.ctx && this.unlocked) this.refreshGroups();
  }

  private applyBed(id: string | null, tr: Transition): void {
    const st = this.bed;
    const fadeOut = tr.ambOut ?? tr.weakAmb ?? 1.0;
    const fadeIn = tr.ambIn ?? tr.weakAmb ?? 1.0;
    const delay = tr.ambDelay ?? 0;
    const ctx = this.ctx as AudioContext;
    if (id === st.id) {
      if (id && !st.voices.length && !st.finished && !st.waiting) {
        // 늦게 준비된 바탕: 예정 시각 전이면 그대로, 지났으면 1.0 s 페이드인(6절 7)
        const wait = st.startAt - ctx.currentTime;
        if (wait > 0) this.startBed(id, st.fadeIn, wait);
        else this.startBed(id, LATE_LOOP_FADE, 0);
      }
      return;
    }
    for (const v of st.voices) this.stopVoice(v, fadeOut);
    this.bed = { id, voices: [], finished: false, waiting: false, startAt: ctx.currentTime + delay, fadeIn };
    // 우박 진입 바탕이 깔리면 먹먹함 뒤 바탕을 미리 디코딩해 둔다.
    if (id === 'amb.hail') void this.loader.load(ctx, MUFFLE.after, false);
    if (!id) {
      this.scheduleSpots(null);
      return;
    }
    const fading = [...this.voices.values()].filter((v) => v.role === 'bed' && v.slot === id && v.stopping && v.src && !v.frozen);
    if (fading.length && delay === 0) this.bed.voices = fading.map((v) => this.continueVoice(v, fadeIn));
    else this.startBed(id, fadeIn, delay);
    this.scheduleSpots(id);
  }

  private startBed(id: string, fadeIn: number, delay: number): void {
    const voices = this.startLoopVoices(id, 'bed', 'amb', 0, fadeIn, delay, () => {
      if (this.bed.id === id) this.bed.waiting = false;
    });
    if (voices === null) {
      this.bed.waiting = true;
      return;
    }
    this.bed.voices = voices;
  }

  private applyLayers(layers: readonly PlanLayer[], tr: Transition): void {
    const want = new Map(layers.map((l) => [l.id, l]));
    const fadeOut = tr.ambOut ?? tr.weakAmb ?? 1.0;
    for (const [id, ls] of [...this.layers]) {
      if (want.has(id)) continue;
      const f = id === 'amb.frogs' && tr.frogsFade !== undefined ? tr.frogsFade : fadeOut;
      for (const v of ls.voices) this.stopVoice(v, f);
      this.layers.delete(id);
    }
    for (const l of layers) {
      const ls = this.layers.get(l.id);
      const fadeIn = l.id === 'amb.frogs' && tr.frogsFade !== undefined ? tr.frogsFade : (tr.ambIn ?? tr.weakAmb ?? 1.0);
      if (!ls) {
        const entry = { voices: [] as Voice[], gainDb: l.gainDb, waiting: false };
        this.layers.set(l.id, entry);
        const voices = this.startLoopVoices(l.id, 'layer', 'amb', l.gainDb, fadeIn, 0, () => {
          entry.waiting = false;
        });
        if (voices === null) entry.waiting = true;
        else entry.voices = voices;
      } else if (Math.abs(ls.gainDb - l.gainDb) > 1e-6) {
        const ctx = this.ctx as AudioContext;
        const scale = dbToGain(l.gainDb - ls.gainDb);
        for (const v of ls.voices) {
          v.level *= scale;
          if (!v.frozen) this.rampParam(v.gain.gain, v.level, Math.max(0.05, fadeIn), ctx.currentTime);
        }
        ls.gainDb = l.gainDb;
      } else if (!ls.voices.length && !ls.waiting) {
        const voices = this.startLoopVoices(l.id, 'layer', 'amb', l.gainDb, LATE_LOOP_FADE, 0, () => {
          ls.waiting = false;
        });
        if (voices === null) ls.waiting = true;
        else ls.voices = voices;
      }
    }
  }

  /**
   * 바탕·층 목소리를 만든다. 이중 위상이면 같은 버퍼를 반 주기 어긋나게 둘(팬 ±0.7, 각 −3 dB).
   * 버퍼가 아직 없으면 불러오기를 시작하고 null(준비되면 다시 맞춘다).
   */
  private startLoopVoices(id: string, role: 'bed' | 'layer', channel: Channel, gainDb: number, fadeIn: number, delay: number, onReady: () => void): Voice[] | null {
    const ctx = this.ctx as AudioContext;
    const buf = this.loader.buffer(id);
    const entry = this.loader.entry(id);
    if (!entry) {
      this.warnMissing(id);
      return [];
    }
    if (!buf) {
      if (this.loader.isFailed(id)) return [];
      void this.loader.load(ctx, id, true).then((b) => {
        onReady();
        if (b && !this.disposed) this.queueReconcile();
      });
      return null;
    }
    const cue = CUES[id];
    const when = ctx.currentTime + delay;
    const base = {
      id,
      cue: id,
      channel,
      role,
      token: null,
      buffer: buf,
      rate: 1,
      sweep: null,
      when,
      fadeIn,
      fadeEnd: null,
      slot: id,
    } as const;
    if (!entry.loop) {
      return [this.createVoice({ ...base, loop: null, offset: Math.max(0, this.calib), duration: null, level: dbToGain(gainDb), pan: null })];
    }
    const dual = cue?.bed?.dual === true && entry.channels === 1;
    if (!dual) {
      return [this.createVoice({ ...base, loop: entry.loop, offset: entry.loop.start, duration: null, level: dbToGain(gainDb), pan: null })];
    }
    const half = (entry.loop.end - entry.loop.start) / 2;
    const level = dbToGain(gainDb + DUAL_GAIN_DB);
    return [
      this.createVoice({ ...base, loop: entry.loop, offset: entry.loop.start, duration: null, level, pan: -DUAL_PAN }),
      this.createVoice({ ...base, loop: entry.loop, offset: entry.loop.start + half, duration: null, level, pan: DUAL_PAN }),
    ];
  }

  private applyMusic(id: string | null, tr: Transition): void {
    const st = this.music;
    if (id === st.id) {
      if (id && !st.voice && !st.finished && !st.waiting) this.startMusic(id, LATE_LOOP_FADE, 0);
      return;
    }
    const prev = st.voice;
    const prevAudible = prev !== null && !prev.stopping && !prev.frozen;
    const t = musicTransition(id, prevAudible, tr.musFade ?? null, tr.baseFade ?? 1.0);
    if (prev) this.stopVoice(prev, t.fadeOut);
    this.music = { id, voice: null, finished: false, waiting: false };
    if (!id) return;
    const fading = [...this.voices.values()].find((v) => v.role === 'music' && v.cue === id && v.stopping && v.src && !v.frozen);
    if (fading && fading.loop && t.startDelay === 0) this.music.voice = this.continueVoice(fading, t.fadeIn);
    else this.startMusic(id, t.fadeIn, t.startDelay);
  }

  private startMusic(id: string, fadeIn: number, delay: number): void {
    const ctx = this.ctx as AudioContext;
    const buf = this.loader.buffer(id);
    const entry = this.loader.entry(id);
    if (!entry) {
      this.warnMissing(id);
      return;
    }
    if (!buf) {
      if (this.loader.isFailed(id)) return;
      this.music.waiting = true;
      void this.loader.load(ctx, id, true).then((b) => {
        if (this.music.id === id) this.music.waiting = false;
        if (b && !this.disposed) this.queueReconcile();
      });
      return;
    }
    const when = Math.max(ctx.currentTime + delay, this.musicHoldUntil);
    this.music.voice = this.createVoice({
      id,
      cue: id,
      channel: 'music',
      role: 'music',
      token: null,
      buffer: buf,
      loop: entry.loop,
      offset: entry.loop ? entry.loop.start : Math.max(0, this.calib),
      duration: null,
      rate: 1,
      level: dbToGain(CUES[id]?.gainDb ?? 0),
      pan: null,
      sweep: null,
      when,
      fadeIn,
      fadeEnd: null,
      slot: id,
    });
  }

  private updateDucks(): void {
    const sources: DuckSource[] = [...this.plan.ducks, ...this.signalDucks.values()];
    for (const bus of ['music', 'amb'] as const) {
      const move = duckStep(this.duckLevel[bus], sources, bus);
      this.duckLevel[bus] = { db: move.db, release: move.release };
      if (!move.changed) continue;
      const node = this.buses?.[bus].duck;
      if (node && this.ctx) this.rampParam(node.gain, dbToGain(move.db), Math.max(0.01, move.time), this.ctx.currentTime);
    }
  }

  // ───────────────────────── 우박 뒤 먹먹함

  private muffle(): void {
    const ctx = this.ctx;
    if (ctx && this.muffleGain && this.muffleFilter) {
      const t = ctx.currentTime;
      const g = this.muffleGain.gain;
      const cur = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(cur, t);
      g.linearRampToValueAtTime(dbToGain(MUFFLE.holdDb), t + MUFFLE.cut);
      g.setValueAtTime(dbToGain(MUFFLE.holdDb), t + MUFFLE.hold);
      g.linearRampToValueAtTime(1, t + MUFFLE.hold + 0.05);
      const f = this.muffleFilter.frequency;
      const top = Math.min(MUFFLE.toHz, ctx.sampleRate / 2 - 100);
      f.cancelScheduledValues(t);
      f.setValueAtTime(MUFFLE.fromHz, t);
      f.setValueAtTime(MUFFLE.fromHz, t + MUFFLE.hold);
      f.exponentialRampToValueAtTime(top, t + MUFFLE.hold + MUFFLE.open);
      for (const v of [...this.voices.values()]) {
        if ((MUFFLE.cutIds as readonly string[]).includes(v.cue)) this.stopVoice(v, MUFFLE.cut);
      }
    }
    this.mix = { ...this.mix, sceneAmb: MUFFLE.after };
    this.transition.ambOut = MUFFLE.cut;
    this.transition.ambIn = MUFFLE.open;
    this.transition.ambDelay = MUFFLE.hold;
    this.queueReconcile();
  }

  private resetMuffle(): void {
    const ctx = this.ctx;
    if (!ctx || !this.muffleGain || !this.muffleFilter) return;
    const t = ctx.currentTime;
    const top = Math.min(MUFFLE.toHz, ctx.sampleRate / 2 - 100);
    this.rampParam(this.muffleGain.gain, 1, SCENE_REVERT_FADE, t);
    const f = this.muffleFilter.frequency;
    const cur = Math.max(20, f.value);
    f.cancelScheduledValues(t);
    f.setValueAtTime(cur, t);
    f.exponentialRampToValueAtTime(top, t + SCENE_REVERT_FADE);
  }

  // ───────────────────────── 목소리

  private createVoice(s: VoiceSpec): Voice {
    const ctx = this.ctx as AudioContext;
    const buses = this.buses as Record<Channel, Bus>;
    const gain = ctx.createGain();
    this.nodes++;
    const panner = s.pan !== null || s.sweep ? ctx.createStereoPanner() : null;
    if (panner) {
      this.nodes++;
      gain.connect(panner);
      panner.connect(buses[s.channel].input);
    } else gain.connect(buses[s.channel].input);
    const v: Voice = {
      vid: this.vidSeq++,
      id: s.id,
      cue: s.cue,
      channel: s.channel,
      role: s.role,
      token: s.token,
      buffer: s.buffer,
      loop: s.loop,
      rate: s.rate,
      level: s.level,
      gain,
      panner,
      src: null,
      srcWhen: s.when,
      srcOffset: s.offset,
      srcRemaining: s.duration,
      stopping: false,
      frozen: null,
      duck: null,
      slot: s.slot,
    };
    if (panner) {
      if (s.sweep && s.sweep.length) {
        const length = (s.duration ?? Math.max(0.05, s.buffer.duration - s.offset)) / s.rate;
        panner.pan.setValueAtTime(sweepAt(s.sweep, 0), s.when);
        for (let i = 1; i < s.sweep.length; i++) panner.pan.linearRampToValueAtTime(s.sweep[i] as number, s.when + (length * i) / (s.sweep.length - 1));
      } else panner.pan.value = s.pan ?? 0;
    }
    const g = gain.gain;
    if (s.fadeIn > 0) {
      g.setValueAtTime(0, ctx.currentTime);
      g.setValueAtTime(0, s.when);
      g.linearRampToValueAtTime(s.level, s.when + s.fadeIn);
    } else g.value = s.level;
    if (s.fadeEnd && s.duration) {
      const end = s.when + s.duration / s.rate;
      g.setValueAtTime(s.level, Math.max(s.when, end - s.fadeEnd));
      g.linearRampToValueAtTime(0, end);
    }
    this.voices.set(v.vid, v);
    if (this.paused && PAUSABLE.has(s.channel)) v.frozen = { pos: s.offset, remaining: s.duration };
    else this.startSource(v, s.when, s.offset, s.duration);
    return v;
  }

  private startSource(v: Voice, when: number, offset: number, remaining: number | null): void {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    this.nodes++;
    src.buffer = v.buffer;
    if (v.loop) {
      src.loop = true;
      src.loopStart = v.loop.start;
      src.loopEnd = Math.min(v.loop.end, v.buffer.duration);
    }
    src.playbackRate.value = v.rate;
    src.connect(v.gain);
    src.onended = () => this.onSourceEnded(v, src);
    const off = clamp(offset, 0, Math.max(0, v.buffer.duration - 0.001));
    const rest = v.loop ? null : Math.max(0.001, remaining ?? v.buffer.duration - off);
    if (rest === null) src.start(when, off);
    else src.start(when, off, rest);
    v.src = src;
    v.srcWhen = when;
    v.srcOffset = off;
    v.srcRemaining = rest;
  }

  /** 버퍼 위치(s)와 남은 내용 */
  private positionOf(v: Voice, t: number): { pos: number; remaining: number | null; done: boolean } {
    const played = Math.max(0, (t - v.srcWhen) * v.rate);
    if (v.loop) {
      const len = v.loop.end - v.loop.start;
      let pos = v.srcOffset + played;
      if (pos >= v.loop.end && len > 0) pos = v.loop.start + ((pos - v.loop.start) % len);
      return { pos, remaining: null, done: false };
    }
    const remaining = (v.srcRemaining ?? v.buffer.duration - v.srcOffset) - played;
    return { pos: v.srcOffset + played, remaining, done: remaining <= 0.01 };
  }

  private onSourceEnded(v: Voice, src: AudioBufferSourceNode): void {
    try {
      src.disconnect();
    } catch {
      /* 이미 끊김 */
    }
    this.nodes--;
    if (v.src !== src) return;
    v.src = null;
    if (v.frozen) return;
    this.finishVoice(v);
  }

  private finishVoice(v: Voice): void {
    if (!this.voices.has(v.vid)) return;
    this.voices.delete(v.vid);
    for (const n of [v.gain, v.panner]) {
      if (!n) continue;
      try {
        n.disconnect();
      } catch {
        /* 이미 끊김 */
      }
      this.nodes--;
    }
    if (this.signalDucks.delete(v.vid)) this.updateDucks();
    if (this.music.voice === v) {
      this.music.voice = null;
      if (!v.stopping) this.music.finished = true;
    }
    if (this.bed.voices.includes(v)) {
      this.bed.voices = this.bed.voices.filter((x) => x !== v);
      if (!v.stopping && !this.bed.voices.length) this.bed.finished = true;
    }
    for (const ls of this.layers.values()) if (ls.voices.includes(v)) ls.voices = ls.voices.filter((x) => x !== v);
  }

  /** fade 동안 줄이고 멈춘다. 멈춘(얼린) 목소리는 바로 정리한다. */
  private stopVoice(v: Voice, fade: number): void {
    if (!this.voices.has(v.vid)) return;
    if (v.frozen || !v.src || !this.ctx) {
      v.stopping = true;
      this.killVoice(v);
      return;
    }
    if (v.stopping) return;
    v.stopping = true;
    if (this.signalDucks.delete(v.vid)) this.updateDucks();
    const t = this.ctx.currentTime;
    this.rampParam(v.gain.gain, 0, Math.max(0.005, fade), t);
    try {
      v.src.stop(t + Math.max(0.005, fade) + 0.01);
    } catch {
      this.killVoice(v);
    }
  }

  private killVoice(v: Voice): void {
    const src = v.src;
    v.src = null;
    v.frozen = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* 시작 전이거나 이미 멈춤 */
      }
      try {
        src.disconnect();
      } catch {
        /* 이미 끊김 */
      }
      this.nodes--;
    }
    this.finishVoice(v);
  }

  /** 줄어드는 반복음을 같은 위치에서 다시 키운다(교차하는 동안 둘의 합이 이어진다). */
  private continueVoice(old: Voice, fadeIn: number): Voice {
    const ctx = this.ctx as AudioContext;
    const p = this.positionOf(old, ctx.currentTime);
    return this.createVoice({
      id: old.id,
      cue: old.cue,
      channel: old.channel,
      role: old.role,
      token: old.token,
      buffer: old.buffer,
      loop: old.loop,
      offset: p.pos,
      duration: p.remaining,
      rate: old.rate,
      level: old.level,
      pan: old.panner ? old.panner.pan.value : null,
      sweep: null,
      when: ctx.currentTime,
      fadeIn: Math.max(0.05, fadeIn),
      fadeEnd: null,
      slot: old.slot,
    });
  }

  /** 메뉴: 위치를 기억하고 소스를 멈춘다. */
  private freeze(v: Voice, at: number): void {
    if (!v.src || v.frozen) return;
    if (v.stopping) {
      this.killVoice(v);
      return;
    }
    const p = this.positionOf(v, at);
    if (p.done) {
      this.killVoice(v);
      return;
    }
    const src = v.src;
    v.src = null;
    v.frozen = { pos: p.pos, remaining: p.remaining };
    try {
      src.stop(at);
    } catch {
      /* 무시 */
    }
    const g = v.gain.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(v.level, at);
  }

  /** 메뉴를 닫으면 같은 위치에서 다시 낸다(채널 문이 0.2 s에 열린다). */
  private thaw(v: Voice, t: number): void {
    const f = v.frozen;
    if (!f) return;
    v.frozen = null;
    const g = v.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(v.level, t);
    this.startSource(v, t, f.pos, f.remaining);
  }

  private rampParam(param: AudioParam, value: number, time: number, t: number): void {
    const cur = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(cur, t);
    param.linearRampToValueAtTime(value, t + Math.max(0.005, time));
  }

  // ───────────────────────── 불러오기 묶음(6절 8)

  private setHintFromScene(id: string): void {
    const cue = CUES[id];
    if (!cue || cue.shared) return;
    const g = groupIndex(cue.group);
    if (g !== this.hint) {
      this.hint = g;
      this.refreshGroups();
    }
  }

  private raiseHint(id: string): void {
    const cue = CUES[id];
    if (!cue || cue.shared) return;
    const g = groupIndex(cue.group);
    if (g > this.hint) {
      this.hint = g;
      this.refreshGroups();
    }
  }

  /** 첫 선택(미리보기·확정) 뒤부터 다음 묶음과 나머지를 미리 받는다. 그 전에는 지금 묶음만 받는다(1번 입력 가능까지 ≤ 1.2 MB). */
  private allowPrefetch(): void {
    if (this.prefetchAllowed) return;
    this.prefetchAllowed = true;
    this.refreshGroups();
  }

  private scheduleTitlePrefetch(): void {
    if (this.titleTimer !== null || this.unlocked || this.disposed) return;
    this.titleTimer = setTimeout(() => {
      this.titleTimer = null;
      if (this.disposed || this.unlocked) return;
      const go = (): void => {
        if (this.disposed) return;
        for (const id of groupIds(new Set<LoadGroup>(['G0']))) void this.loader.fetchBytes(id, false);
      };
      const w = globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(go, { timeout: 2000 });
      else go();
    }, TITLE_IDLE_MS);
  }

  private refreshGroups(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || this.disposed) return;
    const g0 = GROUP_ORDER[this.hint] ?? 'G0';
    const groups = this.prefetchAllowed ? groupsToKeep(this.hint) : new Set<LoadGroup>([g0]);
    for (const id of groupIds(groups)) void this.loader.fetchBytes(id, false);
    for (const id of eagerDecodeIds(groups)) if (!this.loader.isFailed(id)) void this.loader.load(ctx, id, false);
    // 떠난 장면의 PCM은 공용 묶음을 빼고 놓는다.
    const keep = keepDecodedIds(this.hint);
    const inUse = new Set<string>();
    for (const v of this.voices.values()) inUse.add(v.cue);
    for (const id of [this.plan.bed, this.plan.music, ...this.plan.layers.map((l) => l.id)]) if (id) inUse.add(id);
    for (const id of this.loader.decodedIds()) if (!keep.has(id) && !inUse.has(id)) this.loader.release(id);
    if (this.loader.pcmBytes() > PCM_SOFT_LIMIT) {
      for (const id of this.loader.decodedByAge()) {
        if (inUse.has(id)) continue;
        this.loader.release(id);
        if (this.loader.pcmBytes() <= PCM_SOFT_LIMIT) break;
      }
    }
    if (this.prefetchAllowed && !this.trickleStarted) {
      this.trickleStarted = true;
      // 나머지 묶음의 압축 바이트를 차례로 받아 둔다(결말 음악 넷 포함, 디코딩은 정해진 것만).
      for (const g of GROUP_ORDER) for (const id of groupIds(new Set<LoadGroup>([g]))) void this.loader.fetchBytes(id, false);
    }
  }

  // ───────────────────────── 도우미

  private validScene(id: string | null, kind: 'amb' | 'music'): string | null | undefined {
    if (id === null || id === NONE_ID) return id;
    const cue = CUES[id];
    const ok = kind === 'music' ? cue?.channel === 'music' : cue !== undefined && (cue.channel === 'amb' || cue.kind === 'loop');
    if (!ok) {
      this.warnOnce(`scene-${kind}:${id}`, `[LifeRoad17] 장면 ${kind === 'music' ? '음악' : '환경음'}으로 쓸 수 없는 신호라 무시합니다: ${id}`);
      return undefined;
    }
    return id;
  }

  private emitCaption(key: CaptionKey): void {
    this.stats.captions = (this.stats.captions ?? 0) + 1;
    for (const l of [...this.captionListeners]) {
      try {
        l(key);
      } catch (error) {
        this.warnOnce('caption-listener', '[LifeRoad17] 자막 구독자 오류', error);
      }
    }
  }

  /** 목록에 없는 신호: 목록이 아예 비었으면(제작 전) 경고 한 번으로 갈음한다. */
  private warnMissing(id: string): void {
    if (this.loader.empty) this.warnOnce('manifest-empty', '[LifeRoad17] 소리 목록이 비어 있어 무음으로 진행합니다');
    else this.warnOnce(`missing:${id}`, `[LifeRoad17] 소리 목록에 없는 신호라 무음으로 둡니다: ${id}`);
  }

  private warnOnce(key: string, message: string, detail?: unknown): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    const log = this.deps.log ?? console;
    if (detail !== undefined) log.warn(message, detail);
    else log.warn(message);
  }
}
