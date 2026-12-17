// 제목 화면과 1장이 함께 쓰는 큰 화면: 설정, 지난 이야기, 조작 안내, 이야기 밖으로.
import type { Settings, SettingsPatch } from '../save/settings.ts';
import type { Way } from './progress.ts';
import { CHOICE, STORY } from './script.ts';
import { type AdventureUi, button, h } from './ui.ts';

function radios<T extends string>(name: string, legend: string, value: T, options: readonly (readonly [T, string])[], onChange: (v: T) => void): HTMLFieldSetElement {
  return h(
    'fieldset',
    null,
    h('legend', null, legend),
    ...options.map(([v, label]) => {
      const input = h('input', { type: 'radio', name, value: v });
      input.checked = v === value;
      input.addEventListener('change', () => input.checked && onChange(v));
      return h('label', null, input, label);
    }),
  );
}

function slider(label: string, value: number, disabled: boolean, onChange: (v: number) => void): HTMLLabelElement {
  const input = h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label });
  input.value = String(Math.round(value * 100));
  input.disabled = disabled;
  input.addEventListener('input', () => onChange(Number(input.value) / 100));
  return h('label', null, `${label} `, input);
}

/** 설정. 바꾸는 즉시 반영·저장한다(change는 앱이 저장까지 맡는다). */
export function openSettings(ui: AdventureUi, get: () => Settings, change: (patch: SettingsPatch) => void, onClose?: () => void): void {
  const s = get();
  const body = h('div');
  const render = () => {
    const now = get();
    const audioOn = h('input', { type: 'checkbox' });
    audioOn.checked = now.audio.enabled;
    audioOn.addEventListener('change', () => {
      change({ audio: { enabled: audioOn.checked } });
      render();
    });
    body.replaceChildren(
      radios('text', '글자 크기', now.textSize, [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], (v) => change({ textSize: v })),
      radios('speed', '글 속도', now.textSpeed, [['now', '바로'], ['fast', '빠르게'], ['slow', '천천히']], (v) => change({ textSpeed: v })),
      h(
        'fieldset',
        null,
        h('legend', null, '소리'),
        h('label', null, audioOn, '소리 켜기'),
        h('br'),
        slider('전체', now.audio.master, !now.audio.enabled, (v) => change({ audio: { master: v } })),
        slider('음악', now.audio.music, !now.audio.enabled, (v) => change({ audio: { music: v } })),
        slider('바탕 소리', now.audio.ambience, !now.audio.enabled, (v) => change({ audio: { ambience: v } })),
        slider('효과음', now.audio.effects, !now.audio.enabled, (v) => change({ audio: { effects: v } })),
      ),
      radios('motion', '화면 움직임', now.motion, [['system', '기기 설정 따름'], ['reduce', '줄이기'], ['full', '모두 보기']], (v) => change({ motion: v })),
      radios('easy', '밭일 조작', now.minigames === 'normal' ? 'hold' : 'press', [['hold', '꾹 눌러 하기'], ['press', '한 번 눌러 하기(쉬운 조작)']], (v) => change({ minigames: v === 'hold' ? 'normal' : 'easy' })),
      radios('hints', '들어 볼 때 예감 표시', now.hints, [['dir', '오르내림 ▲▼'], ['icon', '흔들릴 것만 ◆'], ['num', '숫자']], (v) => change({ hints: v })),
    );
  };
  render();
  void s;
  const close = ui.open('settings', '설정', [body, h('div', { class: 'row' }, button('닫기', () => close(), 'primary'))], { closable: true, onClose, enter: () => close() });
}

/** 지난 이야기: 지금까지 나온 말과 내레이션 */
export function openLog(ui: AdventureUi, onClose?: () => void): void {
  const lines = ui.log.length
    ? ui.log.map((l) => h('p', null, l.who ? h('b', null, `${l.who} `) : null, l.text))
    : [h('p', { class: 'meta' }, '아직 기록이 없다.')];
  const close = ui.open('log', '지난 이야기', [h('div', { class: 'log' }, ...lines), h('div', { class: 'row' }, button('닫기', () => close(), 'primary'))], { closable: true, onClose, enter: () => close() });
  // 가장 최근 줄이 보이게 내린다.
  const d = document.querySelector<HTMLElement>('dialog.log');
  if (d) d.scrollTop = d.scrollHeight;
}

export function openHelp(ui: AdventureUi, touch: boolean, onClose?: () => void): void {
  const keys: readonly (readonly [string, string])[] = [
    ['걷기', 'W A S D · 방향키, 또는 가고 싶은 곳을 누른다'],
    ['행동', 'E · 스페이스 · 엔터 (밭일은 꾹 누른다)'],
    ['내려놓기', 'Q'],
    ['할 일 목록', 'Tab — 고르면 그곳까지 걸어가서 한다'],
    ['대사 넘기기', '행동 키 또는 화면 누르기'],
    ['지난 이야기', 'L'],
    ['소리 켜고 끄기', 'M'],
    ['메뉴 · 연출 건너뛰기', 'Esc'],
  ];
  const touches: readonly (readonly [string, string])[] = [
    ['걷기', '가고 싶은 곳이나 물건을 누른다'],
    ['행동', '발밑에 뜨는 단추를 누른다(밭일은 꾹 누른다)'],
    ['할 일 목록', '오른쪽 위 ‘할 일’'],
    ['메뉴', '오른쪽 위 ‘☰ 메뉴’'],
  ];
  const table = (rows: readonly (readonly [string, string])[]) =>
    h('table', { class: 'stats' }, h('tbody', null, ...rows.map(([a, b]) => h('tr', null, h('th', { scope: 'row' }, a), h('td', { style: 'text-align:left' }, b)))));
  const close = ui.open('help', '조작 안내', [
    h('h3', null, touch ? '손가락으로' : '키보드·마우스로'),
    table(touch ? touches : keys),
    h('h3', null, touch ? '키보드·마우스로' : '손가락으로'),
    table(touch ? keys : touches),
    h('p', { class: 'meta' }, '꾹 누르기가 어렵다면 설정의 ‘밭일 조작’에서 한 번 눌러 하기를 고를 수 있다.'),
    h('div', { class: 'row' }, button('닫기', () => close(), 'primary')),
  ], { closable: true, onClose, enter: () => close() });
}

/**
 * 이야기 밖으로: 살아 본 저녁 되짚기 → 인터뷰 → 창작 안내 → SDG 2·K-SDGs → 원고의 현실 속 이야기 → 수업 질문
 * (02 평가 지침 MS의 현실 연결 순서). tried는 끝까지 살아 본 방법만 넘긴다.
 */
export function openReality(ui: AdventureUi, tried: readonly Way[] = [], onClose?: () => void): void {
  const r = STORY.reality;
  const close = ui.open('reality', '이야기 밖으로', [
    tried.length ? h('h3', null, `${STORY.chapter.no} / ${STORY.chapter.of} · ${STORY.chapter.title}에서 살아 본 저녁`) : null,
    ...tried.map((w) => h('p', null, h('b', null, `${CHOICE[w].mark} · ${CHOICE[w].label}`), h('br'), CHOICE[w].result)),
    h('h3', null, '인터뷰에서'),
    h('blockquote', null, r.interview, h('br'), h('small', null, `― ${r.interviewSource}`)),
    h('p', { class: 'meta' }, r.notice),
    h('h3', null, `SDG ${STORY.sdg.goal} · ${STORY.sdg.title}`),
    h('p', null, `K-SDGs: ${STORY.sdg.kGoal}`),
    h('p', { class: 'meta' }, r.ksdg),
    h('h3', null, '현실 속 이야기'),
    h('p', null, r.text),
    h('h3', null, '함께 생각해 볼 질문'),
    h('p', { class: 'question' }, r.question),
    h('div', { class: 'row' }, button('돌아가기', () => close(), 'primary')),
  ], { closable: true, onClose, enter: () => close() });
}
