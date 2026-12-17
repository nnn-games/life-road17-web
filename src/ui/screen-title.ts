// 타이틀(새 이야기·이어 하기·설정·기록·저장 안내)과 인물 소개.
import type { GameView, ResumeOffer, SaveNotice } from '../app/contracts.ts';
import type { EndingKind } from '../data/types.ts';
import { button, el, nextId } from './dom.ts';
import { formatSavedAt, pct } from './format.ts';
import { portrait, type Screen, type ScreenContext } from './screen.ts';
import { TEXT } from './text.ts';

const KINDS: readonly EndingKind[] = ['hope', 'survive', 'broken', 'secret'];

export class TitleScreen implements Screen {
  readonly key = 'title';
  readonly element: HTMLElement;
  readonly placement = 'side' as const;
  private readonly newBtn: HTMLButtonElement;
  private resumeBtn: HTMLButtonElement | null = null;
  private readonly resumeBox: HTMLElement;
  private readonly recordsBox: HTMLElement;
  private readonly noticesBox: HTMLElement;
  private sig = '';
  private readonly ctx: ScreenContext;

  constructor(view: GameView, ctx: ScreenContext) {
    this.ctx = ctx;
    const story = view.story;
    const headingId = nextId('lr-title');
    this.element = el('section', 'lr-card lr-card--title');
    this.element.setAttribute('aria-labelledby', headingId);
    const h1 = el('h1', 'lr-title__name', story.title);
    h1.id = headingId;
    this.newBtn = button(TEXT.title.newStory, () => ctx.dispatch({ type: 'title/new' }), { id: 'lr-title-new', variant: 'primary' });
    const settings = button(TEXT.title.settings, () => ctx.dispatch({ type: 'overlay/open', overlay: 'settings' }), { id: 'lr-title-settings' });
    this.resumeBox = el('div', 'lr-title__resume');
    this.recordsBox = el('div', 'lr-title__records');
    this.noticesBox = el('div', 'lr-title__notices');
    this.noticesBox.setAttribute('role', 'status');
    this.element.append(
      el('p', 'lr-title__brand', TEXT.brand),
      h1,
      el('p', 'lr-title__role', `${story.character} · ${story.role}`),
      el('blockquote', 'lr-quote lr-title__voice', el('p', null, story.intro.voice)),
      this.noticesBox,
      el('div', 'lr-title__actions', this.resumeBox, this.newBtn, settings),
      this.recordsBox,
    );
    this.update(view);
  }

  initialFocus(): HTMLElement | null {
    return this.resumeBtn ?? this.newBtn;
  }

  update(view: GameView): void {
    if (view.phase.kind !== 'title') return;
    const { resume, notices } = view.phase;
    const sig = JSON.stringify([resume, notices, view.records]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.renderResume(resume);
    this.renderNotices(notices);
    this.renderRecords(view);
    this.newBtn.classList.toggle('lr-btn--primary', !resume);
    this.newBtn.classList.toggle('lr-btn--secondary', !!resume);
  }

  private renderResume(resume: ResumeOffer | null): void {
    this.resumeBox.replaceChildren();
    this.resumeBtn = null;
    if (!resume) return;
    const label = el(
      'span',
      'lr-btn__stack',
      el('span', null, TEXT.title.resume),
      el('span', 'lr-btn__sub', TEXT.title.resumeDetail(resume.n, resume.eventTitle)),
      el('span', 'lr-btn__sub', TEXT.title.savedAt(formatSavedAt(resume.savedAt))),
    );
    this.resumeBtn = button(label, () => this.ctx.dispatch({ type: 'title/resume' }), { id: 'lr-title-resume', variant: 'primary' });
    this.resumeBox.append(this.resumeBtn);
  }

  private renderNotices(notices: readonly SaveNotice[]): void {
    this.noticesBox.replaceChildren();
    for (const n of notices) {
      const p = el('p', `lr-notice lr-notice--${n.kind}`, TEXT.title.notice[n.kind]);
      if (n.detail) p.append(el('span', 'lr-notice__detail', TEXT.title.noticeDetail(n.detail)));
      this.noticesBox.append(p);
    }
  }

  private renderRecords(view: GameView): void {
    const r = view.records;
    this.recordsBox.replaceChildren();
    const headId = nextId('lr-rec');
    const head = el('h2', 'lr-subhead', TEXT.title.recordsHeading);
    head.id = headId;
    this.recordsBox.setAttribute('aria-labelledby', headId);
    this.recordsBox.append(head);
    if (!r.endingsSeen.length) {
      this.recordsBox.append(el('p', 'lr-small', TEXT.title.recordsNone));
      return;
    }
    this.recordsBox.append(el('p', 'lr-small', TEXT.title.endingsSeen(r.endingsSeen.length, KINDS.length)));
    const list = el('ul', 'lr-seen');
    for (const k of KINDS) {
      const seen = r.endingsSeen.includes(k);
      const li = el('li', seen ? 'lr-seen__item is-seen' : 'lr-seen__item', seen ? TEXT.ending.kind[k] : '·  ·  ·');
      if (!seen) li.setAttribute('aria-hidden', 'true');
      list.append(li);
    }
    this.recordsBox.append(list);
    if (r.hope) this.recordsBox.append(el('p', 'lr-small lr-star', TEXT.title.hopeStar));
    if (r.parcelSent) this.recordsBox.append(el('p', 'lr-small', TEXT.title.parcelSent));
  }
}

export class IntroScreen implements Screen {
  readonly key = 'intro';
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  private readonly begin: HTMLButtonElement;

  constructor(view: GameView, ctx: ScreenContext) {
    const story = view.story;
    const headingId = nextId('lr-intro');
    this.element = el('section', 'lr-panel lr-panel--intro');
    this.element.setAttribute('aria-labelledby', headingId);
    const face = portrait('neutral', 'lr-portrait lr-portrait--intro');
    face.root.querySelector('img')?.setAttribute('alt', TEXT.intro.portraitAlt);
    const h2 = el('h2', 'lr-intro__name', story.character);
    h2.id = headingId;
    const left = el(
      'div',
      'lr-panel__text',
      el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__kind', TEXT.intro.heading), el('span', 'lr-eyebrow__title', story.intro.roleCard)),
      h2,
      el('blockquote', 'lr-quote', el('p', null, story.intro.voice)),
      el('p', 'lr-cine', story.intro.cine),
      el('p', 'lr-body', story.intro.text),
    );
    const storyBox = el('div', 'lr-panel__story', face.root, left);

    const statsId = nextId('lr-bal');
    const statsHead = el('h3', 'lr-subhead', TEXT.intro.balanceHeading);
    statsHead.id = statsId;
    const list = el('ul', 'lr-intro__stats');
    list.setAttribute('aria-labelledby', statsId);
    story.labels.forEach((label, i) => {
      const v = story.start[i] ?? 0;
      const isTarget = i === story.hope.idx;
      const bar = el('span', 'lr-stat__bar', el('span', 'lr-stat__fill'));
      (bar.firstElementChild as HTMLElement).style.width = pct(v);
      const limit = el('i', 'lr-stat__mark lr-stat__mark--limit');
      limit.style.left = pct(story.limit);
      const floor = el('i', 'lr-stat__mark lr-stat__mark--floor');
      floor.style.left = pct(story.hope.floor);
      bar.append(limit, floor);
      if (isTarget) {
        const t = el('i', 'lr-stat__mark lr-stat__mark--target');
        t.style.left = pct(story.hope.min);
        bar.append(t);
      }
      bar.setAttribute('aria-hidden', 'true');
      const extra = isTarget ? ` · ${TEXT.stats.target(story.hope.min)}` : '';
      list.append(
        el(
          'li',
          isTarget ? 'lr-intro__stat is-target' : 'lr-intro__stat',
          el('span', 'lr-intro__stat-label', `${label} · ${TEXT.intro.start(v)}${extra}`),
          bar,
        ),
      );
    });
    const targetLabel = story.labels[story.hope.idx] ?? '';
    const rules = el(
      'div',
      'lr-intro__rules',
      el('p', null, TEXT.intro.balanceBody(story.limit)),
      el('p', null, TEXT.intro.hopeBody(story.hope.floor, story.hope.min, targetLabel)),
    );
    const how = el(
      'details',
      'lr-details',
      el('summary', null, TEXT.intro.howHeading),
      el('ul', 'lr-how', ...TEXT.intro.how.map((t) => el('li', null, t))),
    );
    this.begin = button(TEXT.intro.begin, () => ctx.dispatch({ type: 'intro/begin' }), { id: 'lr-intro-begin', variant: 'primary' });
    const right = el(
      'div',
      'lr-panel__choices',
      statsHead,
      list,
      rules,
      how,
      el('div', 'lr-actions__buttons lr-intro__begin lr-foot', this.begin),
    );
    this.element.append(storyBox, right);
  }

  initialFocus(): HTMLElement | null {
    return this.begin;
  }

  update(): void {}
}
