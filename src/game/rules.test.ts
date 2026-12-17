import { describe, expect, it } from 'vitest';
import routesMd from '../../docs/verification/story-routes.md?raw';
import { ENDING_NAMES, FIXED_INPUTS } from '../../tools/story02/fixed-inputs.mjs';
import { parseRouteRows, splitRoute } from '../../tools/story02/routes.mjs';
import { STORY02 } from '../data/index.ts';
import type { Quad } from '../data/types.ts';
import {
  buildRunView,
  choiceView,
  confirmChoice,
  countedRng,
  drawAt,
  judgeEnding,
  lrRng,
  newRun,
  randomSeed,
  type ConfirmOptions,
  type ConfirmOutcome,
  type RunState,
} from './index.ts';

/** 성공(+)·실패(−)를 지정한 값으로 고정한다. */
const forced = (outcome: 'ok' | 'fail' | null) => (outcome ? () => (outcome === 'ok' ? 0 : 0.999999) : undefined);

function confirm(state: RunState, index: number, opts: ConfirmOptions = {}): { state: RunState; outcome: ConfirmOutcome } {
  const r = confirmChoice(state, index, { minigames: false, ...opts });
  if (!r.ok) throw new Error(`확정 거절: ${r.reason}`);
  return r;
}

/** 경로 문자열대로 확정한다(미니게임 끔). */
function play(events: readonly string[], route: string, seed = 1): RunState {
  let s = newRun(seed, { events });
  for (const p of splitRoute(route)) s = confirm(s, p.index, { draw: forced(p.outcome) }).state;
  return s;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

describe('난수', () => {
  it('시제품 lrRng와 같은 값을 낸다', () => {
    const r = lrRng(1);
    expect([r(), r(), r()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
    const q = lrRng(0xdeadbeef);
    expect([q(), q(), q()]).toEqual([0.9413696140982211, 0.26719574979506433, 0.772033357527107]);
  });

  it('시드와 호출 수만으로 같은 위치의 값을 다시 뽑는다', () => {
    const r = lrRng(20261216);
    const seq = [r(), r(), r(), r()];
    expect(drawAt(20261216, 0)).toBe(seq[0]);
    expect(drawAt(20261216, 3)).toBe(seq[3]);
    const c = countedRng(20261216, 2);
    expect(c.calls).toBe(2);
    expect(c.next()).toBe(seq[2]);
    expect(c.calls).toBe(3);
    expect(randomSeed(() => 0.5)).toBe(2147483648);
  });
});

describe('새 판', () => {
  it('시작값을 복사하고 두 돌발 묶음에서 하나씩 뽑는다', () => {
    const s = newRun(1);
    expect(s.stats).toEqual([52, 60, 50, 30]);
    expect(s.step).toBe(0);
    expect(s.events).toHaveLength(10);
    expect(['frost', 'drought']).toContain(s.events[3]);
    expect(['hail', 'blight']).toContain(s.events[5]);
    expect(s.rngCalls).toBe(2);
    // 시제품 stageRun: 묶음마다 floor(난수 × 후보 수)
    expect(s.events[3]).toBe(['frost', 'drought'][Math.floor(drawAt(1, 0) * 2)]);
    expect(s.events[5]).toBe(['hail', 'blight'][Math.floor(drawAt(1, 1) * 2)]);
  });

  it('돌발 후보를 고르게 뽑는다', () => {
    const counts: Record<string, number> = {};
    for (let seed = 0; seed < 4000; seed++) {
      const s = newRun(seed);
      const key = `${s.events[3]}·${s.events[5]}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    expect(Object.keys(counts).sort()).toEqual(['drought·blight', 'drought·hail', 'frost·blight', 'frost·hail']);
    for (const n of Object.values(counts)) expect(n).toBeGreaterThan(850);
  });

  it('돌발 배정을 고정해도 난수 소비 위치는 같다', () => {
    const s = newRun(5, { events: ['drought', 'hail'] });
    expect([s.events[3], s.events[5]]).toEqual(['drought', 'hail']);
    expect(s.rngCalls).toBe(2);
    expect(() => newRun(5, { events: ['hail', 'frost'] })).toThrow();
    expect(() => newRun(5, { events: ['frost'] })).toThrow();
    expect(() => newRun(1.5)).toThrow();
  });
});

describe('P1 · 미리보기와 첫 확정', () => {
  it('미리보기는 상태·난수를 바꾸지 않고, B 확정 뒤 47/54/47/40과 퇴비 표시 한 번, 2번 사건이다', () => {
    const s = deepFreeze(newRun(42, { events: ['frost', 'hail'] }));
    const before = JSON.stringify(s);
    const plant = STORY02.events[0]!;
    const preview = choiceView(plant.choices[1], s.flags, 1);
    buildRunView(s, { hints: 'num' });
    expect(JSON.stringify(s)).toBe(before);
    expect(preview.d).toEqual([-5, -6, -3, 10]);

    const r = confirm(s, 1);
    expect(r.state.stats).toEqual([47, 54, 47, 40]);
    expect(r.state.flags).toEqual(['compost']);
    expect(r.state.step).toBe(1);
    expect(r.state.events[r.state.step]).toBe('price');
    expect(r.outcome.view).toEqual(preview);
    expect(r.outcome.flagSet).toBe('compost');
    expect(r.state.rngCalls).toBe(s.rngCalls);
    // 같은 상태로 다시 확정해도 결과가 같다. 두 번 반영은 앱의 입력 잠금이 막는다.
    expect(confirm(s, 1).state).toEqual(r.state);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('잘못된 선택 번호와 끝난 판은 거절한다', () => {
    const s = newRun(1);
    expect(confirmChoice(s, 3)).toEqual({ ok: false, reason: 'bad-index' });
    expect(confirmChoice(s, -1)).toEqual({ ok: false, reason: 'bad-index' });
    const done = play(['frost', 'hail'], FIXED_INPUTS[0]!.route);
    expect(confirmChoice(done, 0)).toEqual({ ok: false, reason: 'ended' });
  });
});

describe('P2 · 조건부 대체', () => {
  it('품앗이가 있으면 서리 C는 −4/−4/+8/+3, 없으면 −6/−5/+5/+2 한 세트만 반영한다', () => {
    const withPumasi = play(['frost', 'hail'], 'AAC');
    const r1 = confirm(withPumasi, 2);
    expect(r1.outcome.view.changed).toBe(true);
    expect(r1.outcome.raw).toEqual([-4, -4, 8, 3]);
    expect(r1.outcome.applied).toEqual([-4, -4, 8, 3]);
    expect(r1.outcome.view.label).toBe('이웃 밭까지 함께 덮는다');

    const without = play(['frost', 'hail'], 'AAA');
    const r2 = confirm(without, 2);
    expect(r2.outcome.view.changed).toBe(false);
    expect(r2.outcome.raw).toEqual([-6, -5, 5, 2]);
    expect(r2.state.stats).toEqual(without.stats.map((v, j) => v + ([-6, -5, 5, 2][j] ?? 0)));
  });

  it('9번 C는 청년을 가르쳤으면 문구까지 바뀐다', () => {
    const s = play(['frost', 'hail'], 'AACCAAAA');
    const v = choiceView(STORY02.events.find((e) => e.id === 'solar')!.choices[2], s.flags, 2);
    expect(v.label).toBe('청년에게 밭을 물려줄 준비를 한다');
    expect(v.d).toEqual([-3, -1, 3, 9]);
  });
});

describe('P3 · 고비의 확률 경계', () => {
  const atHarvest = () => play(['drought', 'hail'], 'BCBBCAC');

  it('판정값 0.449는 성공, 0.45는 실패다', () => {
    const s = atHarvest();
    expect(s.events[s.step]).toBe('harvest');
    const ok = confirm(s, 1, { draw: () => 0.449 });
    expect(ok.outcome.risk).toMatchObject({ success: true, roll: 0.449, p: 0.45 });
    expect(ok.outcome.raw).toEqual([12, -4, 0, 5]);
    const fail = confirm(s, 1, { draw: () => 0.45 });
    expect(fail.outcome.risk).toMatchObject({ success: false, roll: 0.45 });
    expect(fail.outcome.raw).toEqual([-15, -3, 0, -2]);
    expect(ok.state.rngCalls).toBe(s.rngCalls + 1);
    expect(fail.state.rngCalls).toBe(s.rngCalls + 1);
  });

  it('주입하지 않으면 시드의 다음 난수 한 번으로 판정한다', () => {
    const s = atHarvest();
    const r = confirm(s, 1);
    expect(r.outcome.risk?.roll).toBe(drawAt(s.seed, s.rngCalls));
    expect(r.outcome.risk?.success).toBe(drawAt(s.seed, s.rngCalls) < 0.45);
  });
});

describe('P4 · 결말 경계와 고정 경로', () => {
  it('25/25/25/49는 희망, 24/25/25/49는 버팀, 10/80/80/80은 멈춤이다', () => {
    expect(judgeEnding(STORY02, [25, 25, 25, 49], 10, [])?.kind).toBe('hope');
    expect(judgeEnding(STORY02, [24, 25, 25, 49], 10, [])?.kind).toBe('survive');
    expect(judgeEnding(STORY02, [25, 25, 25, 48], 10, [])?.kind).toBe('survive');
    expect(judgeEnding(STORY02, [10, 80, 80, 80], 3, [])).toMatchObject({ kind: 'broken', step: 3, limitHit: [0] });
    expect(judgeEnding(STORY02, [11, 80, 80, 80], 3, [])).toBeNull();
    expect(judgeEnding(STORY02, [25, 25, 25, 49], 10, ['pumasi', 'young'])?.kind).toBe('secret');
    expect(judgeEnding(STORY02, [25, 25, 25, 49], 10, ['pumasi'])?.kind).toBe('hope');
    expect(judgeEnding(STORY02, [24, 25, 25, 49], 10, ['pumasi', 'young'])).toMatchObject({ kind: 'survive', belowFloor: [0], hopeGap: 0 });
  });

  it('열 번째 확정에서 경계값 그대로 판정한다', () => {
    const at10 = play(['frost', 'hail'], 'AAAAAAAAA');
    expect(at10.step).toBe(9);
    // 10번 A: −5/−2/0/+10
    const hope = confirm({ ...at10, stats: [30, 27, 25, 39] }, 0);
    expect(hope.state.stats).toEqual([25, 25, 25, 49]);
    expect(hope.outcome.ending?.kind).toBe('hope');
    const survive = confirm({ ...at10, stats: [29, 27, 25, 39] }, 0);
    expect(survive.state.stats).toEqual([24, 25, 25, 49]);
    expect(survive.outcome.ending).toMatchObject({ kind: 'survive', belowFloor: [0] });
  });

  it.each(FIXED_INPUTS.map((t) => [t.id, t] as const))('%s 고정 입력의 최종값과 결말이 같다', (_, t) => {
    const s = play(t.events, t.route);
    expect(s.stats).toEqual(t.stats);
    expect(ENDING_NAMES[s.ending!.kind]).toBe(t.ending);
  });

  it('결말 재현표의 02 네 행과 같다', () => {
    const rows = parseRouteRows(routesMd, '02');
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      const s = play(row.events, row.route);
      expect([row.route, s.stats]).toEqual([row.route, row.stats]);
      expect(ENDING_NAMES[s.ending!.kind]).toBe(row.ending);
    }
  });

  it('숨은 결말은 후일담 세 개와 소포를 함께 낸다', () => {
    const s = play(['frost', 'hail'], 'AACCAAAACA');
    expect(s.ending).toMatchObject({ kind: 'secret', base: 'hope', step: 10 });
    // 원고 순서: compost, box, pumasi, young, coop, contract 중 조건이 맞는 앞의 셋
    expect([...s.flags].sort()).toEqual(['contract', 'coop', 'pumasi', 'young']);
    expect(s.ending?.epilogue).toEqual([
      '품앗이로 이웃 밭과 내 밭을 번갈아 맸다.',
      '청년 농부에게 밭 두 이랑과 쉰 해의 이야기를 내주었다.',
      '마을 이름을 달고 양파를 함께 내보냈다.',
    ]);
    expect(s.ending?.parcel).toMatchObject({ item: '양파 한 자루', to: 6 });
  });

  it('멈춘 판에서도 소포 조건을 채웠으면 발송을 기록하고, 품앗이가 없으면 소포가 없다', () => {
    const broken = play(['drought', 'hail'], 'ACCAAABB−B');
    expect(broken.ending?.kind).toBe('broken');
    expect(broken.ending?.parcel).toMatchObject({ if: 'pumasi' });
    const none = play(['drought', 'hail'], 'BAABAABAAB');
    expect(none.ending?.parcel).toBeNull();
  });

  it('값은 0~100으로 제한하고 실제 변화량을 따로 기록한다', () => {
    const s = { ...newRun(1, { events: ['frost', 'hail'] }), stats: [97, 3, 50, 98] as Quad };
    // 1번 A: −5/+5/0/−5, 1번 C: −11/+3/−2/+7
    const r = confirm({ ...s, stats: [99, 97, 50, 98] }, 2);
    expect(r.outcome.raw).toEqual([-11, 3, -2, 7]);
    expect(r.outcome.applied).toEqual([-11, 3, -2, 2]);
    expect(r.state.stats).toEqual([88, 100, 48, 100]);
  });
});

describe('진입 효과와 회상', () => {
  it('계약이 있으면 우박 진입에 −4/0/0/0, 고비 진입에 +6/0/0/−2를 선택 비용과 따로 적용한다', () => {
    const s = play(['frost', 'hail'], 'AAAA');
    const toHail = confirm(s, 0);
    expect(toHail.outcome.nextEventId).toBe('hail');
    expect(toHail.outcome.enter).toEqual([
      {
        kind: 'enter',
        n: 6,
        eventId: 'hail',
        flag: 'contract',
        note: '계약한 상인이 상처 난 양파는 받지 않겠다고 전화한다.',
        raw: [-4, 0, 0, 0],
        applied: [-4, 0, 0, 0],
        after: toHail.state.stats,
      },
    ]);
    expect(toHail.outcome.afterChoice[0] - 4).toBe(toHail.state.stats[0]);
    expect(toHail.state.log.map((e) => e.kind)).toEqual(['choice', 'choice', 'choice', 'choice', 'choice', 'enter']);

    const s7 = play(['frost', 'hail'], 'AAAAAA');
    const toHarvest = confirm(s7, 0);
    expect(toHarvest.outcome.enter.map((e) => [e.eventId, e.raw])).toEqual([['harvest', [6, 0, 0, -2]]]);
  });

  it('계약이 없으면 진입 효과가 없다', () => {
    const s = play(['frost', 'hail'], 'ABAA');
    expect(confirm(s, 0).outcome.enter).toEqual([]);
  });

  it('진입 효과로 한계에 닿으면 그 자리에서 멈춘다', () => {
    const s = play(['frost', 'hail'], 'AAAA');
    // 5번 A(−8/−3/+3/+7) 뒤 소득 14 → 우박 진입 −4 → 10
    const r = confirm({ ...s, stats: [22, 60, 50, 30] }, 0);
    expect(r.outcome.afterChoice[0]).toBe(14);
    expect(r.state.stats[0]).toBe(10);
    expect(r.outcome.ending).toMatchObject({ kind: 'broken', step: 5, limitHit: [0] });
    expect(r.outcome.nextEventId).toBeNull();
  });

  it('선택으로 이미 한계에 닿았으면 다음 진입 효과를 적용하지 않는다', () => {
    const s = play(['frost', 'hail'], 'AAAA');
    const r = confirm({ ...s, stats: [18, 60, 50, 30] }, 0);
    expect(r.outcome.afterChoice[0]).toBe(10);
    expect(r.outcome.enter).toEqual([]);
    expect(r.outcome.ending?.kind).toBe('broken');
  });

  it('다음 사건의 회상과 우체부 문장을 함께 돌려준다', () => {
    const toHands = confirm(play(['frost', 'hail'], 'B'), 1);
    expect(toHands.outcome.nextEventId).toBe('hands');
    expect(toHands.outcome.echoes).toEqual(['직거래 단골 한 집이 김매기 날 새참을 보내겠다고 전화한다.']);
    expect(toHands.outcome.postman).toMatch(/^빨간 이륜차가/);
    const toYoung = confirm(play(['frost', 'hail'], 'BAA'), 0);
    expect(toYoung.outcome.echoes).toEqual(['청년이 퇴비 더미에 코를 대 보더니 만드는 법을 묻는다.']);
  });
});
