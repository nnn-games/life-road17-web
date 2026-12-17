// 손으로 하는 일과 쉼표의 보상. 시제품 openMini().finish, decoratePlay, afterChoose의 수치와 순서를 따른다.
import { getStory } from '../data/index.ts';
import { REST_RESOURCE, bumpStats, diffStats, lowestIndex, workDue } from './rules.ts';
import type { PendingWindow, RestLog, RuleResult, RunState, WorkLog } from './types.ts';

/** 일 건너뛰기의 성취율 */
export const WORK_SKIP_ACCURACY = 0;
/** 쉼 건너뛰기('그냥 쉰다')의 성취율 */
export const REST_SKIP_ACCURACY = 0.4;
/** 만점으로 보는 성취율 */
export const PERFECT = 0.999;
/** 쉼 만점일 때 가장 낮은 자원에 더하는 값 */
export const REST_PERFECT_BONUS = 2;

/** 미니게임 결과. accuracy는 정답 수 ÷ 항목 수처럼 0~1 값이다. */
export type MinigameResult = { readonly accuracy: number } | { readonly skipped: true };

/** 성취율을 0~1로 제한한다. 숫자가 아니면 0(시제품 Math.max(0, Math.min(1, ratio || 0))). */
export function clampAccuracy(ratio: number): number {
  return Math.max(0, Math.min(1, ratio || 0));
}

/** 일 보상: 0.999 이상 +5, 나머지 반올림(성취율 × 4). 건너뛰면 0 */
export function workReward(accuracy: number): number {
  const r = clampAccuracy(accuracy);
  return r >= PERFECT ? 5 : Math.round(r * 4);
}

/** 쉼 보상: 3 + 반올림(성취율 × 5) */
export function restReward(accuracy: number): number {
  return 3 + Math.round(clampAccuracy(accuracy) * 5);
}

/** 별 잇기 성취율 = max(0.5, 1 − 틀린 횟수 × 0.1) */
export function starsAccuracy(misses: number, story = getStory(2)): number {
  return Math.max(story.rest.minAccuracy, 1 - Math.max(0, misses) * story.rest.missPenalty);
}

/** 양파 고르기 성취율 = 바로 고른 수 ÷ 항목 수 */
export function sortingAccuracy(correct: number, story = getStory(2)): number {
  return clampAccuracy(correct / story.work.items);
}

/** 지금 띄울 창. 없으면 null */
export function activeWindow(state: RunState): PendingWindow | null {
  return state.pending[0] ?? null;
}

/** 일 결과를 반영하고 창을 닫는다. 현재 창이 일이 아니면 거절한다. */
export function resolveWork(state: RunState, result: MinigameResult): RuleResult<WorkLog> {
  const w = state.pending[0];
  if (!w) return { ok: false, reason: 'no-window' };
  if (w.kind !== 'work') return { ok: false, reason: 'wrong-window' };
  const story = getStory(state.storyId);
  const skipped = 'skipped' in result;
  const accuracy = skipped ? WORK_SKIP_ACCURACY : clampAccuracy(result.accuracy);
  const reward = workReward(accuracy);
  const after = bumpStats(state.stats, story.work.resourceIdx, reward);
  const log: WorkLog = {
    kind: 'work',
    n: state.step + 1,
    eventId: w.eventId,
    title: story.work.title,
    accuracy,
    skipped,
    reward,
    applied: diffStats(after, state.stats),
    after,
  };
  return {
    ok: true,
    state: {
      ...state,
      stats: after,
      log: [...state.log, log],
      work: { ...state.work, [w.eventId]: { accuracy, skipped, reward } },
      pending: state.pending.slice(1),
    },
    outcome: log,
  };
}

/** 쉼표 결과를 반영하고 창을 닫는다. 만점이면 회복 뒤 가장 낮은 자원이 두 번째가 아닐 때 그 자원도 +2다. */
export function resolveRest(state: RunState, result: MinigameResult): RuleResult<RestLog> {
  const w = state.pending[0];
  if (!w) return { ok: false, reason: 'no-window' };
  if (w.kind !== 'rest') return { ok: false, reason: 'wrong-window' };
  const story = getStory(state.storyId);
  const skipped = 'skipped' in result;
  const accuracy = skipped ? REST_SKIP_ACCURACY : clampAccuracy(result.accuracy);
  const reward = restReward(accuracy);
  let after = bumpStats(state.stats, REST_RESOURCE, reward);
  let bonusIdx: number | null = null;
  if (accuracy >= PERFECT) {
    const k = lowestIndex(after);
    if (k !== REST_RESOURCE) {
      bonusIdx = k;
      after = bumpStats(after, k, REST_PERFECT_BONUS);
    }
  }
  const log: RestLog = {
    kind: 'rest',
    n: state.step + 1,
    title: story.rest.title,
    accuracy,
    skipped,
    reward,
    bonusIdx,
    applied: diffStats(after, state.stats),
    after,
  };
  return { ok: true, state: { ...state, stats: after, log: [...state.log, log], pending: state.pending.slice(1) }, outcome: log };
}

/**
 * 미니게임 설정 변경. 끄면 대기 중인 창을 보상 없이 닫는다(쉼표는 아직 띄우지 않은 것으로 되돌린다).
 * 켜면 지금 사건이 아직 하지 않은 일 사건일 때 일 창을 다시 대기시킨다.
 */
export function setMinigamesEnabled(state: RunState, enabled: boolean): RunState {
  if (!enabled) {
    if (!state.pending.length) return state;
    const droppedRest = state.pending.some((w) => w.kind === 'rest');
    return { ...state, pending: [], rest: droppedRest ? { ...state.rest, offered: false } : state.rest };
  }
  const story = getStory(state.storyId);
  if (!workDue(state, story, true)) return state;
  return { ...state, pending: [{ kind: 'work', eventId: state.events[state.step] as string }, ...state.pending] };
}
