import { describe, expect, it } from 'vitest';
import { getStory } from '../data/index.ts';
import { lrRng } from '../game/rng.ts';
import { sortingAccuracy, workReward } from '../game/windows.ts';
import {
  buildDeck,
  goodCountFor,
  isCorrectSide,
  SORT_MAX_RUN,
  SORT_MOVE_SECONDS,
  SORT_ROLL_SECONDS,
  sortAccuracy,
  sortKinds,
  sortTiming,
  SortRound,
  type SortEvent,
  type SortItemKind,
} from './sort-logic.ts';

const story = getStory(2);
const work = story.work;

function runOf(deck: readonly SortItemKind[]): number {
  let best = 0;
  let run = 0;
  deck.forEach((k, i) => {
    run = i > 0 && deck[i - 1]?.good === k.good ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

function round(easy = false, reducedMotion = false, seed = 7): SortRound {
  return new SortRound(buildDeck(work, lrRng(seed)), sortTiming(work, { easy, reducedMotion }));
}

/** 시간을 잘게 흘린다(프레임 0.016 s) */
function tick(r: SortRound, seconds: number, step = 1 / 60): SortEvent[] {
  const out: SortEvent[] = [];
  let left = seconds;
  while (left > 1e-9) {
    const d = Math.min(step, left);
    out.push(...r.advance(d));
    left -= d;
  }
  return out;
}

describe('양파 고르기 항목', () => {
  it('원고 이름을 에셋 ID·그림에 잇는다', () => {
    const k = sortKinds(work);
    expect(k.good.map((x) => [x.id, x.label])).toEqual([
      ['item.firm', '단단한 양파'],
      ['item.fine-skin', '껍질 고운 양파'],
      ['item.heavy', '묵직한 양파'],
    ]);
    expect(k.bad.map((x) => [x.id, x.label])).toEqual([
      ['item.soft', '무른 양파'],
      ['item.sprouted', '싹 난 양파'],
      ['item.stone', '섞여 든 돌'],
    ]);
    expect(k.good.every((x) => x.good) && k.bad.every((x) => !x.good)).toBe(true);
    expect(k.good.filter((x) => x.heavy).map((x) => x.id)).toEqual(['item.heavy']);
  });

  it('12개: 좋은 것 7·나쁜 것 5, 여섯 종류가 모두 나오고 같은 쪽은 3개까지만 잇따른다', () => {
    expect(goodCountFor(work)).toBe(7);
    for (let seed = 1; seed <= 200; seed++) {
      const deck = buildDeck(work, lrRng(seed));
      expect(deck).toHaveLength(12);
      expect(deck.filter((k) => k.good)).toHaveLength(7);
      expect(new Set(deck.map((k) => k.id)).size).toBe(6);
      expect(runOf(deck)).toBeLessThanOrEqual(SORT_MAX_RUN);
    }
  });

  it('같은 시드는 같은 순서, 다른 시드는 다른 순서를 낸다(놀이 자체 난수)', () => {
    const a = buildDeck(work, lrRng(42)).map((k) => k.id);
    const b = buildDeck(work, lrRng(42)).map((k) => k.id);
    const c = buildDeck(work, lrRng(43)).map((k) => k.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('좋은 것은 자루, 나쁜 것은 옆, 시간 초과는 늘 틀린 것', () => {
    const k = sortKinds(work);
    const firm = k.good[0] as SortItemKind;
    const stone = k.bad[2] as SortItemKind;
    expect(isCorrectSide(firm, 'sack')).toBe(true);
    expect(isCorrectSide(firm, 'crate')).toBe(false);
    expect(isCorrectSide(stone, 'crate')).toBe(true);
    expect(isCorrectSide(stone, 'sack')).toBe(false);
    expect(isCorrectSide(firm, 'timeout')).toBe(false);
    expect(isCorrectSide(stone, 'timeout')).toBe(false);
  });
});

describe('양파 고르기 시간', () => {
  it('일반 2.2 s, 쉬움 3.0 s, 굴러옴 0.35 s, 넣기 0.3 s. 움직임 줄이기는 굴러옴 없음', () => {
    expect(sortTiming(work, { easy: false, reducedMotion: false })).toEqual({ limit: 2.2, roll: SORT_ROLL_SECONDS, move: SORT_MOVE_SECONDS });
    expect(sortTiming(work, { easy: true, reducedMotion: false }).limit).toBe(3);
    expect(sortTiming(work, { easy: false, reducedMotion: true }).roll).toBe(0);
    expect(SORT_ROLL_SECONDS).toBe(0.35);
    expect(SORT_MOVE_SECONDS).toBe(0.3);
  });

  it('제한 시간이 지나면 시간 초과로 틀린 것으로 세고 다음 항목으로 간다', () => {
    const r = round();
    const ev = r.start();
    expect(ev[0]).toMatchObject({ type: 'item', index: 0 });
    expect(r.phase).toBe('roll');
    // 굴러옴 0.35 s가 끝나야 제한 시간이 흐른다.
    expect(tick(r, 0.34).some((e) => e.type === 'timer')).toBe(false);
    expect(tick(r, 0.02).some((e) => e.type === 'timer')).toBe(true);
    expect(r.phase).toBe('wait');
    expect(r.timeLeft).toBeGreaterThan(2.1);
    // 2.2 s 직전에는 아직 기다린다.
    expect(tick(r, 2.15).some((e) => e.type === 'timeout')).toBe(false);
    const late = tick(r, 0.1);
    expect(late.find((e) => e.type === 'timeout')).toMatchObject({ index: 0 });
    expect(r.records[0]).toMatchObject({ side: 'timeout', correct: false });
    expect(r.correct).toBe(0);
    // 밀려남 0.3 s 뒤 다음 항목
    const after = tick(r, 0.31);
    expect(after.find((e) => e.type === 'land')).toMatchObject({ index: 0, side: 'timeout', correct: false });
    expect(after.find((e) => e.type === 'item')).toMatchObject({ index: 1 });
  });

  it('쉬움에서는 2.2 s가 지나도 아직 고를 수 있다', () => {
    const r = round(true);
    r.start();
    tick(r, 0.35 + 2.5);
    expect(r.phase).toBe('wait');
    expect(r.answer('sack')[0]).toMatchObject({ type: 'answer', index: 0 });
  });

  it('한 프레임이 길어도(dt 큼) 단계를 차례로 넘긴다', () => {
    const r = round();
    r.start();
    const ev = r.advance(0.35 + 2.2 + 0.3 + 0.0001);
    expect(ev.map((e) => e.type)).toEqual(['timer', 'timeout', 'land', 'item']);
  });

  it('잘못된 dt(음수·NaN)는 시간을 흘리지 않는다', () => {
    const r = round();
    r.start();
    expect(r.advance(-1)).toEqual([]);
    expect(r.advance(Number.NaN)).toEqual([]);
    expect(r.phase).toBe('roll');
  });
});

describe('양파 고르기 입력과 성취율', () => {
  /** 덱을 보고 원하는 만큼 맞게 고른다. */
  function play(r: SortRound, wantCorrect: number): SortEvent[] {
    const all: SortEvent[] = [...r.start()];
    let i = 0;
    while (r.phase !== 'done') {
      const item = r.current as SortItemKind;
      const right = item.good ? 'sack' : 'crate';
      const wrong = item.good ? 'crate' : 'sack';
      all.push(...r.answer(i < wantCorrect ? right : wrong));
      all.push(...tick(r, 0.31));
      i++;
    }
    return all;
  }

  it('만점: 12개를 모두 제자리에 넣으면 성취율 1, 보상 +5', () => {
    const r = round();
    const ev = play(r, 12);
    const done = ev.filter((e) => e.type === 'done');
    expect(done).toHaveLength(1);
    expect(done[0]).toEqual({ type: 'done', correct: 12, total: 12, accuracy: 1 });
    expect(workReward(r.accuracy)).toBe(5);
  });

  it('절반: 6개를 맞히면 성취율 0.5(규칙 모듈 sortingAccuracy와 같음), 보상 +2', () => {
    const r = round();
    play(r, 6);
    expect(r.correct).toBe(6);
    expect(r.accuracy).toBe(0.5);
    expect(r.accuracy).toBe(sortingAccuracy(6, story));
    expect(workReward(r.accuracy)).toBe(2);
  });

  it('넣는 중·끝난 뒤의 입력은 무시하고 한 항목에 한 번만 센다', () => {
    const r = round();
    r.start();
    expect(r.answer('sack')).toHaveLength(1);
    expect(r.answer('sack')).toEqual([]);
    expect(r.answer('crate')).toEqual([]);
    expect(r.decided).toBe(1);
    // 끝까지 시간 초과로 보낸다.
    tick(r, 40);
    expect(r.phase).toBe('done');
    expect(r.decided).toBe(12);
    expect(r.answer('sack')).toEqual([]);
    expect(r.advance(1)).toEqual([]);
  });

  it('굴러오는 중에도 고를 수 있다', () => {
    const r = round();
    r.start();
    expect(r.phase).toBe('roll');
    expect(r.answer('crate')[0]).toMatchObject({ type: 'answer', side: 'crate' });
  });

  it('모두 시간 초과면 성취율 0', () => {
    const r = round();
    r.start();
    const ev = tick(r, 60, 0.1);
    expect(ev.filter((e) => e.type === 'timeout')).toHaveLength(12);
    expect(ev.filter((e) => e.type === 'done')).toHaveLength(1);
    expect(r.accuracy).toBe(0);
  });

  it('sortAccuracy는 0~1로 제한한다', () => {
    expect(sortAccuracy(13, 12)).toBe(1);
    expect(sortAccuracy(-1, 12)).toBe(0);
    expect(sortAccuracy(3, 0)).toBe(0);
  });
});
