// 단계 위에 겹치는 창: 메뉴, 설정, 지난 이야기, 새 판 덮어쓰기·기록 초기화 확인, 저장 경고.
// 창이 열리면 뒤 화면을 inert로 막고 초점을 창 안에서만 돌린다. 닫으면 연 대상에 초점을 돌려준다.
import type { GameView, Intent, OverlayKind } from '../app/contracts.ts';
import type { AudioSettings, Settings, SettingsPatch } from '../save/settings.ts';
import { button, el, focusEl, focusables, nextId } from './dom.ts';
import { logList, randomList } from './log.ts';
import { TEXT } from './text.ts';

interface OverlayPanel {
  readonly kind: OverlayKind;
  readonly element: HTMLElement;
  update(view: GameView): void;
  initialFocus(): HTMLElement | null;
}

type Dispatch = (i: Intent) => void;

function dialogShell(kind: OverlayKind, title: string, opts: { alert?: boolean; wide?: boolean } = {}): { root: HTMLElement; body: HTMLElement; headingId: string } {
  const headingId = nextId('lr-dlg');
  const root = el('div', `lr-dialog lr-dialog--${kind}${opts.wide ? ' lr-dialog--wide' : ''}`);
  root.setAttribute('role', opts.alert ? 'alertdialog' : 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', headingId);
  const h = el('h2', 'lr-dialog__title', title);
  h.id = headingId;
  const body = el('div', 'lr-dialog__body');
  root.append(h, body);
  return { root, body, headingId };
}

function closeButton(dispatch: Dispatch): HTMLButtonElement {
  return button(TEXT.common.close, () => dispatch({ type: 'overlay/close' }), { className: 'lr-dialog__close', variant: 'secondary' });
}

function menuPanel(view: GameView, dispatch: Dispatch): OverlayPanel {
  const { root, body } = dialogShell('menu', TEXT.menu.heading);
  const resume = button(TEXT.menu.resume, () => dispatch({ type: 'overlay/close' }), { id: 'lr-menu-resume', variant: 'primary' });
  const items: HTMLElement[] = [resume];
  items.push(button(TEXT.menu.settings, () => dispatch({ type: 'overlay/open', overlay: 'settings' }), { id: 'lr-menu-settings' }));
  if (view.run) items.push(button(TEXT.menu.log, () => dispatch({ type: 'overlay/open', overlay: 'log' }), { id: 'lr-menu-log' }));
  if (view.phase.kind !== 'title') items.push(button(TEXT.menu.toTitle, () => dispatch({ type: 'nav/title' }), { id: 'lr-menu-title', variant: 'quiet' }));
  body.append(el('div', 'lr-menu', ...items));
  if (view.run && !view.run.ending) body.append(el('p', 'lr-small', TEXT.menu.toTitleNote));
  return { kind: 'menu', element: root, update() {}, initialFocus: () => resume };
}

function logPanel(view: GameView, dispatch: Dispatch): OverlayPanel {
  const { root, body } = dialogShell('log', TEXT.log.heading, { wide: true });
  const close = closeButton(dispatch);
  const scroll = el('div', 'lr-dialog__scroll');
  scroll.tabIndex = 0;
  if (view.run) {
    const rnd = randomList(view.run.randomEvents);
    if (rnd) scroll.append(rnd);
    scroll.append(logList(view.story, view.run.log));
  } else {
    scroll.append(el('p', 'lr-log__empty', TEXT.log.empty));
  }
  body.append(scroll, el('div', 'lr-dialog__actions', close));
  // 최근 기록이 보이게 끝으로 내린다.
  requestAnimationFrame(() => (scroll.scrollTop = scroll.scrollHeight));
  return { kind: 'log', element: root, update() {}, initialFocus: () => close };
}

function confirmPanel(kind: 'confirm-new-run' | 'confirm-reset-records', dispatch: Dispatch): OverlayPanel {
  const t = TEXT.dialog;
  const isNew = kind === 'confirm-new-run';
  const { root, body } = dialogShell(kind, isNew ? t.newRunTitle : t.resetTitle, { alert: true });
  const p = el('p', null, isNew ? t.newRunBody : t.resetBody);
  p.id = nextId('lr-dlgd');
  root.setAttribute('aria-describedby', p.id);
  const cancel = button(isNew ? t.newRunCancel : t.resetCancel, () => dispatch({ type: 'dialog/cancel' }), { id: `lr-${kind}-cancel` });
  const accept = button(isNew ? t.newRunAccept : t.resetAccept, () => dispatch({ type: 'dialog/accept' }), { id: `lr-${kind}-accept`, variant: 'primary' });
  body.append(p, el('div', 'lr-dialog__actions', cancel, accept));
  return { kind, element: root, update() {}, initialFocus: () => cancel };
}

function saveWarningPanel(view: GameView, dispatch: Dispatch): OverlayPanel {
  const { root, body } = dialogShell('save-warning', TEXT.save.title, { alert: true });
  const reason = el('p', null);
  const p = el('p', null, TEXT.save.body);
  const retry = button(TEXT.save.retry, () => dispatch({ type: 'save/retry' }), { id: 'lr-save-retry' });
  const cont = button(TEXT.save.continue, () => dispatch({ type: 'overlay/close' }), { id: 'lr-save-continue', variant: 'primary' });
  body.append(reason, p, el('div', 'lr-dialog__actions', retry, cont));
  const update = (v: GameView) => {
    const f = v.save.failure ?? 'unknown';
    reason.textContent = TEXT.save.failure[f];
  };
  update(view);
  return { kind: 'save-warning', element: root, update, initialFocus: () => cont };
}

// ───────── 설정

function radioGroup<T extends string>(
  name: string,
  legend: string,
  options: Readonly<Record<T, string>>,
  current: T,
  onChange: (v: T) => void,
  note?: string,
): { root: HTMLFieldSetElement; set(v: T): void } {
  const fs = el('fieldset', 'lr-field');
  fs.append(el('legend', 'lr-field__legend', legend));
  const row = el('div', 'lr-segment');
  const inputs = new Map<T, HTMLInputElement>();
  for (const [value, label] of Object.entries(options) as Array<[T, string]>) {
    const id = nextId(`lr-${name}`);
    const input = el('input', 'lr-segment__input');
    input.type = 'radio';
    input.name = name;
    input.id = id;
    input.value = value;
    input.checked = value === current;
    input.addEventListener('change', () => {
      if (input.checked) onChange(value);
    });
    const lab = el('label', 'lr-segment__label', label);
    lab.htmlFor = id;
    row.append(el('span', 'lr-segment__item', input, lab));
    inputs.set(value, input);
  }
  fs.append(row);
  if (note) fs.append(el('p', 'lr-small', note));
  return {
    root: fs,
    set(v: T) {
      for (const [value, input] of inputs) input.checked = value === v;
    },
  };
}

function slider(label: string, value: number, onChange: (v: number) => void): { root: HTMLElement; set(v: number, disabled: boolean): void } {
  const id = nextId('lr-range');
  const input = el('input', 'lr-range__input');
  input.type = 'range';
  input.id = id;
  input.min = '0';
  input.max = '100';
  input.step = '5';
  input.value = String(Math.round(value * 100));
  const out = el('output', 'lr-range__value', TEXT.settings.percent(value));
  out.htmlFor.add(id);
  input.setAttribute('aria-valuetext', TEXT.settings.percent(value));
  input.addEventListener('input', () => {
    const v = Number(input.value) / 100;
    out.textContent = TEXT.settings.percent(v);
    input.setAttribute('aria-valuetext', TEXT.settings.percent(v));
  });
  input.addEventListener('change', () => onChange(Number(input.value) / 100));
  const lab = el('label', 'lr-range__label', label);
  lab.htmlFor = id;
  const root = el('div', 'lr-range', lab, input, out);
  return {
    root,
    set(v: number, disabled: boolean) {
      if (document.activeElement !== input) {
        input.value = String(Math.round(v * 100));
        out.textContent = TEXT.settings.percent(v);
        input.setAttribute('aria-valuetext', TEXT.settings.percent(v));
      }
      input.disabled = disabled;
    },
  };
}

function settingsPanel(view: GameView, dispatch: Dispatch): OverlayPanel {
  const s = TEXT.settings;
  const { root, body } = dialogShell('settings', s.heading, { wide: true });
  const change = (patch: SettingsPatch) => dispatch({ type: 'settings/change', patch });
  const audio = (patch: Partial<AudioSettings>) => change({ audio: patch });
  const cur = view.settings;

  const textSize = radioGroup('size', s.textSize, s.textSizes, cur.textSize, (v) => change({ textSize: v }));
  const textSpeed = radioGroup('speed', s.textSpeed, s.textSpeeds, cur.textSpeed, (v) => change({ textSpeed: v }));
  const motion = radioGroup('motion', s.motion, s.motions, cur.motion, (v) => change({ motion: v }));
  const minigames = radioGroup('mini', s.minigames, s.minigameModes, cur.minigames, (v) => change({ minigames: v }), s.minigameNote);
  const hints = radioGroup('hints', s.hints, s.hintModes, cur.hints, (v) => change({ hints: v }), s.hintNote);

  const soundId = nextId('lr-sound');
  const soundOn = el('input', 'lr-check__input');
  soundOn.type = 'checkbox';
  soundOn.id = soundId;
  soundOn.checked = cur.audio.enabled;
  soundOn.addEventListener('change', () => audio({ enabled: soundOn.checked }));
  const soundLabel = el('label', 'lr-check__label', s.soundOn);
  soundLabel.htmlFor = soundId;
  const master = slider(s.master, cur.audio.master, (v) => audio({ master: v }));
  const music = slider(s.music, cur.audio.music, (v) => audio({ music: v }));
  const amb = slider(s.ambience, cur.audio.ambience, (v) => audio({ ambience: v }));
  const fx = slider(s.effects, cur.audio.effects, (v) => audio({ effects: v }));
  const soundFs = el('fieldset', 'lr-field');
  soundFs.append(
    el('legend', 'lr-field__legend', s.sound),
    el('div', 'lr-check', soundOn, soundLabel),
    el('div', 'lr-ranges', master.root, music.root, amb.root, fx.root),
    el('p', 'lr-small', s.soundNote),
  );

  const reset = button(s.resetRecords, () => dispatch({ type: 'records/reset' }), { id: 'lr-settings-reset', variant: 'quiet' });
  const recordsFs = el('fieldset', 'lr-field', el('legend', 'lr-field__legend', s.recordsHeading), reset);

  const close = closeButton(dispatch);
  close.id = 'lr-settings-close';
  const scroll = el(
    'div',
    'lr-dialog__scroll lr-settings',
    textSize.root,
    textSpeed.root,
    soundFs,
    motion.root,
    minigames.root,
    hints.root,
    recordsFs,
  );
  body.append(scroll, el('div', 'lr-dialog__actions', close));

  const update = (v: GameView) => {
    const st: Settings = v.settings;
    textSize.set(st.textSize);
    textSpeed.set(st.textSpeed);
    motion.set(st.motion);
    minigames.set(st.minigames);
    hints.set(st.hints);
    soundOn.checked = st.audio.enabled;
    const off = !st.audio.enabled;
    master.set(st.audio.master, off);
    music.set(st.audio.music, off);
    amb.set(st.audio.ambience, off);
    fx.set(st.audio.effects, off);
  };
  update(view);
  return { kind: 'settings', element: root, update, initialFocus: () => scroll.querySelector<HTMLElement>('input:checked') ?? close };
}

/** 겹친 창 하나를 관리한다. */
export class OverlayHost {
  readonly element: HTMLElement;
  private panel: OverlayPanel | null = null;
  private opener: HTMLElement | null = null;

  private readonly dispatch: Dispatch;
  /** 창이 열리고 닫힐 때 뒤 화면 inert 전환 */
  private readonly setBackgroundInert: (inert: boolean) => void;
  /** 닫힌 뒤 초점을 돌려줄 대상이 없을 때 */
  private readonly fallbackFocus: () => HTMLElement | null;

  constructor(dispatch: Dispatch, setBackgroundInert: (inert: boolean) => void, fallbackFocus: () => HTMLElement | null) {
    this.dispatch = dispatch;
    this.setBackgroundInert = setBackgroundInert;
    this.fallbackFocus = fallbackFocus;
    this.element = el('div', 'lr-overlay');
    this.element.hidden = true;
    this.element.addEventListener('keydown', (e) => this.trapTab(e));
    // 바깥(어두운 바탕)을 누르면 닫는다. 확인 창과 저장 경고는 명시적으로 고르게 한다.
    this.element.addEventListener('click', (e) => {
      if (e.target !== this.element || !this.panel) return;
      if (this.panel.kind === 'menu' || this.panel.kind === 'settings' || this.panel.kind === 'log') this.dispatch({ type: 'overlay/close' });
    });
  }

  get kind(): OverlayKind | null {
    return this.panel?.kind ?? null;
  }

  update(view: GameView): void {
    const want = view.overlay?.kind ?? null;
    if (want === (this.panel?.kind ?? null)) {
      this.panel?.update(view);
      return;
    }
    const wasOpen = this.panel !== null;
    if (!wasOpen && want) {
      const active = document.activeElement;
      this.opener = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    // 방금 내려간(닫힌) 창이 열릴 때 기록된 초점 ID. 창이 쌓였다 내려가면 아래 창의 그 단추로 돌아간다.
    const poppedReturn = this.currentReturn;
    this.currentReturn = view.overlay?.returnFocus ?? null;
    this.panel = null;
    this.element.replaceChildren();
    if (!want) {
      this.element.hidden = true;
      this.setBackgroundInert(false);
      this.restoreFocus(poppedReturn);
      return;
    }
    const panel = this.build(want, view);
    this.panel = panel;
    this.element.append(panel.element);
    this.element.hidden = false;
    this.setBackgroundInert(true);
    const back = poppedReturn ? panel.element.querySelector<HTMLElement>(`#${CSS.escape(poppedReturn)}`) : null;
    focusEl(back ?? panel.initialFocus());
  }

  /** 지금 열린 창이 닫힐 때 돌려줄 초점 ID(앱이 창을 열 때 기록한 값) */
  private currentReturn: string | null = null;

  private restoreFocus(id: string | null): void {
    const byId = id ? document.getElementById(id) : null;
    const target = [byId, this.opener].find((n) => n && n.isConnected && !n.closest('[inert],[hidden]')) ?? this.fallbackFocus();
    this.opener = null;
    focusEl(target);
  }

  private build(kind: OverlayKind, view: GameView): OverlayPanel {
    switch (kind) {
      case 'menu':
        return menuPanel(view, this.dispatch);
      case 'settings':
        return settingsPanel(view, this.dispatch);
      case 'log':
        return logPanel(view, this.dispatch);
      case 'confirm-new-run':
      case 'confirm-reset-records':
        return confirmPanel(kind, this.dispatch);
      case 'save-warning':
        return saveWarningPanel(view, this.dispatch);
    }
  }

  private trapTab(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || !this.panel) return;
    const list = focusables(this.panel.element);
    if (!list.length) return;
    const first = list[0] as HTMLElement;
    const last = list[list.length - 1] as HTMLElement;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !this.panel.element.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !this.panel.element.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }
}
