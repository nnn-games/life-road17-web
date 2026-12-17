// 화면(DOM)과 무대(3D)가 함께 읽는 한 판의 보기. 상태에서 계산만 하며 상태·난수를 바꾸지 않는다.
import { choiceTargetId, getEvent, getStory, slotCandidates, slotCount } from '../data/index.ts';
import type { ChoiceIndex, EventData, Fx, Mood, StoryData } from '../data/types.ts';
import { hintFor, type HintItem, type HintMode } from './hints.ts';
import { choiceView, currentEvent, echoesFor } from './rules.ts';
import { deriveTraces, type TraceView } from './traces.ts';
import type { ChoiceLog, EndingResult, LogEntry, PendingWindow, RunState } from './types.ts';

/** 막대 색을 바꾸는 위험 표시 기준(시제품 bars: 20 이하) */
export const DANGER_LEVEL = 20;

export interface StatView {
  readonly idx: number;
  readonly label: string;
  readonly value: number;
  /** 마지막 확정 이후 실제 변화 합(선택·진입·일·쉼) */
  readonly change: number;
  /** 한계 이하 */
  readonly atLimit: boolean;
  readonly danger: boolean;
  /** 희망 하한 미만 */
  readonly belowFloor: boolean;
  /** 핵심 목표 자원이면 목표값, 아니면 null */
  readonly target: number | null;
  readonly meetsTarget: boolean | null;
}

export interface Thresholds {
  readonly limit: number;
  readonly floor: number;
  readonly hopeIdx: number;
  readonly hopeMin: number;
}

export interface ChoiceCardView {
  readonly index: ChoiceIndex;
  readonly letter: 'A' | 'B' | 'C';
  /** DOM 단추와 3D 소품이 공유하는 ID(예: e01.a) */
  readonly targetId: string;
  readonly label: string;
  /** 앞선 선택이 영향을 줬는지 */
  readonly changed: boolean;
  readonly altIf: string | null;
  /** 확률 선택이면 조건 문구. 확률 숫자는 내보내지 않는다. */
  readonly riskNote: string | null;
  readonly hints: readonly HintItem[];
  /** 쉼 표시를 보일지(시제품: 쉼을 한 번 고른 뒤, 쉼표 전) */
  readonly showRest: boolean;
  /** 우체부와 함께 */
  readonly bond: boolean;
}

export interface EventView {
  readonly id: string;
  readonly slot: number;
  /** 사건 번호(1~10) */
  readonly n: number;
  readonly total: number;
  readonly title: string;
  readonly text: string;
  readonly scene: string;
  readonly fx: Fx;
  readonly mood: Mood;
  readonly random: boolean;
  readonly crisis: boolean;
  readonly work: boolean;
  readonly echoes: readonly string[];
  readonly postman: string | null;
  readonly choices: readonly ChoiceCardView[];
}

export interface RandomAssignmentView {
  readonly slot: number;
  readonly id: string;
  readonly title: string;
  /** 이 판에서 실제로 만났는지 */
  readonly met: boolean;
}

export interface RunView {
  readonly storyId: number;
  readonly step: number;
  readonly total: number;
  readonly labels: readonly string[];
  readonly event: EventView | null;
  readonly stats: readonly StatView[];
  readonly thresholds: Thresholds;
  readonly traces: readonly TraceView[];
  readonly window: PendingWindow | null;
  readonly ending: EndingResult | null;
  readonly flags: readonly string[];
  /** 마지막 확정부터의 기록(결과 화면·변화 표시용) */
  readonly recent: readonly LogEntry[];
  readonly log: readonly LogEntry[];
  readonly randomEvents: readonly RandomAssignmentView[];
  /** 인물 표정(시제품 stageMood) */
  readonly mood: Mood;
}

function recentEntries(state: RunState): LogEntry[] {
  let i = state.log.length - 1;
  while (i >= 0 && state.log[i]?.kind !== 'choice') i--;
  return i < 0 ? [] : state.log.slice(i);
}

/** 시제품 stageMood. 사건 분위기에 최근 결과와 낮은 자원을 더해 표정을 고른다. */
export function moodFor(state: RunState, story: StoryData = getStory(state.storyId)): Mood {
  if (state.ending) return state.ending.base === 'hope' ? 'hopeful' : state.ending.base === 'broken' ? 'sad' : 'determined';
  const ev = currentEvent(state);
  const low = Math.min(...state.stats);
  const base: Mood = ev?.mood ?? (state.step === slotCount(story) - 1 ? 'determined' : 'neutral');
  const recent = recentEntries(state);
  const last = recent[0] as ChoiceLog | undefined;
  if (low <= story.limit + 8) return 'sad';
  if (last?.risk === 'fail') return 'sad';
  if (base === 'worried' || base === 'sad' || base === 'determined') return base;
  // 시제품 lastNote: 진입 효과는 항상, 일·쉼 보상은 값이 바뀐 경우에만 남는다.
  if (recent.slice(1).some((e) => e.kind === 'enter' || e.applied.some((v) => v !== 0))) return 'worried';
  if (last) {
    const sum = last.raw.reduce((a, b) => a + b, 0);
    if (last.risk === 'ok' || ((last.raw[story.hope.idx] ?? 0) >= 8 && sum >= 0)) return 'hopeful';
  }
  if (low <= story.limit + 16) return 'worried';
  return base;
}

function eventView(state: RunState, story: StoryData, ev: EventData, hintMode: HintMode): EventView {
  const total = slotCount(story);
  const restTag = state.rest.count >= 1 && !state.rest.offered;
  return {
    id: ev.id,
    slot: ev.slot,
    n: state.step + 1,
    total,
    title: ev.title,
    text: ev.text,
    scene: ev.scene,
    fx: ev.fx,
    mood: ev.mood,
    random: ev.tags.includes('random'),
    crisis: ev.tags.includes('crisis'),
    work: ev.tags.includes('work'),
    echoes: echoesFor(ev, state.flags),
    postman: ev.postman,
    choices: ev.choices.map((c, i) => {
      const index = i as ChoiceIndex;
      const v = choiceView(c, state.flags, index);
      return {
        index,
        letter: (['A', 'B', 'C'] as const)[index],
        targetId: choiceTargetId(ev.slot, index),
        label: v.label,
        changed: v.changed,
        altIf: v.altIf,
        riskNote: v.risk ? v.risk.note : null,
        hints: hintFor(v, hintMode),
        showRest: v.rest && restTag,
        bond: v.bond,
      };
    }),
  };
}

/** 한 판의 보기를 만든다. 같은 상태와 설정이면 같은 값을 돌려준다. */
export function buildRunView(state: RunState, opts: { readonly hints?: HintMode } = {}): RunView {
  const story = getStory(state.storyId);
  const ev = currentEvent(state);
  const recent = recentEntries(state);
  const change = [0, 0, 0, 0];
  for (const e of recent) e.applied.forEach((v, j) => (change[j] = (change[j] ?? 0) + v));
  return {
    storyId: state.storyId,
    step: state.step,
    total: slotCount(story),
    labels: story.labels,
    event: ev ? eventView(state, story, ev, opts.hints ?? 'dir') : null,
    stats: state.stats.map((value, idx) => {
      const isTarget = idx === story.hope.idx;
      return {
        idx,
        label: story.labels[idx] ?? '',
        value,
        change: change[idx] ?? 0,
        atLimit: value <= story.limit,
        danger: value <= DANGER_LEVEL,
        belowFloor: value < story.hope.floor,
        target: isTarget ? story.hope.min : null,
        meetsTarget: isTarget ? value >= story.hope.min : null,
      };
    }),
    thresholds: { limit: story.limit, floor: story.hope.floor, hopeIdx: story.hope.idx, hopeMin: story.hope.min },
    traces: deriveTraces(state),
    window: state.pending[0] ?? null,
    ending: state.ending,
    flags: state.flags,
    recent,
    log: state.log,
    randomEvents: state.events.flatMap((id, i) => {
      if (slotCandidates(story, i).length < 2) return [];
      return [{ slot: i + 1, id, title: getEvent(story, id).title, met: i <= state.step && (i < state.step || !state.ending) }];
    }),
    mood: moodFor(state, story),
  };
}
