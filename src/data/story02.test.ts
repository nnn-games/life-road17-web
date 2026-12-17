import { describe, expect, it } from 'vitest';
import md from '../../docs/features/stories/02.md?raw';
import { parseDelta, parseManuscript } from '../../tools/story02/manuscript.mjs';
import { ROUTE_PATTERN, checkAssignment, splitRoute } from '../../tools/story02/routes.mjs';
import { projectStory } from '../../tools/story02/story-data.mjs';
import { STORY02_TRACES } from './story02-traces.ts';
import { STORY02, choiceTargetId, findEvent, knownFlags, parseChoiceTargetId, slotCandidates } from './index.ts';

describe('02 데이터와 원고 대조', () => {
  it('원고를 읽기 문제 없이 해석한다', () => {
    expect(parseManuscript(md).issues).toEqual([]);
  });

  it('원고의 사건·선택·수치·결말 문구가 데이터와 같다', () => {
    expect(projectStory(STORY02)).toEqual(parseManuscript(md).doc);
  });

  it('MVP 범위의 수와 같다: 사건 12, 기본 선택 36, 조건부 대체 6, 진입 효과 2, 회상 7, 고비 1, 확률 1', () => {
    const choices = STORY02.events.flatMap((e) => e.choices);
    expect(STORY02.events).toHaveLength(12);
    expect(choices).toHaveLength(36);
    expect(choices.filter((c) => c.alt)).toHaveLength(6);
    expect(STORY02.events.flatMap((e) => e.enter)).toHaveLength(2);
    expect(STORY02.events.flatMap((e) => e.echo)).toHaveLength(7);
    expect(STORY02.events.filter((e) => e.tags.includes('crisis')).map((e) => e.slot)).toEqual([8]);
    expect(choices.filter((c) => c.risk)).toHaveLength(1);
    expect(STORY02.events.filter((e) => e.postman).map((e) => e.id)).toEqual(['hands']);
  });

  it('ID가 중복되지 않고 모든 참조가 정의돼 있다', () => {
    const ids = STORY02.events.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const slotIds = STORY02.slots.flatMap((s) => (typeof s === 'string' ? [s] : [...s]));
    expect([...slotIds].sort()).toEqual([...ids].sort());
    STORY02.events.forEach((e) => expect(slotCandidates(STORY02, e.slot - 1)).toContain(e.id));
    const flags = knownFlags(STORY02);
    expect([...flags].sort()).toEqual(['box', 'compost', 'contract', 'coop', 'pumasi', 'young']);
    const refs = [
      ...STORY02.events.flatMap((e) => [...e.echo.map((x) => x.if), ...e.enter.map((x) => x.if), ...e.choices.flatMap((c) => (c.alt ? [c.alt.if] : []))]),
      ...STORY02.epilogue.map((x) => x.if),
      ...STORY02.secretNeed,
      STORY02.letter?.if ?? '',
    ];
    for (const f of refs) expect(flags.has(f), f).toBe(true);
    expect(findEvent(STORY02, STORY02.work.eventId)?.tags).toContain('work');
    expect(STORY02.slots[3]).toEqual(['frost', 'drought']);
    expect(STORY02.slots[5]).toEqual(['hail', 'blight']);
  });

  it('모든 변화량은 정수 네 개이고 확률은 0과 1 사이다', () => {
    const quads = STORY02.events.flatMap((e) => [
      ...e.enter.map((x) => x.d),
      ...e.choices.flatMap((c) => [...(c.risk ? [c.risk.ok.d, c.risk.fail.d] : [c.d]), ...(c.alt ? [c.alt.d] : [])]),
    ]);
    for (const d of quads) {
      expect(d).toHaveLength(4);
      d.forEach((v) => expect(Number.isInteger(v)).toBe(true));
    }
    const risk = findEvent(STORY02, 'harvest')?.choices[1].risk;
    expect(risk?.p).toBe(0.45);
  });

  it('흔적 규칙은 존재하는 사건과 선택 칸을 가리키고 ID가 겹치지 않는다', () => {
    expect(new Set(STORY02_TRACES.map((t) => t.id)).size).toBe(STORY02_TRACES.length);
    for (const t of STORY02_TRACES) {
      const choice = findEvent(STORY02, t.eventId)?.choices[t.index];
      expect(choice, t.id).toBeDefined();
      if (t.when === 'alt' || t.when === 'base') expect(choice?.alt, t.id).toBeDefined();
      if (t.when === 'ok' || t.when === 'fail') expect(choice?.risk, t.id).toBeDefined();
    }
  });

  it('선택 대상 ID는 칸 번호와 선택 칸으로 만들고 되돌릴 수 있다', () => {
    expect(choiceTargetId(1, 0)).toBe('e01.a');
    expect(choiceTargetId(10, 2)).toBe('e10.c');
    expect(parseChoiceTargetId('e04.b')).toEqual({ slot: 4, index: 1 });
    expect(parseChoiceTargetId('e4.b')).toBeNull();
  });
});

describe('원고 파서의 형식 검사', () => {
  const firstRow = '| A · 화학 비료를 넉넉히 뿌린다 | -5 / +5 / 0 / -5 |';
  const mutate = (from: string, to: string) => {
    expect(md.includes(from)).toBe(true);
    return parseManuscript(md.replace(from, to)).issues;
  };

  it('변화량은 부호 하나와 숫자로 된 값 네 개만 받는다', () => {
    expect(parseDelta('-5 / +5 / 0 / −5')).toEqual([-5, 5, 0, -5]);
    expect(parseDelta('-5 / +5 / 0')).toBeNull();
    expect(parseDelta('-5 / +5 / 0 / -5 / 1')).toBeNull();
    expect(parseDelta('-5 / +5a / 0 / -5')).toBeNull();
    expect(parseDelta('-5 / +-5 / 0 / -5')).toBeNull();
    expect(parseDelta('-5 / 5.5 / 0 / -5')).toBeNull();
    expect(parseDelta('-5 /  / 0 / -5')).toBeNull();
    expect(mutate(firstRow, '| A · 화학 비료를 넉넉히 뿌린다 | -5 / +5 / 0 |')).toContainEqual(expect.objectContaining({ field: 'delta' }));
  });

  it('읽지 못한 표 행을 알린다', () => {
    const issues = mutate(firstRow, '| D · 화학 비료를 넉넉히 뿌린다 | -5 / +5 / 0 / -5 |');
    expect(issues).toContainEqual(expect.objectContaining({ field: 'unparsed row' }));
    expect(issues).toContainEqual(expect.objectContaining({ where: '01 plant A', field: 'choice' }));
  });

  it('같은 칸의 기본 행이 두 번 나오면 중복으로 알린다', () => {
    const issues = mutate(firstRow, `${firstRow} 첫 행 |\n${firstRow} 둘째 행 |`);
    expect(issues).toContainEqual(expect.objectContaining({ field: 'duplicate row' }));
  });

  it('같은 칸의 대체 행이 두 번 나오면 중복으로 알린다', () => {
    const alt = '| B · `compost`이면 물방울 물줄을 깐다 | -8 / -2 / 0 / +10 | 퇴비를 먹인 흙은 물을 오래 머금었다. 호스는 절반만 깔아도 되었다. |';
    expect(mutate(alt, `${alt}\n${alt}`)).toContainEqual(expect.objectContaining({ where: '04 drought B', field: 'duplicate row' }));
  });

  it('실패 행의 글자는 확률 선택의 글자와 같아야 한다', () => {
    const fail = '| B · 실패 | -15 / -3 / 0 / -2 |';
    const issues = mutate(fail, '| C · 실패 | -15 / -3 / 0 / -2 |');
    expect(issues).toContainEqual(expect.objectContaining({ where: '08 harvest C', field: 'fail row' }));
    expect(issues).toContainEqual(expect.objectContaining({ where: '08 harvest B', field: 'fail row', doc: 'missing' }));
  });

  it('사건 구획 안의 알 수 없는 문단을 알린다', () => {
    const issues = mutate('우체부의 수첩 · ', '우체부 수첩 · ');
    expect(issues).toContainEqual(expect.objectContaining({ where: '03 hands', field: 'paragraph' }));
  });
});

describe('선택 경로 형식', () => {
  it('A·B·C와 확률 표시만 허용한다', () => {
    expect(ROUTE_PATTERN.test('BAABABAB−')).toBe(true);
    expect(ROUTE_PATTERN.test('CBBBBCCB+AC')).toBe(true);
    expect(() => splitRoute('BAAD')).toThrow();
    expect(() => splitRoute('B A')).toThrow();
    expect(() => splitRoute('+B')).toThrow();
    expect(() => splitRoute('')).toThrow();
    expect(splitRoute('AB+C−')).toEqual([
      { index: 0, letter: 'A', mark: '', outcome: null },
      { index: 1, letter: 'B', mark: '+', outcome: 'ok' },
      { index: 2, letter: 'C', mark: '−', outcome: 'fail' },
    ]);
  });

  it('두 돌발 배정은 각각 4번 묶음과 6번 묶음에 속해야 한다', () => {
    expect(checkAssignment(STORY02.slots, ['frost', 'hail'])).toBeNull();
    expect(checkAssignment(STORY02.slots, ['hail', 'frost'])).not.toBeNull();
    expect(checkAssignment(STORY02.slots, ['frost', 'drought'])).not.toBeNull();
    expect(checkAssignment(STORY02.slots, ['frost'])).not.toBeNull();
  });
});
