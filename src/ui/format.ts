// 화면 문구 조립(순수 함수). DOM을 만지지 않아 node 단위 시험으로 확인한다.
import type { Quad } from '../data/types.ts';
import type { HintItem, HintMode } from '../game/hints.ts';
import type { StatView, Thresholds } from '../game/view.ts';
import { MINUS, TEXT } from './text.ts';

/** 증감 표기: +5, −3(U+2212), 0 */
export function formatDelta(v: number): string {
  if (v > 0) return `+${v}`;
  if (v < 0) return `${MINUS}${Math.abs(v)}`;
  return '0';
}

/** 0이 아닌 변화만 ‘이름 +n’으로 잇는다. 모두 0이면 ‘변화 없음’. */
export function formatChanges(labels: readonly string[], d: Quad | readonly number[]): string {
  const parts: string[] = [];
  d.forEach((v, i) => {
    if (v !== 0) parts.push(`${labels[i] ?? ''} ${formatDelta(v)}`);
  });
  return parts.length ? parts.join(' · ') : TEXT.stats.noChange;
}

export interface HintChip {
  /** 화면 표기(예: ‘농가 소득 ▼’, ‘땅의 내일 +10’, ‘이웃 농가 ◆’) */
  readonly text: string;
  /** 화면 읽기용(예: ‘농가 소득 내림’) */
  readonly sr: string;
  readonly kind: 'up' | 'down' | 'unknown' | 'icon';
}

/** 예감 한 항목의 표기. 숫자 모드라도 값이 없으면(확률 선택) 방향 기호만 쓴다. */
export function hintChip(hint: HintItem, labels: readonly string[]): HintChip {
  const label = labels[hint.idx] ?? '';
  if (hint.dir === null) return { text: `${label} ${TEXT.hint.icon}`, sr: `${label} ${TEXT.hint.srIcon}`, kind: 'icon' };
  if (hint.value !== null && hint.value !== 0) {
    return { text: `${label} ${formatDelta(hint.value)}`, sr: `${label} ${formatDelta(hint.value)}`, kind: hint.dir };
  }
  const sym = hint.dir === 'up' ? TEXT.hint.up : hint.dir === 'down' ? TEXT.hint.down : TEXT.hint.unknown;
  const sr = hint.dir === 'up' ? TEXT.hint.srUp : hint.dir === 'down' ? TEXT.hint.srDown : TEXT.hint.srUnknown;
  return { text: `${label} ${sym}`, sr: `${label} ${sr}`, kind: hint.dir };
}

/** 예감 전체의 화면 읽기 문장 */
export function hintsSentence(hints: readonly HintItem[], labels: readonly string[], mode: HintMode): string {
  if (!hints.length) return TEXT.event.hintsNone;
  const s = hints.map((h) => hintChip(h, labels).sr).join(', ');
  return mode === 'icon' ? `${s}. ${TEXT.event.hintsIconNote}` : s;
}

/** 자원 하나의 글 요약(그래프를 보지 않아도 읽을 수 있게). */
export function statSentence(stat: StatView, t: Thresholds): string {
  const parts = [`${stat.label} ${stat.value}`];
  if (stat.atLimit) parts.push(TEXT.stats.atLimit);
  else if (stat.danger) parts.push(TEXT.stats.danger);
  if (stat.belowFloor && !stat.atLimit) parts.push(TEXT.stats.belowFloor(t.floor));
  if (stat.target !== null) {
    parts.push(stat.meetsTarget ? TEXT.stats.meetsTarget(stat.target) : TEXT.stats.belowTarget(stat.target, stat.target - stat.value));
  }
  if (stat.change !== 0) parts.push(TEXT.stats.change(formatDelta(stat.change)));
  return parts.join(', ');
}

/** 결과의 원고 변화량과 실제 변화량이 다른지(0~100 제한) */
export function wasClamped(raw: Quad, applied: Quad): boolean {
  return raw.some((v, i) => v !== applied[i]);
}

export const LETTERS = ['A', 'B', 'C'] as const;

/** 저장 시각 표기(같은 날이면 시:분, 아니면 월/일 시:분) */
export function formatSavedAt(ts: number, now: number = Date.now()): string {
  const d = new Date(ts);
  const n = new Date(now);
  const pad = (v: number) => String(v).padStart(2, '0');
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return sameDay ? `오늘 ${time}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
}

/** 막대 위 표시 위치(0~100 → %) */
export function pct(v: number): string {
  return `${Math.max(0, Math.min(100, v))}%`;
}
