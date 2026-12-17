// 양파 고르기 진행 규칙(DOM 없음). 항목 순서, 굴러옴 → 제한 시간 → 넣기 순서, 시간 초과, 성취율을 정한다.
// 보상 계산은 규칙 모듈(src/game/windows.ts) 몫이고 여기서는 성취율(바로 고른 수 ÷ 항목 수)만 낸다.
import type { WorkData } from '../data/types.ts';
import { clampAccuracy } from '../game/windows.ts';

export type SortSide = 'sack' | 'crate';

/** 에셋 목록 kit-sort의 항목 노드 이름과 같다. */
export type SortItemId = 'item.firm' | 'item.fine-skin' | 'item.heavy' | 'item.soft' | 'item.sprouted' | 'item.stone';

export interface SortItemKind {
  readonly id: SortItemId;
  /** 자루에 담을 것 */
  readonly good: boolean;
  /** 원고의 항목 이름(이야기 데이터 work.good·work.bad) */
  readonly label: string;
  /** images/sort/ 아래 파일 이름 */
  readonly image: string;
  /** 무거운 착지 소리(sfx.sort.heavy) */
  readonly heavy: boolean;
}

const GOOD_IDS: readonly (readonly [SortItemId, string])[] = [
  ['item.firm', 'sort.good-firm.webp'],
  ['item.fine-skin', 'sort.good-smooth.webp'],
  ['item.heavy', 'sort.good-heavy.webp'],
];
const BAD_IDS: readonly (readonly [SortItemId, string])[] = [
  ['item.soft', 'sort.bad-soft.webp'],
  ['item.sprouted', 'sort.bad-sprouted.webp'],
  ['item.stone', 'sort.bad-stone.webp'],
];

/** 투입구에서 굴러오는 시간(초) */
export const SORT_ROLL_SECONDS = 0.35;
/** 자루·상자로 넣는 포물선, 시간 초과 때 밀려나는 시간(초) */
export const SORT_MOVE_SECONDS = 0.3;
/** 같은 쪽이 연달아 나오는 최대 수 */
export const SORT_MAX_RUN = 3;

/** 원고 항목 이름을 에셋 ID·그림에 잇는다. 데이터 순서: 단단한·껍질 고운·묵직한 / 무른·싹 난·돌 */
export function sortKinds(work: WorkData): { readonly good: readonly SortItemKind[]; readonly bad: readonly SortItemKind[] } {
  const make = (ids: readonly (readonly [SortItemId, string])[], labels: readonly string[], good: boolean): SortItemKind[] =>
    ids.slice(0, Math.max(1, Math.min(ids.length, labels.length))).map(([id, image], i) => ({
      id,
      good,
      label: labels[i] ?? id,
      image,
      heavy: id === 'item.heavy',
    }));
  return { good: make(GOOD_IDS, work.good, true), bad: make(BAD_IDS, work.bad, false) };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = list[i] as T;
    list[i] = list[j] as T;
    list[j] = a;
  }
  return list;
}

/** 종류를 고르게 섞어 count개를 채운다(종류마다 차례로 한 번씩, 한 바퀴마다 새로 섞음). */
function fillKinds(kinds: readonly SortItemKind[], count: number, rand: () => number): SortItemKind[] {
  const out: SortItemKind[] = [];
  let pool: SortItemKind[] = [];
  while (out.length < count) {
    if (pool.length === 0) pool = shuffle([...kinds], rand);
    out.push(pool.pop() as SortItemKind);
  }
  return out;
}

function longestRun(deck: readonly SortItemKind[]): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < deck.length; i++) {
    run = i > 0 && deck[i]?.good === deck[i - 1]?.good ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** 좋은 항목 수. 항목 수 × goodChance를 반올림하고, 2개 이상이면 양쪽이 하나씩은 나오게 한다. */
export function goodCountFor(work: WorkData): number {
  const total = Math.max(1, Math.floor(work.items));
  if (total < 2) return total;
  return Math.min(total - 1, Math.max(1, Math.round(total * work.goodChance)));
}

/**
 * 한 판의 항목 순서. 원작은 항목마다 55% 확률로 좋은 것을 뽑았다. 웹은 같은 비율을 고정 개수(12개면 좋은 것 7·나쁜 것 5)로 두고
 * 여섯 종류가 모두 나오게 한 뒤 섞는다. 같은 쪽은 SORT_MAX_RUN개까지만 연달아 둔다.
 * rand는 놀이 모듈 자체 난수다(본편 난수와 무관).
 */
export function buildDeck(work: WorkData, rand: () => number): SortItemKind[] {
  const total = Math.max(1, Math.floor(work.items));
  const kinds = sortKinds(work);
  const goodCount = goodCountFor(work);
  const base = [...fillKinds(kinds.good, goodCount, rand), ...fillKinds(kinds.bad, total - goodCount, rand)];
  let deck = shuffle([...base], rand);
  for (let tries = 0; tries < 60 && longestRun(deck) > SORT_MAX_RUN; tries++) deck = shuffle([...base], rand);
  return deck;
}

export interface SortTiming {
  /** 제한 시간(초) */
  readonly limit: number;
  readonly roll: number;
  readonly move: number;
}

/** 일반 2.2 s, 쉬움 3.0 s(이야기 데이터). 움직임 줄이기에서는 굴러옴 없이 바로 나타난다. */
export function sortTiming(work: WorkData, opts: { readonly easy: boolean; readonly reducedMotion: boolean }): SortTiming {
  return {
    limit: opts.easy ? work.secondsPerItem.easy : work.secondsPerItem.normal,
    roll: opts.reducedMotion ? 0 : SORT_ROLL_SECONDS,
    move: SORT_MOVE_SECONDS,
  };
}

export type SortPhase = 'ready' | 'roll' | 'wait' | 'move' | 'done';
export type SortOutcomeSide = SortSide | 'timeout';

export type SortEvent =
  /** 새 항목이 굴러오기 시작 */
  | { readonly type: 'item'; readonly index: number; readonly item: SortItemKind }
  /** 굴러옴이 끝나 제한 시간이 흐르기 시작 */
  | { readonly type: 'timer'; readonly index: number }
  /** 넣을 쪽을 골랐다 */
  | { readonly type: 'answer'; readonly index: number; readonly item: SortItemKind; readonly side: SortSide; readonly correct: boolean }
  /** 제한 시간이 지났다(틀린 것으로 센다) */
  | { readonly type: 'timeout'; readonly index: number; readonly item: SortItemKind }
  /** 자루·상자에 닿았거나 선별대 끝으로 밀려났다 */
  | { readonly type: 'land'; readonly index: number; readonly item: SortItemKind; readonly side: SortOutcomeSide; readonly correct: boolean }
  /** 모든 항목을 마쳤다. 한 번만 나온다. */
  | { readonly type: 'done'; readonly correct: number; readonly total: number; readonly accuracy: number };

export interface SortRecord {
  readonly item: SortItemId;
  readonly side: SortOutcomeSide;
  readonly correct: boolean;
}

/** 넣을 쪽이 맞는지. 좋은 것은 자루, 나쁜 것은 옆(상자) */
export function isCorrectSide(item: SortItemKind, side: SortOutcomeSide): boolean {
  if (side === 'timeout') return false;
  return item.good === (side === 'sack');
}

/** 성취율 = 바로 고른 수 ÷ 항목 수(0~1) */
export function sortAccuracy(correct: number, total: number): number {
  return total > 0 ? clampAccuracy(correct / total) : 0;
}

/**
 * 양파 고르기 한 판. 시간은 advance(dt)로만 흐른다(일시정지·탭 숨김에서는 부르지 않는다).
 * 입력은 굴러오는 중이나 제한 시간 안에만 받고, 넣는 중·끝난 뒤 입력은 무시한다.
 */
export class SortRound {
  readonly deck: readonly SortItemKind[];
  readonly timing: SortTiming;
  readonly records: SortRecord[] = [];
  private phaseValue: SortPhase = 'ready';
  private indexValue = -1;
  private t = 0;
  private correctValue = 0;
  private lastSide: SortOutcomeSide = 'timeout';
  private lastCorrect = false;

  constructor(deck: readonly SortItemKind[], timing: SortTiming) {
    this.deck = deck;
    this.timing = {
      limit: Math.max(0.1, timing.limit),
      roll: Math.max(0, timing.roll),
      move: Math.max(0, timing.move),
    };
  }

  get phase(): SortPhase {
    return this.phaseValue;
  }
  /** 지금 항목 번호(0부터). 시작 전 −1 */
  get index(): number {
    return this.indexValue;
  }
  get total(): number {
    return this.deck.length;
  }
  get current(): SortItemKind | null {
    return this.deck[this.indexValue] ?? null;
  }
  get correct(): number {
    return this.correctValue;
  }
  /** 이미 결정한(넣었거나 시간이 지난) 항목 수 */
  get decided(): number {
    return this.records.length;
  }
  get accuracy(): number {
    return sortAccuracy(this.correctValue, this.deck.length);
  }
  /** 마지막 결정 */
  get last(): { readonly side: SortOutcomeSide; readonly correct: boolean } {
    return { side: this.lastSide, correct: this.lastCorrect };
  }
  /** 현재 단계의 진행(0~1) */
  get phaseProgress(): number {
    const d = this.phaseDuration();
    return d > 0 ? Math.min(1, this.t / d) : 1;
  }
  /** 남은 제한 시간(초). 굴러오는 중에는 전체, 결정 뒤에는 0 */
  get timeLeft(): number {
    if (this.phaseValue === 'roll') return this.timing.limit;
    if (this.phaseValue === 'wait') return Math.max(0, this.timing.limit - this.t);
    return 0;
  }
  /** 남은 시간 비율(1 → 0) */
  get timeFraction(): number {
    return this.timeLeft / this.timing.limit;
  }
  /** 입력을 받는 중 */
  get accepting(): boolean {
    return this.phaseValue === 'roll' || this.phaseValue === 'wait';
  }

  start(): SortEvent[] {
    if (this.phaseValue !== 'ready') return [];
    return this.nextItem();
  }

  answer(side: SortSide): SortEvent[] {
    if (!this.accepting) return [];
    const item = this.deck[this.indexValue];
    if (!item) return [];
    const correct = isCorrectSide(item, side);
    this.decide(item, side, correct);
    return [{ type: 'answer', index: this.indexValue, item, side, correct }];
  }

  advance(dt: number): SortEvent[] {
    const out: SortEvent[] = [];
    let left = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    for (let guard = 0; guard < 64; guard++) {
      if (this.phaseValue === 'ready' || this.phaseValue === 'done') break;
      const need = this.phaseDuration() - this.t;
      if (left < need) {
        this.t += left;
        break;
      }
      left -= Math.max(0, need);
      const item = this.deck[this.indexValue] as SortItemKind;
      if (this.phaseValue === 'roll') {
        this.phaseValue = 'wait';
        this.t = 0;
        out.push({ type: 'timer', index: this.indexValue });
      } else if (this.phaseValue === 'wait') {
        this.decide(item, 'timeout', false);
        out.push({ type: 'timeout', index: this.indexValue, item });
      } else {
        out.push({ type: 'land', index: this.indexValue, item, side: this.lastSide, correct: this.lastCorrect });
        out.push(...this.nextItem());
      }
    }
    return out;
  }

  private decide(item: SortItemKind, side: SortOutcomeSide, correct: boolean): void {
    if (correct) this.correctValue++;
    this.lastSide = side;
    this.lastCorrect = correct;
    this.records.push({ item: item.id, side, correct });
    this.phaseValue = 'move';
    this.t = 0;
  }

  private phaseDuration(): number {
    switch (this.phaseValue) {
      case 'roll':
        return this.timing.roll;
      case 'wait':
        return this.timing.limit;
      case 'move':
        return this.timing.move;
      default:
        return 0;
    }
  }

  private nextItem(): SortEvent[] {
    this.indexValue++;
    const item = this.deck[this.indexValue];
    if (!item) {
      this.indexValue = this.deck.length;
      this.phaseValue = 'done';
      this.t = 0;
      return [{ type: 'done', correct: this.correctValue, total: this.deck.length, accuracy: this.accuracy }];
    }
    this.phaseValue = 'roll';
    this.t = 0;
    const out: SortEvent[] = [{ type: 'item', index: this.indexValue, item }];
    if (this.timing.roll <= 0) {
      this.phaseValue = 'wait';
      out.push({ type: 'timer', index: this.indexValue });
    }
    return out;
  }
}
