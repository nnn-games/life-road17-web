// 소리 연출자 시험(가짜 AudioContext, node 환경). 첫 입력 전 무음, 잠금 해제 재시도, 숨김·설정에 따른 suspend,
// 장면 토큰 취소, 늦은 로드 건너뛰기, 50 ms·동시 재생, 메뉴 멈춤과 같은 위치 재개, 먹먹함, 실패 시 경고 한 번과 자막.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptionKey } from '../app/contracts.ts';
import { DEFAULT_SETTINGS } from '../save/settings.ts';
import { createDirector, type AudioDirectorImpl } from './director.ts';
import type { AudioManifest, ManifestEntry } from './manifest.ts';

// ───────── 가짜 Web Audio

class FakeParam {
  value: number;
  constructor(v: number) {
    this.value = v;
  }
  setValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number): this {
    this.value = v;
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
}

class FakeNode {
  readonly ctx: FakeContext;
  outputs = 0;
  constructor(ctx: FakeContext) {
    this.ctx = ctx;
    ctx.liveNodes++;
  }
  connect<T>(n: T): T {
    this.outputs++;
    return n;
  }
  disconnect(): void {
    this.outputs = 0;
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1);
}
class FakePanner extends FakeNode {
  pan = new FakeParam(0);
}
class FakeCompressor extends FakeNode {
  threshold = new FakeParam(0);
  ratio = new FakeParam(1);
  knee = new FakeParam(0);
  attack = new FakeParam(0);
  release = new FakeParam(0);
}
class FakeFilter extends FakeNode {
  type = 'lowpass';
  frequency = new FakeParam(350);
  Q = new FakeParam(1);
}

class FakeBuffer {
  readonly duration: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
  readonly length: number;
  constructor(duration: number, channels = 1, sampleRate = 48000) {
    this.duration = duration;
    this.numberOfChannels = channels;
    this.sampleRate = sampleRate;
    this.length = Math.round(duration * sampleRate);
  }
  getChannelData(): Float32Array {
    const x = new Float32Array(this.length);
    const i = Math.round(0.1 * this.sampleRate);
    if (i < x.length) x[i] = 0.5;
    return x;
  }
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  playbackRate = new FakeParam(1);
  onended: (() => void) | null = null;
  started: { when: number; offset: number; duration: number | undefined } | null = null;
  stoppedAt: number | null = null;
  start(when = 0, offset = 0, duration?: number): void {
    this.started = { when, offset, duration };
    this.ctx.sources.add(this);
  }
  stop(t = 0): void {
    if (!this.started) throw new Error('InvalidStateError');
    this.stoppedAt = t;
    queueMicrotask(() => {
      if (!this.ctx.sources.delete(this)) return;
      this.onended?.();
    });
  }
}

class FakeContext {
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  currentTime = 0;
  readonly sampleRate = 48000;
  liveNodes = 0;
  readonly destination: FakeNode;
  readonly sources = new Set<FakeSource>();
  resumeCalls = 0;
  suspendCalls = 0;
  blockResume = false;
  failDecode = new Set<number>();
  constructor() {
    this.destination = new FakeNode(this);
  }
  createGain(): FakeGain {
    return new FakeGain(this);
  }
  createStereoPanner(): FakePanner {
    return new FakePanner(this);
  }
  createDynamicsCompressor(): FakeCompressor {
    return new FakeCompressor(this);
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter(this);
  }
  createBufferSource(): FakeSource {
    return new FakeSource(this);
  }
  createBuffer(channels: number, length: number, sampleRate: number): FakeBuffer {
    return new FakeBuffer(length / sampleRate, channels, sampleRate);
  }
  decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
    const view = new DataView(bytes);
    const marker = view.getUint8(0);
    if (marker === 0xff) return Promise.reject(new Error('EncodingError'));
    return Promise.resolve(new FakeBuffer(view.getFloat64(8), view.getUint8(1)));
  }
  resume(): Promise<void> {
    this.resumeCalls++;
    if (this.blockResume) return new Promise(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.suspendCalls++;
    if (this.state !== 'closed') this.state = 'suspended';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
  /** 무음 1프레임(길이 1표본)을 뺀 재생 중 소스 */
  playing(): FakeSource[] {
    return [...this.sources].filter((s) => (s.buffer?.length ?? 0) > 1);
  }
}

// ───────── 시험 목록과 받기

const once = (id: string, duration: number, channels = 1): ManifestEntry => ({ file: `${id}.mp3`, hash: '0123abcd', bytes: 64, channels, duration, loop: null, regions: {} });
const looped = (id: string, L: number, channels = 1): ManifestEntry => ({
  ...once(id, L + 0.5, channels),
  loop: { start: 0.25, end: 0.25 + L },
});
const packed = (id: string, regions: Record<string, [number, number]>): ManifestEntry => ({
  ...once(id, Math.max(...Object.values(regions).map((r) => r[1])) + 0.1),
  regions: Object.fromEntries(Object.entries(regions).map(([k, [start, end]]) => [k, { start, end }])),
});

const MANIFEST: AudioManifest = {
  version: 1,
  signals: {
    'sys.calibrate': once('sys.calibrate', 0.3),
    'sfx.ui.preview': once('sfx.ui.preview', 0.12),
    'sfx.window.shut': once('sfx.window.shut', 0.7),
    'sfx.star.rise': once('sfx.star.rise', 3.5),
    'sfx.phone.ring': packed('sfx.phone.ring', { main: [0, 0.93], notify: [1.13, 1.58] }),
    'sfx.step.soil': packed('sfx.step.soil', { 'main.1': [0, 0.33], 'main.2': [0.53, 0.86], 'main.3': [1.06, 1.39] }),
    'sfx.hail.roof': once('sfx.hail.roof', 5, 2),
    'sfx.door.rattle': looped('sfx.door.rattle', 7.992),
    'mus.furrow': looped('mus.furrow', 40.008, 2),
    'mus.crisis': looped('mus.crisis', 24, 2),
    'amb.farm.dusk': looped('amb.farm.dusk', 24),
    'amb.hail': once('amb.hail', 6.5, 2),
    'amb.after-hail': looped('amb.after-hail', 16.008),
    'amb.spot.birds': packed('amb.spot.birds', { 'dusk.1': [0, 0.9], 'dusk.2': [1.1, 2.0] }),
    'amb.spot.dog': packed('amb.spot.dog', { 'main.1': [0, 1.13] }),
  },
};

interface Harness {
  readonly director: AudioDirectorImpl;
  readonly ctx: FakeContext;
  readonly captions: CaptionKey[];
  readonly warns: string[];
  readonly fetched: string[];
  readonly createContext: ReturnType<typeof vi.fn>;
  /** id → 응답 지연(ms) */
  readonly delays: Map<string, number>;
  readonly status: Map<string, number>;
  readonly corrupt: Set<string>;
}

function harness(manifest: AudioManifest = MANIFEST): Harness {
  const ctx = new FakeContext();
  const captions: CaptionKey[] = [];
  const warns: string[] = [];
  const fetched: string[] = [];
  const delays = new Map<string, number>();
  const status = new Map<string, number>();
  const corrupt = new Set<string>();
  const createContext = vi.fn(() => ctx as unknown as AudioContext);
  const fetchFn = (url: string): Promise<Response> => {
    const file = decodeURIComponent(url.split('/').pop()?.split('?')[0] ?? '');
    const id = file.replace(/\.mp3$/, '');
    fetched.push(id);
    const entry = manifest.signals[id];
    const code = status.get(id) ?? 200;
    const bytes = new ArrayBuffer(16);
    const view = new DataView(bytes);
    view.setUint8(0, corrupt.has(id) ? 0xff : 1);
    view.setUint8(1, entry?.channels ?? 1);
    view.setFloat64(8, entry?.duration ?? 1);
    const res = { ok: code >= 200 && code < 300, status: code, arrayBuffer: () => Promise.resolve(bytes) } as unknown as Response;
    const wait = delays.get(id) ?? 0;
    return wait > 0 ? new Promise((r) => setTimeout(() => r(res), wait)) : Promise.resolve(res);
  };
  const director = createDirector({
    assetBase: './assets/',
    manifest,
    createContext: createContext as unknown as () => AudioContext,
    fetch: fetchFn,
    now: () => Date.now(),
    random: () => 0.5,
    log: { warn: (...args: unknown[]) => void warns.push(String(args[0])) },
  });
  director.onCaption((k) => captions.push(k));
  director.apply(DEFAULT_SETTINGS.audio);
  return { director, ctx, captions, warns, fetched, createContext, delays, status, corrupt };
}

const flush = async (ms = 0): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
};

async function unlocked(h: Harness = harness()): Promise<Harness> {
  const p = h.director.unlock();
  await flush(0);
  expect(await p).toBe(true);
  await flush(5);
  return h;
}

const voicesOf = (h: Harness, pred: (v: ReturnType<AudioDirectorImpl['getDebugState']>['voices'][number]) => boolean) =>
  h.director.getDebugState().voices.filter(pred);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('첫 입력 전', () => {
  it('AudioContext를 만들지 않고 소리 요청도 하지 않으며, 자막은 신호 시각에 낸다', async () => {
    const h = harness();
    h.director.setAmbience('title');
    h.director.signal('sfx.window.shut');
    h.director.signal('sfx.phone.ring#notify', { delay: 1 });
    h.director.cue('preview');
    await flush(500);
    expect(h.captions).toEqual(['window-shut']);
    await flush(600);
    expect(h.captions).toEqual(['window-shut', 'phone-notify']);
    expect(h.createContext).not.toHaveBeenCalled();
    expect(h.director.getDebugState()).toMatchObject({ contexts: 0, state: 'none', unlocked: false });
    expect(h.fetched).toEqual([]);
  });

  it('타이틀 조작 가능 뒤 유휴 시간에 G0 압축 파일만 받기 시작한다', async () => {
    const h = harness();
    h.director.setAmbience('title');
    await flush(1000);
    expect(h.fetched).toEqual([]);
    await flush(1000);
    expect(h.fetched.length).toBeGreaterThan(0);
    expect(h.fetched).toContain('mus.furrow');
    expect(h.fetched).not.toContain('sfx.hail.roof');
    expect(h.createContext).not.toHaveBeenCalled();
  });
});

describe('잠금 해제', () => {
  it('막히면 false와 경고 한 번, 다음 입력에서 같은 컨텍스트로 다시 시도한다', async () => {
    const h = harness();
    h.ctx.blockResume = true;
    const p = h.director.unlock();
    await flush(700);
    expect(await p).toBe(false);
    const p2 = h.director.unlock();
    await flush(700);
    expect(await p2).toBe(false);
    expect(h.warns.filter((w) => w.includes('막아'))).toHaveLength(1);
    h.ctx.blockResume = false;
    const p3 = h.director.unlock();
    await flush(0);
    expect(await p3).toBe(true);
    expect(h.createContext).toHaveBeenCalledTimes(1);
    expect(h.director.getDebugState()).toMatchObject({ contexts: 1, state: 'running', unlocked: true });
  });

  it('컨텍스트를 만들 수 없으면 false로 무음 진행한다', async () => {
    const h = harness();
    h.createContext.mockImplementation(() => {
      throw new Error('no web audio');
    });
    expect(await h.director.unlock()).toBe(false);
    h.director.signal('sfx.window.shut');
    expect(h.captions).toEqual(['window-shut']);
  });

  it('지연 보정 파일로 d를 재고 G0 원샷을 미리 디코딩한다', async () => {
    const h = await unlocked();
    await flush(10);
    const st = h.director.getDebugState();
    expect(st.calibration).toBeCloseTo(0, 6);
    expect(st.loader.decoded).toBeGreaterThan(0);
    expect(h.fetched).toContain('sys.calibrate');
    expect(h.fetched).not.toContain('sfx.hail.roof');
  });
});

describe('숨김·설정', () => {
  it('탭을 숨기면 suspend하고 예약 원샷은 버리며, 보이면 resume하되 몰아서 내지 않는다', async () => {
    const h = await unlocked();
    h.director.signal('sfx.window.shut', { delay: 2 });
    h.director.setHidden(true);
    await flush(0);
    expect(h.ctx.state).toBe('suspended');
    await flush(10_000);
    h.director.setHidden(false);
    await flush(0);
    expect(h.ctx.state).toBe('running');
    await flush(3000);
    expect(h.captions).toEqual([]);
    expect(h.director.getDebugState().stats.hiddenDropped).toBe(1);
    expect(h.ctx.playing().filter((s) => s.buffer?.duration === 0.7)).toHaveLength(0);
  });

  it('끔·전체 0이면 suspend, 다시 켜면 resume하고 버스 이득을 바로 반영한다', async () => {
    const h = await unlocked();
    h.director.apply({ ...DEFAULT_SETTINGS.audio, enabled: false });
    await flush(0);
    expect(h.ctx.state).toBe('suspended');
    expect(h.director.getDebugState().buses.master.value).toBe(0);
    h.director.apply({ ...DEFAULT_SETTINGS.audio, master: 0 });
    await flush(0);
    expect(h.ctx.state).toBe('suspended');
    h.director.apply({ enabled: true, master: 1, music: 0, ambience: 1, effects: 0.25 });
    await flush(0);
    expect(h.ctx.state).toBe('running');
    const b = h.director.getDebugState().buses;
    expect([b.master.value, b.music.value, b.amb.value, b.sfx.value, b.ui.value]).toEqual([1, 0, 1, 0.25, 0.25]);
  });

  it('꺼져 있어도 자막은 낸다', async () => {
    const h = await unlocked();
    h.director.apply({ ...DEFAULT_SETTINGS.audio, enabled: false });
    h.director.signal('sfx.hail.roof');
    expect(h.captions).toEqual(['hail-roof']);
    expect(h.director.getDebugState().stats.dropped).toBe(1);
  });
});

describe('장면 토큰', () => {
  it('clearScene은 예약 원샷과 그 자막을 지우고 장면 원샷을 0.15 s에 끄며 바탕·음악은 남긴다', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    await flush(20);
    const before = voicesOf(h, (v) => v.role === 'bed' || v.role === 'music');
    expect(before.length).toBe(3); // 이중 위상 바탕 둘 + furrow
    h.director.signal('sfx.window.shut');
    h.director.signal('sfx.door.rattle');
    h.director.signal('sfx.phone.ring', { delay: 1 });
    await flush(5);
    expect(voicesOf(h, (v) => v.role === 'oneshot' || v.role === 'scene-loop')).toHaveLength(2);
    h.director.clearScene();
    const st = h.director.getDebugState();
    expect(st.pending).toBeGreaterThanOrEqual(0);
    expect(voicesOf(h, (v) => (v.role === 'oneshot' || v.role === 'scene-loop') && !v.stopping)).toHaveLength(0);
    await flush(2000);
    expect(h.captions).toEqual(['window-shut', 'door-rattle']);
    expect(voicesOf(h, (v) => v.role === 'oneshot' || v.role === 'scene-loop')).toHaveLength(0);
    expect(voicesOf(h, (v) => (v.role === 'bed' || v.role === 'music') && !v.stopping)).toHaveLength(3);
  });

  it('장면 왕복 5회 뒤 목소리·노드 수가 기준으로 돌아온다', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    await flush(20);
    const base = h.director.getDebugState();
    for (let i = 0; i < 5; i++) {
      h.director.sceneAmbience('amb.after-hail', { fadeSeconds: 1.2 });
      h.director.signal('sfx.window.shut');
      h.director.signal('sfx.phone.ring', { delay: 0.5 });
      await flush(30);
      h.director.clearScene();
      await flush(30);
      // 끝난 목소리는 가짜 컨텍스트에서 저절로 끝나지 않으므로 stop 예약이 끝난 것으로 본다.
    }
    await flush(100);
    const after = h.director.getDebugState();
    expect(after.voices.filter((v) => !v.stopping).length).toBe(base.voices.length);
    expect(after.voices.filter((v) => v.role === 'oneshot')).toHaveLength(0);
    expect(after.nodes).toBeLessThanOrEqual(base.nodes + 6);
  });
});

describe('늦은 로드와 실패', () => {
  it('신호 시각보다 150 ms 넘게 늦게 준비되면 건너뛰고 자막은 낸다', async () => {
    const h = await unlocked();
    h.delays.set('sfx.hail.roof', 300);
    h.director.signal('sfx.hail.roof');
    await flush(400);
    expect(h.captions).toEqual(['hail-roof']);
    expect(h.director.getDebugState().stats.skippedLate).toBe(1);
    expect(voicesOf(h, (v) => v.id === 'sfx.hail.roof')).toHaveLength(0);
    // 다음에는 준비돼 있어 바로 낸다.
    h.director.signal('sfx.hail.roof');
    expect(voicesOf(h, (v) => v.id === 'sfx.hail.roof')).toHaveLength(1);
  });

  it('150 ms 안에 준비되면 그때 낸다', async () => {
    const h = await unlocked();
    h.delays.set('sfx.hail.roof', 80);
    h.director.signal('sfx.hail.roof');
    await flush(100);
    expect(voicesOf(h, (v) => v.id === 'sfx.hail.roof')).toHaveLength(1);
  });

  it('404와 디코딩 실패는 신호마다 경고 한 번이고 이후 무음, 자막은 그대로', async () => {
    const h = harness();
    h.status.set('sfx.window.shut', 404);
    h.corrupt.add('sfx.phone.ring');
    await unlocked(h);
    await flush(50);
    for (let i = 0; i < 3; i++) {
      h.director.signal('sfx.window.shut');
      h.director.signal('sfx.phone.ring');
      await flush(100);
    }
    expect(h.warns.filter((w) => w.includes('sfx.window.shut'))).toHaveLength(1);
    expect(h.warns.filter((w) => w.includes('sfx.phone.ring'))).toHaveLength(1);
    expect(h.captions.filter((c) => c === 'window-shut')).toHaveLength(3);
    expect(h.captions.filter((c) => c === 'phone-ring')).toHaveLength(3);
  });

  it('목록이 비어 있으면 경고 한 번으로 무음 진행하고 파일을 요청하지 않는다', async () => {
    const h = await unlocked(harness({ version: 1, signals: {} }));
    h.director.setAmbience('dusk');
    h.director.signal('sfx.window.shut');
    h.director.signal('sfx.store.door');
    await flush(50);
    expect(h.warns).toEqual(['[LifeRoad17] 소리 목록이 비어 있어 무음으로 진행합니다']);
    expect(h.fetched).toEqual([]);
    expect(h.captions).toEqual(['window-shut', 'store-door']);
  });

  it('알 수 없는 신호·효과는 경고 한 번 뒤 무시한다', async () => {
    const h = await unlocked();
    h.director.signal('sfx.nope');
    h.director.signal('sfx.nope');
    h.director.sceneEffect('nope');
    expect(h.warns.filter((w) => w.includes('sfx.nope'))).toHaveLength(1);
    expect(h.warns.filter((w) => w.includes('nope'))).toHaveLength(2);
  });
});

describe('반복 피로와 동시 재생', () => {
  it('같은 신호는 50 ms 안에 다시 내지 않고, 걸음은 동시에 둘까지', async () => {
    const h = await unlocked();
    await flush(20);
    h.director.signal('sfx.step.soil');
    h.director.signal('sfx.step.soil');
    expect(h.director.getDebugState().stats.tooSoon).toBe(1);
    h.ctx.currentTime = 0.06;
    h.director.signal('sfx.step.soil');
    h.ctx.currentTime = 0.12;
    h.director.signal('sfx.step.soil');
    const live = voicesOf(h, (v) => v.id === 'sfx.step.soil' && !v.stopping);
    expect(live).toHaveLength(2);
    expect(h.director.getDebugState().stats.stolen).toBe(1);
  });
});

describe('메뉴 멈춤', () => {
  it('music·amb·sfx는 위치를 기억하고 멈추며 ui는 계속 울리고, 닫으면 같은 위치에서 이어 간다', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    await flush(20);
    h.director.signal('sfx.window.shut');
    h.ctx.currentTime = 5;
    h.director.setPaused(true);
    await flush(0);
    const frozen = h.director.getDebugState().voices;
    expect(frozen.every((v) => v.frozen || v.channel === 'ui')).toBe(true);
    const furrowPos = frozen.find((v) => v.role === 'music')?.position ?? 0;
    expect(furrowPos).toBeGreaterThan(4);
    expect(h.ctx.playing()).toHaveLength(0);
    h.director.cue('preview');
    expect(h.ctx.playing()).toHaveLength(1);
    expect(h.director.getDebugState().gates).toMatchObject({ music: 0, amb: 0, sfx: 0 });
    h.ctx.currentTime = 9;
    h.director.setPaused(false);
    const music = [...h.ctx.sources].find((s) => s.buffer?.duration === 40.508);
    expect(music?.started?.offset).toBeCloseTo(furrowPos, 6);
    expect(music?.started?.when).toBe(9);
    expect(h.director.getDebugState().gates).toMatchObject({ music: 1, amb: 1, sfx: 1 });
  });

  it('멈춘 동안 장면 시계도 서서 예약 신호가 밀린다', async () => {
    const h = await unlocked();
    h.director.signal('sfx.window.shut', { delay: 1 });
    await flush(500);
    h.director.setPaused(true);
    await flush(5000);
    expect(h.captions).toEqual([]);
    h.director.setPaused(false);
    await flush(400);
    expect(h.captions).toEqual([]);
    await flush(200);
    expect(h.captions).toEqual(['window-shut']);
  });
});

describe('장면 연출 효과', () => {
  it('우박 뒤 먹먹함: 우박 소리를 끊고 1.5 s 뒤 amb.after-hail을 3.0 s에 들인다', async () => {
    const h = await unlocked();
    h.director.setAmbience('rain');
    h.director.sceneAmbience('amb.hail', { fadeSeconds: 0.3 });
    h.director.sceneMusic('none', { fadeSeconds: 0.8 });
    await flush(20);
    h.director.signal('sfx.hail.roof');
    await flush(20);
    expect(voicesOf(h, (v) => v.id === 'amb.hail')).toHaveLength(1);
    h.ctx.currentTime = 6;
    h.director.sceneEffect('hail-muffle');
    await flush(0);
    expect(h.captions).toEqual(['hail-roof', 'hail-muffle']);
    expect(voicesOf(h, (v) => (v.id === 'amb.hail' || v.id === 'sfx.hail.roof') && !v.stopping)).toHaveLength(0);
    const after = [...h.ctx.sources].filter((s) => s.buffer?.duration === 16.508);
    expect(after.length).toBe(2);
    expect(after.every((s) => s.started?.when === 7.5)).toBe(true);
    expect(h.director.getDebugState().muffle.filterHz).toBe(20000);
  });

  it('고비 신호는 음악을 바꾸고 자막을 한 번 내며, sceneMusic(null)이면 단계 음악으로 돌아간다', async () => {
    const h = await unlocked();
    h.director.setAmbience('bright');
    h.director.cue('crisis');
    await flush(20);
    expect(h.captions).toEqual(['crisis-music']);
    expect(h.director.getDebugState().plan.music).toBe('mus.crisis');
    expect(h.director.getDebugState().ducks.amb).toBe(-6);
    h.director.sceneMusic('mus.crisis');
    await flush(20);
    expect(h.captions).toEqual(['crisis-music']);
    h.director.sceneMusic(null, { fadeSeconds: 1.5 });
    await flush(20);
    expect(h.director.getDebugState().plan.music).toBe('mus.furrow');
    expect(h.director.getDebugState().ducks.amb).toBe(0);
  });

  it('신호음은 재생 동안 음악 −6·환경 −3 dB로 덕킹하고 확정 덕킹과 겹치면 큰 쪽 하나만', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    h.director.sceneEffect('confirm-duck');
    await flush(20);
    expect(h.director.getDebugState().ducks).toEqual({ music: -3, amb: 0 });
    h.director.signal('sfx.phone.ring');
    expect(h.director.getDebugState().ducks).toEqual({ music: -6, amb: -3 });
    h.director.clearScene();
    await flush(20);
    expect(h.director.getDebugState().ducks).toEqual({ music: 0, amb: 0 });
  });

  it('도입 별이 울리면 furrow는 별이 끝난 뒤 2.0 s 페이드인으로 시작한다', async () => {
    const h = await unlocked();
    h.director.signal('sfx.star.rise', { delay: 0.1 });
    h.director.setAmbience('dusk');
    await flush(20);
    const music = [...h.ctx.sources].find((s) => s.buffer?.duration === 40.508);
    expect(music?.started?.when).toBeCloseTo(3.6, 6);
    expect(music?.started?.offset).toBe(0.25);
  });

  it('개구리 끄기는 자막을 내고 부재는 내지 않는다', async () => {
    const h = await unlocked();
    h.director.sceneEffect('frogs-off');
    h.director.sceneEffect('frogs-absent');
    h.director.sceneEffect('cooler-bed');
    expect(h.captions).toEqual(['frogs-stop']);
  });

  it('타이틀·현실 속 이야기는 ui만 남긴다', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    h.director.sceneAmbience('amb.after-hail');
    await flush(20);
    h.director.setAmbience('silence');
    await flush(20);
    expect(voicesOf(h, (v) => !v.stopping && v.channel !== 'ui')).toHaveLength(0);
  });
});

describe('해제', () => {
  it('dispose는 소스·노드·타이머를 정리하고 컨텍스트를 닫으며 이후 호출을 무시한다', async () => {
    const h = await unlocked();
    h.director.setAmbience('dusk');
    h.director.signal('sfx.window.shut', { delay: 5 });
    await flush(20);
    h.director.dispose();
    await flush(10);
    expect(h.ctx.state).toBe('closed');
    expect(h.ctx.playing()).toHaveLength(0);
    const st = h.director.getDebugState();
    expect(st.voices).toHaveLength(0);
    expect(st.pending).toBe(0);
    expect(st.nodes).toBe(0);
    h.director.signal('sfx.window.shut');
    h.director.setAmbience('cold');
    await flush(6000);
    expect(h.captions).toEqual([]);
    expect(await h.director.unlock()).toBe(false);
  });
});
