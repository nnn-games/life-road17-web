// 1장 글자 층. 하단 패널·선택 카드·수치 막대를 두지 않는다. 말은 말한 인물 머리 위에 뜨고, 기록은 '지난 이야기'에 쌓인다.
// 화면 읽기는 숨은 live 영역 하나가 맡는다(대사마다 한 번, 전체 문장). 큰 화면(메뉴·장부·일기)은 <dialog>로 연다.
import './adventure.css';
import type { CaptionKey } from '../app/contracts.ts';
import type { Settings, TextSpeed } from '../save/settings.ts';
import { CaptionLayer } from '../ui/captions.ts';
import { CHARS_PER_SECOND } from '../ui/typewriter.ts';
import type { Point } from './world.ts';

export type Voice = 'narrate' | 'think' | 'talk';
export interface LogLine {
  readonly who: string | null;
  readonly text: string;
}

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Record<string, string> | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
export function button(label: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', { type: 'button', class: cls }, label);
  b.addEventListener('click', onClick);
  return b;
}

interface Speech {
  readonly full: string;
  shown: number;
  readonly resolve: () => void;
}

export class AdventureUi {
  readonly root: HTMLElement;
  readonly prompt: HTMLButtonElement;
  readonly menuButton: HTMLButtonElement;
  readonly soundButton: HTMLButtonElement;
  readonly listButton: HTMLButtonElement;
  readonly skipButton: HTMLButtonElement;
  private readonly promptKey: HTMLElement;
  private readonly promptFill: HTMLElement;
  private promptFillWidth = '';
  private readonly promptText: HTMLElement;
  private promptSize = { w: 0, text: '' };
  private readonly bubble: HTMLElement;
  private readonly bubbleName: HTMLElement;
  private readonly bubbleShown: HTMLElement;
  private readonly bubbleRest: HTMLElement;
  private bubbleSize = { w: 0, h: 0 };
  private readonly narration: HTMLElement;
  private readonly goalEl: HTMLElement;
  private readonly handsEl: HTMLElement;
  private readonly helpEl: HTMLElement;
  private readonly live: HTMLElement;
  private readonly status: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly cardEl: HTMLElement;
  private readonly fadeEl: HTMLElement;
  readonly captions = new CaptionLayer();
  private anchor: (() => Point) | null = null;
  private speech: Speech | null = null;
  private speechVoice: Voice = 'talk';
  private speed: TextSpeed = 'fast';
  private toastTimer = 0;
  /** 연출 건너뛰기 중이면 대사가 바로 끝난다(기록에는 남는다). */
  skipping = false;
  /** 마지막으로 대사를 넘긴 시각(ms). 넘긴 직후의 입력이 행동으로 새지 않게 쓴다. */
  lastAdvanceAt = -Infinity;
  private readonly bubbleMore: HTMLElement;
  private readonly narrationMore: HTMLElement;
  private readonly narrationText: HTMLElement;
  readonly log: LogLine[] = [];
  /** 열린 대화상자와 닫는 함수 */
  private dialogs: HTMLDialogElement[] = [];
  private readonly closers = new Map<HTMLDialogElement, () => void>();

  constructor(root: HTMLElement) {
    this.root = root;
    const add = <E extends HTMLElement>(e: E): E => (root.append(e), e);
    add(h('div', { class: 'bar top', 'aria-hidden': 'true' }));
    add(h('div', { class: 'bar bottom', 'aria-hidden': 'true' }));
    this.goalEl = add(h('div', { class: 'goal' }));
    this.handsEl = add(h('div', { class: 'hands' }));
    this.helpEl = add(h('div', { class: 'help' }));
    this.prompt = add(h('button', { type: 'button', class: 'prompt', hidden: '' }));
    this.promptFill = this.prompt.appendChild(h('i'));
    this.promptKey = this.prompt.appendChild(h('b', null, 'E'));
    this.promptText = this.prompt.appendChild(h('span'));
    this.fadeEl = add(h('div', { class: 'fade', 'aria-hidden': 'true' }));
    this.bubble = add(h('div', { class: 'bubble', hidden: '', 'aria-hidden': 'true' }));
    this.bubbleName = this.bubble.appendChild(h('small'));
    const body = this.bubble.appendChild(h('div'));
    this.bubbleShown = body.appendChild(h('span'));
    // 글자가 채워지는 동안 말풍선 크기가 흔들리지 않게 남은 글을 투명하게 깔아 둔다.
    this.bubbleRest = body.appendChild(h('span', { class: 'rest' }));
    this.bubbleMore = this.bubble.appendChild(h('b', { class: 'more' }, '▸'));
    this.narration = add(h('div', { class: 'narration', 'aria-hidden': 'true' }));
    this.narrationText = this.narration.appendChild(h('span'));
    this.narrationMore = this.narration.appendChild(h('small', { class: 'more' }, '▸ 넘기기'));
    this.cardEl = add(h('div', { class: 'card', hidden: '', 'aria-hidden': 'true' }));
    this.toastEl = add(h('div', { class: 'toast', role: 'status' }));
    this.captions.element.classList.add('captions');
    add(this.captions.element);
    const tools = add(h('div', { class: 'tools' }));
    this.listButton = tools.appendChild(h('button', { type: 'button', class: 'tool', 'aria-label': '지금 할 수 있는 일 (Tab)', title: '할 일 (Tab)' }, '할 일'));
    this.soundButton = tools.appendChild(h('button', { type: 'button', class: 'tool', 'aria-pressed': 'true', title: '소리 (M)' }, '소리'));
    this.menuButton = tools.appendChild(h('button', { type: 'button', class: 'tool', 'aria-label': '메뉴 (Esc)', title: '메뉴 (Esc)' }, '☰ 메뉴'));
    this.skipButton = add(h('button', { type: 'button', class: 'skip', hidden: '' }, '건너뛰기 ▸▸'));
    this.live = add(h('div', { class: 'sr', 'aria-live': 'polite', 'aria-atomic': 'true' }));
    this.status = add(h('div', { class: 'sr', role: 'status' }));
  }

  // ── 설정 반영 ───────────────────────────────────────
  applySettings(s: Settings, reduced: boolean): void {
    document.documentElement.dataset.text = s.textSize;
    document.documentElement.classList.toggle('reduce', reduced);
    this.speed = s.textSpeed;
    this.soundButton.setAttribute('aria-pressed', String(s.audio.enabled));
    this.soundButton.textContent = s.audio.enabled ? '소리 켬' : '소리 끔';
    this.promptSize.text = '';
  }

  setTouch(touch: boolean): void {
    this.promptKey.textContent = touch ? '●' : 'E';
    this.narrationMore.textContent = touch ? '▸ 눌러서 넘기기' : '▸ E · 클릭으로 넘기기';
    this.bubbleMore.title = touch ? '눌러서 넘기기' : 'E · 클릭으로 넘기기';
    this.root.classList.toggle('touch', touch);
  }

  // ── 상태 표시 ───────────────────────────────────────
  cine(on: boolean): void {
    this.root.classList.toggle('cine', on);
  }

  /** 목표가 바뀌면 화면 읽기에도 한 번 알린다. */
  goal(text: string): void {
    if (this.goalEl.textContent === text) return;
    this.goalEl.textContent = text;
    if (text) this.announce(`할 일: ${text}`);
  }

  get goalText(): string {
    return this.goalEl.textContent ?? '';
  }

  hands(text: string, hints = ''): void {
    this.handsEl.replaceChildren();
    if (!text) return;
    this.handsEl.append(h('span', { class: 'what' }, `든 것 · ${text}`));
    if (hints) this.handsEl.append(h('span', { class: 'hints' }, hints));
  }

  help(text: string): void {
    if (this.helpEl.textContent !== text) this.helpEl.textContent = text;
  }

  fade(black: boolean): void {
    this.fadeEl.classList.toggle('off', !black);
  }

  /** 화면 읽기 전용 알림 */
  announce(text: string): void {
    this.status.textContent = '';
    requestAnimationFrame(() => (this.status.textContent = text));
  }

  toast(text: string, ms = 2600): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), ms);
  }

  caption(key: CaptionKey): void {
    this.captions.show(key);
  }

  /** 장 제목 카드. wait가 끝나면(또는 건너뛰면) 사라진다. */
  async card(top: string, title: string, sub: string, wait: () => Promise<void>): Promise<void> {
    this.cardEl.replaceChildren(h('small', null, top), h('strong', null, title), h('span', null, sub));
    this.cardEl.hidden = false;
    this.announce(`${top}. ${title}. ${sub}`);
    this.log.push({ who: null, text: `― ${top} · ${title} ―` });
    try {
      await wait();
    } finally {
      this.cardEl.hidden = true;
    }
  }

  /**
   * 장부 한 장: 이랑마다 거둘 것을 적은 ‘수확 예상’ 칸. changed 개의 칸이 하나씩 보리로 바뀐다(보리 길).
   * 숫자 없이 칸으로만 보인다. step(초)은 연출 대기(건너뛰면 바로 끝 상태).
   */
  async ledgerPage(total: number, changed: number, step: (seconds: number) => Promise<void>): Promise<void> {
    const cells = Array.from({ length: total }, () => h('i'));
    const page = h(
      'div',
      { class: 'ledger-page', 'aria-hidden': 'true' },
      h('small', null, '장부 · 수확 예상'),
      h('div', { class: 'rows' }, ...cells),
      h('span', { class: 'legend' }, h('i'), '양파', h('i', { class: 'barley' }), '보리'),
    );
    this.root.append(page);
    const onion = total - changed;
    this.announce(changed ? `장부의 수확 예상 칸: 양파 이랑 ${total}개 가운데 ${changed}개를 보리로 고쳐 적었다.` : `장부의 수확 예상 칸: 양파 이랑 ${onion}개.`);
    try {
      await step(0.7);
      for (let i = 0; i < changed; i++) {
        cells[i]!.className = 'barley';
        await step(0.45);
      }
      await step(changed ? 1.0 : 0.6);
    } finally {
      page.remove();
    }
  }

  // ── 말 ──────────────────────────────────────────────
  get talking(): boolean {
    return this.speech !== null;
  }

  /**
   * 말 한마디. 누르면 먼저 글자를 다 보이고, 한 번 더 누르면 넘어간다. 새 말이 오면 앞의 말은 끝난 것으로 본다.
   * anchor가 null이거나 내레이션이면 가운데에 보인다.
   */
  say(voice: Voice, name: string | null, text: string, anchor: (() => Point) | null): Promise<void> {
    this.speech?.resolve();
    this.log.push({ who: voice === 'narrate' ? null : voice === 'think' ? `${name ?? ''}의 생각` : name, text });
    this.live.textContent = voice === 'talk' && name ? `${name}: ${text}` : text;
    if (this.skipping) return Promise.resolve();
    this.speechVoice = voice;
    const instant = !Number.isFinite(CHARS_PER_SECOND[this.speed]);
    return new Promise<void>((done) => {
      const s: Speech = {
        full: text,
        shown: instant ? text.length : 0,
        resolve: () => {
          if (this.speech !== s) return;
          this.speech = null;
          this.bubble.hidden = true;
          this.narrationText.textContent = '';
          this.narration.classList.remove('on');
          this.anchor = null;
          done();
        },
      };
      this.speech = s;
      if (voice === 'narrate' || !anchor) {
        this.speechVoice = 'narrate';
        this.bubble.hidden = true;
        this.narrationText.textContent = text;
        this.narration.classList.add('on');
        this.anchor = null;
        return;
      }
      this.bubble.classList.toggle('think', voice === 'think');
      this.bubbleName.textContent = voice === 'talk' ? (name ?? '') : '';
      this.bubbleName.hidden = voice !== 'talk';
      this.bubble.hidden = false;
      this.anchor = anchor;
      // 크기는 전체 문장으로 한 번 잰다.
      this.bubbleShown.textContent = '';
      this.bubbleRest.textContent = text;
      this.bubbleSize = { w: this.bubble.offsetWidth, h: this.bubble.offsetHeight };
      this.write();
    });
  }

  /** 대화 넘기기. 넘길 것이 있었으면 true */
  next(): boolean {
    const s = this.speech;
    if (!s) return false;
    this.lastAdvanceAt = performance.now();
    if (this.speechVoice !== 'narrate' && s.shown < s.full.length) {
      s.shown = s.full.length;
      this.write();
      return true;
    }
    s.resolve();
    return true;
  }

  /** 진행 중인 말을 끝낸다(장면 건너뛰기·처음부터). */
  hush(): void {
    this.speech?.resolve();
  }

  setSkippable(on: (() => void) | null): void {
    this.skipButton.hidden = !on;
    this.skipButton.onclick = on;
  }

  // ── 행동 단추 ───────────────────────────────────────
  showPrompt(text: string | null, at: Point | null, hold: number, width: number, height: number): void {
    const show = !!text && !!at;
    if (this.prompt.hidden === show) this.prompt.hidden = !show;
    if (!show) return;
    if (this.promptSize.text !== text) {
      this.promptText.textContent = text;
      this.promptSize = { text, w: this.prompt.offsetWidth };
    }
    const w = this.promptSize.w;
    const fill = hold > 0 ? `${Math.round(48 + (w - 48) * hold)}px` : '';
    if (this.promptFillWidth !== fill) {
      this.promptFillWidth = fill;
      this.promptFill.style.display = fill ? 'block' : '';
      this.promptFill.style.width = fill;
    }
    const x = Math.max(10, Math.min(width - w - 10, at.x - w / 2));
    const y = Math.max(64, Math.min(height - 120, at.y));
    this.prompt.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** 프레임마다: 글자 채우기와 말풍선 위치(이 프레임 카메라 기준) */
  update(dt: number, width: number, height: number): void {
    const s = this.speech;
    if (s && s.shown < s.full.length && this.speechVoice !== 'narrate') {
      s.shown = Math.min(s.full.length, s.shown + dt * CHARS_PER_SECOND[this.speed]);
      this.write();
    }
    if (this.anchor && !this.bubble.hidden) {
      const p = this.anchor();
      const { w, h: bh } = this.bubbleSize;
      const top = height * 0.1;
      const x = Math.max(12, Math.min(width - w - 12, p.x - w / 2));
      const y = Math.max(top, Math.min(height - bh - top, p.y - bh - 14));
      this.bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      this.bubble.style.setProperty('--tail', `${Math.max(22, Math.min(w - 22, p.x - x))}px`);
    }
  }

  private write(): void {
    const s = this.speech!;
    const n = Math.floor(s.shown);
    this.bubbleShown.textContent = s.full.slice(0, n);
    this.bubbleRest.textContent = s.full.slice(n);
    this.bubble.classList.toggle('done', n >= s.full.length);
  }

  // ── 대화상자 ────────────────────────────────────────
  get modalOpen(): boolean {
    return this.dialogs.length > 0;
  }

  /**
   * 큰 화면을 연다. closable이면 Esc로 닫히고 onClose가 불린다. 닫는 함수를 돌려준다.
   * 처음 초점은 제목(h2, tabindex=-1)에 둔다. enter가 있으면 제목에 초점이 있을 때 Enter·Space로 그 동작을 한다
   * (되돌릴 수 없는 확정 묻기에는 주지 않는다).
   */
  open(cls: string, title: string, body: readonly Child[], opts: { closable?: boolean; onClose?: () => void; enter?: () => void } = {}): () => void {
    const id = `dlg-${this.dialogs.length}-${cls.replace(/\W/g, '')}`;
    const heading = h('h2', { id, tabindex: '-1' }, title);
    const d = h('dialog', { class: `sheet ${cls}`, 'aria-labelledby': id }, heading, ...body);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      this.dialogs = this.dialogs.filter((x) => x !== d);
      this.closers.delete(d);
      if (d.open) d.close();
      d.remove();
      opts.onClose?.();
    };
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (opts.closable) close();
    });
    const enter = opts.enter;
    if (enter) {
      d.addEventListener('keydown', (e) => {
        if (e.target === heading && !e.repeat && (e.key === 'Enter' || e.key === ' ')) {
          // 닫힌 뒤 창(window)의 행동 키 처리로 번지지 않게 막는다.
          e.preventDefault();
          e.stopPropagation();
          enter();
        }
      });
    }
    // 제목 화면에서 글자 층(#hud)을 inert로 둘 때도 열리도록 body에 붙인다.
    document.body.append(d);
    this.dialogs.push(d);
    this.closers.set(d, close);
    d.showModal();
    heading.focus();
    return close;
  }

  /** 열린 큰 화면을 모두 닫는다(닫을 수 없는 일기도). 위에 열린 것부터 닫는다. */
  closeAll(): void {
    for (const d of [...this.dialogs].reverse()) this.closers.get(d)?.();
  }

  /** 예·아니오 묻기. 아니오(또는 Esc)면 false */
  confirm(title: string, lines: readonly Child[], yes: string, no: string): Promise<boolean> {
    return new Promise((resolve) => {
      let answer = false;
      const yesB = button(yes, () => ((answer = true), close()), 'primary');
      const close = this.open('ask', title, [...lines.map((l) => (typeof l === 'string' ? h('p', null, l) : l)), h('div', { class: 'row' }, yesB, button(no, () => close()))], {
        closable: true,
        onClose: () => resolve(answer),
      });
    });
  }
}

const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '±0');

/** 네 자원 표. before가 있으면 전·후·변화를 보인다. */
export function statTable(labels: readonly string[], before: readonly number[] | null, after: readonly number[], mark: { readonly idx: number; readonly note: string } | null): HTMLTableElement {
  const cols = before ? ['장부', '전', '후', '변화'] : ['장부', '지금'];
  const head = h('tr', null, ...cols.map((c) => h('th', { scope: 'col' }, c)));
  const rows = labels.map((label, i) => {
    const a = after[i]!;
    const b = before?.[i];
    const d = b === undefined ? 0 : a - b;
    const name = h('th', { scope: 'row' }, label, mark?.idx === i ? h('em', null, mark.note) : null);
    const cells = b === undefined ? [h('td', null, String(a))] : [h('td', null, String(b)), h('td', null, String(a)), h('td', { class: 'delta' }, signed(d))];
    return h('tr', { class: d > 0 ? 'up' : d < 0 ? 'down' : '' }, name, ...cells);
  });
  return h('table', { class: 'stats' }, h('thead', null, head), h('tbody', null, ...rows));
}
