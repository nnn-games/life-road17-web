import { describe, expect, it } from 'vitest';
import { STORY02, findEvent } from '../data/index.ts';
import { buildRunView, choiceView, confirmChoice, deriveTraces, hintFor, moodFor, newRun, type RunState } from './index.ts';

const plantB = choiceView(STORY02.events[0]!.choices[1], [], 1);
const harvestB = choiceView(findEvent(STORY02, 'harvest')!.choices[1], [], 1);

function confirmAll(state: RunState, picks: number[]): RunState {
  let s = state;
  for (const i of picks) {
    const r = confirmChoice(s, i, { minigames: false });
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
  }
  return s;
}

describe('예감 표시', () => {
  it('절댓값 5 이상만 ▲▼로 보인다(첫 B: 농가 소득 ▼ · 몸과 일손 ▼ · 땅의 내일 ▲)', () => {
    expect(hintFor(plantB, 'dir')).toEqual([
      { idx: 0, dir: 'down', value: null },
      { idx: 1, dir: 'down', value: null },
      { idx: 3, dir: 'up', value: null },
    ]);
  });

  it('숫자 모드는 값을 함께, 기호만 모드는 방향 없이 자원만 보인다', () => {
    expect(hintFor(plantB, 'num').map((h) => h.value)).toEqual([-5, -6, 10]);
    expect(hintFor(plantB, 'icon')).toEqual([
      { idx: 0, dir: null, value: null },
      { idx: 1, dir: null, value: null },
      { idx: 3, dir: null, value: null },
    ]);
  });

  it('확률 선택은 성공·실패의 부호가 다르면 ?이고 숫자 모드에서도 값을 보이지 않는다', () => {
    // 성공 +12/−4/0/+5, 실패 −15/−3/0/−2
    expect(hintFor(harvestB, 'num')).toEqual([
      { idx: 0, dir: 'unknown', value: null },
      { idx: 3, dir: 'unknown', value: null },
    ]);
  });
});

describe('한 판의 보기', () => {
  it('세 선택에 DOM과 3D가 함께 쓸 대상 ID를 붙이고 문턱값을 함께 준다', () => {
    const v = buildRunView(newRun(9, { events: ['frost', 'hail'] }));
    expect(v.event?.choices.map((c) => c.targetId)).toEqual(['e01.a', 'e01.b', 'e01.c']);
    expect(v.event).toMatchObject({ id: 'plant', n: 1, total: 10, fx: 'dusk', mood: 'neutral', random: false });
    expect(v.thresholds).toEqual({ limit: 10, floor: 25, hopeIdx: 3, hopeMin: 49 });
    expect(v.stats[3]).toMatchObject({ value: 30, target: 49, meetsTarget: false, belowFloor: false });
    expect(v.stats[0]).toMatchObject({ label: '농가 소득', target: null, change: 0 });
    expect(v.randomEvents.map((r) => [r.slot, r.id, r.met])).toEqual([
      [4, 'frost', false],
      [6, 'hail', false],
    ]);
  });

  it('조건부 대체는 같은 대상 ID에서 문구만 바뀐다', () => {
    const s = confirmAll(newRun(9, { events: ['frost', 'hail'] }), [0, 0, 2]);
    const c = buildRunView(s).event!.choices[2]!;
    expect(c).toMatchObject({ targetId: 'e04.c', changed: true, altIf: 'pumasi', label: '이웃 밭까지 함께 덮는다' });
  });

  it('최근 변화는 선택과 진입 효과를 합치고 흔적은 선택 기록에서 다시 계산한다', () => {
    const s = confirmAll(newRun(9, { events: ['frost', 'hail'] }), [1, 0, 2, 0, 0]);
    const v = buildRunView(s);
    expect(v.recent.map((e) => e.kind)).toEqual(['choice', 'enter']);
    // 5번 A −8/−3/+3/+7, 우박 진입 −4
    expect(v.stats.map((x) => x.change)).toEqual([-12, -3, 3, 7]);
    expect(v.traces.map((t) => t.id)).toEqual([
      'trace.compost-heap',
      'trace.neighbor-window-closed',
      'trace.ledger-contract-stamp',
      'trace.pumasi-boot-prints',
      'trace.fleece-own-field',
      'trace.youth-nametags',
    ]);
    expect(deriveTraces(s)).toEqual(v.traces);
  });

  it('대체·확률 결과에 따라 다른 흔적을 남긴다', () => {
    const withCompost = confirmAll(newRun(9, { events: ['drought', 'blight'] }), [1, 2, 1, 1]);
    expect(deriveTraces(withCompost).map((t) => t.id)).toContain('trace.drip-hose-half');
    const without = confirmAll(newRun(9, { events: ['drought', 'blight'] }), [0, 2, 1, 1]);
    expect(deriveTraces(without).map((t) => t.id)).toContain('trace.drip-hose-full');
  });

  it('쉼 표시는 쉼을 한 번 고른 뒤 쉼표 전까지만 보인다', () => {
    const fresh = buildRunView(newRun(9, { events: ['frost', 'hail'] }));
    expect(fresh.event?.choices.some((c) => c.showRest)).toBe(false);
    const s = confirmAll(newRun(9, { events: ['frost', 'hail'] }), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const v = buildRunView(s);
    expect(v.event?.id).toBe('seed');
    expect(v.event?.choices.map((c) => c.showRest)).toEqual([false, false, true]);
    expect(buildRunView({ ...s, rest: { count: 1, offered: true } }).event?.choices[2]?.showRest).toBe(false);
  });

  it('결말에서는 사건 없이 결말과 표정을 준다', () => {
    const s = confirmAll(newRun(9, { events: ['frost', 'hail'] }), [0, 0, 2, 2, 0, 0, 0, 0, 2, 0]);
    const v = buildRunView(s);
    expect(v.event).toBeNull();
    expect(v.ending?.kind).toBe('secret');
    expect(v.mood).toBe('hopeful');
    expect(v.randomEvents.every((r) => r.met)).toBe(true);
  });

  it('표정은 시제품 stageMood 순서를 따른다', () => {
    const s = newRun(9, { events: ['frost', 'hail'] });
    expect(moodFor(s)).toBe('neutral');
    expect(moodFor({ ...s, stats: [18, 60, 50, 30] })).toBe('sad');
    expect(moodFor({ ...s, stats: [26, 60, 50, 30] })).toBe('worried');
    const afterB = confirmAll(s, [1]);
    // 2번 사건의 분위기는 worried
    expect(moodFor(afterB)).toBe('worried');
  });
});
