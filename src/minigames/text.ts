// 일·쉼 놀이 문구. 원고(src/data)에 있는 제목·규칙·항목 이름은 이야기 데이터에서 읽고, 여기에는 놀이 화면 문구만 둔다.
// 평가성 표현(정답·오답·점수·등급·잘못)을 쓰지 않는다(K8). 반응은 원고 결의 행동 서술로 쓴다.

/** 받침 유무로 조사를 고른다. 한글이 아니면 받침 없는 쪽 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return withoutFinal;
  return code % 28 !== 0 ? withFinal : withoutFinal;
}

export const MG_TEXT = {
  common: {
    start: '시작',
    pause: '멈춤',
    pauseLabel: '잠시 멈춤 (Esc)',
    pausedTitle: '잠시 멈췄다',
    pausedBody: '시간이 멈춰 있다. 이어 하거나 건너뛸 수 있다.',
    resume: '이어 하기',
    continue: '계속',
    easy: '쉽게',
    controls: '조작',
    skipNote: '건너뛰어도 이야기와 선택은 그대로 이어진다.',
  },
  sort: {
    kicker: (label: string) => `손으로 하는 일 · ${label}`,
    skip: '건너뛰기',
    keysLeft: '← 또는 A',
    keysRight: '→ 또는 D',
    mouse: '마우스: 자루·상자나 아래 단추를 누른다',
    touch: '터치: 아래 단추, 화면 왼쪽·오른쪽 누르기, 옆으로 밀기',
    keyboard: '키보드: ← 또는 A는 자루에, → 또는 D는 옆으로',
    legendGood: (left: string) => `← ${left}`,
    legendBad: (right: string) => `${right} →`,
    time: (seconds: number, items: number) => `한 개에 ${fmtSeconds(seconds)}초 · 모두 ${items}개`,
    timeEasy: (seconds: number, items: number) => `쉽게: 한 개에 ${fmtSeconds(seconds)}초 · 모두 ${items}개`,
    /** 하단 단추 */
    choiceLeft: (left: string) => `← ${left}`,
    choiceRight: (right: string) => `${right} →`,
    choiceLeftLabel: (left: string) => `${left} 담기 (← 또는 A)`,
    choiceRightLabel: (right: string) => `${right} 골라내기 (→ 또는 D)`,
    zoneSack: '자루',
    zoneCrate: '골라낸 상자',
    progress: (n: number, total: number) => `${n} / ${total}`,
    placed: (k: number) => `제자리 ${k}`,
    statusLabel: (n: number, total: number, k: number) => `${total}개 가운데 ${n}번째, 제자리에 간 것 ${k}개`,
    itemAnnounce: (n: number, name: string) => `${n}번째, ${name}.`,
    secondsLeft: (s: number) => `남은 시간 ${fmtSeconds(s)}초`,
    /** 반응 문구. 모양(✓·✕)과 함께 쓴다. */
    react: {
      sackGood: '자루에 담았다',
      crateBad: '옆으로 골라냈다',
      crateGood: (name: string) => `${name}${josa(name, '을', '를')} 옆으로 뺐다`,
      sackBad: (name: string) => `${name}${josa(name, '이', '가')} 자루에 들어갔다`,
      timeout: '손이 늦어 선별대 끝으로 밀려났다',
    },
    /** 화면 읽기용 모양 이름 */
    markOk: '제자리',
    markMiss: '다른 자리',
    invoiceTitle: '송장',
    invoiceSub: '조합 선별장 · 양파 한 자루',
    invoiceCount: '제자리에 고른 양파',
    invoiceReason: (label: string) => `묶은 자루가 송장에 올랐다. 고른 만큼 ${label}에 보탬이 된다.`,
    /** 시제품 openMini의 일 끝 문구 */
    invoiceLine: (ratio: number) =>
      ratio >= 0.999 ? '손이 먼저 안다.' : ratio >= 0.6 ? '손이 크게 헛돌지 않았다.' : ratio > 0 ? '몇 번은 손이 늦었다.' : '오늘은 손이 따라 주지 않았다.',
    invoiceAnnounce: (k: number, total: number) => `송장. ${total}개 가운데 ${k}개를 제자리에 골랐다.`,
  },
  stars: {
    kicker: (label: string) => `쉼표 · ${label}`,
    skip: '그냥 쉰다',
    pointer: '마우스·터치: 다음 별을 누르거나 앞 별에서 끌어 놓는다',
    keyboard: '키보드: 방향키·Tab으로 별을 옮기고 Enter·Space로 잇는다. N은 다음 별',
    noLimit: '시간 제한은 없다.',
    easyNote: '쉽게: 별 둘레를 넓게 눌러도 되고, 다음 별 쪽으로 점선이 보인다.',
    hint: '번호 차례대로 누르거나 앞 별에서 끌어 잇기 · 방향키·Tab 옮기기 · Enter 잇기 · N 다음 별',
    hintShort: '번호 차례대로 누르거나 끌어 잇기',
    progress: (n: number, total: number) => `이은 별 ${n} / ${total}`,
    breath: (pct: number) => `숨 고르기 ${pct}%`,
    starLabel: (n: number) => `별 ${n}`,
    starNext: (n: number) => `별 ${n}, 다음 차례`,
    starLinked: (n: number) => `별 ${n}, 이었음`,
    linked: (n: number, next: number | null) => (next === null ? `별 ${n}을 이었다.` : `별 ${n}을 이었다. 다음은 별 ${next}.`),
    notYet: (n: number, next: number) => `별 ${n}은 아직이다. 다음은 별 ${next}.`,
    already: (n: number, next: number) => `별 ${n}은 이미 이었다. 다음은 별 ${next}.`,
    endTitle: '일곱 별이 다 이어졌다',
    /** 시제품 openMini의 쉼 끝 문구 */
    endLine: (ratio: number) => (ratio >= 0.6 ? '숨이 고르다. 어깨가 조금 내려간다.' : '숨이 자꾸 짧다. 그래도 잠시 멈췄다.'),
  },
} as const;

/** 2.2 → '2.2', 3 → '3' */
export function fmtSeconds(s: number): string {
  const r = Math.round(s * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
