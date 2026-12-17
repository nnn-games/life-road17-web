// 소리 연출의 순수 규칙. AudioContext 없이 시험한다(src/audio/rules.test.ts).
// 덕킹 합성, 신호별 동시 재생·50 ms 제한, 장면 토큰 예약, 늦은 로드 판정, 구간 선택, 지연 보정, 장면 조합 해석, 불러오기 묶음.
import type { AmbienceId } from '../app/contracts.ts';
import {
  AMBIENCE,
  COOLER_BED,
  CUES,
  DUCK_CONFIRM,
  GROUP_ORDER,
  LATE_LIMIT_SECONDS,
  MIN_REPEAT_SECONDS,
  NONE_ID,
  VARY_GAIN_DB,
  VARY_RATE,
  type Channel,
  type DuckSpec,
  type LoadGroup,
} from './cues.ts';
import type { ManifestEntry } from './manifest.ts';

export const dbToGain = (db: number): number => Math.pow(10, db / 20);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

// ───────── 신호 ID

export interface SignalRef {
  readonly base: string;
  /** `#이름`. 없으면 null */
  readonly region: string | null;
}

export function parseSignalId(id: string): SignalRef {
  const hash = id.indexOf('#');
  if (hash < 0) return { base: id, region: null };
  const region = id.slice(hash + 1);
  return { base: id.slice(0, hash), region: region.length ? region : null };
}

// ───────── 덕킹: 겹치면 가장 큰 감쇠 하나만 적용한다(2절)

export interface DuckSource extends DuckSpec {
  readonly key: string;
}

export type DuckBus = 'music' | 'amb';

export interface DuckLevel {
  /** 현재 목표(dB, 0 이하) */
  readonly db: number;
  /** 지금 목표를 정한 계기의 복귀 시간(s) */
  readonly release: number;
}

export interface DuckMove extends DuckLevel {
  readonly changed: boolean;
  /** 이번 변화에 쓸 시간(s). 깊어지면 새 계기의 공격, 얕아지면 앞 계기의 복귀 */
  readonly time: number;
}

export const DUCK_IDLE: DuckLevel = { db: 0, release: 0.6 };

/** 한 버스의 가장 큰 감쇠와 그 계기 */
export function strongestDuck(sources: Iterable<DuckSource>, bus: DuckBus): { db: number; source: DuckSource | null } {
  let db = 0;
  let source: DuckSource | null = null;
  for (const s of sources) {
    const v = Math.min(0, s[bus]);
    if (v < db || (v === db && v < 0 && source !== null && s.release > source.release)) {
      db = v;
      source = s;
    }
  }
  return { db, source };
}

export function duckStep(prev: DuckLevel, sources: Iterable<DuckSource>, bus: DuckBus): DuckMove {
  const { db, source } = strongestDuck(sources, bus);
  const release = source ? source.release : prev.release;
  if (Math.abs(db - prev.db) < 1e-9) return { db: prev.db, release, changed: false, time: 0 };
  if (db < prev.db) return { db, release, changed: true, time: source ? source.attack : 0.05 };
  return { db, release, changed: true, time: prev.release };
}

// ───────── 동시 재생과 50 ms 제한(6절 9, 2절 표)

export interface GateVoice {
  readonly vid: number;
  /** 신호 ID(`#이름` 없이) */
  readonly cue: string;
  readonly channel: Channel;
  /** 시작 시각(s) */
  readonly started: number;
  /** 원샷만 빼앗을 수 있다. 장면 계획의 바탕·층·음악은 false */
  readonly stealable: boolean;
}

export type Admit =
  | { readonly ok: true; readonly steal: readonly number[] }
  | { readonly ok: false; readonly reason: 'too-soon' | 'cue-full' | 'channel-full' };

/**
 * 새 원샷을 받을지 정한다. 같은 신호(구간 포함 ID)가 50 ms 안이면 거절한다. 신호별·채널별 상한을 넘으면
 * 가장 오래된 원샷을 빼앗고, 빼앗을 것이 없으면 거절한다.
 */
export class VoiceGate {
  private readonly last = new Map<string, number>();
  private readonly minInterval: number;

  constructor(minInterval: number = MIN_REPEAT_SECONDS) {
    this.minInterval = minInterval;
  }

  check(active: readonly GateVoice[], key: string, cue: string, channel: Channel, now: number, cueMax: number, channelMax: number): Admit {
    const prev = this.last.get(key);
    if (prev !== undefined && now - prev < this.minInterval - 1e-9) return { ok: false, reason: 'too-soon' };
    const steal: number[] = [];
    const byAge = (a: GateVoice, b: GateVoice): number => a.started - b.started || a.vid - b.vid;
    const same = active.filter((v) => v.cue === cue).sort(byAge);
    if (same.length >= cueMax) {
      const need = same.length - cueMax + 1;
      const victims = same.filter((v) => v.stealable);
      if (victims.length < need) return { ok: false, reason: 'cue-full' };
      for (const v of victims.slice(0, need)) steal.push(v.vid);
    }
    const inChannel = active.filter((v) => v.channel === channel && !steal.includes(v.vid)).sort(byAge);
    if (inChannel.length >= channelMax) {
      const need = inChannel.length - channelMax + 1;
      const victims = inChannel.filter((v) => v.stealable);
      if (victims.length < need) return { ok: false, reason: 'channel-full' };
      for (const v of victims.slice(0, need)) steal.push(v.vid);
    }
    return { ok: true, steal };
  }

  note(key: string, now: number): void {
    this.last.set(key, now);
  }

  reset(): void {
    this.last.clear();
  }
}

// ───────── 장면 토큰과 예약(6절 6)

export interface Pending<T> {
  readonly due: number;
  /** 장면 토큰. null이면 장면과 무관(ui) */
  readonly token: number | null;
  readonly seq: number;
  readonly value: T;
}

/** 시각 순서 예약 목록. 시각은 장면 시계(s)로 쓴다. */
export class PendingQueue<T> {
  private items: Pending<T>[] = [];
  private seq = 0;

  add(value: T, due: number, token: number | null): void {
    const item: Pending<T> = { due, token, seq: this.seq++, value };
    let i = this.items.length;
    while (i > 0 && (this.items[i - 1] as Pending<T>).due > due) i--;
    this.items.splice(i, 0, item);
  }

  /** now + lookahead까지 도래한 항목을 꺼낸다(시각 순). */
  takeDue(now: number, lookahead = 0): Pending<T>[] {
    let n = 0;
    while (n < this.items.length && (this.items[n] as Pending<T>).due <= now + lookahead) n++;
    return n ? this.items.splice(0, n) : [];
  }

  /** 장면 토큰이 있는 항목(장면 원샷)을 모두 지운다. 지운 수 */
  dropScene(): number {
    return this.dropWhere((p) => p.token !== null);
  }

  dropWhere(pred: (p: Pending<T>) => boolean): number {
    const before = this.items.length;
    this.items = this.items.filter((p) => !pred(p));
    return before - this.items.length;
  }

  clear(): number {
    const n = this.items.length;
    this.items = [];
    return n;
  }

  get size(): number {
    return this.items.length;
  }

  get nextDue(): number | null {
    return this.items[0]?.due ?? null;
  }
}

/** 장면 토큰. clearScene마다 올리고, 예약·재생 중 원샷은 만든 때의 토큰을 지닌다. */
export class SceneTokens {
  private value = 1;

  get current(): number {
    return this.value;
  }

  next(): number {
    this.value += 1;
    return this.value;
  }

  /** null(장면과 무관)이거나 현재 토큰이면 참 */
  isCurrent(token: number | null): boolean {
    return token === null || token === this.value;
  }
}

// ───────── 늦은 로드(6절 7)

/** 신호 시각(due)보다 limit 넘게 늦게 준비되면 원샷을 건너뛴다. */
export function lateDecision(due: number, readyAt: number, limit: number = LATE_LIMIT_SECONDS): 'play' | 'skip' {
  return readyAt - due <= limit + 1e-9 ? 'play' : 'skip';
}

// ───────── 구간 선택과 지연 보정(5절)

/** 요청 구간에 맞는 이름들. 구간 없이 부르면 `main`·`main.*`, 없으면 첫 구간. 구간이 없는 파일은 빈 배열 */
export function regionCandidates(entry: ManifestEntry, region: string | null): string[] {
  const names = Object.keys(entry.regions);
  if (!names.length) return [];
  const want = region ?? 'main';
  const found = names.filter((n) => n === want || n.startsWith(`${want}.`));
  if (found.length || region !== null) return found;
  return names.slice(0, 1);
}

/** 변형 무작위. 둘 이상이면 바로 앞 변형을 피한다. */
export function pickVariant(cands: readonly string[], last: string | undefined, rand: () => number): string | undefined {
  if (cands.length <= 1) return cands[0];
  const pool = last !== undefined && cands.includes(last) ? cands.filter((c) => c !== last) : [...cands];
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

export interface PlayWindow {
  /** 버퍼 안 시작(s). 지연 보정 포함 */
  readonly offset: number;
  /** 재생 길이(s). null이면 파일 끝까지 */
  readonly duration: number | null;
  /** 고른 구간 이름. 구간 없는 파일이면 null */
  readonly region: string | null;
}

/**
 * 한 번 재생할 범위. 구간 시작에 디코더 지연 d를 더한다. 없는 구간을 부르면 null.
 */
export function playWindow(
  entry: ManifestEntry,
  region: string | null,
  calib: number,
  rand: () => number,
  last?: string,
): PlayWindow | null {
  const names = Object.keys(entry.regions);
  if (!names.length) {
    if (region !== null && region !== 'main') return null;
    return { offset: Math.max(0, calib), duration: null, region: null };
  }
  const name = pickVariant(regionCandidates(entry, region), last, rand);
  if (name === undefined) return null;
  const r = entry.regions[name];
  if (!r) return null;
  return { offset: Math.max(0, r.start + calib), duration: r.end - r.start, region: name };
}

/** 보정 파일의 충격 위치(0.100 s) */
export const CALIBRATE_IMPULSE = 0.1;

/** 디코딩한 보정 파일에서 충격 위치 차이 d(s)를 잰다. 찾지 못하거나 ±80 ms를 넘으면 0 */
export function calibrationOffset(samples: ArrayLike<number>, sampleRate: number): number {
  let peak = 0;
  let index = -1;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i] as number);
    if (v > peak) {
      peak = v;
      index = i;
    }
  }
  if (index < 0 || peak < 0.05 || !(sampleRate > 0)) return 0;
  const d = index / sampleRate - CALIBRATE_IMPULSE;
  return Math.abs(d) > 0.08 ? 0 : d;
}

/** 반복 피로 방지 흔들림 */
export function varyParams(rand: () => number): { rate: number; gainDb: number } {
  return { rate: 1 + (rand() * 2 - 1) * VARY_RATE, gainDb: (rand() * 2 - 1) * VARY_GAIN_DB };
}

/** 팬 자동화 경로의 t(0~1) 위치 값(선형 보간) */
export function sweepAt(path: readonly number[], t: number): number {
  if (!path.length) return 0;
  if (path.length === 1) return path[0] as number;
  const x = clamp(t, 0, 1) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(x));
  const a = path[i] as number;
  const b = path[i + 1] as number;
  return a + (b - a) * (x - i);
}

// ───────── 장면 조합(3절)

export type FrogsState = 'on' | 'off' | 'absent';

export interface MixState {
  readonly base: AmbienceId | null;
  /** 장면 환경 덮어쓰기. null 없음, 'none' 비움 */
  readonly sceneAmb: string | null;
  /** 장면 음악 덮어쓰기. null 없음, 'none' 비움 */
  readonly sceneMus: string | null;
  /** 앱 신호(고비·숨은 결말)의 음악 덮어쓰기. 단계 기본이 바뀌거나 sceneMusic(null)이면 풀린다. */
  readonly cueMusic: string | null;
  readonly frogs: FrogsState;
  readonly cooler: boolean;
  readonly confirmDuck: boolean;
}

export const EMPTY_MIX: MixState = {
  base: null,
  sceneAmb: null,
  sceneMus: null,
  cueMusic: null,
  frogs: 'on',
  cooler: false,
  confirmDuck: false,
};

export interface PlanLayer {
  readonly id: string;
  readonly gainDb: number;
}

export interface MixPlan {
  readonly bed: string | null;
  readonly layers: readonly PlanLayer[];
  readonly music: string | null;
  /** 바탕·음악·확정이 거는 덕킹(신호음 덕킹은 재생 중에 따로 더한다) */
  readonly ducks: readonly DuckSource[];
}

export const SILENT_PLAN: MixPlan = { bed: null, layers: [], music: null, ducks: [] };

/** 단계 기본 + 장면 덮어쓰기 + 효과 → 지금 깔릴 바탕·층·음악·덕킹 */
export function resolveMix(s: MixState): MixPlan {
  const def = s.base ? AMBIENCE[s.base] : undefined;
  if (!def || def.silent) return SILENT_PLAN;
  const bed = s.sceneAmb === null ? def.bed : s.sceneAmb === NONE_ID ? null : s.sceneAmb;
  const layers: PlanLayer[] =
    s.sceneAmb === null
      ? (def.layers ?? []).filter((l) => l.tag !== 'frogs' || s.frogs === 'on').map((l) => ({ id: l.id, gainDb: l.gainDb }))
      : [];
  if (s.cooler) layers.push({ id: COOLER_BED.id, gainDb: COOLER_BED.gainDb });
  const music = s.sceneMus !== null ? (s.sceneMus === NONE_ID ? null : s.sceneMus) : (s.cueMusic ?? def.music);
  const ducks: DuckSource[] = [];
  const bedDuck = bed ? CUES[bed]?.bed?.duck : undefined;
  if (bed && bedDuck) ducks.push({ key: `bed:${bed}`, ...bedDuck });
  const musicDuck = music ? CUES[music]?.music?.duck : undefined;
  if (music && musicDuck) ducks.push({ key: `music:${music}`, ...musicDuck });
  if (s.confirmDuck) ducks.push({ key: 'confirm', ...DUCK_CONFIRM });
  return { bed, layers, music, ducks };
}

export interface MusicTransition {
  /** 앞 음악 페이드아웃(s) */
  readonly fadeOut: number;
  /** 새 음악 시작 지연(s). 고비·결말은 앞 음악이 다 줄어든 뒤 */
  readonly startDelay: number;
  readonly fadeIn: number;
}

/**
 * 음악 바꾸기. explicit는 호출이 준 fadeSeconds, baseFade는 단계 기본 교차 시간.
 * prevAudible: 앞 음악이 실제로 울리고 있는지(없으면 기다리지 않는다).
 */
export function musicTransition(next: string | null, prevAudible: boolean, explicit: number | null, baseFade: number): MusicTransition {
  const spec = next ? CUES[next]?.music : undefined;
  const fadeOut = explicit ?? spec?.prevFadeOut ?? baseFade;
  const fadeIn = explicit ?? spec?.fadeIn ?? 1.0;
  const startDelay = spec?.afterPrev && prevAudible ? fadeOut : 0;
  return { fadeOut, startDelay, fadeIn };
}

// ───────── 불러오기 묶음(6절 8)

/** 지금 묶음과 다음 묶음 */
export function groupsToKeep(hint: number): Set<LoadGroup> {
  const out = new Set<LoadGroup>();
  for (const i of [hint, hint + 1]) {
    const g = GROUP_ORDER[i];
    if (g) out.add(g);
  }
  return out;
}

/** 묶음의 모든 신호(압축 상태로 받을 대상) */
export function groupIds(groups: ReadonlySet<LoadGroup>): string[] {
  return Object.entries(CUES)
    .filter(([, c]) => groups.has(c.group))
    .map(([id]) => id);
}

/** 미리 디코딩할 신호: 공용 묶음과 주어진 묶음의 원샷·구간 묶음(큰 음악·바탕은 요청될 때) */
export function eagerDecodeIds(groups: ReadonlySet<LoadGroup>): string[] {
  return Object.entries(CUES)
    .filter(([, c]) => c.playable !== false && c.decode !== 'on-demand' && (c.shared || groups.has(c.group)))
    .map(([id]) => id);
}

/** 놓지 않을 신호: 공용 묶음 + 지금·다음 묶음의 미리 디코딩 대상 */
export function keepDecodedIds(hint: number): Set<string> {
  const keep = new Set(eagerDecodeIds(groupsToKeep(hint)));
  for (const [id, c] of Object.entries(CUES)) if (c.shared) keep.add(id);
  return keep;
}
