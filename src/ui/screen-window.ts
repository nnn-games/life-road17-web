// 일·쉼 창: 놀이 영역(getMinigameHost) → 보상 확인(window/continue).
// 시작 카드(규칙 한 줄·조작 그림·'시작'·'건너뛰기', 연출 명세 3절)는 놀이 모듈이 놀이 영역 안에 그린다.
// 화면이 따로 카드를 띄우면 카드가 두 번 나오므로(1회차 통합 결정) 창이 열리면 바로 놀이 영역을 연다.
// 판정·보상은 놀이 모듈과 규칙 모듈이 소유한다. 이 화면은 놀이 중 건너뛰기 의도와 보상 결과만 그린다.
import type { GameView } from '../app/contracts.ts';
import type { RestLog, WorkLog } from '../game/types.ts';
import { button, el, nextId, setLocked } from './dom.ts';
import { formatDelta } from './format.ts';
import type { Screen, ScreenContext } from './screen.ts';
import { TEXT } from './text.ts';

/** 시작 카드와 놀이 영역 */
export class WindowPlayScreen implements Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  /** 놀이를 넣을 요소. ‘시작’을 누른 뒤에만 있다. */
  host: HTMLElement | null = null;
  private readonly startBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly heading: HTMLHeadingElement;
  private readonly hostLayer: HTMLElement;
  private readonly playSkip: HTMLButtonElement;
  private readonly kind: 'work' | 'rest';
  private readonly ctx: ScreenContext;
  private readonly onHostChange: (host: HTMLElement | null) => void;

  /** layer: 놀이 영역을 붙일 층(무대 위 전체 화면) */
  constructor(
    view: GameView,
    kind: 'work' | 'rest',
    ctx: ScreenContext,
    layer: HTMLElement,
    onHostChange: (host: HTMLElement | null) => void,
  ) {
    this.kind = kind;
    this.ctx = ctx;
    this.onHostChange = onHostChange;
    const story = view.story;
    const data = kind === 'work' ? story.work : story.rest;
    this.key = kind === 'work' && view.phase.kind === 'work' ? `work:${view.phase.eventId}` : 'rest';
    const headingId = nextId('lr-win');
    this.element = el('section', `lr-panel lr-panel--window lr-panel--${kind}`);
    this.element.setAttribute('aria-labelledby', headingId);
    this.heading = el('h2', 'lr-window-title', data.title);
    this.heading.id = headingId;
    this.heading.tabIndex = -1;
    const kindLabel = kind === 'work' ? TEXT.event.tag.work : TEXT.event.restTag;
    const left = el(
      'div',
      'lr-panel__text',
      el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__kind', kindLabel)),
      this.heading,
      el('p', 'lr-body', data.how),
      el('p', 'lr-small lr-controls', kind === 'work' ? TEXT.window.workControls : TEXT.window.restControls),
    );
    this.startBtn = button(TEXT.window.start, () => this.start(), { id: 'lr-window-start', variant: 'primary' });
    this.skipBtn = button(kind === 'work' ? TEXT.window.workSkip : TEXT.window.restSkip, () => this.skip(), { id: 'lr-window-skip' });
    const right = el(
      'div',
      'lr-panel__choices',
      el('p', 'lr-small', TEXT.window.skipNote),
      el('div', 'lr-actions__buttons lr-actions__buttons--stack', this.startBtn, this.skipBtn),
    );
    this.element.append(el('div', 'lr-panel__story lr-panel__story--plain', left), right);

    // 놀이 영역: 무대 전체를 덮어 뒤 장면 입력을 막는다. 놀이 모듈이 내용을 채운다.
    this.hostLayer = el('div', 'lr-minigame');
    this.hostLayer.setAttribute('role', 'region');
    this.hostLayer.setAttribute('aria-label', TEXT.window.hostLabel(data.title));
    this.hostLayer.hidden = true;
    this.playSkip = button(TEXT.window.playSkip, () => this.skip(), { id: 'lr-window-playskip', variant: 'quiet', className: 'lr-minigame__skip' });
    layer.append(this.hostLayer);
    // 놀이 모듈의 시작 카드로 바로 넘어간다. 아래 패널 카드는 놀이 영역을 열 수 없을 때만 보인다.
    this.start();
  }

  private start(): void {
    if (this.host) return;
    const host = el('div', 'lr-minigame__host');
    this.hostLayer.replaceChildren(host, this.playSkip);
    this.hostLayer.hidden = false;
    this.element.hidden = true;
    this.host = host;
    this.onHostChange(host);
    host.tabIndex = -1;
    // 놀이가 초점을 가져가지 않으면 놀이 영역에 둔다(키 입력이 놀이로 가게).
    window.requestAnimationFrame(() => {
      if (!host.contains(document.activeElement)) host.focus({ preventScroll: true });
    });
  }

  private skip(): void {
    const result = { skipped: true } as const;
    this.ctx.dispatch(this.kind === 'work' ? { type: 'work/finish', result } : { type: 'rest/finish', result });
  }

  get minigameActive(): boolean {
    return this.host !== null;
  }

  initialFocus(): HTMLElement | null {
    return this.host ?? this.startBtn;
  }

  update(): void {}

  dispose(): void {
    if (this.host) this.onHostChange(null);
    this.host = null;
    this.hostLayer.remove();
  }
}

/** 보상 확인(일·쉼 결과와 전후 값) */
export class WindowRewardScreen implements Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement = 'bottom' as const;
  private readonly next: HTMLButtonElement;

  constructor(view: GameView, log: WorkLog | RestLog, ctx: ScreenContext) {
    const story = view.story;
    const labels = story.labels;
    this.key = `${log.kind}-reward`;
    const headingId = nextId('lr-rw');
    this.element = el('section', 'lr-panel lr-panel--reward');
    this.element.setAttribute('aria-labelledby', headingId);
    const heading = el('h2', 'lr-window-title', TEXT.window.rewardHeading(log.title));
    heading.id = headingId;
    const lines: string[] = [];
    if (log.kind === 'work') {
      const correct = Math.round(log.accuracy * story.work.items);
      lines.push(log.skipped ? TEXT.window.workSkipped : TEXT.window.workDone(correct, story.work.items));
      if (!log.skipped && log.reward > 0) lines.push(TEXT.window.workReason(labels[story.work.resourceIdx] ?? ''));
    } else {
      lines.push(log.skipped ? TEXT.window.restSkipped : TEXT.window.restDone(Math.round(log.accuracy * 100)));
      if (log.bonusIdx !== null) lines.push(TEXT.window.restBonus(labels[log.bonusIdx] ?? ''));
    }
    const left = el('div', 'lr-panel__text', el('p', 'lr-eyebrow', el('span', 'lr-eyebrow__kind', log.title)), heading, ...lines.map((l) => el('p', 'lr-body', l)));

    const rows = el('ul', 'lr-changes');
    labels.forEach((label, i) => {
      const d = log.applied[i] ?? 0;
      const after = log.after[i] ?? 0;
      const before = after - d;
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
    this.next = button(TEXT.window.continue, () => ctx.dispatch({ type: 'window/continue' }), { id: 'lr-window-continue', variant: 'primary' });
    const right = el(
      'div',
      'lr-panel__choices',
      el('h3', 'lr-subhead', TEXT.result.changesHeading),
      rows,
      el('div', 'lr-actions lr-actions--result lr-foot', el('div', 'lr-actions__buttons', this.next)),
    );
    this.element.append(el('div', 'lr-panel__story lr-panel__story--plain', left), right);
    ctx.announce(`${TEXT.window.rewardHeading(log.title)}. ${lines.join(' ')}`);
  }

  initialFocus(): HTMLElement | null {
    return this.next;
  }

  update(): void {
    // 일·쉼 창의 단추는 선택 잠금(inputLocked)과 무관하게 연다.
    setLocked(this.next, false);
  }
}
