// 선택지 예감. 시제품 hintFor·impact와 같은 기준이다.
// 한 결과라도 절댓값 5 이상 변하는 자원만 표시한다. 확률 선택의 성공·실패 부호가 다르면 방향을 알 수 없다.
import type { ChoiceView } from './types.ts';

/** dir: ▲▼?(기본), icon: 크게 흔들릴 자원만(방향 비공개), num: 방향과 숫자(확률 선택은 숫자 없음) */
export type HintMode = 'dir' | 'icon' | 'num';
export const HINT_THRESHOLD = 5;

export interface HintItem {
  readonly idx: number;
  /** icon 모드에서는 null */
  readonly dir: 'up' | 'down' | 'unknown' | null;
  /** num 모드의 확률 없는 선택에서만 값이 있다. */
  readonly value: number | null;
}

export const HINT_SYMBOL = { up: '▲', down: '▼', unknown: '?' } as const;

export function hintFor(view: ChoiceView, mode: HintMode): HintItem[] {
  const ds = view.risk ? [view.risk.ok.d, view.risk.fail.d] : view.d ? [view.d] : [];
  const out: HintItem[] = [];
  for (let j = 0; j < 4; j++) {
    const vals = ds.map((d) => d[j] ?? 0);
    if (!vals.some((x) => Math.abs(x) >= HINT_THRESHOLD)) continue;
    if (mode === 'icon') {
      out.push({ idx: j, dir: null, value: null });
      continue;
    }
    let dir: HintItem['dir'];
    if (view.risk && Math.sign(vals[0] ?? 0) !== Math.sign(vals[1] ?? 0)) dir = 'unknown';
    else dir = vals.reduce((a, b) => a + b, 0) / vals.length > 0 ? 'up' : 'down';
    out.push({ idx: j, dir, value: mode === 'num' && !view.risk ? (vals[0] ?? 0) : null });
  }
  return out;
}
