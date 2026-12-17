// 흔적 다시 그리기의 순수 규칙. 흔적은 저장된 선택 기록에서 매번 전부 다시 그리고(복원),
// 이번 진입에서 처음 보이는 흔적만 내려앉힌다(isNew). three·DOM 없이 시험한다.
import type { TraceView } from '../game/traces.ts';

/** 같은 흔적이라도 남긴 사건 번호가 다르면 다른 키다. */
export const traceKey = (t: Pick<TraceView, 'id' | 'n'>): string => `${t.id}@${t.n}`;

/**
 * 이번 진입에서 새로 보이는 흔적 키.
 * - 이어하기(resumed)로 들어오면 플레이어가 이미 본 흔적이므로 하나도 새롭지 않다.
 * - 같은 무대에 이미 그려 둔 키(drawn)는 새롭지 않다.
 */
export function newTraceKeys(traces: readonly Pick<TraceView, 'id' | 'n'>[], drawn: ReadonlySet<string>, resumed: boolean): Set<string> {
  if (resumed) return new Set();
  return new Set(traces.map(traceKey).filter((k) => !drawn.has(k)));
}

/** 확정 뒤 전체 흔적 목록(기존 + 새로 더한 것, 키 중복 없이 순서 유지) */
export function mergeTraces<T extends Pick<TraceView, 'id' | 'n'>>(all: readonly T[], added: readonly T[]): T[] {
  const out = [...all];
  const keys = new Set(out.map(traceKey));
  for (const t of added) {
    const k = traceKey(t);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(t);
  }
  return out;
}
