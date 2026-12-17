// 어드벤처 1장 「모종 심는 가을」의 기록. 세 길 가운데 어느 저녁을 끝까지 살아 봤는지와 그때의 네 자원을 남긴다.
// 진행 중인 저녁은 확정(되돌릴 수 없는 첫 밭일) 뒤부터 이정표마다 남긴다(current). 확정 전의 들기·내려놓기는 남기지 않는다.
// 진행 상태의 세부 모양은 어드벤처 진행 모듈(src/adventure/progress.ts parseState)이 검사한다. 이 모듈은 겉모양만 본다.
export const CHAPTER_VERSION = 1;
export type ChapterWay = 'fertilizer' | 'compost' | 'barley';
export const CHAPTER_WAYS: readonly ChapterWay[] = ['fertilizer', 'compost', 'barley'];

export interface ChapterEntry {
  /** 끝낸 시각(ms) */
  readonly at: number;
  /** 장을 마친 뒤의 네 자원(농가 소득·몸과 일손·이웃 농가·땅의 내일) */
  readonly stats: readonly [number, number, number, number];
  /** 그 저녁의 판 시드. 본편 판으로 옮길 때 같은 돌발 배정을 다시 만든다(이전 기록에는 없을 수 있다). */
  readonly seed?: number;
}

/** 진행 중인 저녁. 시드와 선택 칸으로 규칙 상태를 다시 계산하므로 자원 값은 남기지 않는다. */
export interface ChapterCurrent {
  readonly seed: number;
  /** 진행 상태(src/adventure/progress.ts ChapterState) */
  readonly progress: unknown;
  /** 저장 시각(ms) */
  readonly at: number;
}

export interface ChapterRecord {
  readonly ways: Readonly<Partial<Record<ChapterWay, ChapterEntry>>>;
  /** 가장 최근에 끝낸 길 */
  readonly last: ChapterWay | null;
  readonly current: ChapterCurrent | null;
}

export const EMPTY_CHAPTER: ChapterRecord = Object.freeze({ ways: Object.freeze({}), last: null, current: null });

const isStat = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;

export function validateChapter(raw: unknown): { ok: true; record: ChapterRecord } | { ok: false; reason: string } {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!body) return { ok: false, reason: 'not-object' };
  const src = body.ways && typeof body.ways === 'object' ? (body.ways as Record<string, unknown>) : null;
  if (!src) return { ok: false, reason: 'ways' };
  const ways: Partial<Record<ChapterWay, ChapterEntry>> = {};
  for (const [k, v] of Object.entries(src)) {
    if (!CHAPTER_WAYS.includes(k as ChapterWay)) return { ok: false, reason: `way:${k}` };
    const e = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
    const stats: unknown = e?.stats;
    if (!e || typeof e.at !== 'number' || !Number.isFinite(e.at) || !Array.isArray(stats) || stats.length !== 4 || !stats.every(isStat)) {
      return { ok: false, reason: `entry:${k}` };
    }
    if (e.seed !== undefined && !(Number.isInteger(e.seed) && (e.seed as number) >= 0 && (e.seed as number) < 2 ** 32)) return { ok: false, reason: `seed:${k}` };
    const [a, b, c, d] = stats as number[];
    ways[k as ChapterWay] = e.seed === undefined ? { at: e.at, stats: [a!, b!, c!, d!] } : { at: e.at, stats: [a!, b!, c!, d!], seed: e.seed as number };
  }
  const last = body.last === null || body.last === undefined ? null : body.last;
  if (last !== null && !(typeof last === 'string' && last in ways)) return { ok: false, reason: 'last' };
  let current: ChapterCurrent | null = null;
  if (body.current !== null && body.current !== undefined) {
    const c = typeof body.current === 'object' ? (body.current as Record<string, unknown>) : null;
    if (!c || !Number.isInteger(c.seed) || typeof c.at !== 'number' || !c.progress || typeof c.progress !== 'object') return { ok: false, reason: 'current' };
    current = { seed: c.seed as number, progress: c.progress, at: c.at };
  }
  return { ok: true, record: { ways, last: last as ChapterWay | null, current } };
}

/** 진행 중인 저녁을 남기거나(이정표) 지운다(null). */
export function withCurrent(record: ChapterRecord, current: ChapterCurrent | null): ChapterRecord {
  return { ...record, current };
}

/** 한 길을 끝냈을 때의 새 기록. 같은 길은 최근 값으로 바꾼다. */
export function finishChapter(record: ChapterRecord, way: ChapterWay, stats: ChapterEntry['stats'], at: number, seed?: number): ChapterRecord {
  const copy = [...stats] as unknown as ChapterEntry['stats'];
  const entry: ChapterEntry = seed === undefined ? { at, stats: copy } : { at, stats: copy, seed };
  return { ways: { ...record.ways, [way]: entry }, last: way, current: record.current };
}
