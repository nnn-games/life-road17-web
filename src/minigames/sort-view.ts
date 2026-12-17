// 양파 고르기 화면(DOM). 3D 무대(stage.sort)의 선별대·자루·상자 위치(getAnchors)에 맞춰 항목 그림·제한 시간 고리·반응을 그린다.
// 무대 기준 위치가 없으면(무대 없음·준비 전) 선별대·자루·상자를 DOM 그림으로 고정 배치한다.
import type { MinigameOptions } from '../app/contracts.ts';
import type { StoryData, WorkData } from '../data/types.ts';
import { button, clamp, easeInOut, easeOutCubic, el, focusEl, keyIs, lerp, svg } from './dom.ts';
import { crateIcon, keyboardIcon, mouseIcon, sackIcon, touchIcon } from './icons.ts';
import { MinigameView, type Area, type ViewEnv } from './shell.ts';
import { buildDeck, goodCountFor, sortKinds, sortTiming, SortRound, type SortEvent, type SortItemKind, type SortSide } from './sort-logic.ts';
import { MG_TEXT } from './text.ts';

interface Pt {
  x: number;
  y: number;
}

/** 반응 모양을 보이는 시간(실제 초) */
const MARK_SECONDS = 0.9;
const TOAST_SECONDS = 1.6;
/** 끝 송장을 보이는 시간(초). ‘계속’으로 바로 넘길 수 있다. */
const INVOICE_SECONDS = 3.2;
/** 터치 밀기 최소 가로 거리(px) */
const SWIPE_PX = 40;
const TAP_PX = 24;

const T = MG_TEXT.sort;

export class SortView extends MinigameView {
  private readonly work: WorkData;
  private readonly label: string;
  private readonly round: SortRound;
  private readonly goodTotal: number;
  // DOM
  private readonly table: HTMLElement;
  private readonly zoneSack: HTMLElement;
  private readonly zoneCrate: HTMLElement;
  private readonly sackFill: HTMLElement;
  private readonly crateFill: HTMLElement;
  private readonly item: HTMLElement;
  private readonly itemSpin: HTMLElement;
  private readonly itemImg: HTMLImageElement;
  private readonly ring: SVGCircleElement;
  private readonly ringWrap: SVGSVGElement;
  private readonly tag: HTMLElement;
  private readonly timeBadge: HTMLElement;
  private readonly mark: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly btnSack: HTMLButtonElement;
  private readonly btnCrate: HTMLButtonElement;
  private readonly images = new Map<string, HTMLImageElement>();
  // 배치(host 기준 px)
  private tablePt: Pt = { x: 0, y: 0 };
  private sackPt: Pt = { x: 0, y: 0 };
  private cratePt: Pt = { x: 0, y: 0 };
  private itemSize = 110;
  private zoneSize = 110;
  private stageMode = false;
  // 반응
  private markLeft = 0;
  private markAt: SortSide | 'timeout' = 'timeout';
  private toastLeft = 0;
  private timeText = '';
  private sackCount = 0;
  private crateCount = 0;
  private startSent = false;
  private endSent = false;
  private touch: { readonly id: number; readonly x: number; readonly y: number } | null = null;

  constructor(host: HTMLElement, env: ViewEnv, story: StoryData, opts: MinigameOptions, rand: () => number) {
    const work = story.work;
    super(host, env, opts, { kind: 'work', title: work.title, skipLabel: T.skip, timed: true });
    this.work = work;
    this.label = story.labels[work.resourceIdx] ?? '';
    this.round = new SortRound(buildDeck(work, rand), sortTiming(work, opts));
    this.goodTotal = Math.max(1, goodCountFor(work));

    // 그림 미리 받기(항목이 바뀔 때 깜박이지 않게)
    for (const k of [...sortKinds(work).good, ...sortKinds(work).bad]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = this.asset(`images/sort/${k.image}`);
      this.images.set(k.image, img);
    }

    // ── 선별대·자루·상자(무대가 없을 때만 그림을 보인다)
    this.table = el('div', 'mg-sort-table');
    this.table.setAttribute('aria-hidden', 'true');
    this.sackFill = el('span', 'mg-zone__fill');
    this.crateFill = el('span', 'mg-zone__fill');
    this.zoneSack = this.makeZone('sack', this.sackFill);
    this.zoneCrate = this.makeZone('crate', this.crateFill);

    // ── 항목
    this.itemImg = el('img', 'mg-item__img');
    this.itemImg.alt = '';
    this.itemImg.draggable = false;
    this.itemSpin = el('div', 'mg-item__spin', this.itemImg);
    this.ring = svg('circle', { cx: 50, cy: 50, r: 46, pathLength: 100, class: 'mg-ring__bar' });
    this.ringWrap = svg('svg', { viewBox: '0 0 100 100', class: 'mg-ring', 'aria-hidden': 'true', focusable: 'false' }, svg('circle', { cx: 50, cy: 50, r: 46, class: 'mg-ring__track' }), this.ring);
    this.tag = el('p', 'mg-tag');
    this.tag.dataset.mg = 'item-name';
    this.timeBadge = el('p', 'mg-time-badge');
    this.timeBadge.setAttribute('aria-hidden', 'true');
    this.item = el('div', 'mg-item');
    this.item.append(this.ringWrap, this.itemSpin);
    this.item.hidden = true;
    this.mark = el('div', 'mg-mark');
    this.mark.setAttribute('aria-hidden', 'true');
    this.mark.hidden = true;
    this.toast = el('p', 'mg-toast');
    this.toast.setAttribute('aria-hidden', 'true');
    this.toast.hidden = true;

    const play = this.field;
    play.classList.add('mg-field--sort');
    play.tabIndex = -1;
    play.setAttribute('role', 'application');
    play.setAttribute('aria-label', `${work.title}. ${T.keyboard}`);
    play.dataset.mg = 'field';
    play.append(this.table, this.zoneSack, this.zoneCrate, this.item, this.tag, this.timeBadge, this.mark, this.toast);

    // ── 하단 단추
    this.btnSack = button([el('span', 'mg-choice__main', T.choiceLeft(work.left)), el('span', 'mg-choice__keys', '← · A')], () => this.choose('sack'), {
      className: 'mg-choice mg-choice--sack',
      ariaLabel: T.choiceLeftLabel(work.left),
      mg: 'choice-sack',
    });
    this.btnCrate = button([el('span', 'mg-choice__main', T.choiceRight(work.right)), el('span', 'mg-choice__keys', '→ · D')], () => this.choose('crate'), {
      className: 'mg-choice mg-choice--crate',
      ariaLabel: T.choiceRightLabel(work.right),
      mg: 'choice-crate',
    });
    this.bottom.classList.add('mg-bottom--sort');
    this.bottom.append(this.btnSack, el('p', 'mg-hint', work.how), this.btnCrate);

    // ── 터치: 화면 왼쪽·오른쪽 누르기, 가로 40 px 이상 밀기(단추 위는 단추가 처리)
    this.listen(play, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    this.listen(play, 'pointerup', (e) => this.onPointerUp(e as PointerEvent));
    this.listen(play, 'pointercancel', () => (this.touch = null));
    this.updateStatus();
  }

  private makeZone(side: SortSide, fill: HTMLElement): HTMLElement {
    const art = el('span', `mg-zone__art mg-zone__art--${side}`, fill);
    const labelText = side === 'sack' ? T.choiceLeft(this.work.left) : T.choiceRight(this.work.right);
    // 마우스로 자루·상자를 누르는 자리. 화면 읽기와 Tab은 같은 동작의 하단 단추가 맡는다.
    const zone = el('div', `mg-zone mg-zone--${side}`, art, el('span', 'mg-zone__label', labelText));
    zone.setAttribute('aria-hidden', 'true');
    zone.dataset.mg = `zone-${side}`;
    this.listen(zone, 'click', () => this.choose(side));
    return zone;
  }

  // ───── 시작 카드

  protected buildIntro(card: HTMLElement): void {
    const work = this.work;
    const kinds = sortKinds(work);
    const legendCol = (head: string, list: readonly SortItemKind[], mod: string) =>
      el(
        'div',
        `mg-legend__col mg-legend__col--${mod}`,
        el('p', 'mg-legend__head', head),
        el(
          'ul',
          'mg-legend__list',
          ...list.map((k) => {
            const img = el('img', 'mg-legend__img');
            img.src = this.asset(`images/sort/${k.image}`);
            img.alt = '';
            img.draggable = false;
            return el('li', 'mg-legend__item', img, el('span', null, k.label));
          }),
        ),
      );
    const keys = (a: string, b: string) => el('span', 'mg-keys', el('kbd', null, a), el('kbd', null, b));
    const firstGood = kinds.good[0];
    const sample = el('img', 'mg-howto__item');
    if (firstGood) sample.src = this.asset(`images/sort/${firstGood.image}`);
    sample.alt = '';
    const figure = el(
      'figure',
      'mg-howto',
      el(
        'div',
        'mg-howto__row',
        el('span', 'mg-howto__side', sackIcon(), el('span', 'mg-howto__name', T.zoneSack), keys('←', 'A')),
        el('span', 'mg-howto__mid', el('span', 'mg-howto__arrow', '◀'), sample, el('span', 'mg-howto__arrow', '▶')),
        el('span', 'mg-howto__side', crateIcon(), el('span', 'mg-howto__name', T.zoneCrate), keys('→', 'D')),
      ),
      el('ul', 'mg-howto__list', el('li', null, mouseIcon(), el('span', null, T.mouse)), el('li', null, touchIcon(), el('span', null, T.touch)), el('li', null, keyboardIcon(), el('span', null, T.keyboard))),
    );
    figure.setAttribute('aria-label', MG_TEXT.common.controls);
    const seconds = this.round.timing.limit;
    card.append(
      el('p', 'mg-kicker', T.kicker(this.label)),
      el('h2', 'mg-card__title', work.title),
      el('p', 'mg-rule', work.how),
      el('div', 'mg-legend', legendCol(T.legendGood(work.left), kinds.good, 'good'), legendCol(T.legendBad(work.right), kinds.bad, 'bad')),
      figure,
      el('p', 'mg-time', this.opts.easy ? T.timeEasy(seconds, this.round.total) : T.time(seconds, this.round.total)),
    );
  }

  // ───── 진행

  protected onBegin(): void {
    if (!this.startSent) {
      this.startSent = true;
      this.notify({ kind: 'sort-start', total: this.round.total });
    }
    this.handle(this.round.start());
  }

  protected defaultFocus(): HTMLElement | null {
    // 화살표·A·D는 창 전체에서 받으므로 초점은 놀이 영역(화면 읽기 설명)에 둔다.
    return this.field;
  }

  protected onKey(e: KeyboardEvent): boolean {
    if (keyIs(e, 'ArrowLeft', 'ArrowLeft') || keyIs(e, 'KeyA', 'a', 'A')) {
      this.choose('sack');
      return true;
    }
    if (keyIs(e, 'ArrowRight', 'ArrowRight') || keyIs(e, 'KeyD', 'd', 'D')) {
      this.choose('crate');
      return true;
    }
    return false;
  }

  protected emitAbortEnd(): void {
    if (this.endSent) return;
    this.endSent = true;
    this.notify({ kind: 'sort-end', correct: this.round.correct, total: this.round.total, skipped: true });
  }

  private choose(side: SortSide): void {
    if (this.state !== 'play' || !this.core.active) return;
    this.handle(this.round.answer(side));
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.state !== 'play' || e.pointerType === 'mouse') return;
    if (e.target instanceof Element && e.target.closest('button, .mg-zone')) return;
    this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      this.field.setPointerCapture(e.pointerId);
    } catch {
      // 포인터 잡기를 지원하지 않으면 손을 떼는 곳이 놀이 영역 안일 때만 받는다.
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const t = this.touch;
    if (!t || t.id !== e.pointerId) return;
    this.touch = null;
    if (this.state !== 'play') return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      this.choose(dx < 0 ? 'sack' : 'crate');
      return;
    }
    if (Math.hypot(dx, dy) <= TAP_PX) {
      const local = this.toLocal({ x: t.x, y: t.y });
      const w = this.hostRect?.width ?? window.innerWidth;
      this.choose(local.x < w / 2 ? 'sack' : 'crate');
    }
  }

  private handle(events: readonly SortEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'item':
          this.showItem(ev.item, ev.index);
          break;
        case 'answer':
          this.react(ev.item, ev.side, ev.correct);
          break;
        case 'timeout':
          this.react(ev.item, 'timeout', false);
          break;
        case 'land':
          this.land(ev.item, ev.side, ev.correct);
          break;
        case 'done':
          this.done(ev.correct, ev.total, ev.accuracy);
          break;
        case 'timer':
          break;
      }
    }
  }

  private showItem(item: SortItemKind, index: number): void {
    const cached = this.images.get(item.image);
    this.itemImg.src = cached?.src ?? this.asset(`images/sort/${item.image}`);
    this.itemImg.alt = item.label;
    this.item.dataset.item = item.id;
    this.item.classList.toggle('is-heavy', item.heavy);
    this.tag.textContent = item.label;
    this.item.hidden = false;
    this.updateStatus();
    this.announce(T.itemAnnounce(index + 1, item.label));
    if (!this.opts.reducedMotion) this.play('sfx.sort.roll', { pan: this.panAt(this.tablePt.x) });
  }

  private react(item: SortItemKind, side: SortSide | 'timeout', correct: boolean): void {
    this.notify({ kind: 'sort-item', item: item.id, side, correct });
    let text: string;
    if (side === 'timeout') text = T.react.timeout;
    else if (side === 'sack') text = correct ? T.react.sackGood : T.react.sackBad(item.label);
    else text = correct ? T.react.crateBad : T.react.crateGood(item.label);
    const glyph = correct ? '✓' : '✕';
    this.mark.textContent = glyph;
    this.mark.className = `mg-mark ${correct ? 'is-ok' : 'is-miss'}`;
    this.mark.hidden = false;
    this.mark.dataset.mg = correct ? 'mark-ok' : 'mark-miss';
    this.markAt = side;
    this.markLeft = MARK_SECONDS;
    this.toast.replaceChildren(el('span', `mg-toast__glyph ${correct ? 'is-ok' : 'is-miss'}`, glyph), el('span', 'mg-toast__text', text));
    this.toast.className = `mg-toast ${correct ? 'is-ok' : 'is-miss'}`;
    this.toast.hidden = false;
    this.toastLeft = TOAST_SECONDS;
    this.updateStatus();
    this.announce(`${correct ? T.markOk : T.markMiss}. ${text}.`);
  }

  private land(item: SortItemKind, side: SortSide | 'timeout', correct: boolean): void {
    const at = side === 'sack' ? this.sackPt : side === 'crate' ? this.cratePt : this.tablePt;
    const pan = this.panAt(at.x);
    if (correct) this.play(item.heavy ? 'sfx.sort.heavy' : 'sfx.sort.ok', { pan });
    else this.play('sfx.sort.miss', { pan });
    if (side === 'sack') this.sackCount++;
    if (side === 'crate') this.crateCount++;
    this.item.hidden = true;
  }

  private done(correct: number, total: number, accuracy: number): void {
    this.item.hidden = true;
    this.toast.hidden = true;
    this.updateStatus();
    if (!this.endSent) {
      this.endSent = true;
      this.notify({ kind: 'sort-end', correct, total, skipped: false });
    }
    this.play('sfx.sack.tie', { pan: this.panAt(this.sackPt.x) });
    this.showInvoice(correct, total, accuracy);
    this.complete({ accuracy }, INVOICE_SECONDS);
  }

  private showInvoice(correct: number, total: number, accuracy: number): void {
    const title = el('h2', 'mg-card__title', T.invoiceTitle);
    title.id = `mg-invoice-${Math.random().toString(36).slice(2, 8)}`;
    const next = button(MG_TEXT.common.continue, () => this.finishNow(), { variant: 'primary', mg: 'continue' });
    const card = el(
      'section',
      'mg-card mg-card--invoice',
      el('p', 'mg-invoice__sub', T.invoiceSub),
      title,
      el('p', 'mg-invoice__row', el('span', null, T.invoiceCount), el('b', 'mg-num', `${correct} / ${total}`)),
      el('p', 'mg-invoice__line', T.invoiceLine(accuracy)),
      el('p', 'mg-invoice__reason', T.invoiceReason(this.label)),
      el('div', 'mg-actions', next),
    );
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', title.id);
    card.dataset.mg = 'invoice';
    this.cards.append(el('div', 'mg-endwrap', card));
    focusEl(next);
    this.announce(`${T.invoiceAnnounce(correct, total)} ${T.invoiceLine(accuracy)}`);
  }

  private updateStatus(): void {
    const total = this.round.total;
    const n = Math.min(total, Math.max(0, this.round.index + 1));
    const k = this.round.correct;
    this.statusEl.setAttribute('aria-label', T.statusLabel(n, total, k));
    this.setStatus(el('span', 'mg-status__title', this.work.title), el('span', 'mg-status__num', T.progress(n, total)), el('span', 'mg-status__num', T.placed(k)));
  }

  // ───── 그리기

  protected onFrame(dt: number, real: number, area: Area): void {
    this.layout(area);
    if (this.state === 'play' && dt > 0) this.handle(this.round.advance(dt));
    this.render(real);
  }

  private layout(area: Area): void {
    const a = this.anchors();
    const w = area.width;
    const h = Math.max(80, area.bottom - area.top);
    this.stageMode = !!(a.table && a.sack && a.crate);
    this.root.classList.toggle('has-stage', this.stageMode);
    const s = clamp(Math.min(w, h) * 0.2, 84, 148);
    const z = clamp(Math.min(w, h) * 0.2, 88, 150);
    this.itemSize = s;
    this.zoneSize = z;
    const table = a.table ? this.toLocal(a.table) : { x: w / 2, y: area.top + h * 0.4 };
    const sack = a.sack ? this.toLocal(a.sack) : { x: w * 0.2, y: area.top + h * 0.76 };
    const crate = a.crate ? this.toLocal(a.crate) : { x: w * 0.8, y: area.top + h * 0.76 };
    // 상단 진행 표시·하단 단추에 가리지 않게 안쪽으로 맞춘다(이름표·반응 문구 자리 포함).
    const labelRoom = 40;
    const clampZone = (p: Pt): Pt => ({
      x: clamp(p.x, z / 2 + 6, Math.max(z / 2 + 6, w - z / 2 - 6)),
      y: clamp(p.y, area.top + z / 2, Math.max(area.top + z / 2, area.bottom - z / 2 - labelRoom)),
    });
    this.sackPt = clampZone(sack);
    this.cratePt = clampZone(crate);
    this.tablePt = {
      x: clamp(table.x, s, Math.max(s, w - s)),
      y: clamp(table.y, area.top + s * 0.75, Math.max(area.top + s * 0.75, area.bottom - s * 0.5 - 96)),
    };
    this.root.style.setProperty('--mg-item', `${s}px`);
    this.root.style.setProperty('--mg-zone', `${z}px`);
    this.place(this.zoneSack, this.sackPt);
    this.place(this.zoneCrate, this.cratePt);
    this.place(this.table, { x: this.tablePt.x, y: this.tablePt.y + s * 0.42 });
    this.place(this.tag, { x: this.tablePt.x, y: this.tablePt.y + s * 0.5 + 8 }, 'top');
    this.place(this.timeBadge, { x: this.tablePt.x, y: this.tablePt.y - s * 0.5 - 8 }, 'bottom');
    this.place(this.toast, { x: clamp(this.tablePt.x, 0, w), y: this.tablePt.y + s * 0.5 + 54 }, 'top');
  }

  /** 요소를 점에 맞춘다. 기준: 가운데(center), 위쪽 가운데(top), 아래쪽 가운데(bottom) */
  private place(node: HTMLElement, p: Pt, anchor: 'center' | 'top' | 'bottom' = 'center'): void {
    const ty = anchor === 'center' ? '-50%' : anchor === 'top' ? '0' : '-100%';
    node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, ${ty})`;
  }

  private render(real: number): void {
    const r = this.round;
    const rm = this.opts.reducedMotion;
    const s = this.itemSize;
    const table = this.tablePt;
    const ph = r.phase;
    const p = r.phaseProgress;
    let x = table.x;
    let y = table.y;
    let sc = 1;
    let rot = 0;
    let op = 1;
    const showing = ph === 'roll' || ph === 'wait' || ph === 'move';
    if (ph === 'roll' && !rm) {
      const e = easeOutCubic(p);
      y = table.y - s * 1.1 * (1 - e);
      sc = 0.62 + 0.38 * e;
      rot = -220 * (1 - e);
      op = clamp(p * 3, 0, 1);
    } else if (ph === 'move') {
      const last = r.last;
      if (last.side === 'timeout') {
        const to = { x: table.x, y: table.y + s * 0.95 };
        const e = rm ? 1 : easeInOut(p);
        x = lerp(table.x, to.x, e);
        y = lerp(table.y, to.y, e);
        sc = 1 - 0.25 * e;
        op = rm ? 0.4 : 1 - 0.75 * e;
        rot = rm ? 0 : 50 * e;
      } else {
        const dest = last.side === 'sack' ? this.sackPt : this.cratePt;
        const end = { x: dest.x, y: dest.y - this.zoneSize * 0.12 };
        const e = rm ? 1 : p;
        const arc = Math.max(60, Math.abs(end.x - table.x) * 0.35);
        x = lerp(table.x, end.x, e);
        y = lerp(table.y, end.y, e) - (rm ? 0 : arc * 4 * e * (1 - e));
        sc = 1 - 0.5 * e;
        rot = rm ? 0 : (end.x < table.x ? -1 : 1) * 260 * e;
        op = !rm && e > 0.85 ? 1 - ((e - 0.85) / 0.15) * 0.6 : 1;
      }
    }
    this.item.hidden = !showing;
    if (showing) {
      this.item.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      this.item.style.opacity = op.toFixed(3);
      this.itemSpin.style.transform = rot ? `rotate(${rot.toFixed(1)}deg)` : '';
    }
    const waiting = ph === 'roll' || ph === 'wait';
    this.ringWrap.style.display = waiting && !rm ? '' : 'none';
    if (waiting && !rm) {
      const frac = clamp(r.timeFraction, 0, 1);
      this.ring.style.strokeDashoffset = `${(100 * (1 - frac)).toFixed(2)}`;
      this.ringWrap.classList.toggle('is-low', frac < 0.3);
    }
    this.tag.hidden = !waiting;
    // 움직임 줄이기: 남은 시간을 숫자로
    this.timeBadge.hidden = !(waiting && rm);
    if (waiting && rm) {
      const text = T.secondsLeft(Math.ceil(r.timeLeft * 10) / 10);
      if (text !== this.timeText) {
        this.timeText = text;
        this.timeBadge.textContent = text;
      }
    }
    // 반응 모양과 문구(실제 시간으로 사라짐)
    if (!this.mark.hidden) {
      this.markLeft -= real;
      const at = this.markAt === 'sack' ? this.sackPt : this.markAt === 'crate' ? this.cratePt : { x: table.x, y: table.y + s * 0.6 };
      const lift = this.markAt === 'timeout' ? 0 : this.zoneSize * 0.62;
      this.place(this.mark, { x: at.x, y: at.y - lift });
      if (this.markLeft <= 0) this.mark.hidden = true;
    }
    if (!this.toast.hidden && this.state !== 'ending') {
      this.toastLeft -= real;
      if (this.toastLeft <= 0) this.toast.hidden = true;
    }
    // 무대가 없을 때 그리는 자루·상자 채움
    this.sackFill.style.height = `${Math.round(clamp(this.sackCount / this.goodTotal, 0, 1) * 70)}%`;
    this.crateFill.style.height = `${Math.round(clamp(this.crateCount / Math.max(1, r.total - this.goodTotal), 0, 1) * 60)}%`;
  }
}
