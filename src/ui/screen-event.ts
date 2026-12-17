// 사건 읽기·미리보기·확정 잠금(한 화면)과 결과 화면.
// 원고 문구(본문·회상·우체부·선택·결과·진입 효과)는 보기 값 그대로 쓴다.
import type { GameView } from '../app/contracts.ts';
import type { ChoiceIndex, StoryData } from '../data/types.ts';
import type { ConfirmOutcome, EnterLog } from '../game/types.ts';
import type { ChoiceCardView, EventView } from '../game/view.ts';
import { button, el, focusEl, nextId, setLocked } from './dom.ts';
import { formatChanges, formatDelta, hintChip, hintsSentence, LETTERS, wasClamped } from './format.ts';
import { flagSourceLabel, portrait, sourceOf, type Screen, type ScreenContext } from './screen.ts';
import { TEXT } from './text.ts';
import { Typewriter } from './typewriter.ts';

function tagsFor(ev: EventView): HTMLElement | null {
  const tags: Array<'random' | 'crisis' | 'work'> = [];
  if (ev.random) tags.push('random');
  if (ev.crisis) tags.push('crisis');
  if (ev.work) tags.push('work');
  if (!tags.length) return null;
  const box = el('span', 'lr-tags');
  for (const t of tags) {
    const tag = el('span', `lr-tag lr-tag--${t}`, TEXT.event.tag[t]);
    tag.title = TEXT.event.tagHelp[t];
    box.append(tag, el('span', 'lr-sr', ` (${TEXT.event.tagHelp[t]})`));
  }
  return box;
}

function enterNote(story: StoryData, e: EnterLog): HTMLElement {
  return el(
    'p',
    'lr-note lr-note--enter',
    el('span', 'lr-note__label', TEXT.event.entered),
    el('span', 'lr-note__text', e.note),
    el('span', 'lr-note__changes', formatChanges(story.labels, e.applied)),
  );
}

/** 사건 읽기(event-read)·미리보기(preview)·확정 연출(resolving)을 한 화면에서 그린다. */
export class EventScreen implements Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  private readonly heading: HTMLHeadingElement;
  private readonly typewriter: Typewriter;
  private readonly cards: HTMLButtonElement[] = [];
  private readonly face: ReturnType<typeof portrait>;
  private readonly actions: HTMLElement;
  private readonly actionInfo: HTMLElement;
  private readonly confirmBtn: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;
  private readonly lockLine: HTMLElement;
  private readonly lockText: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly showAllBtn: HTMLButtonElement;
  private readonly collapseBtn: HTMLButtonElement;
  private readonly storyBox: HTMLElement;
  private readonly event: EventView;
  private previewIndex: ChoiceIndex | null = null;
  private lastPreviewed: ChoiceIndex | null = null;
  private lockedState: string | null = null;
  private readonly ctx: ScreenContext;

  constructor(view: GameView, ev: EventView, ctx: ScreenContext) {
    this.ctx = ctx;
    this.event = ev;
    this.key = `event:${ev.n}:${ev.id}`;
    const story = view.story;
    const headingId = nextId('lr-ev');
    this.element = el('section', 'lr-panel lr-panel--event');
    this.element.setAttribute('aria-labelledby', headingId);

    // 왼쪽: 표정 그림, 머리, 본문, 진입 효과, 회상, 우체부
    this.face = portrait(view.run?.mood ?? ev.mood);
    this.heading = el('h2', 'lr-event-title', ev.title);
    this.heading.id = headingId;
    this.heading.tabIndex = -1;
    const eyebrow = el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__n', TEXT.event.progress(ev.n, ev.total)), tagsFor(ev));
    this.typewriter = new Typewriter('lr-body');
    this.typewriter.start(ev.text, view.settings.textSpeed);
    this.typewriter.element.addEventListener('click', () => this.completeText());

    const notes = el('div', 'lr-notes');
    const entered = (view.run?.recent ?? []).filter((e): e is EnterLog => e.kind === 'enter' && e.eventId === ev.id);
    for (const e of entered) notes.append(enterNote(story, e));
    for (const echo of ev.echoes) {
      notes.append(el('p', 'lr-note lr-note--echo', el('span', 'lr-note__label', TEXT.event.echo), el('span', 'lr-note__text', echo)));
    }
    if (ev.postman) {
      notes.append(
        el('p', 'lr-note lr-note--postman', el('span', 'lr-note__label', TEXT.event.postman), el('span', 'lr-note__text', ev.postman)),
      );
    }

    this.showAllBtn = button(TEXT.event.showAll, () => this.completeText(), { className: 'lr-textbtn', variant: 'quiet' });
    this.collapseBtn = button(TEXT.event.collapse, () => this.toggleCollapse(), { className: 'lr-textbtn lr-collapse', variant: 'quiet' });
    const bodyId = nextId('lr-body');
    this.typewriter.element.id = bodyId;
    this.collapseBtn.setAttribute('aria-controls', bodyId);
    this.collapseBtn.setAttribute('aria-expanded', 'true');
    const textTools = el('div', 'lr-texttools', this.showAllBtn, this.collapseBtn);

    const textCol = el('div', 'lr-panel__text', eyebrow, this.heading, this.typewriter.element, notes, textTools);
    this.storyBox = el('div', 'lr-panel__story', this.face.root, textCol);

    // 오른쪽: 선택 카드, 미리보기 영역(높이 고정), 잠금 줄
    const list = el('ul', 'lr-choices');
    const choicesHeadingId = nextId('lr-ch');
    list.setAttribute('aria-labelledby', choicesHeadingId);
    for (const c of ev.choices) {
      const card = this.makeCard(c);
      this.cards.push(card);
      list.append(el('li', null, card));
    }
    this.actionInfo = el('div', 'lr-actions__info');
    this.actionInfo.id = nextId('lr-pv');
    this.actionInfo.setAttribute('aria-live', 'off');
    this.confirmBtn = button(TEXT.event.confirm, (e) => this.ctx.dispatch({ type: 'choice/confirm', source: sourceOf(e) }), {
      id: 'lr-confirm',
      variant: 'primary',
      className: 'lr-confirm',
    });
    this.cancelBtn = button(TEXT.event.cancel, (e) => this.ctx.dispatch({ type: 'choice/cancel', source: sourceOf(e) }), {
      id: 'lr-cancel',
      className: 'lr-cancel',
    });
    this.confirmBtn.setAttribute('aria-describedby', this.actionInfo.id);
    const buttons = el('div', 'lr-actions__buttons', this.cancelBtn, this.confirmBtn);
    this.actions = el('div', 'lr-actions', this.actionInfo, buttons);

    this.lockText = el('span', 'lr-lock__text');
    this.skipBtn = button(TEXT.event.skipStaging, () => this.ctx.dispatch({ type: 'staging/skip' }), {
      id: 'lr-skip',
      variant: 'quiet',
      className: 'lr-lock__skip',
    });
    this.lockLine = el('div', 'lr-lock', el('span', 'lr-lock__spinner'), this.lockText, this.skipBtn);
    this.lockLine.setAttribute('role', 'status');
    this.lockLine.hidden = true;

    const choiceCol = el('div', 'lr-panel__choices', el('h3', 'lr-choices__heading lr-sr', TEXT.event.choicesHeading), list);
    (choiceCol.firstElementChild as HTMLElement).id = choicesHeadingId;
    // 넓은 화면에서는 세 번째 열, 좁은 화면에서는 카드 아래에 놓는다(CSS 격자 영역).
    const actionCol = el('div', 'lr-panel__actions', this.actions, this.lockLine);
    this.element.append(this.storyBox, choiceCol, actionCol);
    this.renderPreview(view);
  }

  get textAnimating(): boolean {
    return this.typewriter.animating;
  }

  completeText(): void {
    if (!this.typewriter.animating) return;
    this.typewriter.complete();
    this.showAllBtn.hidden = true;
    this.ctx.dispatch({ type: 'text/complete' });
  }

  private toggleCollapse(): void {
    const collapsed = this.storyBox.classList.toggle('is-collapsed');
    this.collapseBtn.textContent = collapsed ? TEXT.event.expand : TEXT.event.collapse;
    this.collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  private makeCard(c: ChoiceCardView): HTMLButtonElement {
    const tags = el('span', 'lr-card__tags');
    if (c.changed) tags.append(el('span', 'lr-tag lr-tag--changed', TEXT.event.changedTag));
    if (c.riskNote) tags.append(el('span', 'lr-tag lr-tag--risk', TEXT.event.riskTag));
    if (c.showRest) {
      const t = el('span', 'lr-tag lr-tag--rest', TEXT.event.restTag);
      t.title = TEXT.event.restHelp;
      tags.append(t);
    }
    if (c.bond) tags.append(el('span', 'lr-tag lr-tag--bond', TEXT.event.bondTag));
    const card = button(
      el(
        'span',
        'lr-card__inner',
        el('span', 'lr-card__letter', c.letter),
        el('span', 'lr-card__label', c.label),
        tags.childElementCount ? tags : null,
        el('span', 'lr-card__mark', TEXT.event.previewing),
      ),
      (e) => {
        if (this.previewIndex === c.index) {
          // 같은 후보를 다시 눌러도 확정하지 않는다. 초점만 확정 단추로 옮긴다.
          focusEl(this.confirmBtn);
          return;
        }
        this.ctx.dispatch({ type: 'choice/preview', index: c.index, source: sourceOf(e) });
      },
      { className: 'lr-card' },
    );
    card.dataset.choice = c.targetId;
    card.setAttribute('aria-pressed', 'false');
    // ‘미리 보는 중’ 표시는 눈으로 보는 단서다. 화면 읽기에는 aria-pressed가 같은 뜻을 전한다.
    card.querySelector('.lr-card__mark')?.setAttribute('aria-hidden', 'true');
    card.setAttribute('aria-keyshortcuts', `${c.letter} ${c.index + 1}`);
    return card;
  }

  initialFocus(): HTMLElement | null {
    return this.heading;
  }

  update(view: GameView): void {
    const run = view.run;
    if (run && view.phase.kind !== 'resolving') this.face.set(run.mood);
    if (this.typewriter.animating && view.settings.textSpeed === 'now') {
      this.typewriter.setSpeed('now');
      this.showAllBtn.hidden = true;
    }
    this.renderPreview(view);
  }

  tick(dt: number): void {
    const was = this.typewriter.animating;
    this.typewriter.update(dt);
    if (was && !this.typewriter.animating) this.showAllBtn.hidden = true;
  }

  private renderPreview(view: GameView): void {
    const phase = view.phase;
    const locked = view.inputLocked || phase.kind === 'resolving';
    const index: ChoiceIndex | null =
      phase.kind === 'preview' || phase.kind === 'resolving' ? phase.index : null;
    const changed = index !== this.previewIndex;
    if (changed && this.previewIndex !== null) this.lastPreviewed = this.previewIndex;
    this.previewIndex = index;
    this.showAllBtn.hidden = !this.typewriter.animating;

    this.cards.forEach((card, i) => {
      const on = i === index;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-pressed', String(on));
      setLocked(card, locked);
    });

    // 잠금 줄(진입 연출·확정 연출)
    const lockKind = phase.kind === 'resolving' ? 'resolving' : locked ? 'entering' : null;
    if (lockKind !== this.lockedState) {
      this.lockedState = lockKind;
      this.lockLine.hidden = lockKind === null;
      this.lockText.textContent = lockKind === 'resolving' ? TEXT.event.resolving : lockKind === 'entering' ? TEXT.event.entering : '';
      this.element.classList.toggle('is-locked', lockKind !== null);
    }
    this.actions.classList.toggle('is-hidden', lockKind !== null);

    // 미리보기 영역
    const card = index !== null ? (this.event.choices[index] ?? null) : null;
    if (changed || this.actionInfo.childElementCount === 0) this.fillActionInfo(view, card);
    this.actions.classList.toggle('is-preview', card !== null);
    this.element.classList.toggle('is-previewing', card !== null && lockKind === null);
    setLocked(this.confirmBtn, locked || card === null || (view.preview ? !view.preview.canConfirm : false));
    setLocked(this.cancelBtn, locked || card === null);

    if (changed && phase.kind === 'preview' && card) {
      const labels = view.story.labels;
      this.ctx.announce(TEXT.event.previewAnnounce(card.letter, card.label, hintsSentence(card.hints, labels, view.hintMode)));
      focusEl(this.confirmBtn);
    } else if (changed && phase.kind === 'event-read' && this.lastPreviewed !== null) {
      // 취소하면 미리 보던 카드로 초점을 돌려준다.
      focusEl(this.cards[this.lastPreviewed]);
    }
  }

  private fillActionInfo(view: GameView, card: ChoiceCardView | null): void {
    this.actionInfo.replaceChildren();
    if (!card) {
      this.actionInfo.append(el('p', 'lr-actions__hint', TEXT.event.choicesHint));
      return;
    }
    const labels = view.story.labels;
    const chips = el('span', 'lr-hints__chips');
    if (card.hints.length) {
      for (const h of card.hints) {
        const chip = hintChip(h, labels);
        const node = el('span', `lr-hint lr-hint--${chip.kind}`, el('span', null, chip.text));
        node.setAttribute('aria-label', chip.sr);
        chips.append(node);
      }
    } else {
      chips.append(el('span', 'lr-hint lr-hint--none', TEXT.event.hintsNone));
    }
    const hintsRow = el('p', 'lr-hints', el('span', 'lr-hints__label', TEXT.event.hintsLabel), chips);
    if (view.hintMode === 'icon' && card.hints.length) hintsRow.append(el('span', 'lr-sr', ` ${TEXT.event.hintsIconNote}`));
    this.actionInfo.append(el('p', 'lr-actions__picked', `${card.letter} · ${card.label}`), hintsRow);
    if (card.riskNote) this.actionInfo.append(el('p', 'lr-actions__risk', TEXT.event.riskNote(card.riskNote)));
    if (card.changed && card.altIf) {
      const src = flagSourceLabel(view.story, card.altIf);
      if (src) this.actionInfo.append(el('p', 'lr-actions__changed', TEXT.event.changedBecause(src)));
    }
  }
}

/** 확정 결과: 실제 변화·원인·확률 결과·다음 사건 진입 비용을 나눠 보인다. */
export class ResultScreen implements Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  private readonly heading: HTMLHeadingElement;
  private readonly next: HTMLButtonElement;
  private readonly face: ReturnType<typeof portrait>;

  constructor(view: GameView, outcome: ConfirmOutcome, ctx: ScreenContext) {
    this.key = `result:${outcome.n}:${outcome.eventId}`;
    const story = view.story;
    const labels = story.labels;
    const ev = story.events.find((e) => e.id === outcome.eventId);
    const letter = LETTERS[outcome.view.index];
    const headingId = nextId('lr-rs');
    this.element = el('section', 'lr-panel lr-panel--result');
    this.element.setAttribute('aria-labelledby', headingId);

    this.face = portrait(view.run?.mood ?? 'neutral');
    this.heading = el('h2', 'lr-result-title', `${letter} · ${outcome.view.label}`);
    this.heading.id = headingId;
    this.heading.tabIndex = -1;
    const eyebrow = el(
      'p',
      'lr-eyebrow',
      el('span', 'lr-eyebrow__n', TEXT.event.progress(outcome.n, view.run?.total ?? story.slots.length)),
      el('span', 'lr-eyebrow__title', ev?.title ?? ''),
      el('span', 'lr-eyebrow__kind', TEXT.result.heading),
    );
    const resultText = el('p', 'lr-result-text', outcome.result);
    const textCol = el('div', 'lr-panel__text', eyebrow, this.heading, resultText);
    if (outcome.risk) {
      const risk = el('p', 'lr-note lr-note--risk', TEXT.result.risk(outcome.risk.note, outcome.risk.success));
      textCol.insertBefore(risk, resultText);
    }
    const storyBox = el('div', 'lr-panel__story', this.face.root, textCol);

    // 실제 변화(선택 직후) — 원고 변화량이 아니라 0~100 제한 뒤 실제 값
    const rows = el('ul', 'lr-changes');
    labels.forEach((label, i) => {
      const before = outcome.before[i] ?? 0;
      const after = outcome.afterChoice[i] ?? 0;
      const d = outcome.applied[i] ?? 0;
      const li = el(
        'li',
        'lr-change',
        el('span', 'lr-change__label', label),
        el('span', 'lr-change__values', TEXT.result.beforeAfter(before, after)),
        el('span', 'lr-change__delta', d === 0 ? TEXT.stats.noChange : formatDelta(d)),
      );
      li.dataset.sign = d > 0 ? 'up' : d < 0 ? 'down' : 'zero';
      rows.append(li);
    });
    const changesId = nextId('lr-chg');
    const changesHead = el('h3', 'lr-subhead', TEXT.result.changesHeading);
    changesHead.id = changesId;
    rows.setAttribute('aria-labelledby', changesId);
    const right = el('div', 'lr-panel__choices', changesHead, rows);
    if (wasClamped(outcome.raw, outcome.applied)) right.append(el('p', 'lr-small', TEXT.result.clamped));

    // 다음 사건 진입 효과(직전 비용과 분리)와 다음 단추
    const nextCol = el('div', 'lr-panel__actions');
    if (outcome.enter.length) {
      const box = el('div', 'lr-enter', el('h3', 'lr-subhead', TEXT.result.enterHeading), el('p', 'lr-small', TEXT.result.enterNote));
      for (const e of outcome.enter) box.append(enterNote(story, e));
      nextCol.append(box);
    }

    let nextNote: string;
    if (outcome.ending) nextNote = TEXT.result.nextEnding;
    else if (outcome.windows[0]?.kind === 'work') nextNote = TEXT.result.nextWork(story.work.title);
    else if (outcome.windows[0]?.kind === 'rest') nextNote = TEXT.result.nextRest(story.rest.title);
    else nextNote = TEXT.result.nextEvent;
    this.next = button(outcome.ending ? TEXT.result.toEnding : TEXT.result.continue, () => ctx.dispatch({ type: 'result/continue' }), {
      id: 'lr-next',
      variant: 'primary',
      className: 'lr-next',
    });
    nextCol.append(el('div', 'lr-actions lr-actions--result lr-foot', el('p', 'lr-actions__hint', nextNote), el('div', 'lr-actions__buttons', this.next)));
    this.element.append(storyBox, right, nextCol);
    ctx.announce(TEXT.result.announce(letter, outcome.result));
  }

  initialFocus(): HTMLElement | null {
    return this.next;
  }

  update(view: GameView): void {
    if (view.run) this.face.set(view.run.mood);
    setLocked(this.next, view.inputLocked);
  }
}
