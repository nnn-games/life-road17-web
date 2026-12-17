// 앱 상태 기계 시험. 가짜 무대·소리·놀이와 메모리 저장소로 단계 전이·입력 잠금·저장 복구·결말 1회 반영을 확인한다.
import { describe, expect, it } from 'vitest';
import { ENDING_NAMES, FIXED_INPUTS } from '../../tools/story02/fixed-inputs.mjs';
import { splitRoute } from '../../tools/story02/routes.mjs';
import type { ChoiceIndex } from '../data/types.ts';
import type { MinigameResult } from '../game/windows.ts';
import { judgeEnding } from '../game/rules.ts';
import { STORY02 } from '../data/index.ts';
import { SAVE_KEYS, createMemoryStorage, createSaveStore, type StorageLike } from '../save/index.ts';
import { createApp, type AppDeps, type AppRuntime, type MediaQueryLike } from './app.ts';
import type {
  AudioDirector,
  ConfirmPresentation,
  Intent,
  MinigameFactory,
  MinigameOptions,
  MinigameSession,
  StageDirector,
  StageEventView,
} from './contracts.ts';
import { normalizeRunInput, parseRunParams, stateHash, toDraw } from './dev-hooks.ts';

// ───────── 가짜 의존성

type Call = readonly [string, ...unknown[]];

interface FakeStage extends StageDirector {
  readonly calls: Call[];
  mode: 'auto' | 'manual' | 'never';
  /** manual 모드에서 기다리는 연출을 끝낸다. */
  resolveAll(): void;
  pick(targetId: string): void;
  readonly events: StageEventView[];
  readonly confirms: ConfirmPresentation[];
}

function fakeStage(mode: FakeStage['mode'] = 'auto'): FakeStage {
  const calls: Call[] = [];
  const waiting: (() => void)[] = [];
  const pickers = new Set<(id: string) => void>();
  const events: StageEventView[] = [];
  const confirms: ConfirmPresentation[] = [];
  const later = (): Promise<void> => {
    if (stage.mode === 'auto') return Promise.resolve();
    return new Promise((resolve) => waiting.push(resolve));
  };
  const stage: FakeStage = {
    calls,
    mode,
    events,
    confirms,
    resolveAll() {
      for (const r of waiting.splice(0)) r();
    },
    pick(id) {
      for (const p of pickers) p(id);
    },
    load: () => (calls.push(['load']), Promise.resolve()),
    showTitle: () => void calls.push(['showTitle']),
    showIntro: () => void calls.push(['showIntro']),
    setEvent(view, opts) {
      calls.push(['setEvent', view.eventId, opts.instant, view.resumed]);
      events.push(view);
      return later();
    },
    previewChoice: (id) => void calls.push(['previewChoice', id]),
    setInteractive: (on) => void calls.push(['setInteractive', on]),
    playConfirm(p) {
      calls.push(['playConfirm', p.targetId]);
      confirms.push(p);
      return later();
    },
    skipStaging() {
      calls.push(['skipStaging']);
      if (stage.mode !== 'never') stage.resolveAll();
    },
    showWindow: (w) => void calls.push(['showWindow', w?.kind ?? null]),
    showEnding(e, _t, opts) {
      calls.push(['showEnding', e.kind, opts.instant]);
      return later();
    },
    setReducedMotion: (r) => void calls.push(['setReducedMotion', r]),
    onPick(l) {
      pickers.add(l);
      return () => pickers.delete(l);
    },
    onHover: () => () => {},
    update() {},
    resize() {},
    dispose() {},
  };
  return stage;
}

interface FakeAudio extends AudioDirector {
  readonly calls: Call[];
  readonly cues: string[];
}

function fakeAudio(): FakeAudio {
  const calls: Call[] = [];
  const cues: string[] = [];
  return {
    calls,
    cues,
    unlock: () => (calls.push(['unlock']), Promise.resolve(true)),
    setAmbience: (id) => void calls.push(['setAmbience', id]),
    cue: (id) => void (cues.push(id), calls.push(['cue', id])),
    apply: (s) => void calls.push(['apply', s]),
    setHidden: (h) => void calls.push(['setHidden', h]),
    setPaused: (p) => void calls.push(['setPaused', p]),
    onCaption: () => () => {},
    signal() {},
    sceneAmbience() {},
    sceneMusic() {},
    sceneEffect() {},
    clearScene() {},
    dispose() {},
  };
}

interface FakeSession extends MinigameSession {
  readonly kind: 'work' | 'rest';
  readonly opts: MinigameOptions;
  finish(result: MinigameResult): void;
  disposed: boolean;
}

interface FakeMinigames extends MinigameFactory {
  readonly sessions: FakeSession[];
}

function fakeMinigames(): FakeMinigames {
  const sessions: FakeSession[] = [];
  const make = (kind: 'work' | 'rest', opts: MinigameOptions): FakeSession => {
    const ls = new Set<(r: MinigameResult) => void>();
    let done = false;
    const s: FakeSession = {
      kind,
      opts,
      disposed: false,
      onFinish(l) {
        ls.add(l);
        return () => ls.delete(l);
      },
      finish(r) {
        if (done) return;
        done = true;
        for (const l of ls) l(r);
      },
      skip() {
        s.finish({ skipped: true });
      },
      dispose() {
        s.disposed = true;
        ls.clear();
      },
    };
    sessions.push(s);
    return s;
  };
  return { sessions, startWork: (_h, _s, o) => make('work', o), startRest: (_h, _s, o) => make('rest', o) };
}

type CountingStorage = StorageLike & { readonly data: Map<string, string>; writes: number };

function countingStorage(init: Record<string, string> = {}): CountingStorage {
  const m = createMemoryStorage(init);
  const s: CountingStorage = {
    data: m.data,
    writes: 0,
    getItem: (k) => m.getItem(k),
    setItem(k, v) {
      s.writes++;
      m.setItem(k, v);
    },
    removeItem(k) {
      s.writes++;
      m.removeItem(k);
    },
  };
  return s;
}

function blockedStorage(): CountingStorage {
  const s = countingStorage();
  s.setItem = () => {
    const e = new Error('quota');
    e.name = 'QuotaExceededError';
    throw e;
  };
  return s;
}

interface Harness {
  app: AppRuntime;
  stage: FakeStage | null;
  audio: FakeAudio;
  minigames: FakeMinigames;
  storage: CountingStorage;
  clock: { t: number };
  media: { matches: boolean; fire(v: boolean): void };
  host: { el: HTMLElement | null };
}

function harness(opts: { stage?: FakeStage['mode'] | null; storage?: CountingStorage; settings?: Record<string, unknown>; seed?: number } = {}): Harness {
  const storage = opts.storage ?? countingStorage();
  if (opts.settings) storage.data.set(SAVE_KEYS.settings, JSON.stringify({ v: 1, ...opts.settings }));
  const stage = opts.stage === null ? null : fakeStage(opts.stage ?? 'auto');
  const audio = fakeAudio();
  const minigames = fakeMinigames();
  const clock = { t: 0 };
  const mediaListeners = new Set<(e: { matches: boolean }) => void>();
  const media = {
    matches: false,
    fire(v: boolean) {
      media.matches = v;
      for (const l of mediaListeners) l({ matches: v });
    },
  };
  const mq: MediaQueryLike = {
    get matches() {
      return media.matches;
    },
    addEventListener: (_t, l) => void mediaListeners.add(l),
    removeEventListener: (_t, l) => void mediaListeners.delete(l),
  };
  const host = { el: {} as HTMLElement as HTMLElement | null };
  const deps: AppDeps = {
    saveStore: createSaveStore({ storage, now: () => 1_700_000_000_000 }),
    stage,
    audio,
    minigames,
    getMinigameHost: () => host.el,
    matchMedia: () => mq,
    now: () => clock.t,
    randomSeed: () => opts.seed ?? 7,
    activeElementId: () => 'focus-origin',
    log: { warn() {}, error() {} },
  };
  return { app: createApp(deps), stage, audio, minigames, storage, clock, media, host };
}

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** 한 프레임(시계 1초 전진) 처리와 연출 Promise 정리 */
async function step(h: Harness, n = 1, dt = 1 / 60): Promise<void> {
  for (let i = 0; i < n; i++) {
    h.clock.t += 1000;
    h.app.frame(dt);
    await flush();
    h.app.frame(0);
  }
}

async function send(h: Harness, ...intents: Intent[]): Promise<void> {
  for (const i of intents) h.app.dispatch(i);
  await step(h);
}

const phase = (h: Harness) => h.app.getView().phase.kind;
const kbd = 'keyboard' as const;

/** 제목에서 새 판을 시작해 1번 사건 입력이 열릴 때까지 */
async function begin(h: Harness, run?: { seed?: number; events?: string[]; draws?: number[] }): Promise<void> {
  if (run) h.app.startRun(run);
  else await send(h, { type: 'title/new' });
  expect(phase(h)).toBe('intro');
  await send(h, { type: 'intro/begin' });
  expect(phase(h)).toBe('event-read');
  expect(h.app.getView().inputLocked).toBe(false);
}

/** 미리보기 → 확정 → 결과 → 다음. 대기 창이 열리면 onWindow로 처리한다. */
async function choose(h: Harness, index: ChoiceIndex, onWindow?: (kind: 'work' | 'rest') => Promise<void>): Promise<void> {
  await send(h, { type: 'choice/preview', index, source: kbd });
  expect(phase(h)).toBe('preview');
  await send(h, { type: 'choice/confirm', source: kbd });
  expect(phase(h)).toBe('result');
  await send(h, { type: 'result/continue' });
  while (phase(h) === 'work' || phase(h) === 'rest') {
    const k = phase(h) as 'work' | 'rest';
    if (!onWindow) throw new Error(`예상하지 못한 창: ${k}`);
    await onWindow(k);
  }
}

const skipWindow = (h: Harness) => async (kind: 'work' | 'rest') => {
  const s = h.minigames.sessions.at(-1);
  expect(s?.kind).toBe(kind);
  s!.skip();
  await step(h);
  expect((h.app.getView().phase as { result: unknown }).result).not.toBeNull();
  await send(h, { type: 'window/continue' });
};

function forcedDraws(route: string): number[] {
  return splitRoute(route).flatMap((p) => (p.outcome ? [p.outcome === 'ok' ? 0 : 0.999999] : []));
}

async function playRoute(h: Harness, route: string, onWindow?: (kind: 'work' | 'rest') => Promise<void>): Promise<void> {
  for (const p of splitRoute(route)) {
    expect(['event-read', 'preview']).toContain(phase(h));
    await choose(h, p.index as ChoiceIndex, onWindow);
  }
}

// ───────── 시험

describe('부팅과 제목', () => {
  it('설정·기록·판을 읽고 title이 된다. 무대·소리 초기 호출', async () => {
    const h = harness();
    const v = h.app.getView();
    expect(v.phase).toEqual({ kind: 'title', resume: null, notices: [] });
    expect(v.run).toBeNull();
    expect(v.inputLocked).toBe(false);
    expect(h.stage!.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['load', 'showTitle']));
    expect(h.audio.calls).toContainEqual(['setAmbience', 'title']);
    expect(h.audio.calls.find((c) => c[0] === 'apply')).toBeTruthy();
  });

  it('손상된 판·기록·설정은 이유를 남기고 키를 지우지 않는다', () => {
    const storage = countingStorage({
      [SAVE_KEYS.run]: '{bad json',
      [SAVE_KEYS.records]: JSON.stringify({ v: 1, endingsSeen: 'x' }),
      [SAVE_KEYS.settings]: JSON.stringify({ v: 1, textSize: 'huge' }),
    });
    const h = harness({ storage });
    const p = h.app.getView().phase;
    expect(p.kind).toBe('title');
    const kinds = p.kind === 'title' ? p.notices.map((n) => n.kind) : [];
    expect(kinds).toEqual(expect.arrayContaining(['run-corrupt', 'records-corrupt', 'settings-reset']));
    expect(p.kind === 'title' && p.resume).toBeNull();
    expect(storage.data.get(SAVE_KEYS.run)).toBe('{bad json');
    expect(storage.writes).toBe(0);
  });

  it('새 판은 저장 뒤 intro, 1번 진입 연출이 끝나야 입력이 열린다', async () => {
    const h = harness({ stage: 'manual' });
    await send(h, { type: 'title/new' });
    expect(phase(h)).toBe('intro');
    expect(h.storage.data.has(SAVE_KEYS.run)).toBe(true);
    expect(h.stage!.calls).toContainEqual(['showIntro']);
    await send(h, { type: 'intro/begin' });
    expect(h.app.getView().phase).toEqual({ kind: 'event-read', n: 1 });
    expect(h.app.getView().inputLocked).toBe(true);
    expect(h.stage!.events[0]).toMatchObject({ eventId: 'plant', slot: 1, resumed: false, previous: { eventId: null, window: null } });
    expect(h.stage!.events[0]!.targets.map((t) => t.targetId)).toEqual(['e01.a', 'e01.b', 'e01.c']);
    // 잠금 중 선택 의도는 무시
    await send(h, { type: 'choice/preview', index: 0, source: kbd });
    expect(phase(h)).toBe('event-read');
    h.stage!.resolveAll();
    await step(h);
    expect(h.app.getView().inputLocked).toBe(false);
    expect(h.stage!.calls).toContainEqual(['setInteractive', true]);
    expect(h.audio.calls).toContainEqual(['setAmbience', 'dusk']);
  });
});

describe('미리보기와 확정', () => {
  it('미리보기 왕복 20회는 상태·난수·저장을 바꾸지 않는다(P1)', async () => {
    const h = harness();
    await begin(h);
    const before = stateHash(h.app.inspect().run);
    const rng = h.app.inspect().run!.rngCalls;
    const writes = h.storage.writes;
    for (let i = 0; i < 20; i++) {
      await send(h, { type: 'choice/preview', index: (i % 3) as ChoiceIndex, source: 'pointer' });
      await send(h, { type: 'choice/step', delta: 1, source: kbd });
      await send(h, { type: 'choice/pick', targetId: 'e01.c', source: 'stage' });
      await send(h, { type: 'choice/cancel', source: kbd });
    }
    expect(stateHash(h.app.inspect().run)).toBe(before);
    expect(h.app.inspect().run!.rngCalls).toBe(rng);
    expect(h.storage.writes).toBe(writes);
    expect(phase(h)).toBe('event-read');
  });

  it('1번 B를 미리 보고 취소한 뒤 확정하면 47/54/47/40, 2번 사건으로 간다(P1)', async () => {
    const h = harness();
    await begin(h);
    await send(h, { type: 'choice/preview', index: 1, source: 'pointer' });
    expect(h.app.getView().preview?.card.targetId).toBe('e01.b');
    expect(h.stage!.calls).toContainEqual(['previewChoice', 'e01.b']);
    await send(h, { type: 'choice/cancel', source: kbd });
    expect(h.stage!.calls).toContainEqual(['previewChoice', null]);
    expect(h.app.getView().preview).toBeNull();
    await choose(h, 1);
    const v = h.app.getView();
    expect(v.run!.stats.map((s) => s.value)).toEqual([47, 54, 47, 40]);
    expect(v.run!.flags).toEqual(['compost']);
    expect(v.phase).toEqual({ kind: 'event-read', n: 2 });
    expect(h.stage!.confirms[0]!.tracesAdded.length).toBeGreaterThan(0);
  });

  it('같은 프레임의 이중 확정과 연출 중 확정·Esc·메뉴는 한 번만 반영된다(K4)', async () => {
    const h = harness({ stage: 'manual' });
    h.app.startRun({});
    await send(h, { type: 'intro/begin' });
    h.stage!.resolveAll();
    await step(h);
    await send(h, { type: 'choice/preview', index: 0, source: kbd });
    const writes = h.storage.writes;
    h.app.dispatch({ type: 'choice/confirm', source: kbd });
    h.app.dispatch({ type: 'choice/confirm', source: kbd });
    h.app.dispatch({ type: 'choice/confirm', source: 'pointer' });
    await step(h);
    expect(phase(h)).toBe('resolving');
    expect(h.app.getView().inputLocked).toBe(true);
    // 연출 중 연타·Esc·메뉴·후보 이동
    await send(
      h,
      { type: 'choice/confirm', source: kbd },
      { type: 'choice/preview', index: 2, source: kbd },
      { type: 'overlay/open', overlay: 'menu' },
      { type: 'choice/cancel', source: kbd },
      { type: 'nav/title' },
    );
    expect(phase(h)).toBe('resolving');
    expect(h.app.getView().overlay).toBeNull();
    const run = h.app.inspect().run!;
    expect(run.step).toBe(1);
    expect(run.log.filter((e) => e.kind === 'choice')).toHaveLength(1);
    expect(h.storage.writes - writes).toBe(1);
    expect(h.stage!.confirms).toHaveLength(1);
    h.stage!.resolveAll();
    await step(h);
    expect(phase(h)).toBe('result');
    await send(h, { type: 'choice/confirm', source: kbd });
    expect(h.app.inspect().run!.step).toBe(1);
  });

  it('무대 없이 확정하면 바로 결과이고, 같은 프레임의 계속은 결과를 건너뛰지 않는다', async () => {
    const h = harness({ stage: null });
    await begin(h);
    await send(h, { type: 'choice/preview', index: 0, source: 'pointer' });
    h.app.dispatch({ type: 'choice/confirm', source: 'pointer' });
    h.app.dispatch({ type: 'result/continue' });
    await step(h);
    expect(phase(h)).toBe('result');
    await send(h, { type: 'result/continue' });
    expect(h.app.getView().phase).toEqual({ kind: 'event-read', n: 2 });
  });

  it('방향키는 A→B→C 순서로 돌고, 소품 선택은 미리보기만 한다', async () => {
    const h = harness();
    await begin(h);
    await send(h, { type: 'choice/step', delta: 1, source: kbd });
    expect(h.app.getView().phase).toMatchObject({ kind: 'preview', index: 0 });
    await send(h, { type: 'choice/step', delta: -1, source: kbd });
    expect(h.app.getView().phase).toMatchObject({ kind: 'preview', index: 2 });
    await send(h, { type: 'choice/step', delta: 1, source: kbd });
    expect(h.app.getView().phase).toMatchObject({ kind: 'preview', index: 0 });
    h.stage!.pick('e01.b');
    await step(h);
    expect(h.app.getView().phase).toMatchObject({ kind: 'preview', index: 1, targetId: 'e01.b' });
    h.stage!.pick('e01.b');
    await step(h);
    expect(phase(h)).toBe('preview');
    expect(h.app.inspect().run!.step).toBe(0);
    h.stage!.pick('e09.c');
    await step(h);
    expect(h.app.getView().phase).toMatchObject({ index: 1 });
  });

  it('연출 건너뛰기: 확정 0.3초 전에는 무시하고 뒤에는 skipStaging', async () => {
    const h = harness({ stage: 'manual' });
    h.app.startRun({});
    await send(h, { type: 'intro/begin' });
    await send(h, { type: 'staging/skip' });
    expect(h.stage!.calls).toContainEqual(['skipStaging']);
    expect(h.app.getView().inputLocked).toBe(false);
    h.stage!.calls.length = 0;
    await send(h, { type: 'choice/preview', index: 1, source: kbd }, { type: 'choice/confirm', source: kbd });
    await send(h, { type: 'staging/skip' });
    expect(h.stage!.calls.filter((c) => c[0] === 'skipStaging')).toHaveLength(0);
    h.app.dispatch({ type: 'staging/skip' });
    await step(h, 1, 0.5);
    expect(h.stage!.calls.filter((c) => c[0] === 'skipStaging')).toHaveLength(1);
    expect(phase(h)).toBe('result');
  });

  it('무대 연출이 끝나지 않으면 skipStaging 뒤 진행한다(K1 감시)', async () => {
    const h = harness({ stage: 'never' });
    h.app.startRun({});
    await send(h, { type: 'intro/begin' });
    expect(h.app.getView().inputLocked).toBe(true);
    for (let i = 0; i < 30; i++) await step(h, 1, 0.1);
    expect(h.app.getView().inputLocked).toBe(true);
    for (let i = 0; i < 260; i++) h.app.frame(0.1);
    await step(h);
    expect(h.stage!.calls).toContainEqual(['skipStaging']);
    expect(h.app.getView().inputLocked).toBe(false);
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    expect(phase(h)).toBe('resolving');
    for (let i = 0; i < 130; i++) h.app.frame(0.1);
    await step(h);
    expect(phase(h)).toBe('result');
  });
});

describe('창(메뉴·설정·지난 이야기·확인)', () => {
  it('메뉴·지난 이야기는 소리와 무대 시간을 멈추고, 닫으면 이어 간다. 초점 복귀 ID를 남긴다', async () => {
    const h = harness();
    await begin(h);
    await send(h, { type: 'overlay/open', overlay: 'menu' });
    expect(h.app.getView().overlay).toEqual({ kind: 'menu', returnFocus: 'focus-origin' });
    expect(h.app.stagePaused).toBe(true);
    expect(h.audio.calls).toContainEqual(['setPaused', true]);
    expect(h.stage!.calls.at(-1)).toEqual(['setInteractive', false]);
    // 메뉴가 열린 동안 선택은 받지 않는다
    await send(h, { type: 'choice/preview', index: 0, source: kbd });
    expect(phase(h)).toBe('event-read');
    await send(h, { type: 'overlay/open', overlay: 'settings' });
    expect(h.app.getView().overlay?.kind).toBe('settings');
    await send(h, { type: 'overlay/close' });
    expect(h.app.getView().overlay?.kind).toBe('menu');
    await send(h, { type: 'overlay/close' });
    expect(h.app.getView().overlay).toBeNull();
    expect(h.app.stagePaused).toBe(false);
    expect(h.audio.calls.filter((c) => c[0] === 'setPaused').at(-1)).toEqual(['setPaused', false]);
    await send(h, { type: 'overlay/open', overlay: 'log' });
    expect(h.app.getView().overlay?.kind).toBe('log');
    await send(h, { type: 'overlay/close' }, { type: 'overlay/close' });
    expect(h.app.getView().overlay).toBeNull();
  });

  it('진행 중인 판이 있으면 새 이야기는 확인을 거치고, 취소하면 변화가 없다', async () => {
    const storage = countingStorage();
    const h1 = harness({ storage });
    await begin(h1);
    await choose(h1, 0);
    const saved = storage.data.get(SAVE_KEYS.run);
    const h = harness({ storage });
    const p = h.app.getView().phase;
    expect(p.kind === 'title' && p.resume).toMatchObject({ n: 2, eventTitle: '작년의 양파 값' });
    await send(h, { type: 'title/new' });
    expect(h.app.getView().overlay?.kind).toBe('confirm-new-run');
    await send(h, { type: 'dialog/cancel' });
    expect(h.app.getView().overlay).toBeNull();
    expect(storage.data.get(SAVE_KEYS.run)).toBe(saved);
    await send(h, { type: 'title/new' }, { type: 'dialog/accept' });
    expect(phase(h)).toBe('intro');
    expect(JSON.parse(storage.data.get(SAVE_KEYS.run)!).run.step).toBe(0);
  });

  it('기록 초기화는 확인 뒤에만 지운다', async () => {
    const storage = countingStorage({
      [SAVE_KEYS.records]: JSON.stringify({ v: 1, endingsSeen: ['hope'], hope: true, secret: false, lastEnding: 'hope', parcelSent: false, completedRuns: 1 }),
    });
    const h = harness({ storage });
    await send(h, { type: 'records/reset' });
    expect(h.app.getView().overlay?.kind).toBe('confirm-reset-records');
    await send(h, { type: 'dialog/cancel' });
    expect(h.app.getView().records.completedRuns).toBe(1);
    await send(h, { type: 'records/reset' }, { type: 'dialog/accept' });
    expect(h.app.getView().records.completedRuns).toBe(0);
    expect(JSON.parse(storage.data.get(SAVE_KEYS.records)!).completedRuns).toBe(0);
  });
});

describe('설정', () => {
  it('설정 변경을 저장하고 소리·움직임에 바로 반영한다. 운영체제 움직임 줄이기와 결합한다', async () => {
    const h = harness();
    expect(h.app.getView().reducedMotion).toBe(false);
    h.media.fire(true);
    expect(h.app.getView().reducedMotion).toBe(true);
    expect(h.stage!.calls).toContainEqual(['setReducedMotion', true]);
    await send(h, { type: 'settings/change', patch: { motion: 'full' } });
    expect(h.app.getView().reducedMotion).toBe(false);
    await send(h, { type: 'settings/change', patch: { audio: { music: 0 }, hints: 'num', textSize: 'xl' } });
    const v = h.app.getView();
    expect(v.settings.audio.music).toBe(0);
    expect(v.hintMode).toBe('num');
    expect(h.audio.calls.filter((c) => c[0] === 'apply').at(-1)?.[1]).toMatchObject({ music: 0 });
    expect(JSON.parse(h.storage.data.get(SAVE_KEYS.settings)!)).toMatchObject({ textSize: 'xl', hints: 'num', motion: 'full' });
  });

  it('예감 표시를 바꾸면 미리 보는 후보 카드도 새 방식으로 보인다(상태·난수 불변)', async () => {
    const h = harness();
    await begin(h);
    await send(h, { type: 'choice/preview', index: 1, source: kbd });
    expect(h.app.getView().preview!.card.hints.every((x) => x.value === null)).toBe(true);
    const hash = stateHash(h.app.inspect().run);
    await send(h, { type: 'settings/change', patch: { hints: 'num' } });
    const card = h.app.getView().preview!.card;
    expect(card.hints.some((x) => typeof x.value === 'number')).toBe(true);
    expect(h.app.getView().run!.event!.choices[1]!.hints).toEqual(card.hints);
    expect(stateHash(h.app.inspect().run)).toBe(hash);
  });

  it('움직임 줄이기에서 진입·결말은 instant로 부른다', async () => {
    const h = harness({ settings: { motion: 'reduce' } });
    await begin(h);
    expect(h.stage!.calls).toContainEqual(['setEvent', 'plant', true, false]);
    await choose(h, 0);
    expect(h.stage!.confirms[0]!.reducedMotion).toBe(true);
  });
});

describe('일·쉼 창', () => {
  it('6번 뒤 양파 고르기, 9번 뒤 원두막의 밤(M5 예시: 서리·우박, 고르기 건너뛰기, B A A A A A C C B)', async () => {
    const h = harness();
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    const route = splitRoute('BAAAAACCB');
    const seen: string[] = [];
    for (const [i, p] of route.entries()) {
      await choose(h, p.index as ChoiceIndex, async (kind) => {
        seen.push(`${i + 1}:${kind}`);
        const v = h.app.getView();
        expect(v.inputLocked).toBe(true);
        expect(h.stage!.calls).toContainEqual(['showWindow', kind]);
        if (kind === 'rest') {
          expect(v.run!.stats.map((s) => s.value)).toEqual([11, 35, 59, 73]);
          expect(h.audio.calls).toContainEqual(['setAmbience', 'night']);
        }
        // 놀이가 도는 동안 메뉴·선택은 받지 않는다
        await send(h, { type: 'overlay/open', overlay: 'menu' }, { type: 'choice/preview', index: 0, source: kbd });
        expect(h.app.getView().overlay).toBeNull();
        expect(phase(h)).toBe(kind);
        await skipWindow(h)(kind);
      });
    }
    expect(seen).toEqual(['6:work', '9:rest']);
    expect(h.app.getView().run!.stats.map((s) => s.value)).toEqual([11, 40, 59, 73]);
    expect(h.stage!.events.at(-1)!.previous).toEqual({ eventId: 'solar', window: 'rest' });
    expect(h.minigames.sessions.every((s) => s.disposed)).toBe(true);
    // 10번 C 뒤에는 결말
    await choose(h, 2);
    expect(phase(h)).toBe('ending');
  });

  it('일 보상 직후 새로고침해도 보상은 한 번이고 7번에서 이어진다(R3)', async () => {
    const storage = countingStorage();
    const h = harness({ storage });
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await choose(h, 0, async () => {
      h.minigames.sessions.at(-1)!.finish({ accuracy: 1 });
      await step(h);
      // 보상 확인 화면에서 새로고침
      const again = harness({ storage });
      const p = again.app.getView().phase;
      expect(p.kind === 'title' && p.resume?.n).toBe(7);
      await send(again, { type: 'title/resume' });
      expect(again.app.getView().phase).toEqual({ kind: 'event-read', n: 7 });
      expect(again.app.inspect().run!.work).toEqual({ sorting: { accuracy: 1, skipped: false, reward: 5 } });
      expect(again.app.inspect().run!.stats).toEqual(h.app.inspect().run!.stats);
      expect(again.stage!.events[0]).toMatchObject({ resumed: true, previous: { eventId: null } });
      expect(again.stage!.calls).toContainEqual(['setEvent', 'sorting', true, true]);
      await send(h, { type: 'window/continue' });
    });
  });

  it('대기 창이 있는 판을 이어 하면 그 창으로 돌아간다', async () => {
    const storage = countingStorage();
    const h = harness({ storage });
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    expect(phase(h)).toBe('result');
    const again = harness({ storage });
    await send(again, { type: 'title/resume' });
    expect(again.app.getView().phase).toEqual({ kind: 'work', eventId: 'sorting', result: null });
    expect(again.minigames.sessions).toHaveLength(1);
    expect(again.minigames.sessions[0]!.opts).toEqual({ easy: false, reducedMotion: false });
  });

  it('대기 창이 저장된 판을 미니게임 끔으로 이어 하면 창 없이 같은 사건으로 간다', async () => {
    const storage = countingStorage();
    const h = harness({ storage });
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    const stats = h.app.inspect().run!.stats;
    const again = harness({ storage, settings: { minigames: 'off' } });
    await send(again, { type: 'title/resume' });
    expect(again.app.getView().phase).toEqual({ kind: 'event-read', n: 7 });
    expect(again.app.inspect().run!.pending).toEqual([]);
    expect(again.app.inspect().run!.stats).toEqual(stats);
    expect(JSON.parse(storage.data.get(SAVE_KEYS.run)!).run.pending).toEqual([]);
    expect(again.minigames.sessions).toHaveLength(0);
  });

  it('놀이 자리가 늦게 생기면(시작 카드) 다음 프레임에 시작하고, 쉬움 설정을 넘긴다. 시작 전에는 메뉴를 열 수 있다', async () => {
    const h = harness({ settings: { minigames: 'easy' } });
    h.host.el = null;
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    await send(h, { type: 'result/continue' });
    await step(h);
    expect(phase(h)).toBe('work');
    expect(h.minigames.sessions).toHaveLength(0);
    await send(h, { type: 'overlay/open', overlay: 'menu' });
    expect(h.app.getView().overlay?.kind).toBe('menu');
    await send(h, { type: 'overlay/close' });
    h.host.el = {} as HTMLElement;
    await step(h);
    expect(h.minigames.sessions).toHaveLength(1);
    expect(h.minigames.sessions[0]!.opts.easy).toBe(true);
  });

  it('창이 열린 동안 미니게임을 끄면 보상 없이 닫고 같은 사건으로, 다시 켜면 양파 고르기를 연다', async () => {
    const h = harness();
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    await send(h, { type: 'result/continue' });
    await step(h);
    expect(phase(h)).toBe('work');
    const stats = h.app.inspect().run!.stats;
    await send(h, { type: 'settings/change', patch: { minigames: 'off' } });
    expect(h.app.getView().phase).toEqual({ kind: 'event-read', n: 7 });
    expect(h.app.inspect().run!.pending).toEqual([]);
    expect(h.app.inspect().run!.stats).toEqual(stats);
    expect(h.minigames.sessions[0]!.disposed).toBe(true);
    expect(h.stage!.calls).toContainEqual(['showWindow', null]);
    await send(h, { type: 'overlay/open', overlay: 'settings' }, { type: 'settings/change', patch: { minigames: 'normal' } });
    expect(phase(h)).toBe('event-read');
    await send(h, { type: 'overlay/close' });
    await step(h);
    expect(phase(h)).toBe('work');
  });

  it('놀이를 열지 못하면 건너뛰기로 처리해 판을 잇는다', async () => {
    const h = harness();
    h.minigames.startWork = () => {
      throw new Error('boom');
    };
    await begin(h, { seed: 11, events: ['frost', 'hail'] });
    await playRoute(h, 'BAAAA');
    await send(h, { type: 'choice/preview', index: 0, source: kbd }, { type: 'choice/confirm', source: kbd });
    await send(h, { type: 'result/continue' });
    await step(h, 3);
    expect(h.app.getView().phase).toMatchObject({ kind: 'work', result: { skipped: true, reward: 0 } });
  });
});

describe('결말', () => {
  it('결말 기록은 한 번만 반영하고 판을 지운다. 현실 속 이야기에서 돌아와도 늘지 않는다', async () => {
    const h = harness({ settings: { minigames: 'off' } });
    const t = FIXED_INPUTS[0]!;
    await begin(h, { seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await playRoute(h, t.route);
    expect(phase(h)).toBe('ending');
    const v = h.app.getView();
    expect(v.phase.kind === 'ending' && v.phase.record).toEqual({ newKinds: ['secret', 'hope'], firstHope: true, firstParcel: true });
    expect(v.records).toMatchObject({ completedRuns: 1, secret: true, hope: true, parcelSent: true });
    expect(h.storage.data.has(SAVE_KEYS.run)).toBe(false);
    expect(h.audio.cues).toEqual(expect.arrayContaining(['ending', 'secret']));
    expect(h.stage!.calls).toContainEqual(['showEnding', 'secret', false]);
    await send(h, { type: 'ending/reality' });
    expect(phase(h)).toBe('reality');
    expect(h.app.stageIdle).toBe(true);
    expect(h.app.getView().run?.ending?.kind).toBe('secret');
    await send(h, { type: 'reality/back' });
    expect(phase(h)).toBe('ending');
    expect(h.stage!.calls.at(-1)).toEqual(['showEnding', 'secret', true]);
    await send(h, { type: 'ending/reality' }, { type: 'reality/back' });
    expect(h.app.getView().records.completedRuns).toBe(1);
    expect(JSON.parse(h.storage.data.get(SAVE_KEYS.records)!).completedRuns).toBe(1);
    // 새로고침해도 결말·판이 다시 생기지 않는다
    const again = harness({ storage: h.storage });
    const p = again.app.getView().phase;
    expect(p.kind === 'title' && p.resume).toBeNull();
    expect(again.app.getView().records.completedRuns).toBe(1);
  });

  it('결말 연출 중 새로고침해도 기록은 남는다(확정 때 반영)', async () => {
    const h = harness({ stage: 'manual', settings: { minigames: 'off' } });
    const t = FIXED_INPUTS[3]!;
    h.app.startRun({ seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await send(h, { type: 'intro/begin' });
    for (const p of splitRoute(t.route)) {
      h.stage!.resolveAll();
      await step(h);
      await send(h, { type: 'choice/preview', index: p.index as ChoiceIndex, source: kbd }, { type: 'choice/confirm', source: kbd });
      h.stage!.resolveAll();
      await step(h);
      await send(h, { type: 'result/continue' });
    }
    expect(phase(h)).toBe('ending');
    expect(h.app.getView().inputLocked).toBe(true);
    const again = harness({ storage: h.storage });
    expect(again.app.getView().records).toMatchObject({ completedRuns: 1, lastEnding: 'broken' });
    // 결말 연출 중에는 결말 의도를 받지 않고, 건너뛰면 연다
    await send(h, { type: 'ending/reality' });
    expect(phase(h)).toBe('ending');
    await send(h, { type: 'staging/skip' });
    expect(h.app.getView().inputLocked).toBe(false);
    await send(h, { type: 'ending/reality' });
    expect(phase(h)).toBe('reality');
  });

  it('다시 하기는 한 단계로 새 판 1번에 들어가고, 처음으로는 제목으로 간다', async () => {
    const h = harness({ seed: 99, settings: { minigames: 'off' } });
    const t = FIXED_INPUTS[2]!;
    await begin(h, { seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await playRoute(h, t.route);
    await send(h, { type: 'run/restart' });
    expect(h.app.getView().phase).toEqual({ kind: 'event-read', n: 1 });
    expect(h.app.inspect().run!.seed).toBe(99);
    expect(h.app.getView().run!.traces).toEqual([]);
    expect(h.stage!.events.at(-1)!.previous).toEqual({ eventId: null, window: null });
    await send(h, { type: 'nav/title' });
    const p = h.app.getView().phase;
    expect(p.kind).toBe('title');
    expect(p.kind === 'title' && p.resume?.n).toBe(1);
  });
});

describe('T02 고정 경로를 의도만으로 끝까지(미니게임 끔)', () => {
  it.each(FIXED_INPUTS.map((t) => [t.id, t] as const))('%s 최종 자원·결말이 원고와 같다', async (_, t) => {
    const h = harness({ settings: { minigames: 'off' } });
    await begin(h, { seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await playRoute(h, t.route);
    const v = h.app.getView();
    expect(v.phase.kind).toBe('ending');
    expect(v.run!.stats.map((s) => s.value)).toEqual([...t.stats]);
    expect(ENDING_NAMES[v.run!.ending!.kind]).toBe(t.ending);
    expect(h.minigames.sessions).toHaveLength(0);
    // 같은 경로를 무대 없이(WebGL 실패) 진행해도 같다(K10)
    const g = harness({ settings: { minigames: 'off' }, stage: null });
    await begin(g, { seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await playRoute(g, t.route);
    expect(g.app.getView().run!.stats.map((s) => s.value)).toEqual([...t.stats]);
    await send(g, { type: 'ending/reality' });
    expect(phase(g)).toBe('reality');
  });
});

describe('미니게임 끔·건너뛰기에서 선택 접근과 결말 조건이 같다(K12)', () => {
  it.each(FIXED_INPUTS.map((t) => [t.id, t] as const))('%s', async (_, t) => {
    const off = harness({ settings: { minigames: 'off' } });
    const skip = harness({ settings: { minigames: 'normal' } });
    const draws = forcedDraws(t.route);
    await begin(off, { seed: 1, events: [...t.events], draws });
    await begin(skip, { seed: 1, events: [...t.events], draws });
    for (const p of splitRoute(t.route)) {
      // 두 판 모두 같은 세 선택이 열려 있다
      const a = off.app.getView().run!.event!.choices.map((c) => c.targetId + c.label);
      const b = skip.app.getView().run!.event!.choices.map((c) => c.targetId);
      expect(a.map((x) => x.slice(0, 5))).toEqual(b);
      await choose(off, p.index as ChoiceIndex);
      await choose(skip, p.index as ChoiceIndex, skipWindow(skip));
    }
    for (const h of [off, skip]) {
      const run = h.app.inspect().run!;
      expect(phase(h)).toBe('ending');
      // 결말은 최종 자원·표시에 같은 규칙(judgeEnding)을 적용한 값이다
      expect(run.ending!.kind).toBe(judgeEnding(STORY02, run.stats, run.step, run.flags)!.kind);
      expect(run.log.filter((e) => e.kind === 'choice').map((e) => (e as { index: number }).index)).toEqual(splitRoute(t.route).map((p) => p.index));
    }
  });
});

describe('저장 차단(K5)', () => {
  it('쓰기 예외에서도 결말까지 진행하고, 안내는 한 번, 재시도가 실패하면 임시 진행을 유지한다', async () => {
    const storage = blockedStorage();
    const h = harness({ storage });
    await send(h, { type: 'title/new' });
    expect(phase(h)).toBe('intro');
    expect(h.app.getView().save.mode).toBe('temporary');
    expect(h.app.getView().overlay?.kind).toBe('save-warning');
    await send(h, { type: 'intro/begin' });
    expect(phase(h)).toBe('intro');
    await send(h, { type: 'save/retry' });
    expect(h.app.getView().overlay?.kind).toBe('save-warning');
    await send(h, { type: 'dialog/accept' }, { type: 'intro/begin' });
    expect(phase(h)).toBe('event-read');
    const t = FIXED_INPUTS[1]!;
    await choose(h, 1);
    expect(h.app.getView().overlay).toBeNull();
    // 임시 진행에서도 같은 판을 끝까지(일·쉼 건너뛰기 포함)
    const h2 = harness({ storage: blockedStorage() });
    h2.app.startRun({ seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await send(h2, { type: 'dialog/accept' }, { type: 'intro/begin' });
    await playRoute(h2, t.route, skipWindow(h2));
    expect(phase(h2)).toBe('ending');
    expect(h2.app.getView().run!.ending!.kind).toBe('hope');
    expect(h2.app.getView().records.completedRuns).toBe(1);
    expect(h2.app.getView().overlay).toBeNull();
    // 새로고침하면 임시 진행은 사라지지만 진행 불능은 없다
    expect(h2.storage.data.size).toBe(0);
  });

  it('재시도가 성공하면 메모리 내용을 저장소로 옮기고 안내를 닫는다', async () => {
    const storage = countingStorage();
    const real = storage.setItem;
    let blocked = true;
    storage.setItem = (k, v) => {
      if (blocked) {
        const e = new Error('denied');
        e.name = 'SecurityError';
        throw e;
      }
      real(k, v);
    };
    const h = harness({ storage });
    await send(h, { type: 'title/new' });
    expect(h.app.getView().save).toEqual({ mode: 'temporary', failure: 'security' });
    blocked = false;
    await send(h, { type: 'save/retry' });
    expect(h.app.getView().save.mode).toBe('persistent');
    expect(h.app.getView().overlay).toBeNull();
    expect(storage.data.has(SAVE_KEYS.run)).toBe(true);
  });

  it('다른 키(lr17-*·기타)는 읽거나 쓰지 않는다', async () => {
    const storage = countingStorage({ 'lr17-records': 'proto', other: 'x' });
    const h = harness({ storage, settings: { minigames: 'off' } });
    const t = FIXED_INPUTS[2]!;
    await begin(h, { seed: 1, events: [...t.events], draws: forcedDraws(t.route) });
    await playRoute(h, t.route);
    expect(storage.data.get('lr17-records')).toBe('proto');
    expect(storage.data.get('other')).toBe('x');
    expect([...storage.data.keys()].filter((k) => k.startsWith('lr17web')).sort()).toEqual([SAVE_KEYS.records, SAVE_KEYS.settings].sort());
  });
});

describe('환경 신호', () => {
  it('첫 사용자 입력에서 한 번 잠금을 풀고, 탭 숨김을 소리에 알린다', async () => {
    const h = harness();
    h.app.system({ type: 'system/first-gesture' });
    h.app.system({ type: 'system/first-gesture' });
    await flush();
    h.app.system({ type: 'system/first-gesture' });
    expect(h.audio.calls.filter((c) => c[0] === 'unlock')).toHaveLength(1);
    expect(h.app.inspect().audio.unlocked).toBe(true);
    h.app.system({ type: 'system/visibility', hidden: true });
    h.app.system({ type: 'system/visibility', hidden: true });
    h.app.system({ type: 'system/visibility', hidden: false });
    expect(h.audio.calls.filter((c) => c[0] === 'setHidden')).toEqual([
      ['setHidden', true],
      ['setHidden', false],
    ]);
  });

  it('소리·무대가 예외를 내도 판은 이어진다(K14)', async () => {
    const h = harness();
    h.audio.cue = () => {
      throw new Error('no audio');
    };
    h.audio.setAmbience = () => {
      throw new Error('no audio');
    };
    h.stage!.previewChoice = () => {
      throw new Error('stage bug');
    };
    await begin(h);
    await choose(h, 1);
    expect(h.app.getView().phase).toEqual({ kind: 'event-read', n: 2 });
  });

  it('dispose 뒤 의도·프레임은 무시한다', async () => {
    const h = harness();
    h.app.dispose();
    h.app.dispatch({ type: 'title/new' });
    h.app.frame(0.016);
    expect(phase(h)).toBe('title');
  });
});

describe('개발 손잡이 도우미', () => {
  it('URL 매개변수와 확률 표기를 해석한다', () => {
    expect(parseRunParams('')).toBeNull();
    expect(parseRunParams('?seed=42&events=frost,hail&draws=fail,0.3,ok')).toEqual({ seed: 42, events: ['frost', 'hail'], draws: [0.999999, 0.3, 0] });
    expect(toDraw('−')).toBe(0.999999);
    expect(toDraw(2)).toBeNull();
    expect(normalizeRunInput({ seed: -1 })).toMatchObject({ seed: 4294967295 });
    expect(stateHash(null)).toBe('none');
  });
});
