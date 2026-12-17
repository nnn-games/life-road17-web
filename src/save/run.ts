// 진행 중인 한 판의 저장 형식과 검사. 읽은 값은 ID·범위·버전과 기록 간 일관성을 모두 확인한 뒤에만 복원한다.
import { findEvent, getStory, knownFlags, randomSlotIndices, slotCandidates, slotCount } from '../data/index.ts';
import type { ChoiceIndex, Quad, StoryData } from '../data/types.ts';
import { isSeed } from '../game/rng.ts';
import type { LogEntry, PendingWindow, RunState, WorkRecord } from '../game/types.ts';

export const RUN_VERSION = 1;

/** 저장 본문. 결말에 닿은 판은 저장하지 않는다(결말 기록 후 지운다). */
export interface SavedRun {
  readonly v: typeof RUN_VERSION;
  readonly story: number;
  readonly savedAt: number;
  readonly run: RunState;
}

export type RunInvalidReason =
  | 'not-object'
  | 'version'
  | 'story'
  | 'seed'
  | 'events'
  | 'step'
  | 'stats'
  | 'flags'
  | 'log'
  | 'rest'
  | 'work'
  | 'pending'
  | 'ended'
  | 'consistency';

export type RunValidation = { ok: true; saved: SavedRun } | { ok: false; reason: RunInvalidReason; detail: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, min = -Infinity, max = Infinity): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isQuad = (v: unknown, min: number, max: number): v is Quad =>
  Array.isArray(v) && v.length === 4 && v.every((x) => isInt(x, min, max));
const isStats = (v: unknown): v is Quad => isQuad(v, 0, 100);
const isDelta = (v: unknown): v is Quad => isQuad(v, -100, 100);
const isUnit = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

class Invalid extends Error {
  readonly reason: RunInvalidReason;
  readonly detail: string;
  constructor(reason: RunInvalidReason, detail: string) {
    super(`${reason}: ${detail}`);
    this.reason = reason;
    this.detail = detail;
  }
}
const fail = (reason: RunInvalidReason, detail: string): never => {
  throw new Invalid(reason, detail);
};

function readLog(raw: unknown, events: readonly string[], story: StoryData): LogEntry[] {
  if (!Array.isArray(raw)) return fail('log', 'not-array');
  const total = slotCount(story);
  return raw.map((e, i): LogEntry => {
    const where = `log[${i}]`;
    if (!isObj(e)) return fail('log', `${where} not-object`);
    if (!isInt(e.n, 1, total)) return fail('log', `${where}.n`);
    if (!isDelta(e.applied) || !isStats(e.after)) return fail('log', `${where} applied/after`);
    const eventId = events[e.n - 1];
    if (eventId === undefined) return fail('log', `${where}.n`);
    switch (e.kind) {
      case 'choice': {
        if (e.eventId !== eventId || !isInt(e.index, 0, 2)) return fail('log', `${where} event/index`);
        const choice = findEvent(story, eventId)?.choices[e.index as ChoiceIndex];
        if (!choice) return fail('log', `${where} choice`);
        const riskOk = choice.risk ? e.risk === 'ok' || e.risk === 'fail' : e.risk === null;
        if (!riskOk || (e.flag ?? null) !== (choice.set ?? null) || e.rest !== (choice.rest === true) || e.bond !== (choice.bond === true)) {
          return fail('log', `${where} does not match story data`);
        }
        if (typeof e.label !== 'string' || typeof e.result !== 'string' || typeof e.changed !== 'boolean' || !isDelta(e.raw)) {
          return fail('log', `${where} fields`);
        }
        return {
          kind: 'choice',
          n: e.n,
          eventId,
          index: e.index as ChoiceIndex,
          label: e.label,
          changed: e.changed,
          risk: e.risk as 'ok' | 'fail' | null,
          result: e.result,
          raw: e.raw,
          applied: e.applied,
          after: e.after,
          flag: choice.set ?? null,
          rest: e.rest,
          bond: e.bond,
        };
      }
      case 'enter': {
        const enter = findEvent(story, String(e.eventId))?.enter.find((x) => x.if === e.flag);
        if (e.eventId !== eventId || !enter || e.note !== enter.note || !isDelta(e.raw)) return fail('log', `${where} enter`);
        return { kind: 'enter', n: e.n, eventId, flag: enter.if, note: enter.note, raw: e.raw, applied: e.applied, after: e.after };
      }
      case 'work': {
        if (e.eventId !== story.work.eventId || e.eventId !== eventId) return fail('log', `${where} work event`);
        if (!isUnit(e.accuracy) || typeof e.skipped !== 'boolean' || !isInt(e.reward, 0, 5)) return fail('log', `${where} work fields`);
        return {
          kind: 'work',
          n: e.n,
          eventId,
          title: story.work.title,
          accuracy: e.accuracy,
          skipped: e.skipped,
          reward: e.reward,
          applied: e.applied,
          after: e.after,
        };
      }
      case 'rest': {
        if (!isUnit(e.accuracy) || typeof e.skipped !== 'boolean' || !isInt(e.reward, 3, 8)) return fail('log', `${where} rest fields`);
        if (e.bonusIdx !== null && !isInt(e.bonusIdx, 0, 3)) return fail('log', `${where} rest bonus`);
        return {
          kind: 'rest',
          n: e.n,
          title: story.rest.title,
          accuracy: e.accuracy,
          skipped: e.skipped,
          reward: e.reward,
          bonusIdx: e.bonusIdx as number | null,
          applied: e.applied,
          after: e.after,
        };
      }
      default:
        return fail('log', `${where}.kind`);
    }
  });
}

function readRun(raw: unknown, storyId: number): RunState {
  if (!isObj(raw)) return fail('not-object', 'run');
  if (raw.storyId !== storyId) return fail('story', String(raw.storyId));
  const story = getStory(storyId);
  const total = slotCount(story);
  if (!isSeed(raw.seed)) return fail('seed', String(raw.seed));
  const events = raw.events;
  if (!Array.isArray(events) || events.length !== total || !events.every((id, i) => slotCandidates(story, i).includes(id))) {
    return fail('events', JSON.stringify(events));
  }
  if (!isInt(raw.step, 0, total - 1)) return fail(raw.step === total ? 'ended' : 'step', String(raw.step));
  if (raw.ending !== null) return fail('ended', 'ending');
  if (!isStats(raw.stats)) return fail('stats', JSON.stringify(raw.stats));
  const flags = raw.flags;
  const known = knownFlags(story);
  if (!Array.isArray(flags) || !flags.every((f) => typeof f === 'string' && known.has(f)) || new Set(flags).size !== flags.length) {
    return fail('flags', JSON.stringify(flags));
  }
  if (!isInt(raw.rngCalls, 0)) return fail('consistency', 'rngCalls');
  const log = readLog(raw.log, events, story);
  const rest = raw.rest;
  if (!isObj(rest) || !isInt(rest.count, 0) || typeof rest.offered !== 'boolean') return fail('rest', JSON.stringify(rest));
  const work = raw.work;
  if (!isObj(work)) return fail('work', 'not-object');
  const workOut: Record<string, WorkRecord> = {};
  for (const [id, w] of Object.entries(work)) {
    if (id !== story.work.eventId || !isObj(w) || !isUnit(w.accuracy) || typeof w.skipped !== 'boolean' || !isInt(w.reward, 0, 5)) {
      return fail('work', id);
    }
    workOut[id] = { accuracy: w.accuracy, skipped: w.skipped, reward: w.reward };
  }
  const pending = raw.pending;
  if (!Array.isArray(pending) || pending.length > 2) return fail('pending', 'not-array');
  const pendingOut: PendingWindow[] = pending.map((p) => {
    if (isObj(p) && p.kind === 'rest' && rest.offered) return { kind: 'rest' };
    if (isObj(p) && p.kind === 'work' && p.eventId === story.work.eventId && p.eventId === events[raw.step as number] && !workOut[p.eventId]) {
      return { kind: 'work', eventId: p.eventId };
    }
    return fail('pending', JSON.stringify(p));
  });

  // 기록 사이의 일관성. 하나라도 어긋나면 손으로 고친 값이거나 손상이다.
  const choices = log.filter((e) => e.kind === 'choice');
  if (choices.length !== raw.step || choices.some((c, i) => c.n !== i + 1)) return fail('consistency', 'choice count');
  const logFlags = new Set(choices.flatMap((c) => (c.flag ? [c.flag] : [])));
  if (logFlags.size !== flags.length || !flags.every((f) => logFlags.has(f))) return fail('consistency', 'flags');
  const risks = choices.filter((c) => c.risk !== null).length;
  if (raw.rngCalls !== randomSlotIndices(story).length + risks) return fail('consistency', 'rngCalls');
  if (rest.count !== choices.filter((c) => c.rest).length) return fail('consistency', 'rest count');
  const sum = [...story.start] as number[];
  for (const e of log) e.applied.forEach((v, j) => (sum[j] = (sum[j] ?? 0) + v));
  if (!sum.every((v, j) => v === (raw.stats as Quad)[j])) return fail('consistency', 'stats');
  const workLogs = log.filter((e) => e.kind === 'work');
  if (workLogs.length !== Object.keys(workOut).length) return fail('consistency', 'work');

  return {
    storyId,
    seed: raw.seed,
    rngCalls: raw.rngCalls,
    events: [...events] as string[],
    step: raw.step,
    stats: raw.stats,
    flags: [...flags] as string[],
    log,
    rest: { count: rest.count, offered: rest.offered },
    work: workOut,
    pending: pendingOut,
    ending: null,
  };
}

/** 저장 본문을 검사한다. 통과하면 알 수 없는 키를 버린 새 객체를 돌려준다. */
export function validateSavedRun(raw: unknown, storyId = 2): RunValidation {
  try {
    if (!isObj(raw)) return fail('not-object', typeof raw);
    if (raw.v !== RUN_VERSION) return fail('version', String(raw.v));
    if (raw.story !== storyId) return fail('story', String(raw.story));
    const savedAt = isInt(raw.savedAt, 0) ? raw.savedAt : 0;
    return { ok: true, saved: { v: RUN_VERSION, story: storyId, savedAt, run: readRun(raw.run, storyId) } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, reason: error.reason, detail: error.detail };
    throw error;
  }
}
