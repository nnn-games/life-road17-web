// 두 놀이가 함께 쓰는 틀(DOM): 시작 카드, 상단 진행 표시와 ‘멈춤’, 일시정지 카드, 화면 읽기 알림, 프레임 루프, 키 입력, 끝 처리.
// 놀이 DOM은 host 안에만 만든다. 시간은 이 루프의 dt로만 흐르고, 일시정지·메뉴(inert)·탭 숨김 동안에는 멈춘다.
import type { MinigameOptions, ScreenPoint, SoundSignalOptions, StageSoundSink, WindowAnchors, WindowFeedback } from '../app/contracts.ts';
import type { MinigameResult } from '../game/windows.ts';
import { button, el, focusEl } from './dom.ts';
import { SessionCore } from './session.ts';
import { MG_TEXT } from './text.ts';
import './minigames.css';

export interface ViewEnv {
  readonly assetBase: string;
  readonly sound: StageSoundSink;
  feedback(feedback: WindowFeedback): void;
  getAnchors(): WindowAnchors;
  /** 놀이 안 시작 카드를 보일지. false면 바로 시작한다. */
  readonly startCard: boolean;
}

export type ViewState = 'intro' | 'play' | 'paused' | 'ending' | 'closed';

/** host 기준 px 영역(놀이 물체를 둘 수 있는 곳: 상단 진행 표시 아래, 하단 단추 위) */
export interface Area {
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ViewMeta {
  readonly kind: 'work' | 'rest';
  readonly title: string;
  readonly skipLabel: string;
  /** 제한 시간이 있는 놀이. 메뉴가 열리거나 탭이 숨으면 일시정지 카드로 바꾼다. */
  readonly timed: boolean;
}

const EMPTY_ANCHORS: WindowAnchors = { sack: null, crate: null, table: null, sky: null };
/** 반복 입력을 버릴 키 */
const GAME_KEYS = new Set(['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'a', 'A', 'd', 'D', 'n', 'N']);

function report(where: string, error: unknown): void {
  console.error(`[LifeRoad17] 놀이 ${where} 오류`, error);
}

export abstract class MinigameView {
  readonly core: SessionCore;
  protected readonly host: HTMLElement;
  protected readonly env: ViewEnv;
  protected readonly opts: MinigameOptions;
  protected readonly meta: ViewMeta;
  protected readonly root: HTMLElement;
  /** 놀이 물체 층(항목·별·선) */
  protected readonly field: HTMLElement;
  protected readonly top: HTMLElement;
  protected readonly statusEl: HTMLElement;
  protected readonly bottom: HTMLElement;
  /** 시작·일시정지·끝 카드 층 */
  protected readonly cards: HTMLElement;
  protected state: ViewState = 'intro';
  protected hostRect: DOMRect | null = null;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly live: HTMLElement;
  private introCard: HTMLElement | null = null;
  private pauseCard: HTMLElement | null = null;
  private resumeBtn: HTMLButtonElement | null = null;
  private resumeFocus: HTMLElement | null = null;
  private raf = 0;
  private last = -1;
  private wasBlocked = false;
  private topReserve = -1;
  private endLeft = 0;
  private pendingResult: MinigameResult | null = null;
  private pendingAnnounce: string | null = null;
  private readonly cleanups: (() => void)[] = [];
  /** 마지막 입력이 키보드였는지(시작 뒤 초점 자리를 정한다: 키보드면 놀이 대상, 마우스·터치면 놀이 영역) */
  protected keyboardMode = false;

  constructor(host: HTMLElement, env: ViewEnv, opts: MinigameOptions, meta: ViewMeta) {
    this.host = host;
    this.env = env;
    this.opts = opts;
    this.meta = meta;
    this.core = new SessionCore({ abort: () => this.abort(), teardown: () => this.teardown() });

    this.root = el('div', `mg-root mg-root--${meta.kind}`);
    this.root.classList.toggle('is-reduced', opts.reducedMotion);
    this.root.classList.toggle('is-easy', opts.easy);
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', meta.title);

    this.field = el('div', 'mg-field');
    this.statusEl = el('p', 'mg-status');
    this.statusEl.dataset.mg = 'status';
    this.pauseBtn = button([el('span', 'mg-pause-icon'), el('span', 'mg-pause-text', MG_TEXT.common.pause)], () => this.pause(), {
      className: 'mg-pause',
      ariaLabel: MG_TEXT.common.pauseLabel,
      mg: 'pause',
    });
    this.top = el('div', 'mg-top', this.pauseBtn, this.statusEl);
    this.bottom = el('div', 'mg-bottom');
    this.cards = el('div', 'mg-cards');
    this.live = el('p', 'mg-sr');
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.live.dataset.mg = 'live';
    this.root.append(this.field, this.top, this.bottom, this.cards, this.live);
  }

  // ───── 하위 놀이가 채우는 부분

  /** 시작 카드 본문(규칙 한 줄, 조작 그림 등) */
  protected abstract buildIntro(card: HTMLElement): void;
  /** ‘시작’ 뒤 첫 진행 */
  protected abstract onBegin(): void;
  /** 매 프레임. dt는 놀이 시간(멈춤 중 0), real은 실제 간격(0.1 s 제한) */
  protected abstract onFrame(dt: number, real: number, area: Area): void;
  /** 진행 중 키. 처리했으면 true */
  protected abstract onKey(e: KeyboardEvent): boolean;
  /** 끝나기 전에 건너뛰거나 정리될 때 무대에 건너뜀 끝을 알린다(이미 끝을 알렸으면 생략). */
  protected abstract emitAbortEnd(): void;
  /** 진행 중 기본 초점. keyboard가 false면 초점 표시가 남지 않는 놀이 영역을 고른다. */
  protected abstract defaultFocus(keyboard: boolean): HTMLElement | null;

  // ───── 시작과 정리

  mount(): void {
    this.host.append(this.root);
    try {
      // 화면(UI)의 ‘시작’을 키보드로 눌렀으면 초점 표시가 남아 있다.
      this.keyboardMode = !!document.activeElement?.matches(':focus-visible');
    } catch {
      this.keyboardMode = false;
    }
    this.listen(window, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent), { capture: true });
    this.listen(window, 'pointerdown', () => (this.keyboardMode = false), { capture: true });
    this.raf = requestAnimationFrame(this.frame);
    if (this.env.startCard) this.showIntro();
    else this.begin(this.keyboardMode);
  }

  private teardown(): void {
    this.state = 'closed';
    cancelAnimationFrame(this.raf);
    for (const c of this.cleanups.splice(0)) {
      try {
        c();
      } catch (error) {
        report('정리', error);
      }
    }
    this.root.remove();
  }

  private abort(): void {
    this.emitAbortEnd();
    if (this.state !== 'closed') this.state = 'ending';
    this.syncState();
  }

  protected listen(target: EventTarget, type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  // ───── 상태

  protected syncState(): void {
    this.root.dataset.state = this.state;
    this.pauseBtn.hidden = this.state !== 'play' && this.state !== 'paused';
  }

  /** 메뉴 등이 놀이를 덮었거나(inert) 탭이 숨었다 */
  protected blocked(): boolean {
    return this.host.closest('[inert]') !== null || document.visibilityState === 'hidden';
  }

  private setPlayInert(inert: boolean): void {
    this.field.inert = inert;
    this.bottom.inert = inert;
    this.top.inert = inert;
  }

  private showIntro(): void {
    this.state = 'intro';
    this.syncState();
    this.setPlayInert(true);
    const card = el('section', 'mg-card mg-card--intro');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'false');
    card.dataset.mg = 'intro';
    const body = el('div', 'mg-card__scroll');
    this.buildIntro(body);
    const start = button(MG_TEXT.common.start, (e) => this.begin(e.detail === 0), { variant: 'primary', className: 'mg-start', mg: 'start' });
    const skip = button(this.meta.skipLabel, () => this.core.skip(), { className: 'mg-skip', mg: 'skip' });
    // 글자가 커져 본문이 넘쳐도 ‘시작’·‘건너뛰기’는 늘 보인다(본문만 스크롤).
    card.append(body, el('div', 'mg-card__foot', el('div', 'mg-actions', start, skip), el('p', 'mg-note', MG_TEXT.common.skipNote)));
    const heading = card.querySelector('h2');
    if (heading) {
      heading.id ||= `mg-intro-${Math.random().toString(36).slice(2, 8)}`;
      card.setAttribute('aria-labelledby', heading.id);
    }
    this.introCard = card;
    this.cards.append(card);
    // 다음 프레임에 초점을 둔다(UI가 놀이 영역에 초점을 두는 것보다 뒤).
    requestAnimationFrame(() => {
      if (this.state === 'intro') focusEl(start);
    });
  }

  private begin(keyboard: boolean): void {
    if (this.state !== 'intro' || !this.core.active) return;
    this.keyboardMode = keyboard;
    this.introCard?.remove();
    this.introCard = null;
    this.state = 'play';
    this.syncState();
    this.setPlayInert(false);
    this.onBegin();
    focusEl(this.defaultFocus(keyboard));
    requestAnimationFrame(() => {
      if (this.state === 'play' && !this.root.contains(document.activeElement)) focusEl(this.defaultFocus(this.keyboardMode));
    });
  }

  protected pause(): void {
    if (this.state !== 'play' || !this.core.active) return;
    this.state = 'paused';
    this.syncState();
    const active = document.activeElement;
    this.resumeFocus = active instanceof HTMLElement && this.root.contains(active) && active !== this.pauseBtn ? active : null;
    const resume = button(MG_TEXT.common.resume, () => this.resume(), { variant: 'primary', mg: 'resume' });
    const skip = button(this.meta.skipLabel, () => this.core.skip(), { mg: 'pause-skip' });
    const title = el('h2', 'mg-card__title', MG_TEXT.common.pausedTitle);
    title.id = `mg-pause-${Math.random().toString(36).slice(2, 8)}`;
    const card = el('section', 'mg-card mg-card--pause', title, el('p', 'mg-card__body', MG_TEXT.common.pausedBody), el('div', 'mg-actions', resume, skip));
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', title.id);
    card.dataset.mg = 'paused';
    const veil = el('div', 'mg-veil', card);
    this.pauseCard = veil;
    this.resumeBtn = resume;
    this.cards.append(veil);
    this.setPlayInert(true);
    focusEl(resume);
    this.announce(MG_TEXT.common.pausedTitle);
  }

  protected resume(): void {
    if (this.state !== 'paused') return;
    this.pauseCard?.remove();
    this.pauseCard = null;
    this.resumeBtn = null;
    this.state = 'play';
    this.syncState();
    this.setPlayInert(false);
    focusEl(this.resumeFocus?.isConnected ? this.resumeFocus : this.defaultFocus(this.keyboardMode));
    this.resumeFocus = null;
  }

  /** 끝 장면을 seconds 동안 보인 뒤 결과를 낸다. 끝 카드의 ‘계속’은 finishNow */
  protected complete(result: MinigameResult, seconds: number): void {
    if (!this.core.active || this.state === 'ending' || this.state === 'closed') return;
    this.pauseCard?.remove();
    this.pauseCard = null;
    this.state = 'ending';
    this.syncState();
    this.setPlayInert(true);
    this.pendingResult = result;
    this.endLeft = Math.max(0, seconds);
  }

  protected finishNow(): void {
    if (this.state !== 'ending' || !this.pendingResult) return;
    const r = this.pendingResult;
    this.pendingResult = null;
    this.core.finish(r);
  }

  // ───── 입력

  private onKeyDown(e: KeyboardEvent): void {
    if (this.state === 'closed' || !this.core.active) return;
    // 메뉴 등이 덮은 동안은 화면(UI)에 맡긴다.
    if (this.blocked()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat) {
      // 키를 누르고 있어도 한 번만(단추 연타 포함)
      if (GAME_KEYS.has(e.key) || e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyN') e.preventDefault();
      return;
    }
    this.keyboardMode = true;
    if (e.key === 'Escape') {
      if (this.state === 'play') {
        e.preventDefault();
        this.pause();
      } else if (this.state === 'paused') {
        e.preventDefault();
        this.resume();
      } else if (this.state === 'ending') {
        e.preventDefault();
      }
      // 시작 카드에서는 화면의 메뉴로 넘긴다.
      return;
    }
    if (this.state !== 'play') return;
    try {
      if (this.onKey(e)) e.preventDefault();
    } catch (error) {
      report('키 입력', error);
    }
  }

  // ───── 프레임

  private readonly frame = (now: number): void => {
    if (this.state === 'closed') return;
    this.raf = requestAnimationFrame(this.frame);
    const real = this.last < 0 ? 0 : Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const blocked = this.blocked();
    if (blocked && this.state === 'play' && this.meta.timed) this.pause();
    if (!blocked && this.wasBlocked && this.state === 'paused') focusEl(this.resumeBtn);
    this.wasBlocked = blocked;
    const running = !blocked && (this.state === 'play' || this.state === 'ending');
    const dt = running ? real : 0;
    if (this.pendingAnnounce !== null) {
      this.live.textContent = this.pendingAnnounce;
      this.pendingAnnounce = null;
    }
    try {
      this.onFrame(dt, real, this.measure());
    } catch (error) {
      report('그리기', error);
    }
    if (this.state === 'ending' && running && this.pendingResult) {
      this.endLeft -= dt;
      if (this.endLeft <= 0) this.finishNow();
    }
  };

  private measure(): Area {
    const r = this.host.getBoundingClientRect();
    this.hostRect = r;
    // 화면(UI)이 놀이 영역 옆에 둔 ‘놀이 건너뛰기’ 단추 자리를 상단 오른쪽에 비운다(없으면 기본 여백).
    const uiSkip = this.host.parentElement?.querySelector<HTMLElement>('.lr-minigame__skip');
    const sr = uiSkip && !uiSkip.hidden ? uiSkip.getBoundingClientRect() : null;
    const reserve = sr && sr.width > 0 && sr.top < r.top + 160 ? Math.max(12, r.right - sr.left + 8) : 12;
    if (reserve !== this.topReserve) {
      this.topReserve = reserve;
      this.top.style.right = `${Math.round(reserve)}px`;
    }
    const t = this.top.getBoundingClientRect();
    const b = this.bottom.getBoundingClientRect();
    const top = t.height > 0 ? t.bottom - r.top + 8 : 8;
    const bottom = b.height > 0 ? b.top - r.top - 8 : r.height - 8;
    return { width: r.width, height: r.height, top, bottom: Math.max(top + 40, bottom) };
  }

  // ───── 도우미

  protected anchors(): WindowAnchors {
    try {
      return this.env.getAnchors() ?? EMPTY_ANCHORS;
    } catch (error) {
      report('기준 위치', error);
      return EMPTY_ANCHORS;
    }
  }

  /** 뷰포트 px → host 기준 px */
  protected toLocal(p: ScreenPoint): { x: number; y: number } {
    const r = this.hostRect;
    return r ? { x: p.x - r.left, y: p.y - r.top } : { x: p.x, y: p.y };
  }

  /** 화면 x(host 기준 px)를 소리 팬(−1~1)으로 */
  protected panAt(x: number): number {
    const w = this.hostRect?.width ?? 0;
    return w > 0 ? Math.max(-1, Math.min(1, (x / w) * 2 - 1)) : 0;
  }

  protected play(id: string, opts?: SoundSignalOptions): void {
    try {
      this.env.sound.signal(id, opts);
    } catch (error) {
      report('소리', error);
    }
  }

  protected notify(feedback: WindowFeedback): void {
    try {
      this.env.feedback(feedback);
    } catch (error) {
      report('무대 알림', error);
    }
  }

  /** 화면 읽기 알림(같은 문장도 다시 읽게 한 프레임 비운 뒤 넣는다) */
  protected announce(message: string): void {
    this.live.textContent = '';
    this.pendingAnnounce = message;
  }

  protected setStatus(...parts: (string | Node)[]): void {
    this.statusEl.replaceChildren(...parts);
  }

  protected asset(path: string): string {
    return `${this.env.assetBase}${path}`;
  }
}
