// 앱 상태 기계(AppController). 의도 큐 → 규칙(src/game) → 저장(src/save) → 보기(GameView) → 무대·소리·놀이 호출을 소유한다.
// DOM·Three.js를 직접 다루지 않는다. 무대·소리·놀이·저장소는 주입받아 node 단위 시험에서 가짜로 바꾼다.
// 단계와 전이표는 docs/web/02-architecture.md의 '앱 단계와 전이'·'입력 잠금'·'저장'을 따른다.
import { getEvent, getStory } from '../data/index.ts';
import type { ChoiceIndex, StoryData } from '../data/types.ts';
import { buildRunView, type ChoiceCardView, type RunView } from '../game/view.ts';
import { confirmChoice, newRun } from '../game/rules.ts';
import { randomSeed } from '../game/rng.ts';
import { deriveTraces } from '../game/traces.ts';
import { resolveRest, resolveWork, setMinigamesEnabled, type MinigameResult } from '../game/windows.ts';
import type { ConfirmOutcome, EndingResult, RunState } from '../game/types.ts';
import { EMPTY_RECORDS, applyEnding, type Records } from '../save/records.ts';
import { DEFAULT_SETTINGS, updateSettings, type Settings } from '../save/settings.ts';
import type { SaveStore, WriteResult } from '../save/store.ts';
import type {
  AmbienceId,
  AppController,
  AppPhase,
  AudioCue,
  AudioDirector,
  EndingRecordView,
  GameView,
  Intent,
  MinigameFactory,
  MinigameSession,
  Overlay,
  OverlayKind,
  ResumeOffer,
  SaveNotice,
  StageDirector,
  StageEventView,
  SystemEvent,
} from './contracts.ts';

// ───────── 주입 의존성

/** matchMedia 결과에서 쓰는 부분만 */
export interface MediaQueryLike {
  readonly matches: boolean;
  addEventListener?(type: 'change', listener: (event: { readonly matches: boolean }) => void): void;
  removeEventListener?(type: 'change', listener: (event: { readonly matches: boolean }) => void): void;
}

/** 새 판 시작 옵션. 시드·돌발 배정·확률 판정값을 고정한다(개발 빌드 시험 손잡이와 URL ?seed=&events=). */
export interface StartRunOptions {
  readonly seed?: number;
  /** 돌발 묶음마다 고정할 사건 ID(칸 순서. 02는 4번 frost|drought, 6번 hail|blight) */
  readonly events?: readonly string[];
  /** 확률 선택에서 차례로 쓸 판정값(0 이상 1 미만). 다 쓰면 시드의 난수로 돌아간다. 저장하지 않는다. */
  readonly draws?: readonly number[];
}

export interface AppDeps {
  readonly saveStore: SaveStore;
  /** WebGL을 쓸 수 없으면 null. 글과 단추만으로 같은 판을 진행한다(K10). */
  readonly stage: StageDirector | null;
  readonly audio: AudioDirector;
  readonly minigames: MinigameFactory;
  /** 놀이를 넣을 빈 요소. UI가 work·rest 단계에서 보상 확인 전에만 돌려준다. */
  readonly getMinigameHost: () => HTMLElement | null;
  /** 기본 02 */
  readonly storyId?: number;
  /** 운영체제 움직임 줄이기 질의. 없으면 꺼짐으로 본다. */
  readonly matchMedia?: ((query: string) => MediaQueryLike | null) | null;
  /** 밀리초 시계(기본 performance.now 또는 Date.now) */
  readonly now?: () => number;
  /** 새 판 시드 공급(기본 randomSeed) */
  readonly randomSeed?: () => number;
  /** 창을 열 때 초점을 돌려줄 요소 ID(기본 null) */
  readonly activeElementId?: () => string | null;
  /** 일반 새 판(title/new·run/restart)에 덧씌울 옵션. 개발 빌드의 URL 매개변수만 쓴다. */
  readonly newRunOptions?: () => StartRunOptions | null;
  readonly log?: Pick<Console, 'warn' | 'error'>;
}

/** 앱 진입점(src/app/start.ts)과 시험이 쓰는 손잡이. UI에는 AppController 부분만 넘긴다. */
export interface AppRuntime extends AppController {
  /** 프레임 시작에서 한 번 호출. 큐의 의도를 처리하고(입력 → 규칙 → 저장) 바뀐 보기를 알린다. dt는 제한된 초 */
  frame(dt: number): void;
  /** 환경 변화. 탭 숨김과 첫 사용자 입력은 브라우저 처리기 안에서 바로 반영해야 하므로 큐를 거치지 않는다. */
  system(event: SystemEvent): void;
  /** 메뉴·지난 이야기가 열려 무대 시간을 멈출지(앱 루프가 stage.update(0)을 부른다) */
  readonly stagePaused: boolean;
  /** 무대를 그릴 필요가 없는 단계(현실 속 이야기)인지 */
  readonly stageIdle: boolean;
  /** 새 판을 시작하고 일반 새 판과 같은 저장·화면 흐름(intro)으로 간다. 진행 중인 판은 확인 없이 덮어쓴다. */
  startRun(opts?: StartRunOptions): void;
  /** 진단용 읽기 전용 상태. 상태를 바꾸지 않는다. */
  inspect(): AppInspection;
}

export interface AppInspection {
  readonly run: RunState | null;
  readonly phase: AppPhase;
  readonly overlays: readonly Overlay[];
  readonly queued: number;
  readonly entering: boolean;
  readonly stageBusy: string | null;
  readonly stageClock: number;
  readonly forcedDraws: readonly number[];
  readonly audio: {
    readonly unlocked: boolean;
    readonly paused: boolean;
    readonly hidden: boolean;
    readonly ambience: AmbienceId | null;
    /** 최근 앱 신호(최대 40개, 오래된 것부터) */
    readonly cues: readonly AudioCue[];
  };
  readonly session: 'work' | 'rest' | null;
  readonly endingApplied: boolean;
}

// ───────── 상수

/** 무대 연출을 기다리는 최대 무대 시간(초). 넘으면 skipStaging, 그래도 안 끝나면 다음 단계로 넘긴다(K1 방지). */
const STAGE_LIMIT = { enter: 25, confirm: 10, ending: 40 } as const;
const STAGE_FORCE_AFTER = 1.5;
/** 확정 연출 시작 뒤 건너뛰기를 받기 전 시간(초). 확정 Enter의 연속 입력이 바로 건너뛰지 않게 한다. */
const CONFIRM_SKIP_DELAY = 0.3;
/** 결과·보상 확인 단계가 열린 직후 '다음'을 받기 전 시간(ms). 확정 단추 연타가 결과를 건너뛰지 않게 한다. */
const CONTINUE_GUARD_MS = 250;
const CUE_LOG = 40;
const MENU_OVERLAYS: ReadonlySet<OverlayKind> = new Set(['menu', 'log']);
const DIALOGS: ReadonlySet<OverlayKind> = new Set(['confirm-new-run', 'confirm-reset-records', 'save-warning']);
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type StageWait = { readonly kind: keyof typeof STAGE_LIMIT; readonly token: number; readonly since: number; skipped: boolean };

const endingAmbience = (e: EndingResult): AmbienceId =>
  e.base === 'hope' ? 'ending-hope' : e.base === 'survive' ? 'ending-survive' : 'ending-broken';

/**
 * 앱 상태 기계를 만든다. 만들 때 설정·기록·판을 읽고 바로 title 단계가 된다(boot는 동기 처리).
 * 의도는 dispatch로 큐에 넣고 frame()에서 처리한다. 같은 프레임의 두 번째 확정은 단계가 이미 resolving이라 버려진다.
 */
export function createApp(deps: AppDeps): AppRuntime {
  const store = deps.saveStore;
  const stage = deps.stage;
  const audio = deps.audio;
  const story: StoryData = getStory(deps.storyId ?? 2);
  const now = deps.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const seedSource = deps.randomSeed ?? (() => randomSeed());
  const activeElementId = deps.activeElementId ?? (() => null);
  const log = deps.log ?? console;

  // ───── 상태
  let disposed = false;
  let phase: AppPhase = { kind: 'boot' };
  let overlays: Overlay[] = [];
  /** 진행 중이거나 막 끝난 판. 제목 화면에서는 null */
  let run: RunState | null = null;
  /** 제목 화면의 이어 하기 대상 */
  let savedRun: RunState | null = null;
  let resumeOffer: ResumeOffer | null = null;
  let notices: readonly SaveNotice[] = [];
  let settings: Settings = DEFAULT_SETTINGS;
  let records: Records = EMPTY_RECORDS;
  let osReduce = false;
  let reducedMotion = false;
  let lastOutcome: ConfirmOutcome | null = null;
  let previewCard: ChoiceCardView | null = null;
  /** setEvent 완료 전(사건 진입 연출) */
  let entering = false;
  let endingBusy = false;
  let endingRecord: EndingRecordView | null = null;
  /** 무대 연출 Promise를 무효로 만드는 세대 값. 큰 전이마다 올린다. */
  let token = 0;
  let wait: StageWait | null = null;
  let stageClock = 0;
  let phaseSince = 0;
  let resolvingSince = 0;
  let resumePending = false;
  let lastEventId: string | null = null;
  let lastWindow: 'work' | 'rest' | null = null;
  let forcedDraws: number[] = [];
  let session: MinigameSession | null = null;
  let sessionKind: 'work' | 'rest' | null = null;
  let sessionUnsub: (() => void) | null = null;
  let saveWarned = false;
  let unlocked = false;
  let unlocking = false;
  let hidden = false;
  let audioPaused = false;
  let ambience: AmbienceId | null = null;
  const cueLog: AudioCue[] = [];
  let stageInteractive: boolean | null = null;
  let stageReduced: boolean | null = null;
  const queue: Intent[] = [];
  const listeners = new Set<(view: GameView) => void>();
  let view: GameView | null = null;
  let dirty = true;

  // ───── 안전한 외부 호출. 무대·소리·놀이의 예외가 판 진행을 막지 않게 한다(K1·K14).
  const warned = new Set<string>();
  const safe = (label: string, fn: () => void): void => {
    try {
      fn();
    } catch (error) {
      if (!warned.has(label)) {
        warned.add(label);
        log.error(`[LifeRoad17] ${label} 실패`, error);
      }
    }
  };
  const settle = (label: string, start: () => Promise<unknown> | undefined): Promise<void> => {
    try {
      const p = start();
      return Promise.resolve(p).then(
        () => undefined,
        (error: unknown) => {
          log.error(`[LifeRoad17] ${label} 거절`, error);
        },
      );
    } catch (error) {
      log.error(`[LifeRoad17] ${label} 실패`, error);
      return Promise.resolve();
    }
  };

  const cue = (id: AudioCue): void => {
    cueLog.push(id);
    if (cueLog.length > CUE_LOG) cueLog.shift();
    safe('audio.cue', () => audio.cue(id));
  };
  const setAmbience = (id: AmbienceId): void => {
    if (ambience === id) return;
    ambience = id;
    safe('audio.setAmbience', () => audio.setAmbience(id));
  };

  const markDirty = (): void => {
    dirty = true;
    view = null;
  };

  // ───── 저장
  const write = (result: WriteResult): void => {
    if (result.ok) return;
    markDirty();
    if (saveWarned) return;
    saveWarned = true;
    if (!overlays.some((o) => o.kind === 'save-warning')) overlays = [...overlays, { kind: 'save-warning', returnFocus: activeElementId() }];
  };

  // ───── 설정
  const computeReduced = (): boolean => settings.motion === 'reduce' || (settings.motion === 'system' && osReduce);
  const syncReduced = (): void => {
    reducedMotion = computeReduced();
    if (stage && stageReduced !== reducedMotion) {
      stageReduced = reducedMotion;
      safe('stage.setReducedMotion', () => stage.setReducedMotion(reducedMotion));
    }
  };
  const minigamesOn = (): boolean => settings.minigames !== 'off';

  // ───── 보기
  const inputLocked = (): boolean => {
    switch (phase.kind) {
      case 'boot':
      case 'resolving':
        return true;
      case 'event-read':
      case 'preview':
        return entering;
      case 'work':
      case 'rest':
        return phase.result === null;
      case 'ending':
        return endingBusy;
      default:
        return false;
    }
  };

  const runView = (state: RunState): RunView => buildRunView(state, { hints: settings.hints });

  const buildView = (): GameView => {
    const locked = inputLocked();
    const showRun = run !== null && phase.kind !== 'title' && phase.kind !== 'intro' && phase.kind !== 'boot';
    return {
      phase,
      overlay: overlays[overlays.length - 1] ?? null,
      inputLocked: locked,
      story,
      run: showRun && run ? runView(run) : null,
      preview: phase.kind === 'preview' && previewCard ? { card: previewCard, canConfirm: !locked && overlays.length === 0 } : null,
      lastOutcome,
      settings,
      reducedMotion,
      hintMode: settings.hints,
      save: store.status(),
      records,
    };
  };

  const getView = (): GameView => {
    view ??= buildView();
    return view;
  };

  const syncStage = (): void => {
    const audioShouldPause = overlays.some((o) => MENU_OVERLAYS.has(o.kind));
    if (audioShouldPause !== audioPaused) {
      audioPaused = audioShouldPause;
      safe('audio.setPaused', () => audio.setPaused(audioShouldPause));
    }
    if (!stage) return;
    const interactive = (phase.kind === 'event-read' || phase.kind === 'preview') && !entering && overlays.length === 0;
    if (interactive !== stageInteractive) {
      stageInteractive = interactive;
      safe('stage.setInteractive', () => stage.setInteractive(interactive));
    }
  };

  const commit = (): void => {
    if (disposed) return;
    syncStage();
    if (!dirty) return;
    dirty = false;
    const v = getView();
    for (const l of [...listeners]) {
      try {
        l(v);
      } catch (error) {
        log.error('[LifeRoad17] 보기 구독자 실패', error);
      }
    }
    tryStartSession();
  };

  const setPhase = (next: AppPhase): void => {
    phase = next;
    phaseSince = now();
    markDirty();
  };

  // ───── 놀이 창
  const disposeSession = (): void => {
    sessionUnsub?.();
    sessionUnsub = null;
    if (session) {
      const s = session;
      session = null;
      safe('minigame.dispose', () => s.dispose());
    }
    sessionKind = null;
  };

  /** 놀이 DOM 자리가 준비되면 시작한다. UI가 늦게 그리면 다음 프레임에 다시 시도한다. */
  function tryStartSession(): void {
    if (disposed || session) return;
    if ((phase.kind !== 'work' && phase.kind !== 'rest') || phase.result !== null) return;
    const kind = phase.kind;
    let host: HTMLElement | null;
    try {
      host = deps.getMinigameHost();
    } catch (error) {
      log.error('[LifeRoad17] 놀이 자리 조회 실패', error);
      return;
    }
    if (!host) return;
    const opts = { easy: settings.minigames === 'easy', reducedMotion };
    let started: MinigameSession;
    try {
      started = kind === 'work' ? deps.minigames.startWork(host, story, opts) : deps.minigames.startRest(host, story, opts);
    } catch (error) {
      // 놀이를 열지 못하면 건너뛰기로 처리해 판을 잇는다(K1·K12). 건너뛰기 보상은 규칙 모듈 값이다.
      log.error(`[LifeRoad17] 놀이(${kind})를 열지 못해 건너뜁니다`, error);
      queue.push(kind === 'work' ? { type: 'work/finish', result: { skipped: true } } : { type: 'rest/finish', result: { skipped: true } });
      return;
    }
    session = started;
    sessionKind = kind;
    try {
      sessionUnsub = started.onFinish((result: MinigameResult) => {
        if (session !== started) return;
        queue.push(kind === 'work' ? { type: 'work/finish', result } : { type: 'rest/finish', result });
      });
    } catch (error) {
      log.error('[LifeRoad17] 놀이 끝 구독 실패', error);
    }
  }

  const openWindow = (): void => {
    if (!run) return;
    const w = run.pending[0];
    if (!w) return;
    disposeSession();
    token++;
    wait = null;
    entering = false;
    previewCard = null;
    overlays = overlays.filter((o) => DIALOGS.has(o.kind));
    setPhase(w.kind === 'work' ? { kind: 'work', eventId: w.eventId, result: null } : { kind: 'rest', result: null });
    if (stage) {
      safe('stage.previewChoice', () => stage.previewChoice(null));
      safe('stage.showWindow', () => stage.showWindow(w));
    }
    if (w.kind === 'rest') setAmbience('night');
  };

  const finishWindow = (kind: 'work' | 'rest', result: MinigameResult): void => {
    if (!run || phase.kind !== kind || phase.result !== null) return;
    disposeSession();
    if (phase.kind === 'work') {
      const r = resolveWork(run, result);
      if (!r.ok) {
        // 창과 판이 어긋났다(설정 변경 등). 보상 없이 닫고 같은 사건으로 돌아간다.
        closeWindowToEvent();
        return;
      }
      run = r.state;
      write(store.saveRun(run));
      setPhase({ kind: 'work', eventId: phase.eventId, result: r.outcome });
    } else {
      const r = resolveRest(run, result);
      if (!r.ok) {
        closeWindowToEvent();
        return;
      }
      run = r.state;
      write(store.saveRun(run));
      setPhase({ kind: 'rest', result: r.outcome });
    }
    lastWindow = kind;
    cue('reward');
  };

  const closeWindowToEvent = (): void => {
    disposeSession();
    if (stage) safe('stage.showWindow', () => stage.showWindow(null));
    enterEvent();
  };

  // ───── 사건
  const stageEventView = (rv: RunView, resumed: boolean): StageEventView | null => {
    const ev = rv.event;
    if (!ev) return null;
    return {
      run: rv,
      previous: { eventId: resumed ? null : lastEventId, window: lastWindow },
      resumed,
      eventId: ev.id,
      slot: ev.slot,
      scene: ev.scene,
      fx: ev.fx,
      mood: ev.mood,
      crisis: ev.crisis,
      random: ev.random,
      targets: ev.choices.map((c) => ({ targetId: c.targetId, index: c.index, label: c.label, changed: c.changed })),
      traces: rv.traces,
    };
  };

  const beginWait = (kind: StageWait['kind'], t: number): void => {
    wait = { kind, token: t, since: stageClock, skipped: false };
  };

  function enterEvent(): void {
    if (!run || run.ending) return;
    if (run.pending.length) {
      openWindow();
      return;
    }
    const rv = runView(run);
    const ev = rv.event;
    if (!ev) return;
    disposeSession();
    const t = ++token;
    wait = null;
    previewCard = null;
    setPhase({ kind: 'event-read', n: ev.n });
    const resumed = resumePending;
    resumePending = false;
    setAmbience(ev.fx);
    if (ev.crisis) cue('crisis');
    if (!stage && ev.postman) cue('postman');
    const sv = stageEventView(rv, resumed);
    lastWindow = null;
    if (!stage || !sv) {
      entering = false;
      return;
    }
    entering = true;
    beginWait('enter', t);
    void settle('stage.setEvent', () => stage.setEvent(sv, { instant: reducedMotion || resumed })).then(() => {
      if (t !== token || disposed) return;
      finishEnter();
    });
  }

  const finishEnter = (): void => {
    entering = false;
    wait = null;
    markDirty();
    commit();
  };

  const currentCards = (): readonly ChoiceCardView[] => (run ? (runView(run).event?.choices ?? []) : []);

  const canChoose = (): boolean =>
    (phase.kind === 'event-read' || phase.kind === 'preview') && !entering && overlays.length === 0 && run !== null && run.pending.length === 0 && !run.ending;

  const preview = (index: ChoiceIndex): void => {
    if (!canChoose()) return;
    if (phase.kind === 'preview' && phase.index === index) return;
    const card = currentCards()[index];
    if (!card) return;
    const n = (phase as { n: number }).n;
    previewCard = card;
    setPhase({ kind: 'preview', n, index, targetId: card.targetId });
    if (stage) safe('stage.previewChoice', () => stage.previewChoice(card.targetId));
    cue('preview');
  };

  const cancelPreview = (): void => {
    if (phase.kind !== 'preview' || overlays.length) return;
    previewCard = null;
    setPhase({ kind: 'event-read', n: phase.n });
    if (stage) safe('stage.previewChoice', () => stage.previewChoice(null));
    cue('cancel');
  };

  const applyEndingRecords = (ending: EndingResult): void => {
    if (endingRecord) return;
    const res = applyEnding(records, ending);
    records = res.records;
    endingRecord = { newKinds: res.newKinds, firstHope: res.firstHope, firstParcel: res.firstParcel };
    write(store.saveRecords(records));
  };

  const confirm = (): void => {
    if (phase.kind !== 'preview' || !canChoose() || !run) return;
    const { index, targetId, n } = phase;
    const before = run;
    const draw = forcedDraws.length ? () => forcedDraws.shift() as number : undefined;
    const r = confirmChoice(before, index, { minigames: minigamesOn(), draw });
    if (!r.ok) {
      if (r.reason === 'pending-window') openWindow();
      return;
    }
    run = r.state;
    lastOutcome = r.outcome;
    lastEventId = r.outcome.eventId;
    previewCard = null;
    // 결말에 닿았으면 기록을 먼저 반영하고(한 판에 한 번) saveRun이 진행 기록을 지운다. 연출 중 새로고침해도 기록은 남는다.
    if (r.outcome.ending) applyEndingRecords(r.outcome.ending);
    write(store.saveRun(run));
    const t = ++token;
    setPhase({ kind: 'resolving', n, index, targetId });
    resolvingSince = stageClock;
    cue('confirm');
    if (!stage) {
      toResult();
      return;
    }
    const outcome = r.outcome;
    const tracesAdded = deriveTraces(run).filter((tr) => tr.n === outcome.n);
    beginWait('confirm', t);
    void settle('stage.playConfirm', () => stage.playConfirm({ targetId, outcome, tracesAdded, reducedMotion })).then(() => {
      if (t !== token || disposed) return;
      toResult();
      commit();
    });
  };

  function toResult(): void {
    if (!lastOutcome) return;
    wait = null;
    const o = lastOutcome;
    setPhase({ kind: 'result', outcome: o });
    const changed = o.applied.some((v) => v !== 0) || o.enter.some((e) => e.applied.some((v) => v !== 0));
    if (o.risk) cue('risk-reveal');
    if (changed) cue('stat-change');
    if (o.enter.length) cue('enter-cost');
  }

  const continueAfterResult = (): void => {
    if (!run) return;
    if (run.ending) toEnding(false);
    else if (run.pending.length) openWindow();
    else enterEvent();
  };

  // ───── 결말
  function toEnding(again: boolean): void {
    if (!run?.ending) return;
    const ending = run.ending;
    applyEndingRecords(ending);
    disposeSession();
    const t = ++token;
    wait = null;
    setPhase({ kind: 'ending', ending, record: endingRecord as EndingRecordView });
    setAmbience(endingAmbience(ending));
    if (!again) {
      cue('ending');
      if (ending.kind === 'secret') cue('secret');
      if (!stage && ending.parcel) cue('parcel');
    }
    if (!stage) {
      endingBusy = false;
      return;
    }
    endingBusy = true;
    beginWait('ending', t);
    const traces = deriveTraces(run);
    void settle('stage.showEnding', () => stage.showEnding(ending, traces, { instant: again || reducedMotion })).then(() => {
      if (t !== token || disposed) return;
      endingBusy = false;
      wait = null;
      markDirty();
      commit();
    });
  }

  const toReality = (): void => {
    token++;
    wait = null;
    endingBusy = false;
    setPhase({ kind: 'reality' });
    setAmbience('silence');
  };

  // ───── 제목·새 판·이어 하기
  const loadResume = (): void => {
    const r = store.loadRun();
    savedRun = r.status === 'ok' ? r.run : null;
    resumeOffer =
      r.status === 'ok' ? { n: r.run.step + 1, eventTitle: getEvent(story, r.run.events[r.run.step] as string).title, savedAt: r.savedAt } : null;
    if (r.status === 'corrupt' && !notices.some((x) => x.kind === 'run-corrupt')) {
      notices = [...notices, { kind: 'run-corrupt', detail: `${r.reason}: ${r.detail}` }];
    }
  };

  const toTitle = (): void => {
    disposeSession();
    token++;
    wait = null;
    entering = false;
    endingBusy = false;
    overlays = overlays.filter((o) => o.kind === 'save-warning');
    run = null;
    lastOutcome = null;
    previewCard = null;
    endingRecord = null;
    forcedDraws = [];
    loadResume();
    const status = store.status();
    if (status.mode === 'temporary' && !notices.some((x) => x.kind === 'temporary')) {
      notices = [...notices, { kind: 'temporary', detail: status.failure ?? 'unavailable' }];
    }
    setPhase({ kind: 'title', resume: resumeOffer, notices });
    if (stage) safe('stage.showTitle', () => stage.showTitle());
    setAmbience('title');
  };

  /** 새 판을 만든다(저장까지). 실패하면 false */
  const createRun = (opts: StartRunOptions): boolean => {
    let state: RunState;
    try {
      state = newRun(opts.seed ?? seedSource(), { storyId: story.id, events: opts.events });
    } catch (error) {
      log.error('[LifeRoad17] 새 판을 만들지 못했습니다', error);
      return false;
    }
    disposeSession();
    token++;
    wait = null;
    entering = false;
    endingBusy = false;
    overlays = overlays.filter((o) => o.kind === 'save-warning');
    run = state;
    savedRun = null;
    resumeOffer = null;
    lastOutcome = null;
    previewCard = null;
    endingRecord = null;
    lastEventId = null;
    lastWindow = null;
    resumePending = false;
    forcedDraws = (opts.draws ?? []).filter((d) => Number.isFinite(d) && d >= 0 && d < 1);
    notices = notices.filter((x) => x.kind === 'temporary');
    write(store.saveRun(state));
    return true;
  };

  const defaultRunOptions = (): StartRunOptions => {
    try {
      return deps.newRunOptions?.() ?? {};
    } catch {
      return {};
    }
  };

  const startRun = (opts: StartRunOptions = defaultRunOptions()): void => {
    if (!createRun(opts)) return;
    setPhase({ kind: 'intro' });
    if (stage) safe('stage.showIntro', () => stage.showIntro());
    setAmbience('intro');
  };

  const restartRun = (): void => {
    // 다시 하기는 한 단계: 인물 소개를 건너뛰고 1번 사건으로 바로 간다. 무대는 흔적 없는 새 판으로 다시 놓는다.
    if (!createRun(defaultRunOptions())) return;
    enterEvent();
  };

  const resume = (): void => {
    if (!savedRun) return;
    const adjusted = setMinigamesEnabled(savedRun, minigamesOn());
    const changed = adjusted !== savedRun;
    disposeSession();
    token++;
    run = adjusted;
    savedRun = null;
    resumeOffer = null;
    lastOutcome = null;
    previewCard = null;
    endingRecord = null;
    lastEventId = null;
    lastWindow = null;
    forcedDraws = [];
    resumePending = true;
    overlays = overlays.filter((o) => o.kind === 'save-warning');
    if (changed) write(store.saveRun(adjusted));
    if (adjusted.pending.length) openWindow();
    else enterEvent();
  };

  // ───── 창
  const openOverlay = (kind: OverlayKind): void => {
    const top = overlays[overlays.length - 1];
    if (top?.kind === kind) return;
    overlays = [...overlays, { kind, returnFocus: activeElementId() }];
    markDirty();
  };
  const popOverlay = (): Overlay | null => {
    const top = overlays[overlays.length - 1] ?? null;
    if (top) {
      overlays = overlays.slice(0, -1);
      markDirty();
    }
    return top;
  };

  /** 일·쉼 창이 열려 있고 보상 확인 전(시작 카드 또는 놀이 중) */
  const windowOpen = (): boolean => (phase.kind === 'work' || phase.kind === 'rest') && phase.result === null;

  const canOpenMenu = (kind: 'menu' | 'settings' | 'log'): boolean => {
    if (phase.kind === 'boot' || phase.kind === 'resolving') return false;
    // 놀이가 실제로 도는 동안에는 열지 않는다(놀이에는 멈춤 손잡이가 없고 Esc는 놀이 자신이 처리한다). 시작 카드에서는 열 수 있다.
    if (session !== null) return false;
    if (kind === 'log' && !run) return false;
    return true;
  };

  const resetRecords = (): void => {
    records = EMPTY_RECORDS;
    write(store.saveRecords(records));
    markDirty();
  };

  const changeSettings = (patch: Parameters<typeof updateSettings>[1]): void => {
    const next = updateSettings(settings, patch);
    if (JSON.stringify(next) === JSON.stringify(settings)) return;
    const wasOn = minigamesOn();
    settings = next;
    write(store.saveSettings(settings));
    safe('audio.apply', () => audio.apply(settings.audio));
    syncReduced();
    markDirty();
    // 예감 표시 방식이 바뀌면 미리 보는 후보 카드도 새 방식으로 다시 만든다(상태는 그대로).
    if (phase.kind === 'preview') previewCard = currentCards()[phase.index] ?? previewCard;
    const on = minigamesOn();
    if (wasOn !== on && run && !run.ending) {
      const adjusted = setMinigamesEnabled(run, on);
      if (adjusted !== run) {
        run = adjusted;
        write(store.saveRun(run));
      }
      if (!on && windowOpen()) closeWindowToEvent();
    }
  };

  // ───── 의도 처리
  const handle = (intent: Intent): void => {
    const top = overlays[overlays.length - 1] ?? null;
    switch (intent.type) {
      case 'title/new':
        if (phase.kind !== 'title' || top) return;
        if (savedRun) openOverlay('confirm-new-run');
        else startRun();
        return;
      case 'title/resume':
        if (phase.kind !== 'title' || top) return;
        resume();
        return;
      case 'dialog/accept':
        if (!top || !DIALOGS.has(top.kind)) return;
        popOverlay();
        if (top.kind === 'confirm-new-run') {
          if (phase.kind === 'title') startRun();
        } else if (top.kind === 'confirm-reset-records') resetRecords();
        return;
      case 'dialog/cancel':
        if (!top || !DIALOGS.has(top.kind)) return;
        popOverlay();
        cue('cancel');
        return;
      case 'intro/begin':
        if (phase.kind !== 'intro' || top) return;
        enterEvent();
        return;
      case 'text/complete':
        // 글 나타내기는 UI가 소유한다. 상태 변화 없음.
        return;
      case 'staging/skip': {
        if (!stage || top) return;
        const busy = phase.kind === 'resolving' || ((phase.kind === 'event-read' || phase.kind === 'preview') && entering) || (phase.kind === 'ending' && endingBusy);
        if (!busy) return;
        if (phase.kind === 'resolving' && stageClock - resolvingSince < CONFIRM_SKIP_DELAY) return;
        safe('stage.skipStaging', () => stage.skipStaging());
        return;
      }
      case 'choice/preview':
        preview(intent.index);
        return;
      case 'choice/pick': {
        if (!canChoose()) return;
        const card = currentCards().find((c) => c.targetId === intent.targetId);
        if (card) preview(card.index);
        return;
      }
      case 'choice/step': {
        if (!canChoose()) return;
        const next = phase.kind === 'preview' ? (((phase.index + intent.delta) % 3) + 3) % 3 : intent.delta > 0 ? 0 : 2;
        preview(next as ChoiceIndex);
        return;
      }
      case 'choice/confirm':
        confirm();
        return;
      case 'choice/cancel':
        cancelPreview();
        return;
      case 'result/continue':
        if (phase.kind !== 'result' || top || now() - phaseSince < CONTINUE_GUARD_MS) return;
        continueAfterResult();
        return;
      case 'work/finish':
        finishWindow('work', intent.result);
        return;
      case 'rest/finish':
        finishWindow('rest', intent.result);
        return;
      case 'window/continue':
        if ((phase.kind !== 'work' && phase.kind !== 'rest') || phase.result === null || top) return;
        if (now() - phaseSince < CONTINUE_GUARD_MS) return;
        if (run?.pending.length) openWindow();
        else closeWindowToEvent();
        return;
      case 'ending/reality':
        if (phase.kind !== 'ending' || endingBusy || top) return;
        toReality();
        return;
      case 'reality/back':
        if (phase.kind !== 'reality' || top || !run?.ending) return;
        toEnding(true);
        return;
      case 'run/restart':
        if ((phase.kind !== 'ending' && phase.kind !== 'reality') || (phase.kind === 'ending' && endingBusy) || top) return;
        restartRun();
        return;
      case 'nav/title':
        if (phase.kind === 'boot' || phase.kind === 'title' || phase.kind === 'resolving') return;
        if (top && DIALOGS.has(top.kind)) return;
        toTitle();
        return;
      case 'overlay/open':
        if (!canOpenMenu(intent.overlay)) return;
        if (top && DIALOGS.has(top.kind)) return;
        openOverlay(intent.overlay);
        cue('focus');
        return;
      case 'overlay/close': {
        if (!top) return;
        popOverlay();
        cue('cancel');
        return;
      }
      case 'settings/change':
        changeSettings(intent.patch);
        return;
      case 'save/retry': {
        const ok = store.retry();
        markDirty();
        if (ok) {
          saveWarned = false;
          overlays = overlays.filter((o) => o.kind !== 'save-warning');
          notices = notices.filter((x) => x.kind !== 'temporary');
          if (phase.kind === 'title') setPhase({ ...phase, notices });
        }
        return;
      }
      case 'records/reset':
        if (phase.kind === 'resolving' || phase.kind === 'boot') return;
        if (top && DIALOGS.has(top.kind)) return;
        openOverlay('confirm-reset-records');
        return;
    }
  };

  // ───── 무대 연출 감시(K1 방지)
  const watchStage = (): void => {
    if (!wait || !stage) return;
    const elapsed = stageClock - wait.since;
    const limit = STAGE_LIMIT[wait.kind];
    if (elapsed < limit) return;
    if (!wait.skipped) {
      wait.skipped = true;
      log.warn(`[LifeRoad17] 무대 연출(${wait.kind})이 ${limit}s 안에 끝나지 않아 건너뜁니다.`);
      safe('stage.skipStaging', () => stage.skipStaging());
      return;
    }
    if (elapsed < limit + STAGE_FORCE_AFTER) return;
    const w = wait;
    wait = null;
    if (w.token !== token) return;
    log.warn(`[LifeRoad17] 무대 연출(${w.kind})을 기다리지 않고 진행합니다.`);
    if (w.kind === 'enter') {
      entering = false;
      markDirty();
    } else if (w.kind === 'confirm') {
      token++;
      toResult();
    } else {
      token++;
      endingBusy = false;
      markDirty();
    }
  };

  /** 미니게임을 다시 켜 대기 창이 생겼으면 창을 연다(설정 창을 닫은 뒤). */
  const checkPendingWindow = (): void => {
    if (!run || overlays.length || entering) return;
    if ((phase.kind === 'event-read' || phase.kind === 'preview') && run.pending.length) openWindow();
  };

  // ───── boot: 설정·기록·판을 읽고 title로 간다. 손상은 notices에 이유를 남긴다.
  const onReduce = (e: { readonly matches: boolean }): void => {
    if (disposed) return;
    osReduce = e.matches;
    syncReduced();
    markDirty();
    commit();
  };
  let mediaQuery: MediaQueryLike | null = null;
  try {
    mediaQuery = deps.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;
  } catch {
    mediaQuery = null;
  }
  {
    const s = store.loadSettings();
    settings = s.settings;
    const bootNotices: SaveNotice[] = [];
    if (s.status === 'partial' || s.status === 'corrupt') bootNotices.push({ kind: 'settings-reset', detail: s.invalid.join(',') });
    const r = store.loadRecords();
    records = r.records;
    if (r.status === 'corrupt') bootNotices.push({ kind: 'records-corrupt', detail: r.reason ?? '' });
    notices = bootNotices;
    osReduce = mediaQuery?.matches ?? false;
    syncReduced();
    safe('audio.apply', () => audio.apply(settings.audio));
    if (stage) void settle('stage.load', () => stage.load());
    toTitle();
    safe('matchMedia.addEventListener', () => mediaQuery?.addEventListener?.('change', onReduce));
  }

  let unsubPick: () => void = () => {};
  if (stage) {
    try {
      unsubPick = stage.onPick((targetId) => {
        if (!disposed) queue.push({ type: 'choice/pick', targetId, source: 'stage' });
      });
    } catch (error) {
      log.error('[LifeRoad17] 무대 선택 구독 실패', error);
    }
  }

  const system = (event: SystemEvent): void => {
    if (disposed) return;
    switch (event.type) {
      case 'system/visibility':
        if (hidden === event.hidden) return;
        hidden = event.hidden;
        safe('audio.setHidden', () => audio.setHidden(event.hidden));
        return;
      case 'system/reduced-motion':
        osReduce = event.reduce;
        syncReduced();
        markDirty();
        commit();
        return;
      case 'system/first-gesture':
        if (unlocked || unlocking) return;
        unlocking = true;
        void settle('audio.unlock', () =>
          audio.unlock().then((ok) => {
            unlocked = ok;
          }),
        ).then(() => {
          unlocking = false;
        });
        return;
    }
  };

  const frame = (dt: number): void => {
    if (disposed) return;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (!audioPaused) stageClock += step;
    const items = queue.splice(0, queue.length);
    for (const intent of items) {
      if (disposed) return;
      try {
        handle(intent);
      } catch (error) {
        log.error('[LifeRoad17] 의도 처리 실패', intent, error);
      }
    }
    watchStage();
    checkPendingWindow();
    commit();
    tryStartSession();
  };

  return {
    dispatch(intent) {
      if (disposed) return;
      queue.push(intent);
    },
    getView,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (disposed) return;
      disposeSession();
      disposed = true;
      token++;
      queue.length = 0;
      listeners.clear();
      unsubPick();
      safe('matchMedia.removeEventListener', () => mediaQuery?.removeEventListener?.('change', onReduce));
    },
    frame,
    system,
    get stagePaused() {
      return audioPaused;
    },
    get stageIdle() {
      return phase.kind === 'reality';
    },
    startRun(opts) {
      if (disposed) return;
      startRun(opts ?? {});
      commit();
    },
    inspect: () => ({
      run,
      phase,
      overlays,
      queued: queue.length,
      entering,
      stageBusy: wait ? wait.kind : endingBusy ? 'ending' : null,
      stageClock,
      forcedDraws: [...forcedDraws],
      audio: { unlocked, paused: audioPaused, hidden, ambience, cues: [...cueLog] },
      session: sessionKind,
      endingApplied: endingRecord !== null,
    }),
  };
}
