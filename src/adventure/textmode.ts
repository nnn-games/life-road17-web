// 글로 하기: 3D 없이 같은 원고·규칙·저장으로 1장을 진행한다. WebGL을 쓸 수 없는 기기와 화면 읽기 사용자를 위한 길이다.
import { hintFor } from '../game/hints.ts';
import { confirmChoice, newRun } from '../game/rules.ts';
import type { ChoiceView } from '../game/types.ts';
import { finishChapter, withCurrent } from '../save/chapter.ts';
import type { Settings } from '../save/settings.ts';
import type { SaveStore } from '../save/store.ts';
import { hintChip } from '../ui/format.ts';
import { openReality } from './panels.ts';
import { WAY_INDEX, WAYS, type Way } from './progress.ts';
import { CHOICE, DRAFT, hopeLine, LABELS, NEXT_NOTE, RULES, START, STORY } from './script.ts';
import { type AdventureUi, button, h, statTable } from './ui.ts';

export interface TextModeDeps {
  readonly ui: AdventureUi;
  readonly store: SaveStore;
  settings(): Settings;
  seed(): number;
  onExit(): void;
}

export function startTextMode(host: HTMLElement, deps: TextModeDeps): () => void {
  const wrap = h('div', { class: 'textmode' });
  const main = h('main');
  wrap.append(main);
  host.append(wrap);

  const hints = (w: Way) => {
    const c = CHOICE[w];
    const view = { index: WAY_INDEX[w], label: c.label, changed: false, altIf: null, d: c.d, r: c.result, risk: null, set: null, rest: false } as ChoiceView;
    return hintFor(view, deps.settings().hints).map((x) => hintChip(x, LABELS));
  };

  function intro(): void {
    const top = h('h1', { tabindex: '-1' }, `${STORY.title} · ${STORY.chapter.title}`);
    main.replaceChildren(
      h('p', { class: 'meta' }, `SDG ${STORY.sdg.goal} · ${STORY.sdg.title} — ${STORY.character} · ${STORY.roleCard}`),
      top,
      h('p', null, STORY.cine),
      ...STORY.intro.map((t) => h('p', null, t)),
      h('h2', null, `${STORY.character}의 장부 · ${RULES.heading}`),
      statTable(LABELS, null, START, { idx: RULES.hopeIdx, note: '희망 자원' }),
      ...RULES.lines.map((l) => h('p', null, l)),
      h('h2', null, `첫째 이야기 · ${STORY.chapter.no} / ${STORY.chapter.of} 「${STORY.chapter.title}」`),
      ...STORY.event.map((t) => h('p', null, t)),
      h(
        'div',
        { class: 'choices', role: 'group', 'aria-label': '올해 밭에 무엇을 먹일까' },
        ...WAYS.map((w) => {
          const chips = hints(w);
          const b = h('button', { type: 'button', 'aria-label': `${CHOICE[w].mark}. ${CHOICE[w].label}. ${chips.map((c) => c.sr).join(', ')}` }, `${CHOICE[w].mark} · ${CHOICE[w].label}`, chips.length ? h('span', { class: 'hint', 'aria-hidden': 'true' }, `예감 · ${chips.map((c) => c.text).join(' · ')}`) : null);
          b.addEventListener('click', () => choose(w));
          return b;
        }),
      ),
      h('p', null, button('제목으로', () => deps.onExit())),
    );
    top.focus();
  }

  function choose(w: Way): void {
    const seed = deps.seed();
    const run = newRun(seed);
    const out = confirmChoice(run, WAY_INDEX[w], { minigames: false });
    if (!out.ok) return;
    const after = [...out.state.stats] as [number, number, number, number];
    const record = withCurrent(finishChapter(deps.store.loadChapter().record, w, after, Date.now(), seed), null);
    deps.store.saveChapter(record);
    const top = h('h1', { tabindex: '-1' }, '모종 심은 날');
    main.replaceChildren(
      top,
      h('p', { class: 'meta' }, `${STORY.chapter.no} / ${STORY.chapter.of} · ${STORY.chapter.title}`),
      h('p', null, h('strong', null, `${CHOICE[w].mark} · ${CHOICE[w].label}`)),
      h('p', null, CHOICE[w].result),
      statTable(LABELS, run.stats, after, { idx: RULES.hopeIdx, note: '희망 자원' }),
      h('p', null, hopeLine(after)),
      h('p', null, h('i', null, DRAFT.diary[w])),
      h('p', null, `이번에 고르지 않은 방법: ${WAYS.filter((x) => x !== w).map((x) => `${CHOICE[x].mark} ${CHOICE[x].label}`).join(' · ')}`),
      h('p', { class: 'meta' }, NEXT_NOTE),
      h('div', { class: 'choices' }, button('다른 방법으로 다시 고르기', intro), button('이야기 밖으로', () => openReality(deps.ui, WAYS.filter((x) => record.ways[x]))), button('제목으로', () => deps.onExit())),
    );
    top.focus();
  }

  intro();
  return () => wrap.remove();
}
