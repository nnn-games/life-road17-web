// 1장 기록을 본편 판(lr17web.s02.run)으로 옮기는 변환. 1장은 원고 사건 1과 같은 규칙(confirmChoice)으로 판정했으므로,
// 같은 시드의 새 판에 같은 선택 칸을 다시 적용하면 본편에서 고른 것과 같은 판 상태가 된다(자원·이력·퇴비 표시·돌발 배정).
// 본편 연결(출시 단위 ‘나’)을 켤 때 이 함수를 쓴다. 지금 출시 단위는 ‘가’(1장 단독 체험)다.
import { confirmChoice, newRun } from '../game/rules.ts';
import type { RunState } from '../game/types.ts';
import type { ChapterEntry } from '../save/chapter.ts';
import { WAY_INDEX, type Way } from './progress.ts';

/** 시드와 길로 1장을 마친 본편 판 상태를 만든다. 규칙이 거절하면 null */
export function chapterToRun(seed: number, way: Way): RunState | null {
  const out = confirmChoice(newRun(seed), WAY_INDEX[way], { minigames: false });
  return out.ok ? out.state : null;
}

/** 기록 한 줄을 옮긴다. 시드가 없는 이전 기록이나 자원이 맞지 않는 기록은 옮기지 않는다(null). */
export function entryToRun(way: Way, entry: ChapterEntry): RunState | null {
  if (entry.seed === undefined) return null;
  const run = chapterToRun(entry.seed, way);
  if (!run || run.stats.some((v, i) => v !== entry.stats[i])) return null;
  return run;
}
