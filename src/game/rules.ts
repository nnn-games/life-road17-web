// 한 판의 판정. 원작 stageRun·choiceView·clampStats·stageEnding·choose·afterChoose의 순서를 따른다.
// DOM·Three.js·저장소에 접근하지 않으며 입력 상태를 바꾸지 않는다.
import { getEvent, getStory, slotCount, slotCandidates } from '../data/index.ts';
import type { ChoiceData, ChoiceIndex, EventData, Quad, StoryData } from '../data/types.ts';
import { drawAt, normalizeSeed } from './rng.ts';
import type {
  ChoiceLog,
  ChoiceView,
  ConfirmOutcome,
  EndingResult,
  EnterLog,
  PendingWindow,
  RiskOutcome,
  RuleResult,
  RunState,
  Stats,
} from './types.ts';

/** 두 번째 자원(쉼 보상 대상)의 위치 */
export const REST_RESOURCE = 1;
/** 쉼 표시 한 번으로 쉼표가 열리는 두 번째 자원의 상한 = 한계 + 25(02는 35) */
export const REST_BODY_MARGIN = 25;

export interface NewRunOptions {
  readonly storyId?: number;
  /**
   * 돌발 묶음마다 고정할 사건 ID(칸 순서). 시험·수업 비교용이다.
   * 고정해도 묶음마다 난수 한 번을 소비해 확률 판정의 위치는 같게 둔다.
   */
  readonly events?: readonly string[];
}

export interface ConfirmOptions {
  /** 미니게임 사용 여부. 끄면 일·쉼 창과 보상이 모두 생략된다. 기본 true(시제품 기본값) */
  readonly minigames?: boolean;
  /** 확률 판정 값을 대신 공급한다(시험용). 호출 수는 그대로 센다. */
  readonly draw?: () => number;
}

const isIndex = (i: number): i is ChoiceIndex => i === 0 || i === 1 || i === 2;

export function clampStats(s: Stats, d: Quad): Stats {
  return s.map((v, j) => Math.max(0, Math.min(100, v + (d[j] ?? 0)))) as unknown as Stats;
}

export function diffStats(after: Stats, before: Stats): Quad {
  return after.map((v, j) => v - (before[j] ?? 0)) as unknown as Quad;
}

/** 가장 낮은 자원의 위치. 같으면 앞 항목(시제품 lowestIdx). */
export function lowestIndex(s: Stats): number {
  let k = 0;
  s.forEach((v, i) => {
    if (v < (s[k] ?? 0)) k = i;
  });
  return k;
}

/** 한 자원에 n을 더한다(0~100 제한). */
export function bumpStats(s: Stats, idx: number, n: number): Stats {
  return clampStats(s, [0, 1, 2, 3].map((j) => (j === idx ? n : 0)) as unknown as Quad);
}

function hasFlag(flags: ReadonlySet<string> | readonly string[], f: string): boolean {
  return 'has' in flags ? flags.has(f) : flags.includes(f);
}

/**
 * 선택 보기. 이전 선택 표시가 alt.if와 맞으면 문구·변화량·결과만 덮어쓴다(시제품 choiceView).
 * 미리보기와 확정이 같은 값을 쓴다. 상태·난수를 건드리지 않는다.
 */
export function choiceView(choice: ChoiceData, flags: ReadonlySet<string> | readonly string[], index: ChoiceIndex): ChoiceView {
  const alt = choice.alt && hasFlag(flags, choice.alt.if) ? choice.alt : null;
  const risk = choice.risk ?? null;
  return {
    index,
    label: alt ? alt.l : choice.l,
    changed: alt !== null,
    altIf: alt ? alt.if : null,
    d: risk ? null : alt ? alt.d : (choice.d ?? null),
    r: risk ? null : alt ? alt.r : (choice.r ?? null),
    risk,
    set: choice.set ?? null,
    rest: choice.rest === true,
    bond: choice.bond === true,
  };
}

/** 현재 사건. 끝났으면 null */
export function currentEvent(state: RunState): EventData | null {
  if (state.ending || state.step >= state.events.length) return null;
  const id = state.events[state.step];
  return id === undefined ? null : getEvent(getStory(state.storyId), id);
}

/** 현재 사건의 세 선택 보기 */
export function currentChoices(state: RunState): ChoiceView[] {
  const ev = currentEvent(state);
  if (!ev) return [];
  return ev.choices.map((c, i) => choiceView(c, state.flags, i as ChoiceIndex));
}

/** 현재 사건에서 보일 회상(이전 선택 표시가 맞는 것) */
export function echoesFor(ev: EventData, flags: ReadonlySet<string> | readonly string[]): string[] {
  return ev.echo.filter((x) => hasFlag(flags, x.if)).map((x) => x.text);
}

export function isBroken(story: StoryData, s: Stats): boolean {
  return s.some((v) => v <= story.limit);
}

/**
 * 결말 판정. 우선순위: 한계 이하 → 멈춤, 열 번 전 → 계속(null), 희망 조건 → 희망(필수 표시가 모두 있으면 숨은 결말), 나머지 → 버팀.
 */
export function judgeEnding(story: StoryData, s: Stats, step: number, flags: ReadonlySet<string> | readonly string[]): EndingResult | null {
  const total = slotCount(story);
  const limitHit = s.flatMap((v, i) => (v <= story.limit ? [i] : []));
  let base: EndingResult['base'];
  if (limitHit.length) base = 'broken';
  else if (step < total) return null;
  else base = (s[story.hope.idx] ?? 0) >= story.hope.min && s.every((v) => v >= story.hope.floor) ? 'hope' : 'survive';
  const secret = base === 'hope' && story.secretNeed.every((f) => hasFlag(flags, f));
  return {
    kind: secret ? 'secret' : base,
    base,
    step,
    stats: s,
    limitHit,
    belowFloor: s.flatMap((v, i) => (v < story.hope.floor ? [i] : [])),
    hopeGap: Math.max(0, story.hope.min - (s[story.hope.idx] ?? 0)),
    epilogue: story.epilogue
      .filter((x) => hasFlag(flags, x.if))
      .slice(0, story.epilogueMax)
      .map((x) => x.text),
    parcel: story.letter && hasFlag(flags, story.letter.if) ? story.letter : null,
  };
}

/**
 * 새 판. 시작값을 복사하고 돌발 묶음마다 하나를 칸 순서대로 균등 추첨한다(시제품 stageRun).
 * 시드 하나가 돌발 배정과 이후 확률 판정을 모두 정한다.
 */
export function newRun(seed: number, opts: NewRunOptions = {}): RunState {
  const story = getStory(opts.storyId ?? 2);
  const s = normalizeSeed(seed);
  let calls = 0;
  let forced = 0;
  const events = story.slots.map((slot, i) => {
    if (typeof slot === 'string') return slot;
    const roll = drawAt(s, calls++);
    const want = opts.events?.[forced++];
    if (want !== undefined) {
      if (!slot.includes(want)) throw new Error(`${i + 1}번 칸 돌발 묶음에 없는 사건입니다: ${want}`);
      return want;
    }
    return slot[Math.floor(roll * slot.length)] as string;
  });
  if (opts.events && opts.events.length !== forced) throw new Error(`돌발 배정 수가 묶음 수(${forced})와 다릅니다.`);
  return {
    storyId: story.id,
    seed: s,
    rngCalls: calls,
    events,
    step: 0,
    stats: story.start,
    flags: [],
    log: [],
    rest: { count: 0, offered: false },
    work: {},
    pending: [],
    ending: null,
  };
}

/** 지금 일 창을 띄울 조건(현재 사건이 일 사건이고 아직 하지 않음) */
export function workDue(state: RunState, story: StoryData, minigames: boolean): boolean {
  if (!minigames || state.ending || state.step >= state.events.length) return false;
  const id = state.events[state.step];
  return id === story.work.eventId && state.work[id] === undefined && !state.pending.some((w) => w.kind === 'work');
}

/** 쉼표 조건(시제품 afterChoose). 쉼 표시 두 번, 또는 한 번 이상이고 두 번째 자원이 한계+25 이하 */
export function restDue(state: RunState, story: StoryData, minigames: boolean): boolean {
  if (!minigames || state.ending || state.rest.offered) return false;
  const body = state.stats[REST_RESOURCE] ?? 0;
  return state.rest.count >= 2 || (state.rest.count >= 1 && body <= story.limit + REST_BODY_MARGIN);
}

/**
 * 선택 확정. 처리 순서는 공통 규칙과 같다.
 * 후보 구성(alt) → 확률 판정(난수 1회) → 변화량 → 0~100 제한 → 원 선택의 set 기록 → 선택 번호 증가 →
 * (한계 전이고 열 번째가 아니면) 다음 사건 enter를 순서대로 1회씩 → 결말 판정 → 일·쉼 창 대기.
 */
export function confirmChoice(state: RunState, index: number, opts: ConfirmOptions = {}): RuleResult<ConfirmOutcome> {
  if (state.ending || state.step >= state.events.length) return { ok: false, reason: 'ended' };
  if (state.pending.length) return { ok: false, reason: 'pending-window' };
  if (!isIndex(index)) return { ok: false, reason: 'bad-index' };
  const story = getStory(state.storyId);
  const total = slotCount(story);
  const minigames = opts.minigames ?? true;
  const ev = getEvent(story, state.events[state.step] as string);
  const choice = ev.choices[index];
  const flags = new Set(state.flags);
  const view = choiceView(choice, flags, index);

  let rngCalls = state.rngCalls;
  let raw: Quad;
  let result: string;
  let risk: RiskOutcome | null = null;
  if (view.risk) {
    const roll = opts.draw ? opts.draw() : drawAt(state.seed, rngCalls);
    rngCalls++;
    const success = roll < view.risk.p;
    const o = success ? view.risk.ok : view.risk.fail;
    raw = o.d;
    result = o.r;
    risk = { p: view.risk.p, note: view.risk.note, roll, success };
  } else {
    raw = view.d as Quad;
    result = view.r as string;
  }

  const before = state.stats;
  const afterChoice = clampStats(before, raw);
  const flagSet = choice.set && !flags.has(choice.set) ? choice.set : null;
  if (choice.set) flags.add(choice.set);
  const n = state.step + 1;
  const choiceLog: ChoiceLog = {
    kind: 'choice',
    n,
    eventId: ev.id,
    index,
    label: view.label,
    changed: view.changed,
    risk: risk ? (risk.success ? 'ok' : 'fail') : null,
    result,
    raw,
    applied: diffStats(afterChoice, before),
    after: afterChoice,
    flag: choice.set ?? null,
    rest: view.rest,
    bond: view.bond,
  };

  let stats = afterChoice;
  const enter: EnterLog[] = [];
  const next = n < total ? getEvent(story, state.events[n] as string) : null;
  if (next && !isBroken(story, stats)) {
    for (const e of next.enter) {
      if (!flags.has(e.if)) continue;
      const b = stats;
      stats = clampStats(stats, e.d);
      enter.push({ kind: 'enter', n: n + 1, eventId: next.id, flag: e.if, note: e.note, raw: e.d, applied: diffStats(stats, b), after: stats });
    }
  }
  const ending = judgeEnding(story, stats, n, flags);

  let nextState: RunState = {
    ...state,
    rngCalls,
    step: n,
    stats,
    flags: [...flags],
    log: [...state.log, choiceLog, ...enter],
    rest: { ...state.rest, count: state.rest.count + (choice.rest ? 1 : 0) },
    ending,
  };

  // 일·쉼 창. 시제품은 다음 사건을 그릴 때 일을 먼저 열고, 쉼표는 일 창이 열려 있으면 다음 확정 때 다시 판정한다.
  const windows: PendingWindow[] = [];
  let restDeferred = false;
  if (!ending) {
    const work = workDue(nextState, story, minigames);
    const rest = restDue(nextState, story, minigames);
    if (work) windows.push({ kind: 'work', eventId: nextState.events[n] as string });
    if (rest && work) restDeferred = true;
    else if (rest) {
      windows.push({ kind: 'rest' });
      nextState = { ...nextState, rest: { ...nextState.rest, offered: true } };
    }
    if (windows.length) nextState = { ...nextState, pending: [...nextState.pending, ...windows] };
  }

  return {
    ok: true,
    state: nextState,
    outcome: {
      n,
      eventId: ev.id,
      crisis: ev.tags.includes('crisis'),
      view,
      risk,
      result,
      before,
      raw,
      applied: choiceLog.applied,
      afterChoice,
      flagSet,
      enter,
      nextEventId: ending || !next ? null : next.id,
      echoes: ending || !next ? [] : echoesFor(next, flags),
      postman: ending || !next ? null : next.postman,
      after: stats,
      ending,
      windows,
      restDeferred,
    },
  };
}

/** 확정한 선택 목록(사건 순서) */
export function choiceHistory(state: RunState): ChoiceLog[] {
  return state.log.filter((e): e is ChoiceLog => e.kind === 'choice');
}

/** 돌발 칸에 배정된 사건 ID(칸 순서) */
export function assignedRandomEvents(state: RunState): string[] {
  const story = getStory(state.storyId);
  return state.events.filter((_, i) => slotCandidates(story, i).length > 1);
}
