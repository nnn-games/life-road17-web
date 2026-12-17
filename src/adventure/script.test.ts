import { describe, expect, it } from 'vitest';
import { STORY02 } from '../data/story02.ts';
import { WAYS } from './progress.ts';
import { CHOICE, DRAFT, neighborTalk, RULES, sentences, STORY, UI } from './script.ts';

const plant = STORY02.events.find((e) => e.id === 'plant')!;

/** 문자열 값을 모두 모은다(함수는 대표 인자로 부른다). */
function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (typeof v === 'function') return [String((v as (s: string) => string)('화학 비료를 넉넉히 뿌린다'))];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
}

describe('1장 대본: 원고 문장', () => {
  it('도입과 사건 본문은 원문을 문장 단위로 자른 것이다', () => {
    expect(STORY.intro.join(' ')).toBe(STORY02.intro.text);
    expect(STORY.event.join(' ')).toBe(plant.text);
    expect(STORY.intro).toHaveLength(5);
    expect(STORY.event).toHaveLength(5);
    expect(STORY.cine).toBe(STORY02.intro.cine);
    expect(sentences('가. 나? 다… 라')).toEqual(['가.', '나?', '다…', '라']);
  });

  it('선택 칸과 결과 문장, 수치는 원고 그대로다', () => {
    WAYS.forEach((w, i) => {
      expect(CHOICE[w].label).toBe(plant.choices[i]!.l);
      expect(CHOICE[w].result).toBe(plant.choices[i]!.r);
      expect(CHOICE[w].d).toEqual(plant.choices[i]!.d);
      expect(CHOICE[w].mark).toBe('ABC'[i]);
    });
    expect(STORY.chapter).toEqual({ no: 1, of: 10, title: '모종 심는 가을' });
    expect(STORY.next.title).toBe('작년의 양파 값');
  });

  it('규칙 안내는 규칙 데이터의 값을 쓴다', () => {
    expect(RULES.lines.join(' ')).toContain(`${STORY02.limit} 아래`);
    expect(RULES.lines.join(' ')).toContain(`‘땅의 내일’을 ${STORY02.hope.min} 이상`);
    expect(RULES.lines.join(' ')).toContain(`${STORY02.hope.floor} 이상`);
  });
});

describe('1장 대본: 초안 대사', () => {
  const draft = [...strings(DRAFT), ...WAYS.flatMap((w) => [0, 1].flatMap((t) => neighborTalk(w, t).map((l) => l[1]))), ...[0, 1].flatMap((t) => neighborTalk(null, t).map((l) => l[1])), ...WAYS.flatMap((w) => neighborTalk(null, 0, w).map((l) => l[1]))];

  it('이야기 문장에 숫자를 쓰지 않는다', () => {
    for (const s of draft) expect(s, s).not.toMatch(/[0-9]/);
  });

  it('퇴비 흙이 부드러워지는 보상을 1장에서 미리 말하지 않는다', () => {
    for (const s of draft) expect(s, s).not.toMatch(/부드러|부서진|살아났/);
  });

  it('이웃 대화는 길마다 있고, 말한 사람이 정해져 있다', () => {
    for (const w of [...WAYS, null]) {
      const lines = neighborTalk(w, 0);
      expect(lines.length).toBeGreaterThan(0);
      for (const [who] of lines) expect(['park', 'think', 'neighbor']).toContain(who);
    }
  });

  it('조작 안내에는 세 길의 행동 이름이 모두 있다', () => {
    for (const w of WAYS) {
      expect(UI.act.pick[w]).toBeTruthy();
      expect(UI.act.tend[w]).toBeTruthy();
      expect(UI.goal.carry[w]).toBeTruthy();
    }
  });
});
