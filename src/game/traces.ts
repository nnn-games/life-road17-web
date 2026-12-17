// 무대에 남는 흔적. 같은 판의 선택 기록에서 다시 계산하며 비용을 다시 청구하지 않는다.
import { STORY02_TRACES, type TraceRule } from '../data/story02-traces.ts';
import type { ChoiceLog, RunState } from './types.ts';

export interface TraceView {
  readonly id: string;
  readonly eventId: string;
  /** 흔적을 남긴 사건 번호 */
  readonly n: number;
  readonly label: string;
}

const RULES: Readonly<Record<number, readonly TraceRule[]>> = { 2: STORY02_TRACES };

function matches(rule: TraceRule, c: ChoiceLog): boolean {
  if (rule.eventId !== c.eventId || rule.index !== c.index) return false;
  switch (rule.when) {
    case undefined:
      return true;
    case 'base':
      return !c.changed;
    case 'alt':
      return c.changed;
    case 'ok':
      return c.risk === 'ok';
    case 'fail':
      return c.risk === 'fail';
  }
}

/** 확정 순서대로 남은 흔적 목록 */
export function deriveTraces(state: RunState): TraceView[] {
  const rules = RULES[state.storyId] ?? [];
  const out: TraceView[] = [];
  for (const entry of state.log) {
    if (entry.kind !== 'choice') continue;
    for (const rule of rules) {
      if (matches(rule, entry)) out.push({ id: rule.id, eventId: entry.eventId, n: entry.n, label: rule.label });
    }
  }
  return out;
}
