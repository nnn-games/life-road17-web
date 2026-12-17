// 원두막의 밤(별 잇기) 화면(DOM·SVG). 3D 무대(cam.hut.sky)의 하늘 안전 영역(getAnchors().sky)에 별 7개를 놓고 선을 그린다.
// 하늘 영역이 없으면(무대 없음·준비 전) 밤하늘 판을 DOM으로 그려 고정 배치한다.
import type { MinigameOptions } from '../app/contracts.ts';
import type { RestData, StoryData } from '../data/types.ts';
import { clamp, el, focusEl, keyIs, svg } from './dom.ts';
import { keyboardIcon, starShape, starsHowto, touchIcon } from './icons.ts';
import { MinigameView, type Area, type ViewEnv } from './shell.ts';
import {
  fitStarField,
  hitStar,
  nearestInDirection,
  STAR_HIT_RADIUS,
  STAR_HIT_RADIUS_EASY,
  STAR_LAYOUT,
  STAR_PASS_RATIO,
  starPositions,
  StarsRound,
  type Point,
  type Rect,
  type StarDirection,
} from './stars-logic.ts';
import { MG_TEXT } from './text.ts';

const T = MG_TEXT.stars;
/** 금빛 선이 그려지는 시간(초) */
const LINK_SECONDS = 0.25;
/** 틀린 별이 흐려지는 시간(초) */
const WRONG_SECONDS = 0.2;
/** 별똥별이 지나가는 시간(초) */
const SHOOT_SECONDS = 1.1;
/** 끝 장면을 보이는 시간(초). ‘계속’으로 바로 넘길 수 있다. */
const END_SECONDS = 3.0;
const END_SECONDS_REDUCED = 2.2;

interface Segment {
  readonly from: number;
  readonly to: number;
  readonly line: SVGLineElement;
  t: number;
}

export class StarsView extends MinigameView {
  private readonly story: StoryData;
  private readonly rest: RestData;
  private readonly label: string;
  private readonly round: StarsRound;
  private readonly radius: number;
  // DOM
  private readonly sky: HTMLElement;
  private readonly lines: SVGSVGElement;
  private readonly linkLayer: SVGGElement;
  private readonly dragLine: SVGLineElement;
  private readonly guideLine: SVGLineElement;
  private readonly shoot: HTMLElement;
  private readonly stars: HTMLButtonElement[] = [];
  // 배치
  private points: Point[] = [];
  private fieldRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private layoutKey = '';
  private readonly segments: Segment[] = [];
  private readonly wrong = new Map<number, number>();
  private drag: { readonly id: number; from: number; p: Point } | null = null;
  private shootT = -1;
  private lastPointerDown = -Infinity;
  private startSent = false;
  private endSent = false;

  constructor(host: HTMLElement, env: ViewEnv, story: StoryData, opts: MinigameOptions) {
    const rest = story.rest;
    super(host, env, opts, { kind: 'rest', title: rest.title, skipLabel: T.skip, timed: false });
    this.story = story;
    this.rest = rest;
    this.label = story.labels[rest.resourceIdx] ?? '';
    const total = Math.max(1, Math.min(rest.stars, STAR_LAYOUT.length));
    this.round = new StarsRound(total);
    this.radius = opts.easy ? STAR_HIT_RADIUS_EASY : STAR_HIT_RADIUS;

    this.sky = el('div', 'mg-sky');
    this.sky.setAttribute('aria-hidden', 'true');
    this.linkLayer = svg('g', { class: 'mg-links' });
    this.dragLine = svg('line', { class: 'mg-drag-line' });
    this.guideLine = svg('line', { class: 'mg-guide-line' });
    this.lines = svg('svg', { class: 'mg-lines', 'aria-hidden': 'true', focusable: 'false' }, this.guideLine, this.linkLayer, this.dragLine);
    this.dragLine.style.display = 'none';
    this.guideLine.style.display = 'none';
    this.shoot = el('div', 'mg-shoot');
    this.shoot.setAttribute('aria-hidden', 'true');
    this.shoot.hidden = true;

    const play = this.field;
    play.classList.add('mg-field--stars');
    play.dataset.mg = 'field';
    play.tabIndex = -1;
    play.setAttribute('role', 'group');
    play.setAttribute('aria-label', `${rest.title}. ${T.keyboard}`);
    play.append(this.sky, this.lines, this.shoot);
    for (let i = 0; i < total; i++) {
      const b = el('button', 'mg-star');
      b.type = 'button';
      b.dataset.star = String(i + 1);
      b.dataset.mg = `star-${i + 1}`;
      b.append(el('span', 'mg-star__halo'), starShape(), el('span', 'mg-star__num', String(i + 1)));
      b.setAttribute('aria-label', T.starLabel(i + 1));
      // 마우스·터치는 놀이 영역의 포인터 판정(반지름)으로 받는다. 단추의 click은 키보드·화면 읽기처럼
      // 포인터 누름 없이 온 누르기(detail 0 또는 최근 pointerdown 없음)만 받아 두 번 세지 않는다.
      this.listen(b, 'click', (e) => {
        if ((e as MouseEvent).detail === 0 || performance.now() - this.lastPointerDown > 800) this.pick(i);
      });
      this.stars.push(b);
      play.append(b);
    }

    this.bottom.classList.add('mg-bottom--stars');
    this.bottom.append(el('p', 'mg-hint mg-hint--stars', el('span', 'mg-hint__long', T.hint), el('span', 'mg-hint__short', T.hintShort)));

    this.listen(play, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    this.listen(play, 'pointermove', (e) => this.onPointerMove(e as PointerEvent));
    this.listen(play, 'pointerup', (e) => this.onPointerUp(e as PointerEvent));
    this.listen(play, 'pointercancel', () => this.endDrag());
    this.listen(play, 'lostpointercapture', () => this.endDrag());
    this.updateStars();
    this.updateStatus();
  }

  // ───── 시작 카드

  protected buildIntro(card: HTMLElement): void {
    const figure = el(
      'figure',
      'mg-howto mg-howto--stars',
      starsHowto(),
      el('ul', 'mg-howto__list', el('li', null, touchIcon(), el('span', null, T.pointer)), el('li', null, keyboardIcon(), el('span', null, T.keyboard))),
    );
    figure.setAttribute('aria-label', MG_TEXT.common.controls);
    card.append(
      el('p', 'mg-kicker', T.kicker(this.label)),
      el('h2', 'mg-card__title', this.rest.title),
      el('p', 'mg-rule', this.rest.how),
      figure,
      el('p', 'mg-time', this.opts.easy ? T.easyNote : T.noLimit),
    );
  }

  // ───── 진행

  protected onBegin(): void {
    if (!this.startSent) {
      this.startSent = true;
      this.notify({ kind: 'stars-start' });
    }
    this.updateStars();
    const next = this.round.next;
    if (next !== null) this.announce(T.starNext(next + 1));
  }

  protected defaultFocus(keyboard: boolean): HTMLElement | null {
    if (!keyboard) return this.field;
    return this.nextStar();
  }

  private nextStar(): HTMLElement | null {
    const next = this.round.next;
    return (next !== null ? this.stars[next] : this.stars[this.stars.length - 1]) ?? this.field;
  }

  protected emitAbortEnd(): void {
    if (this.endSent) return;
    this.endSent = true;
    this.notify({ kind: 'stars-end', skipped: true });
  }

  protected onKey(e: KeyboardEvent): boolean {
    const focused = this.stars.findIndex((b) => b === document.activeElement);
    const dir: StarDirection | null =
      e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowUp' ? 'up' : e.key === 'ArrowDown' ? 'down' : null;
    if (dir) {
      const to = focused >= 0 ? nearestInDirection(this.points, focused, dir) : (this.round.next ?? 0);
      focusEl(this.stars[to]);
      return true;
    }
    if (keyIs(e, 'KeyN', 'n', 'N')) {
      focusEl(this.nextStar());
      return true;
    }
    if ((e.key === 'Enter' || e.key === ' ') && focused < 0) {
      // 별 밖에서 누르면 다음 별로 초점만 옮긴다(별 위에서는 단추의 기본 누르기).
      const t = document.activeElement;
      if (t instanceof HTMLButtonElement && this.root.contains(t)) return false;
      focusEl(this.nextStar());
      return true;
    }
    return false;
  }

  private local(e: PointerEvent): Point {
    return this.toLocal({ x: e.clientX, y: e.clientY });
  }

  private onPointerDown(e: PointerEvent): void {
    this.lastPointerDown = performance.now();
    if (this.state !== 'play' || !this.core.active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = this.local(e);
    const hit = hitStar(this.points, p, this.radius);
    if (hit === null) return;
    e.preventDefault();
    const last = this.round.last;
    const r = this.pick(hit);
    let from: number | null = null;
    if (r === 'link' && !this.round.done) from = hit;
    else if (r === 'none' && hit === last) from = hit;
    if (from === null) return;
    this.drag = { id: e.pointerId, from, p };
    try {
      this.field.setPointerCapture(e.pointerId);
    } catch {
      // 잡기 실패: 놀이 영역 안에서만 끌기를 받는다.
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId || this.state !== 'play') return;
    d.p = this.local(e);
    // 끌면서 다음 별 가까이 지나가면 바로 잇고 그 별에서 계속 끈다.
    const next = this.round.next;
    if (next === null) return;
    const q = this.points[next];
    if (q && Math.hypot(q.x - d.p.x, q.y - d.p.y) <= this.radius * STAR_PASS_RATIO) {
      if (this.pick(next) === 'link') {
        if (this.round.done) this.endDrag();
        else d.from = next;
      }
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.endDrag();
    if (this.state !== 'play') return;
    const hit = hitStar(this.points, this.local(e), this.radius);
    if (hit !== null && hit !== d.from) this.pick(hit);
  }

  private endDrag(): void {
    this.drag = null;
    this.dragLine.style.display = 'none';
  }

  /** 별 하나를 고른다(마우스·터치·키보드 공통). */
  private pick(index: number): 'link' | 'miss' | 'none' {
    if (this.state !== 'play' || !this.core.active) return 'none';
    const r = this.round.pick(index);
    const at = this.points[index];
    const pan = at ? this.panAt(at.x) : 0;
    if (r.kind === 'link') {
      if (r.from !== null) this.addSegment(r.from, index);
      this.play(`sfx.star.link#${index + 1}`, { pan });
      this.notify({ kind: 'star-link', index, correct: true });
      this.updateStars();
      this.updateStatus();
      const next = this.round.next;
      this.announce(T.linked(index + 1, next === null ? null : next + 1));
      if (r.done) this.finishStars();
      return 'link';
    }
    if (r.kind === 'miss') {
      this.wrong.set(index, WRONG_SECONDS);
      this.stars[index]?.classList.add('is-wrong');
      this.play('sfx.star.wrong', { pan });
      this.notify({ kind: 'star-link', index, correct: false });
      this.updateStatus();
      this.announce(T.notYet(index + 1, r.next + 1));
      return 'miss';
    }
    const next = this.round.next;
    if (this.round.isLinked(index) && next !== null) this.announce(T.already(index + 1, next + 1));
    return 'none';
  }

  private addSegment(from: number, to: number): void {
    const line = svg('line', { class: 'mg-link' });
    this.linkLayer.append(line);
    this.segments.push({ from, to, line, t: this.opts.reducedMotion ? LINK_SECONDS : 0 });
    this.layoutKey = '';
  }

  private finishStars(): void {
    // 일곱 별이 함께 빛나고 마지막 별과 첫 별을 이어 양파 모양을 닫는다.
    if (this.round.total > 2) this.addSegment(this.round.total - 1, 0);
    this.root.classList.add('is-complete');
    if (!this.endSent) {
      this.endSent = true;
      this.notify({ kind: 'stars-end', skipped: false });
    }
    this.play('sfx.star.complete');
    if (!this.opts.reducedMotion) this.shootT = 0;
    const accuracy = this.round.accuracy(this.story);
    this.showEnd(accuracy);
    this.complete({ accuracy }, this.opts.reducedMotion ? END_SECONDS_REDUCED : END_SECONDS);
  }

  private showEnd(accuracy: number): void {
    const title = el('h2', 'mg-card__title', T.endTitle);
    title.id = `mg-rest-end-${Math.random().toString(36).slice(2, 8)}`;
    const next = el('button', 'mg-btn mg-btn--primary', MG_TEXT.common.continue);
    next.type = 'button';
    next.dataset.mg = 'continue';
    this.listen(next, 'click', () => this.finishNow());
    const card = el(
      'section',
      'mg-card mg-card--rest-end',
      title,
      el('p', 'mg-card__body', T.endLine(accuracy)),
      el('p', 'mg-invoice__row', el('span', null, T.progress(this.round.linked, this.round.total)), el('b', 'mg-num', T.breath(Math.round(accuracy * 100)))),
      el('div', 'mg-actions', next),
    );
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', title.id);
    card.dataset.mg = 'rest-end';
    this.cards.append(el('div', 'mg-endwrap mg-endwrap--low', card));
    focusEl(next);
    this.announce(`${T.endTitle}. ${T.endLine(accuracy)}`);
  }

  private updateStars(): void {
    const next = this.round.next;
    this.stars.forEach((b, i) => {
      const linked = this.round.isLinked(i);
      const isNext = this.state !== 'intro' && i === next;
      b.classList.toggle('is-linked', linked);
      b.classList.toggle('is-next', isNext);
      b.setAttribute('aria-label', linked ? T.starLinked(i + 1) : isNext ? T.starNext(i + 1) : T.starLabel(i + 1));
    });
  }

  private updateStatus(): void {
    const acc = this.round.accuracy(this.story);
    this.setStatus(
      el('span', 'mg-status__title', this.rest.title),
      el('span', 'mg-status__num', T.progress(this.round.linked, this.round.total)),
      el('span', 'mg-status__num', T.breath(Math.round(acc * 100))),
    );
  }

  // ───── 그리기

  protected onFrame(dt: number, real: number, area: Area): void {
    this.layout(area);
    // 틀린 별 흐려짐(실제 시간)
    for (const [i, left] of this.wrong) {
      const l = left - real;
      if (l <= 0) {
        this.wrong.delete(i);
        this.stars[i]?.classList.remove('is-wrong');
      } else this.wrong.set(i, l);
    }
    // 선 그리기
    for (const s of this.segments) {
      if (s.t < LINK_SECONDS) {
        s.t = Math.min(LINK_SECONDS, s.t + (dt > 0 ? dt : real));
        this.drawSegment(s);
      }
    }
    // 끌기 선
    const d = this.drag;
    const from = d ? this.points[d.from] : undefined;
    if (d && from && this.state === 'play') {
      this.setLine(this.dragLine, from, d.p);
      this.dragLine.style.display = '';
    } else this.dragLine.style.display = 'none';
    // 쉬움: 다음 별 쪽 점선
    const last = this.round.last;
    const next = this.round.next;
    const a = last !== null ? this.points[last] : undefined;
    const b = next !== null ? this.points[next] : undefined;
    if (this.opts.easy && this.state === 'play' && a && b) {
      this.setLine(this.guideLine, a, b);
      this.guideLine.style.display = '';
    } else this.guideLine.style.display = 'none';
    // 별똥별
    if (this.shootT >= 0) {
      this.shootT += dt > 0 ? dt : 0;
      this.drawShoot();
    }
  }

  private layout(area: Area): void {
    const anchors = this.anchors();
    let skyRect: Rect;
    if (anchors.sky) {
      const p = this.toLocal({ x: anchors.sky.x, y: anchors.sky.y });
      skyRect = { x: p.x, y: p.y, width: anchors.sky.width, height: anchors.sky.height };
      // 상단 진행 표시·하단 안내와 겹치지 않게 자른다.
      const top = Math.max(skyRect.y, area.top);
      const bottom = Math.min(skyRect.y + skyRect.height, area.bottom);
      skyRect = { x: Math.max(0, skyRect.x), y: top, width: Math.min(skyRect.width, area.width - Math.max(0, skyRect.x)), height: Math.max(120, bottom - top) };
    } else {
      const h = area.bottom - area.top;
      skyRect = { x: area.width * 0.05, y: area.top, width: area.width * 0.9, height: Math.max(160, h * 0.78) };
    }
    const stageMode = !!anchors.sky;
    this.root.classList.toggle('has-stage', stageMode);
    const pad = clamp(Math.min(skyRect.width, skyRect.height) * 0.06, 24, 40);
    const field = fitStarField(skyRect, pad);
    const key = `${Math.round(field.x)}:${Math.round(field.y)}:${Math.round(field.width)}:${Math.round(field.height)}:${Math.round(area.width)}:${Math.round(area.height)}`;
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    this.fieldRect = field;
    this.points = starPositions(field, STAR_LAYOUT.slice(0, this.round.total));
    this.lines.setAttribute('width', String(Math.max(1, Math.round(area.width))));
    this.lines.setAttribute('height', String(Math.max(1, Math.round(area.height))));
    this.lines.setAttribute('viewBox', `0 0 ${Math.max(1, Math.round(area.width))} ${Math.max(1, Math.round(area.height))}`);
    const sky = this.sky.style;
    sky.left = `${skyRect.x}px`;
    sky.top = `${skyRect.y}px`;
    sky.width = `${skyRect.width}px`;
    sky.height = `${skyRect.height}px`;
    this.stars.forEach((b, i) => {
      const p = this.points[i];
      if (p) b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
    for (const s of this.segments) this.drawSegment(s);
  }

  private setLine(line: SVGLineElement, a: Point, b: Point): void {
    line.setAttribute('x1', a.x.toFixed(1));
    line.setAttribute('y1', a.y.toFixed(1));
    line.setAttribute('x2', b.x.toFixed(1));
    line.setAttribute('y2', b.y.toFixed(1));
  }

  private drawSegment(s: Segment): void {
    const a = this.points[s.from];
    const b = this.points[s.to];
    if (!a || !b) return;
    const k = clamp(s.t / LINK_SECONDS, 0, 1);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    this.setLine(s.line, a, b);
    s.line.style.strokeDasharray = `${len.toFixed(1)}`;
    s.line.style.strokeDashoffset = `${(len * (1 - k)).toFixed(1)}`;
  }

  private drawShoot(): void {
    const k = this.shootT / SHOOT_SECONDS;
    if (k >= 1) {
      this.shoot.hidden = true;
      this.shootT = -1;
      return;
    }
    const f = this.fieldRect;
    const from = { x: f.x + f.width * 1.05, y: f.y + f.height * 0.02 };
    const to = { x: f.x - f.width * 0.1, y: f.y + f.height * 0.42 };
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k;
    const ang = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    this.shoot.hidden = false;
    this.shoot.style.opacity = (k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1).toFixed(3);
    this.shoot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(ang + 180).toFixed(1)}deg)`;
  }
}
