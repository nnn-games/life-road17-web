import { describe, expect, it } from 'vitest';
import { STORY02 } from '../data/story02.ts';
import { newRun } from '../game/rules.ts';
import { finishChapter, EMPTY_CHAPTER, validateChapter } from '../save/chapter.ts';
import { validateSavedRun, RUN_VERSION } from '../save/run.ts';
import { chapterToRun, entryToRun } from './handoff.ts';
import { WAYS, type Way } from './progress.ts';

const EXPECT: Record<Way, readonly number[]> = {
  fertilizer: [47, 65, 50, 25],
  compost: [47, 54, 47, 40],
  barley: [41, 63, 48, 37],
};
const SEEDS = [0, 1, 7, 11, 123456789, 2 ** 32 - 1];

describe('1장 기록 → 본편 판 상태', () => {
  it('세 길 모두 원고 값·한 걸음·다음 사건 price·난수 호출 0으로 옮겨진다', () => {
    for (const seed of SEEDS) {
      const start = newRun(seed);
      for (const way of WAYS) {
        const run = chapterToRun(seed, way)!;
        expect(run.stats).toEqual(EXPECT[way]);
        expect(run.step).toBe(1);
        expect(run.events[1]).toBe('price');
        expect(run.events).toEqual(start.events);
        // 사건 1은 확률·돌발이 없어 새 판의 난수 호출에 더하지 않는다.
        expect(run.rngCalls).toBe(start.rngCalls);
        expect(run.flags.filter((f) => f === 'compost')).toHaveLength(way === 'compost' ? 1 : 0);
        expect(run.log).toHaveLength(1);
      }
    }
  });

  it('옮긴 판은 본편 저장 검사를 통과한다', () => {
    for (const way of WAYS) {
      const run = chapterToRun(11, way)!;
      const v = validateSavedRun({ v: RUN_VERSION, story: STORY02.id, savedAt: 1, run });
      expect(v.ok, JSON.stringify(v)).toBe(true);
    }
  });

  it('시드를 남긴 기록은 같은 판으로, 시드 없는 이전 기록과 값이 어긋난 기록은 옮기지 않는다', () => {
    const rec = finishChapter(EMPTY_CHAPTER, 'compost', [47, 54, 47, 40], 5, 77);
    const parsed = validateChapter(JSON.parse(JSON.stringify(rec)));
    expect(parsed.ok).toBe(true);
    const entry = parsed.ok ? parsed.record.ways.compost! : null;
    expect(entryToRun('compost', entry!)?.flags).toContain('compost');
    expect(entryToRun('compost', { at: 1, stats: [47, 54, 47, 40] })).toBeNull();
    expect(entryToRun('compost', { at: 1, stats: [47, 65, 50, 25], seed: 77 })).toBeNull();
    expect(validateChapter({ ways: { compost: { at: 1, stats: [47, 54, 47, 40], seed: -1 } }, last: 'compost', current: null }).ok).toBe(false);
  });
});
