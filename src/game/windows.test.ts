import { describe, expect, it } from 'vitest';
import { splitRoute } from '../../tools/story02/routes.mjs';
import {
  PERFECT,
  confirmChoice,
  newRun,
  resolveRest,
  resolveWork,
  restReward,
  setMinigamesEnabled,
  sortingAccuracy,
  starsAccuracy,
  workReward,
  type ConfirmOptions,
  type ConfirmOutcome,
  type RunState,
} from './index.ts';

function confirm(state: RunState, index: number, opts: ConfirmOptions = {}): { state: RunState; outcome: ConfirmOutcome } {
  const r = confirmChoice(state, index, opts);
  if (!r.ok) throw new Error(`확정 거절: ${r.reason}`);
  return r;
}

function ok<T>(r: { ok: true; state: RunState; outcome: T } | { ok: false; reason: string }): { state: RunState; outcome: T } {
  if (!r.ok) throw new Error(`거절: ${r.reason}`);
  return r;
}

describe('일 보상 · 양파 고르기', () => {
  it.each([
    [0, 0],
    [0.1, 0],
    [0.125, 1],
    [0.25, 1],
    [0.5, 2],
    [0.625, 3],
    [0.75, 3],
    [11 / 12, 4],
    [0.998, 4],
    [PERFECT, 5],
    [1, 5],
    [1.5, 5],
    [-1, 0],
    [Number.NaN, 0],
  ])('성취율 %s → 농가 소득 +%s', (accuracy, reward) => {
    expect(workReward(accuracy)).toBe(reward);
  });

  it('양파 12개 중 바로 고른 수로 성취율을 낸다', () => {
    expect(sortingAccuracy(12)).toBe(1);
    expect(workReward(sortingAccuracy(12))).toBe(5);
    expect(workReward(sortingAccuracy(11))).toBe(4);
    expect(workReward(sortingAccuracy(6))).toBe(2);
    expect(workReward(sortingAccuracy(0))).toBe(0);
  });
});

describe('쉼 보상 · 원두막의 밤', () => {
  it('3 + 반올림(성취율 × 5), 건너뛰면 0.4로 +5', () => {
    expect(restReward(0.4)).toBe(5);
    expect(restReward(0.5)).toBe(6);
    expect(restReward(1)).toBe(8);
    expect(restReward(0)).toBe(3);
  });

  it('별 잇기 성취율은 max(0.5, 1 − 틀린 횟수 × 0.1)', () => {
    expect(starsAccuracy(0)).toBe(1);
    expect(starsAccuracy(3)).toBeCloseTo(0.7);
    expect(starsAccuracy(9)).toBe(0.5);
  });
});

describe('M5 재현 예시 · 서리·우박, 양파 고르기 건너뛰기, B A A A A A C C B', () => {
  const route = 'BAAAAACCB';
  function toRest(): { state: RunState; outcome: ConfirmOutcome; workOutcome: ConfirmOutcome } {
    let s = newRun(11, { events: ['frost', 'hail'] });
    let workOutcome: ConfirmOutcome | null = null;
    let last: ConfirmOutcome | null = null;
    for (const [i, p] of splitRoute(route).entries()) {
      const r = confirm(s, p.index);
      s = r.state;
      last = r.outcome;
      if (i === 5) {
        workOutcome = r.outcome;
        expect(confirmChoice(s, 0)).toEqual({ ok: false, reason: 'pending-window' });
        const w = ok(resolveWork(s, { skipped: true }));
        expect(w.outcome).toMatchObject({ kind: 'work', eventId: 'sorting', skipped: true, accuracy: 0, reward: 0, applied: [0, 0, 0, 0] });
        s = w.state;
      } else if (i < 8) {
        expect(r.outcome.windows, `${i + 1}번째`).toEqual([]);
      }
    }
    return { state: s, outcome: last!, workOutcome: workOutcome! };
  }

  it('6번 확정 뒤 7번 사건(선별장 회의)에 들어오며 양파 고르기 창을 띄운다', () => {
    const { workOutcome } = toRest();
    expect(workOutcome.n).toBe(6);
    expect(workOutcome.nextEventId).toBe('sorting');
    expect(workOutcome.after).toEqual([23, 51, 47, 54]);
    expect(workOutcome.windows).toEqual([{ kind: 'work', eventId: 'sorting' }]);
  });

  it('9번 뒤 11/35/59/73에서 쉼표 조건에 닿고, 창을 열기 전 값과 보상 뒤 값을 구분한다', () => {
    const { state, outcome } = toRest();
    expect(outcome.n).toBe(9);
    expect(outcome.after).toEqual([11, 35, 59, 73]);
    expect(outcome.windows).toEqual([{ kind: 'rest' }]);
    expect(state.rest).toEqual({ count: 1, offered: true });
    expect(state.stats).toEqual([11, 35, 59, 73]);

    const skipped = ok(resolveRest(state, { skipped: true }));
    expect(skipped.outcome).toMatchObject({ accuracy: 0.4, reward: 5, bonusIdx: null, applied: [0, 5, 0, 0] });
    expect(skipped.state.stats).toEqual([11, 40, 59, 73]);

    const perfect = ok(resolveRest(state, { accuracy: 1 }));
    expect(perfect.outcome).toMatchObject({ reward: 8, bonusIdx: 0, applied: [2, 8, 0, 0] });
    expect(perfect.state.stats).toEqual([13, 43, 59, 73]);

    // 쉼표는 한 판에 한 번이다. 10번째 확정 뒤에는 결말이므로 창이 없다.
    const last = confirm(skipped.state, 2);
    expect(last.outcome.windows).toEqual([]);
    expect(last.outcome.ending).not.toBeNull();
  });

  it('미니게임을 끄면 창과 보상이 모두 생략되고 선택 결과는 같다', () => {
    let s = newRun(11, { events: ['frost', 'hail'] });
    for (const p of splitRoute(route)) {
      const r = confirm(s, p.index, { minigames: false });
      expect(r.outcome.windows).toEqual([]);
      s = r.state;
    }
    expect(s.stats).toEqual([11, 35, 59, 73]);
    expect(s.rest).toEqual({ count: 1, offered: false });
    expect(s.work).toEqual({});
  });
});

describe('일·쉼 창의 순서와 설정 변경', () => {
  const atHail = () => {
    let s = newRun(3, { events: ['frost', 'hail'] });
    for (const i of [0, 0, 0, 0, 0]) s = confirm(s, i, { minigames: false }).state;
    return s; // 3번 A(쉼)를 고른 뒤 6번 우박 앞
  };

  it('일 창과 쉼표 조건이 겹치면 시제품처럼 일을 먼저 띄우고 쉼표는 다음 확정 때 다시 판정한다', () => {
    const s = atHail();
    expect(s.rest.count).toBe(1);
    const r = confirm({ ...s, stats: [40, 36, 50, 40] }, 0);
    expect(r.outcome.after[1]).toBe(30);
    expect(r.outcome.windows).toEqual([{ kind: 'work', eventId: 'sorting' }]);
    expect(r.outcome.restDeferred).toBe(true);
    expect(r.state.rest.offered).toBe(false);
    expect(resolveRest(r.state, { skipped: true })).toEqual({ ok: false, reason: 'wrong-window' });
    const w = ok(resolveWork(r.state, { accuracy: 1 }));
    expect(w.outcome.reward).toBe(5);
    expect(w.state.stats[0]).toBe(r.state.stats[0] + 5);
    const next = confirm(w.state, 0);
    expect(next.outcome.windows).toEqual([{ kind: 'rest' }]);
  });

  it('02의 실제 경로에서는 일 창과 쉼표 조건이 겹치지 않는다(6번까지 전 경로)', () => {
    let paths = 0;
    const walk = (s: RunState, depth: number) => {
      if (depth === 6 || s.ending) {
        paths++;
        return;
      }
      for (const i of [0, 1, 2]) {
        const r = confirm(s, i);
        expect(r.outcome.restDeferred).toBe(false);
        let next = r.state;
        while (next.pending.length) {
          const w = next.pending[0]!;
          next = ok<unknown>(w.kind === 'work' ? resolveWork(next, { skipped: true }) : resolveRest(next, { skipped: true })).state;
        }
        walk(next, depth + 1);
      }
    };
    for (const events of [['frost', 'hail'], ['frost', 'blight'], ['drought', 'hail'], ['drought', 'blight']]) walk(newRun(1, { events }), 0);
    // 일부 경로는 6번 전에 멈춘다. 끝까지 간 경로와 멈춘 경로를 모두 센다.
    expect(paths).toBeGreaterThan(2000);
  });

  it('일 창은 한 번만 띄운다', () => {
    let s = atHail();
    const r = confirm(s, 0);
    s = ok(resolveWork(r.state, { skipped: true })).state;
    expect(setMinigamesEnabled(s, true).pending).toEqual([]);
    expect(resolveWork(s, { skipped: true })).toEqual({ ok: false, reason: 'no-window' });
  });

  it('미니게임을 끄면 대기 창을 보상 없이 닫고, 다시 켜면 아직 하지 않은 일을 다시 띄운다', () => {
    const r = confirm(atHail(), 0);
    const off = setMinigamesEnabled(r.state, false);
    expect(off.pending).toEqual([]);
    expect(off.stats).toEqual(r.state.stats);
    const on = setMinigamesEnabled(off, true);
    expect(on.pending).toEqual([{ kind: 'work', eventId: 'sorting' }]);

    const restState = { ...r.state, pending: [{ kind: 'rest' as const }], rest: { count: 1, offered: true } };
    expect(setMinigamesEnabled(restState, false).rest).toEqual({ count: 1, offered: false });
  });
});
