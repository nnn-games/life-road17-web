import { describe, expect, it } from 'vitest';
import type { StatView, Thresholds } from '../game/view.ts';
import { formatChanges, formatDelta, formatSavedAt, hintChip, hintsSentence, statSentence, wasClamped } from './format.ts';
import { josa, MINUS, TEXT } from './text.ts';
import textSource from './text.ts?raw';

const LABELS = ['농가 소득', '몸과 일손', '이웃 농가', '땅의 내일'];
const T: Thresholds = { limit: 10, floor: 40, hopeIdx: 3, hopeMin: 60 };

describe('증감 표기', () => {
  it('양수는 +, 음수는 진짜 빼기 기호(U+2212), 0은 0', () => {
    expect(formatDelta(5)).toBe('+5');
    expect(formatDelta(-3)).toBe(`${MINUS}3`);
    expect(MINUS).toBe('−');
    expect(formatDelta(0)).toBe('0');
  });

  it('0이 아닌 변화만 잇고, 모두 0이면 변화 없음', () => {
    expect(formatChanges(LABELS, [6, 0, 0, -2])).toBe(`농가 소득 +6 · 땅의 내일 ${MINUS}2`);
    expect(formatChanges(LABELS, [0, 0, 0, 0])).toBe(TEXT.stats.noChange);
  });

  it('원고 변화량과 실제 변화량이 다르면 제한된 것으로 본다', () => {
    expect(wasClamped([-12, 0, 0, 0], [-8, 0, 0, 0])).toBe(true);
    expect(wasClamped([3, 0, 0, 0], [3, 0, 0, 0])).toBe(false);
  });
});

describe('예감 칩', () => {
  it('방향 모드는 ▲▼?와 화면 읽기용 말을 함께 준다', () => {
    expect(hintChip({ idx: 0, dir: 'down', value: null }, LABELS)).toEqual({ text: '농가 소득 ▼', sr: '농가 소득 내림', kind: 'down' });
    expect(hintChip({ idx: 3, dir: 'up', value: null }, LABELS)).toEqual({ text: '땅의 내일 ▲', sr: '땅의 내일 오름', kind: 'up' });
    expect(hintChip({ idx: 1, dir: 'unknown', value: null }, LABELS).text).toBe('몸과 일손 ?');
  });

  it('숫자 모드는 값을, 기호만 모드는 방향 없이 자원만 보인다', () => {
    expect(hintChip({ idx: 3, dir: 'up', value: 10 }, LABELS).text).toBe('땅의 내일 +10');
    expect(hintChip({ idx: 2, dir: null, value: null }, LABELS)).toEqual({ text: '이웃 농가 ◆', sr: '이웃 농가 크게 흔들림', kind: 'icon' });
  });

  it('예감 문장: 없으면 안내, 기호만 모드는 감춤 안내를 붙인다', () => {
    expect(hintsSentence([], LABELS, 'dir')).toBe(TEXT.event.hintsNone);
    expect(hintsSentence([{ idx: 0, dir: null, value: null }], LABELS, 'icon')).toBe(`농가 소득 크게 흔들림. ${TEXT.event.hintsIconNote}`);
  });
});

describe('자원 요약 문장', () => {
  const stat = (over: Partial<StatView>): StatView => ({
    idx: 0,
    label: '농가 소득',
    value: 50,
    change: 0,
    atLimit: false,
    danger: false,
    belowFloor: false,
    target: null,
    meetsTarget: null,
    ...over,
  });

  it('값·한계·하한·목표·직전 변화를 글로 읽는다', () => {
    expect(statSentence(stat({ value: 8, atLimit: true, belowFloor: true, change: -4 }), T)).toBe(`농가 소득 8, 한계에 닿음, 직전 변화 ${MINUS}4`);
    expect(statSentence(stat({ value: 22, danger: true, belowFloor: true }), T)).toBe('농가 소득 22, 위험, 희망 하한 40 미만');
    expect(statSentence(stat({ idx: 3, label: '땅의 내일', value: 52, target: 60, meetsTarget: false, change: 5 }), T)).toBe('땅의 내일 52, 목표 60까지 8 남음, 직전 변화 +5');
    expect(statSentence(stat({ idx: 3, label: '땅의 내일', value: 71, target: 60, meetsTarget: true }), T)).toBe('땅의 내일 71, 목표 60 이상');
  });
});

describe('조사·시각', () => {
  it('받침에 따라 조사를 고른다', () => {
    expect(josa('양파', '을', '를')).toBe('를');
    expect(josa('장아찌 병', '을', '를')).toBe('을');
    expect(josa('ABC', '을', '를')).toBe('를');
  });

  it('같은 날이면 시:분, 아니면 월·일을 붙인다', () => {
    const now = new Date(2026, 11, 16, 15, 0).getTime();
    expect(formatSavedAt(new Date(2026, 11, 16, 9, 5).getTime(), now)).toBe('오늘 09:05');
    expect(formatSavedAt(new Date(2026, 11, 14, 21, 30).getTime(), now)).toBe('12월 14일 21:30');
  });
});

describe('고정 문구 규칙', () => {
  // 주석을 뺀 문구 원본에서 평가성 단어를 찾는다(평가 지침 K8). 8번 B 확률 표기(성공·실패)만 예외다.
  const src = textSource
    .split('\n')
    .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*') && !line.trim().startsWith('/**'))
    .join('\n');

  it.each(['정답', '오답', '점수', '등급', '잘못', '승리', '패배', '게임 오버', '실격'])('‘%s’를 쓰지 않는다', (word) => {
    expect(src.includes(word)).toBe(false);
  });

  it('‘실패’는 원고 확률 표기 한 곳에만 쓴다', () => {
    expect(src.match(/실패/g)?.length ?? 0).toBe(1);
    expect(TEXT.result.risk('확률', false)).toBe('확률 · 실패');
  });

  it('멈춘 길은 결말 이름으로만 부른다', () => {
    expect(TEXT.ending.kind.broken).toBe('멈춘 길');
  });

  it('자막 12종이 모두 있다(02-audio 7절)', () => {
    expect(Object.keys(TEXT.captions.lines)).toHaveLength(12);
    for (const line of Object.values(TEXT.captions.lines)) expect(line.length).toBeGreaterThan(0);
  });
});
