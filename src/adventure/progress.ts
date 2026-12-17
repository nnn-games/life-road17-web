// 1장 「모종 심는 가을」의 진행 상태와 허용 행동. 순수 함수만 둔다(DOM·Three.js·저장소에 접근하지 않는다).
// 선택은 카드가 아니라 행동으로 정해진다: 박경작이 무엇을 나르고 밭에 처음 손을 대는 순간 그 길로 확정된다.
// 확정 뒤의 수치 판정은 규칙 모듈(src/game/rules.ts)이 맡는다. 이 모듈은 어떤 행동이 지금 가능한지만 판단한다.
import type { ChoiceIndex } from '../data/types.ts';

export type Way = 'fertilizer' | 'compost' | 'barley';
export type Item = Way | 'tray';
export type Phase = 'look' | 'choose' | 'plant' | 'postman' | 'ledger' | 'done';
/** 둘러볼 수 있는 단서. 진행 조건이 아니다. */
export type Clue = 'sheet' | 'ledger' | 'cold' | 'hut';

export const WAYS: readonly Way[] = ['fertilizer', 'compost', 'barley'];
export const CLUES: readonly Clue[] = ['sheet', 'ledger', 'cold', 'hut'];
/** 원고 선택 칸(A·B·C)과의 대응 */
export const WAY_INDEX: Readonly<Record<Way, ChoiceIndex>> = { fertilizer: 0, compost: 1, barley: 2 };

/**
 * 밭일 자리(이랑 번호 1~8). 비료는 포대 하나로 네 자리를 금방 돈다. 퇴비는 한 짐으로 두 자리(네 이랑)를 덮어 두 번 져 나른다.
 * 보리는 창고 쪽 세 이랑에만 뿌린다(원고 C: "밭 세 이랑에 보리를 뿌려 덮었다").
 */
export const TEND_ROWS: Readonly<Record<Way, readonly (readonly number[])[]>> = {
  fertilizer: [[1, 2], [3, 4], [5, 6], [7, 8]],
  compost: [[1, 2], [3, 4], [5, 6], [7, 8]],
  barley: [[1], [2], [3]],
};
/** 모종 자리. 보리를 뿌린 세 이랑에는 양파를 심지 않는다. */
export const PLANT_ROWS: Readonly<Record<Way, readonly (readonly number[])[]>> = {
  fertilizer: [[1, 2, 3, 4], [5, 6, 7, 8]],
  compost: [[1, 2, 3, 4], [5, 6, 7, 8]],
  barley: [[4, 5], [6, 7, 8]],
};
/** 퇴비 한 짐이 덮는 자리 수(둘째 짐을 지고 오는 동안 창이 닫힌다) */
export const COMPOST_SPOTS_PER_LOAD = 2;
/** 퇴비 길에서 옆집이 창문을 닫는 자리 수(원고 B: "냄새 때문에 옆집이 창문을 닫았다") */
export const WINDOW_SHUT_AFTER = 3;

export interface ChapterState {
  readonly phase: Phase;
  /** 고른 길. 들고 있다가 내려놓으면 확정 전까지는 다시 null이 된다. */
  readonly way: Way | null;
  readonly carrying: Item | null;
  /** 퇴비 더미를 섞었는지(퇴비 길의 첫 일) */
  readonly mixed: boolean;
  /** 밭일을 마친 자리 번호(TEND_ROWS 순서) */
  readonly tended: readonly number[];
  /** 모종을 심은 자리 번호(PLANT_ROWS 순서) */
  readonly planted: readonly number[];
  readonly seen: readonly Clue[];
  /** 이웃에게 말을 건 횟수 */
  readonly talks: number;
  /** 이웃에게 보여 준 짐 */
  readonly shown: readonly Way[];
  /** 옆집 창이 닫혔는지 */
  readonly windowShut: boolean;
  /** 편지를 받았는지 */
  readonly letter: boolean;
}

export const INITIAL: ChapterState = Object.freeze({
  phase: 'look',
  way: null,
  carrying: null,
  mixed: false,
  tended: [],
  planted: [],
  seen: [],
  talks: 0,
  shown: [],
  windowShut: false,
  letter: false,
});

export type ChapterAction =
  | { readonly type: 'touch-soil' }
  | { readonly type: 'inspect'; readonly clue: Clue }
  | { readonly type: 'talk-neighbor' }
  | { readonly type: 'pick'; readonly way: Way }
  | { readonly type: 'put-back' }
  | { readonly type: 'mix' }
  | { readonly type: 'tend'; readonly spot: number }
  | { readonly type: 'take-tray' }
  | { readonly type: 'plant'; readonly spot: number }
  | { readonly type: 'take-letter' }
  | { readonly type: 'write-ledger' };

/** 되돌릴 수 없는 첫 일을 했는지. 이때 원고의 선택 칸이 확정된다. */
export function committed(s: ChapterState): boolean {
  return s.mixed || s.tended.length > 0;
}

/**
 * 확정 전에 드는 것은 미리보기다. 퇴비 길은 쇠스랑을 드는 것이 미리보기이고, 더미에 볏짚과 깻묵을 섞는 일이 확정이다
 * (원고 B: "퇴비를 직접 만들어 쓴다"). 섞은 뒤에는 퇴비를 한 짐씩 져 나른다.
 */
function canPick(s: ChapterState, way: Way): boolean {
  if (s.phase !== 'choose' || s.carrying !== null) return false;
  if (!committed(s)) return true;
  // 확정 뒤에는 퇴비 길만 다시 짐을 진다(남은 자리가 있을 때).
  return way === 'compost' && s.way === 'compost' && s.tended.length < TEND_ROWS.compost.length;
}

/** 행동이 지금 가능한지 */
export function can(s: ChapterState, a: ChapterAction): boolean {
  switch (a.type) {
    case 'touch-soil':
      return s.phase === 'look';
    case 'inspect':
      return s.carrying === null && (s.phase === 'look' || s.phase === 'choose') && !s.seen.includes(a.clue);
    case 'talk-neighbor':
      return (s.phase === 'look' || s.phase === 'choose') && !s.windowShut;
    case 'pick':
      return canPick(s, a.way);
    case 'put-back':
      return s.phase === 'choose' && s.carrying !== null && s.carrying === s.way && !committed(s);
    case 'mix':
      return s.phase === 'choose' && s.carrying === 'compost' && !s.mixed && !committed(s);
    case 'tend': {
      if (s.phase !== 'choose' || s.way === null || s.carrying !== s.way) return false;
      if (s.way === 'compost' && !s.mixed) return false;
      const spots = TEND_ROWS[s.way];
      return a.spot >= 0 && a.spot < spots.length && !s.tended.includes(a.spot);
    }
    case 'take-tray':
      return s.phase === 'plant' && s.carrying === null;
    case 'plant': {
      if (s.phase !== 'plant' || s.carrying !== 'tray' || s.way === null) return false;
      return a.spot >= 0 && a.spot < PLANT_ROWS[s.way].length && !s.planted.includes(a.spot);
    }
    case 'take-letter':
      return s.phase === 'postman' && !s.letter;
    case 'write-ledger':
      return s.phase === 'ledger';
  }
}

/** 행동을 적용한다. 지금 할 수 없는 행동이면 null */
export function reduce(s: ChapterState, a: ChapterAction): ChapterState | null {
  if (!can(s, a)) return null;
  switch (a.type) {
    case 'touch-soil':
      return { ...s, phase: 'choose' };
    case 'inspect':
      return { ...s, seen: [...s.seen, a.clue] };
    case 'talk-neighbor': {
      const shown = s.carrying && s.carrying !== 'tray' && !s.shown.includes(s.carrying) ? [...s.shown, s.carrying] : s.shown;
      return { ...s, talks: s.talks + 1, shown };
    }
    case 'pick':
      return { ...s, way: a.way, carrying: a.way };
    case 'put-back':
      return { ...s, way: null, carrying: null };
    case 'mix':
      // 쇠스랑은 더미에 꽂아 두고, 이제부터 퇴비를 한 짐씩 진다.
      return { ...s, way: 'compost', mixed: true, carrying: null };
    case 'tend': {
      const way = s.way!;
      const tended = [...s.tended, a.spot];
      const done = tended.length === TEND_ROWS[way].length;
      // 비료 포대 하나, 보리 바구니 하나로 모든 자리를 돈다. 퇴비는 한 짐이 두 자리다.
      const emptied = way === 'compost' && tended.length % COMPOST_SPOTS_PER_LOAD === 0;
      const carrying = done || emptied ? null : s.carrying;
      const windowShut = s.windowShut || (way === 'compost' && tended.length >= WINDOW_SHUT_AFTER);
      return { ...s, tended, carrying, windowShut, phase: done ? 'plant' : s.phase };
    }
    case 'take-tray':
      return { ...s, carrying: 'tray' };
    case 'plant': {
      const planted = [...s.planted, a.spot];
      const done = planted.length === PLANT_ROWS[s.way!].length;
      return { ...s, planted, carrying: null, phase: done ? 'postman' : s.phase };
    }
    case 'take-letter':
      return { ...s, letter: true, phase: 'ledger' };
    case 'write-ledger':
      return { ...s, phase: 'done' };
  }
}

/** 지금 가능한 모든 행동(시험과 길 안내에 쓴다) */
export function actions(s: ChapterState): ChapterAction[] {
  const all: ChapterAction[] = [
    { type: 'touch-soil' },
    ...CLUES.map((clue): ChapterAction => ({ type: 'inspect', clue })),
    { type: 'talk-neighbor' },
    ...WAYS.map((way): ChapterAction => ({ type: 'pick', way })),
    { type: 'put-back' },
    { type: 'mix' },
    ...[0, 1, 2, 3].map((spot): ChapterAction => ({ type: 'tend', spot })),
    { type: 'take-tray' },
    ...[0, 1].map((spot): ChapterAction => ({ type: 'plant', spot })),
    { type: 'take-letter' },
    { type: 'write-ledger' },
  ];
  return all.filter((a) => can(s, a));
}

/** 진행을 앞으로 밀어 주는 행동(길 안내 표식). 둘러보기·대화는 선택 사항이라 넣지 않는다. */
export function goals(s: ChapterState): ChapterAction[] {
  return actions(s).filter((a) => a.type !== 'inspect' && a.type !== 'talk-neighbor' && a.type !== 'put-back');
}

const PHASES: readonly Phase[] = ['look', 'choose', 'plant', 'postman', 'ledger', 'done'];
const isSpotList = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length <= n && new Set(v).size === v.length && v.every((x) => Number.isInteger(x) && x >= 0 && x < n);

/**
 * 저장해 둔 진행을 읽는다. 모양이 맞고 앞뒤가 맞는 상태만 받는다. 들고 있던 짐은 내려놓은 상태로 이어 간다.
 * 확정 전 상태는 저장하지 않으므로 확정되지 않은 상태도 받지 않는다.
 */
export function parseState(raw: unknown): ChapterState | null {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!o) return null;
  const phase = o.phase as Phase;
  const way = o.way as Way;
  if (!PHASES.includes(phase) || !WAYS.includes(way)) return null;
  const tendN = TEND_ROWS[way].length;
  const plantN = PLANT_ROWS[way].length;
  if (!isSpotList(o.tended, tendN) || !isSpotList(o.planted, plantN)) return null;
  if (!Array.isArray(o.seen) || !o.seen.every((c) => CLUES.includes(c as Clue))) return null;
  if (!Array.isArray(o.shown) || !o.shown.every((w) => WAYS.includes(w as Way))) return null;
  if (typeof o.mixed !== 'boolean' || typeof o.windowShut !== 'boolean' || typeof o.letter !== 'boolean') return null;
  if (!Number.isInteger(o.talks) || (o.talks as number) < 0) return null;
  const s: ChapterState = {
    phase,
    way,
    carrying: null,
    mixed: o.mixed,
    tended: [...o.tended],
    planted: [...o.planted],
    seen: [...new Set(o.seen as Clue[])],
    talks: o.talks as number,
    shown: [...new Set(o.shown as Way[])],
    windowShut: o.windowShut,
    letter: o.letter,
  };
  if (!committed(s) || (s.mixed && way !== 'compost')) return null;
  const order = PHASES.indexOf(phase);
  // 단계와 일의 양이 맞아야 한다.
  if (order >= 2 && s.tended.length !== tendN) return null;
  if (order <= 1 && s.tended.length === tendN) return null;
  if (order >= 3 && s.planted.length !== plantN) return null;
  if (order <= 2 && s.planted.length === plantN) return null;
  if (order >= 4 !== s.letter) return null;
  if (s.windowShut !== (way === 'compost' && s.tended.length >= WINDOW_SHUT_AFTER)) return null;
  return s;
}
