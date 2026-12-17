// 상단 막대: 인물·진행 번호, 삶의 균형(네 자원), 지난 이야기·메뉴 단추.
// 막대 그림 없이도 값·한계·희망 하한·목표·직전 변화를 글로 읽을 수 있게 한다(U3).
import type { Intent } from '../app/contracts.ts';
import type { StatView, Thresholds } from '../game/view.ts';
import { button, el, setLocked } from './dom.ts';
import { formatDelta, pct, statSentence } from './format.ts';
import { TEXT } from './text.ts';

interface StatRow {
  readonly root: HTMLElement;
  readonly value: HTMLElement;
  readonly delta: HTMLElement;
  readonly fill: HTMLElement;
  readonly ghost: HTMLElement;
  readonly sr: HTMLElement;
  last: number | null;
}

export interface HudState {
  readonly visible: boolean;
  readonly name: string;
  readonly n: number | null;
  readonly total: number;
  readonly stats: readonly StatView[] | null;
  readonly thresholds: Thresholds | null;
  readonly canLog: boolean;
  readonly canMenu: boolean;
  readonly temporary: boolean;
  readonly reducedMotion: boolean;
}

export class Hud {
  readonly element: HTMLElement;
  readonly menuButton: HTMLButtonElement;
  readonly logButton: HTMLButtonElement;
  private readonly name: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly statsBox: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly temp: HTMLButtonElement;
  private rows: StatRow[] = [];
  private ghostTimer: number | undefined;

  constructor(dispatch: (i: Intent) => void) {
    this.element = el('header', 'lr-hud');
    this.element.setAttribute('aria-label', TEXT.hud.label);
    this.name = el('p', 'lr-hud__name');
    this.progress = el('p', 'lr-hud__progress');
    const who = el('div', 'lr-hud__who', this.name, this.progress);
    this.statsBox = el('ul', 'lr-stats');
    this.statsBox.setAttribute('aria-label', TEXT.hud.balance);
    this.legend = el('p', 'lr-sr');
    const balance = el('div', 'lr-hud__balance', this.statsBox, this.legend);
    this.temp = button(TEXT.hud.temporary, () => dispatch({ type: 'save/retry' }), { className: 'lr-hud__temp', variant: 'quiet' });
    this.temp.hidden = true;
    this.logButton = button(
      el('span', null, TEXT.hud.log, el('kbd', 'lr-kbd', TEXT.hud.logKey)),
      () => dispatch({ type: 'overlay/open', overlay: 'log' }),
      { id: 'lr-btn-log', className: 'lr-hud__btn', variant: 'quiet' },
    );
    this.menuButton = button(TEXT.hud.menu, () => dispatch({ type: 'overlay/open', overlay: 'menu' }), {
      id: 'lr-btn-menu',
      className: 'lr-hud__btn',
      variant: 'quiet',
    });
    const tools = el('div', 'lr-hud__tools', this.temp, this.logButton, this.menuButton);
    this.element.append(who, balance, tools);
  }

  update(s: HudState): void {
    this.element.hidden = !s.visible;
    if (!s.visible) return;
    this.name.textContent = s.name;
    if (s.n !== null) {
      this.progress.textContent = TEXT.event.progress(s.n, s.total);
      this.progress.setAttribute('aria-label', TEXT.hud.progressLabel(s.n, s.total));
      this.progress.hidden = false;
    } else {
      this.progress.hidden = true;
    }
    this.temp.hidden = !s.temporary;
    setLocked(this.logButton, !s.canLog);
    setLocked(this.menuButton, !s.canMenu);
    if (s.stats && s.thresholds) this.renderStats(s.stats, s.thresholds, s.reducedMotion);
  }

  private renderStats(stats: readonly StatView[], t: Thresholds, reduced: boolean): void {
    if (this.rows.length !== stats.length) {
      this.statsBox.replaceChildren();
      this.rows = stats.map((st) => this.makeRow(st, t));
      const target = stats[t.hopeIdx];
      this.legend.textContent = TEXT.stats.legend(t.limit, t.floor, t.hopeMin, target?.label ?? '');
    }
    let changed = false;
    stats.forEach((st, i) => {
      const row = this.rows[i];
      if (!row) return;
      row.root.dataset.state = st.atLimit ? 'limit' : st.danger ? 'danger' : st.belowFloor ? 'floor' : 'ok';
      row.root.classList.toggle('meets-target', st.meetsTarget === true);
      row.value.textContent = String(st.value);
      row.delta.textContent = st.change !== 0 ? formatDelta(st.change) : '';
      row.delta.dataset.sign = st.change > 0 ? 'up' : st.change < 0 ? 'down' : '';
      row.fill.style.width = pct(st.value);
      row.sr.textContent = statSentence(st, t);
      if (row.last !== null && row.last !== st.value && !reduced) {
        row.ghost.style.width = pct(row.last);
        row.ghost.hidden = false;
        changed = true;
      }
      row.last = st.value;
    });
    if (changed) {
      window.clearTimeout(this.ghostTimer);
      // 직전 모양을 잠시 남겼다가 지운다(움직임 줄이기에서는 남기지 않고 증감 숫자로만 보인다).
      this.ghostTimer = window.setTimeout(() => {
        for (const r of this.rows) r.ghost.hidden = true;
      }, 1600);
    }
  }

  private makeRow(st: StatView, t: Thresholds): StatRow {
    const value = el('span', 'lr-stat__value');
    const delta = el('span', 'lr-stat__delta');
    const head = el('div', 'lr-stat__head', el('span', 'lr-stat__label', st.label), value, delta);
    head.setAttribute('aria-hidden', 'true');
    const fill = el('span', 'lr-stat__fill');
    const ghost = el('span', 'lr-stat__ghost');
    ghost.hidden = true;
    const bar = el('div', 'lr-stat__bar', ghost, fill);
    bar.setAttribute('aria-hidden', 'true');
    const limit = el('i', 'lr-stat__mark lr-stat__mark--limit');
    limit.style.left = pct(t.limit);
    const floor = el('i', 'lr-stat__mark lr-stat__mark--floor');
    floor.style.left = pct(t.floor);
    bar.append(limit, floor);
    if (st.target !== null) {
      const target = el('i', 'lr-stat__mark lr-stat__mark--target');
      target.style.left = pct(st.target);
      bar.append(target);
    }
    const sr = el('span', 'lr-sr');
    const root = el('li', 'lr-stat', head, bar, sr);
    root.dataset.idx = String(st.idx);
    if (st.target !== null) root.classList.add('is-target');
    this.statsBox.append(root);
    return { root, value, delta, fill, ghost, sr, last: null };
  }

  dispose(): void {
    window.clearTimeout(this.ghostTimer);
  }
}
