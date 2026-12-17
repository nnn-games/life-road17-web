// 결말(결말 이름·원고·후일담·소포·지나온 길·기록)과 현실 속 이야기.
// 멈춘 길은 원고 문장 그대로 구조적 조건으로 보이고, 한계에 닿은 자원은 비난 없이 사실만 적는다.
import type { EndingRecordView, GameView } from '../app/contracts.ts';
import type { EndingKind } from '../data/types.ts';
import type { EndingResult } from '../game/types.ts';
import { button, el, nextId, setLocked } from './dom.ts';
import { logList, randomList } from './log.ts';
import { portrait, type Screen, type ScreenContext } from './screen.ts';
import { TEXT } from './text.ts';

const MOOD_OF: Record<EndingResult['base'], 'hopeful' | 'determined' | 'sad'> = { hope: 'hopeful', survive: 'determined', broken: 'sad' };
const KINDS: readonly EndingKind[] = ['hope', 'survive', 'broken', 'secret'];

function pathDetails(view: GameView, summary: string, open = false): HTMLElement | null {
  const run = view.run;
  if (!run) return null;
  const d = el('details', 'lr-details lr-path', el('summary', null, summary));
  d.open = open;
  const rnd = randomList(run.randomEvents);
  d.append(el('p', 'lr-small', TEXT.ending.pathNote));
  if (rnd) d.append(rnd);
  d.append(logList(view.story, run.log));
  return d;
}

export class EndingScreen implements Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  private readonly heading: HTMLHeadingElement;
  private readonly realityBtn: HTMLButtonElement;
  /** 결말 연출 중 잠그는 단추(현실 속 이야기·다시 하기) */
  private readonly lockable: HTMLButtonElement[];
  private readonly lockLine: HTMLElement;
  private locked: boolean | null = null;

  constructor(view: GameView, ending: EndingResult, record: EndingRecordView, ctx: ScreenContext) {
    const story = view.story;
    const labels = story.labels;
    this.key = `ending:${ending.kind}:${ending.step}`;
    const text = story.endings[ending.kind];
    const kindName = TEXT.ending.kind[ending.kind];
    const headingId = nextId('lr-end');
    this.element = el('section', `lr-panel lr-panel--ending lr-panel--ending-${ending.base}`);
    this.element.setAttribute('aria-labelledby', headingId);

    const face = portrait(MOOD_OF[ending.base]);
    this.heading = el('h2', 'lr-ending-title', text.title);
    this.heading.id = headingId;
    this.heading.tabIndex = -1;
    const left = el(
      'div',
      'lr-panel__text lr-reveal',
      el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__kind', TEXT.ending.heading), el('span', 'lr-eyebrow__title', kindName)),
      this.heading,
      el('p', 'lr-ending-text', text.text),
    );
    if (ending.base === 'hope') {
      left.append(el('div', 'lr-reward', el('h3', 'lr-subhead', TEXT.ending.rewardHeading), el('p', 'lr-cine', story.reward)));
    }
    if (ending.epilogue.length) {
      left.append(el('h3', 'lr-subhead', TEXT.ending.epilogueHeading), el('ul', 'lr-epilogue', ...ending.epilogue.map((t) => el('li', null, t))));
    }
    if (ending.parcel) {
      const p = ending.parcel;
      left.append(
        el(
          'div',
          'lr-parcel',
          el('h3', 'lr-subhead', TEXT.ending.parcelHeading),
          el('p', 'lr-body', p.text),
          el('p', 'lr-small', TEXT.ending.parcelSent(p.item, p.toName)),
          record.firstParcel ? el('p', 'lr-small', TEXT.ending.parcelFirst) : null,
        ),
      );
    }
    const storyBox = el('div', 'lr-panel__story', face.root, left);

    // 오른쪽: 마지막 값과 조건, 기록, 단추, 지나온 길
    const final = el('ul', 'lr-final');
    labels.forEach((label, i) => {
      const v = ending.stats[i] ?? 0;
      const li = el('li', 'lr-final__item', el('span', 'lr-final__label', label), el('span', 'lr-final__value', String(v)));
      if (ending.limitHit.includes(i)) li.classList.add('is-limit');
      final.append(li);
    });
    const facts: string[] = [];
    const names = (idx: readonly number[]) => idx.map((i) => labels[i] ?? '').join(', ');
    if (ending.base === 'broken') {
      facts.push(TEXT.ending.limitHitAt(ending.step));
      if (ending.limitHit.length) facts.push(TEXT.ending.limitHit(names(ending.limitHit)));
    } else {
      const target = story.hope.min;
      const targetLabel = labels[story.hope.idx] ?? '';
      const tv = ending.stats[story.hope.idx] ?? 0;
      facts.push(ending.hopeGap > 0 ? TEXT.ending.hopeGap(targetLabel, ending.hopeGap, target) : TEXT.ending.reached(targetLabel, tv, target));
      if (ending.belowFloor.length) facts.push(TEXT.ending.belowFloor(names(ending.belowFloor), story.hope.floor));
    }
    const finalHeadId = nextId('lr-fin');
    const finalHead = el('h3', 'lr-subhead', TEXT.ending.finalHeading);
    finalHead.id = finalHeadId;
    final.setAttribute('aria-labelledby', finalHeadId);

    const rec = view.records;
    const recBox = el('div', 'lr-records');
    for (const k of record.newKinds) recBox.append(el('p', 'lr-small lr-new', TEXT.ending.newKind(TEXT.ending.kind[k])));
    if (record.firstHope) recBox.append(el('p', 'lr-small lr-star', TEXT.ending.firstHope));
    const seen = KINDS.filter((k) => rec.endingsSeen.includes(k)).map((k) => TEXT.ending.kind[k]);
    if (seen.length) recBox.append(el('p', 'lr-small', TEXT.ending.seen(seen.join(', '))));

    this.realityBtn = button(TEXT.ending.toReality, () => ctx.dispatch({ type: 'ending/reality' }), { id: 'lr-ending-reality', variant: 'primary' });
    const restart = button(TEXT.ending.restart, () => ctx.dispatch({ type: 'run/restart' }), { id: 'lr-ending-restart' });
    const toTitle = button(TEXT.ending.toTitle, () => ctx.dispatch({ type: 'nav/title' }), { id: 'lr-ending-title', variant: 'quiet' });
    this.lockable = [this.realityBtn, restart];
    // 결말 연출이 도는 동안: 단추를 잠그고 건너뛰기를 보인다(앱이 연출 중 의도를 무시한다).
    const skip = button(TEXT.event.skipStaging, () => ctx.dispatch({ type: 'staging/skip' }), {
      id: 'lr-ending-skip',
      variant: 'quiet',
      className: 'lr-lock__skip',
    });
    this.lockLine = el('div', 'lr-lock', el('span', 'lr-lock__spinner'), el('span', 'lr-lock__text', TEXT.ending.staging), skip);
    this.lockLine.setAttribute('role', 'status');
    this.lockLine.hidden = true;
    const right = el(
      'div',
      'lr-panel__choices lr-reveal lr-reveal--late',
      finalHead,
      final,
      ...facts.map((f) => el('p', 'lr-small lr-fact', f)),
      recBox,
      this.lockLine,
      el('div', 'lr-actions__buttons lr-actions__buttons--wrap lr-foot', this.realityBtn, restart, toTitle),
      el('p', 'lr-small', TEXT.ending.restartNote),
      pathDetails(view, TEXT.ending.pathHeading),
    );
    this.element.append(storyBox, right);
    ctx.announce(TEXT.ending.announce(kindName, text.title));
    this.update(view);
  }

  initialFocus(): HTMLElement | null {
    return this.heading;
  }

  update(view: GameView): void {
    const locked = view.inputLocked;
    if (locked === this.locked) return;
    this.locked = locked;
    for (const b of this.lockable) setLocked(b, locked);
    this.lockLine.hidden = !locked;
  }
}

export class RealityScreen implements Screen {
  readonly key = 'reality';
  readonly element: HTMLElement;
  readonly placement = 'page' as const;
  private readonly heading: HTMLHeadingElement;

  constructor(view: GameView, ctx: ScreenContext) {
    const story = view.story;
    const r = story.reality;
    const headingId = nextId('lr-real');
    this.element = el('section', 'lr-page');
    this.element.setAttribute('aria-labelledby', headingId);
    this.heading = el('h2', 'lr-page__title', TEXT.reality.heading);
    this.heading.id = headingId;
    this.heading.tabIndex = -1;
    const sheet = el('div', 'lr-page__sheet');
    sheet.append(el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__kind', `${story.character} · ${story.title}`)), this.heading);

    // 1. 결말 장면 되짚기
    const ending = view.run?.ending ?? null;
    if (ending) {
      sheet.append(el('p', 'lr-page__recap', TEXT.reality.recap(TEXT.ending.kind[ending.kind], story.endings[ending.kind].title)));
    }
    // 2. 인터뷰
    sheet.append(
      el(
        'section',
        'lr-page__section',
        el('h3', 'lr-subhead', TEXT.reality.interviewHeading),
        el('blockquote', 'lr-quote lr-interview', el('p', null, r.interview), el('footer', 'lr-small', r.interviewSource)),
      ),
    );
    // 3. 창작 안내
    sheet.append(el('section', 'lr-page__section lr-page__notice', el('h3', 'lr-subhead', TEXT.reality.noticeHeading), el('p', null, r.notice)));
    // 4. SDG와 K-SDGs
    sheet.append(
      el(
        'section',
        'lr-page__section',
        el('h3', 'lr-subhead', TEXT.reality.sdgHeading(story.sdg.goal, story.sdg.title)),
        el('p', null, TEXT.reality.kGoal(story.sdg.kGoal)),
        el('p', 'lr-small', r.ksdg),
      ),
    );
    // 5. 원고의 현실 속 이야기
    sheet.append(el('section', 'lr-page__section', el('h3', 'lr-subhead', TEXT.reality.storyHeading), el('p', 'lr-body', r.text)));
    // 6. 수업 질문
    sheet.append(el('section', 'lr-page__section lr-question', el('h3', 'lr-subhead', TEXT.reality.questionHeading), el('p', 'lr-question__text', r.question)));
    // 지나온 길(다시 열기)
    const path = pathDetails(view, TEXT.reality.pathHeading);
    if (path) sheet.append(path);

    const actions = el('div', 'lr-actions__buttons lr-actions__buttons--wrap');
    if (view.run?.ending) actions.append(button(TEXT.reality.back, () => ctx.dispatch({ type: 'reality/back' }), { id: 'lr-reality-back' }));
    actions.append(
      button(TEXT.reality.restart, () => ctx.dispatch({ type: 'run/restart' }), { id: 'lr-reality-restart', variant: 'primary' }),
      button(TEXT.reality.toTitle, () => ctx.dispatch({ type: 'nav/title' }), { id: 'lr-reality-title', variant: 'quiet' }),
    );
    sheet.append(actions);
    this.element.append(sheet);
  }

  initialFocus(): HTMLElement | null {
    return this.heading;
  }

  update(): void {}
}
