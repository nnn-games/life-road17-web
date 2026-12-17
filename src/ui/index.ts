// 화면 모듈 진입점. 앱 진입점(src/main.ts·src/app/**)은 이 파일의 mountUi만 가져온다.
// GameView를 받아 DOM을 그리고, 상태를 바꾸고 싶으면 Intent만 보낸다(app.dispatch).
// 무대 위 A·B·C 표식, 하단 읽기 패널, 상단 삶의 균형, 겹친 창, 소리 자막, 대체 화면을 소유한다.
import type { AppController, CaptionKey, GameView, Intent } from '../app/contracts.ts';
import type { Fx } from '../data/types.ts';
import type { EventView } from '../game/view.ts';
import type { StageInsets, TargetScreenPosition } from '../render/index.ts';
import { CaptionLayer } from './captions.ts';
import { assetUrl, button, el, focusEl } from './dom.ts';
import { Hud } from './hud.ts';
import { mapKey, type KeyContext } from './keys.ts';
import { MarkerLayer } from './markers.ts';
import { OverlayHost } from './overlays.ts';
import { preloadPortraits, type Screen, type ScreenContext } from './screen.ts';
import { EndingScreen, RealityScreen } from './screen-ending.ts';
import { EventScreen, ResultScreen } from './screen-event.ts';
import { IntroScreen, TitleScreen } from './screen-title.ts';
import { WindowPlayScreen, WindowRewardScreen } from './screen-window.ts';
import { TEXT } from './text.ts';

export interface UiOptions {
  /** 3D 무대를 쓸 수 있는지. false면 DOM만으로 1번부터 결말까지 진행하는 대체 화면을 쓴다(K10). */
  readonly webgl: boolean;
  /** WebGL을 못 쓰는 이유(대체 안내용). webgl이 true면 null */
  readonly webglFailure: string | null;
  /** UI가 화면 가장자리를 덮는 영역(CSS px)이 바뀔 때마다 호출한다. 앱이 무대 프레이밍에 넘긴다. */
  onInsets(insets: StageInsets): void;
  /** 현재 사건 세 대상의 화면 위치. 소품 위 A·B·C 표식 배치에 쓴다. */
  getTargetScreenPositions(): readonly TargetScreenPosition[];
  /** 중요한 소리의 자막 구독(docs/assets/02-audio.md 7절) */
  onCaption(listener: (key: CaptionKey) => void): () => void;
  /**
   * 놀이 영역이 생기거나(‘시작’을 누름) 사라질 때 호출한다(선택). 앱은 이 요소로 MinigameFactory.startWork·startRest를 연다.
   * 이 콜백을 쓰지 않는 앱은 매 프레임 getMinigameHost()를 확인해도 된다.
   */
  onMinigameHost?(host: HTMLElement | null): void;
}

export interface UiHandle {
  /** 일·쉼 놀이를 넣을 빈 요소. 단계가 work·rest이고 시작 카드에서 ‘시작’을 누른 뒤, 보상 확인 전일 때만 있다. */
  getMinigameHost(): HTMLElement | null;
  /** 무대 캔버스를 넣을 요소(크기 관찰 대상). */
  readonly stageElement: HTMLElement;
  /** 매 프레임 앱 루프가 render 뒤에 호출한다(표식 위치 갱신 등). */
  update(dt: number): void;
  /** WebGL 컨텍스트 손실·복구 안내 */
  setContextLost(lost: boolean): void;
  /**
   * 필수 모형을 받지 못해 기본 도형으로 대신 그린 에셋 ID(무대 getDebugState().fallbacks). 새 ID가 생기면 안내와
   * '다시 시도'(페이지를 다시 열어 마지막 저장 지점부터 이어 감)를 한 번 보인다. 빈 배열이면 아무것도 하지 않는다.
   */
  setAssetFallbacks(ids: readonly string[]): void;
  dispose(): void;
}

const SKY_FOR_FX: Readonly<Record<Fx, string>> = {
  dusk: 'sky.dusk',
  cold: 'sky.cold-morning',
  dry: 'sky.dry',
  rain: 'sky.hail-cloud',
  warm: 'sky.humid',
  bright: 'sky.noon',
};

const HUD_PHASES = new Set(['event-read', 'preview', 'resolving', 'result', 'work', 'rest', 'ending']);
const LOG_PHASES = new Set(['event-read', 'preview', 'result', 'work', 'rest', 'ending']);

function sameInsets(a: StageInsets | null, b: StageInsets): boolean {
  return !!a && a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
}

export function mountUi(root: HTMLElement, app: AppController, opts: UiOptions): UiHandle {
  const doc = document.documentElement;
  root.replaceChildren();
  root.classList.add('lr-app');
  root.style.setProperty('--lr-paper-img', `url("${assetUrl('images/ui/ui.paper-panel.webp')}")`);

  const dispatch = (intent: Intent) => app.dispatch(intent);

  // ───────── 층 구성(아래에서 위로)
  const stage = el('div', 'stage lr-stage');
  if (!opts.webgl) stage.classList.add('lr-stage--text');
  const markers = new MarkerLayer((index, source) => dispatch({ type: 'choice/preview', index, source }));
  const minigameLayer = el('div', 'lr-minigame-layer');
  const hud = new Hud(dispatch);
  const main = el('main', 'lr-main');
  const captions = new CaptionLayer();
  const notices = el('div', 'lr-notices');
  const status = el('div', 'notices__live lr-sr');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const overlay = new OverlayHost(
    dispatch,
    (inert) => {
      for (const n of [hud.element, main, minigameLayer, notices, markers.element]) n.inert = inert;
    },
    () => current?.initialFocus() ?? null,
  );
  root.append(stage, markers.element, minigameLayer, main, hud.element, captions.element, notices, overlay.element, status);

  // ───────── 상태 알림
  let announceTimer: number | undefined;
  const announce = (message: string) => {
    window.clearTimeout(announceTimer);
    status.textContent = '';
    announceTimer = window.setTimeout(() => (status.textContent = message), 60);
  };

  const ctx: ScreenContext = { dispatch, announce, webgl: opts.webgl };

  // ───────── 대체 화면 안내(WebGL 없음)
  if (!opts.webgl) {
    const t = TEXT.textMode;
    const card = el(
      'section',
      'lr-banner lr-banner--text',
      el('p', 'lr-banner__title', t.title),
      el('p', 'lr-banner__body', t.body),
      el(
        'div',
        'lr-banner__row',
        button(t.retry, () => window.location.reload(), { variant: 'quiet', className: 'lr-banner__btn' }),
        opts.webglFailure ? el('span', 'lr-banner__code', t.code(opts.webglFailure)) : null,
      ),
    );
    card.dataset.notice = 'renderer-fallback';
    notices.append(card);
  }

  // ───────── 컨텍스트 손실 안내
  let lostCard: HTMLElement | null = null;
  let lostTimer: number | undefined;
  const setContextLost = (lost: boolean) => {
    window.clearTimeout(lostTimer);
    if (!lost) {
      lostCard?.remove();
      lostCard = null;
      root.classList.remove('is-context-lost');
      return;
    }
    root.classList.add('is-context-lost');
    if (!lostCard) {
      lostCard = el('section', 'lr-banner lr-banner--status');
      lostCard.dataset.notice = 'context-lost';
      notices.append(lostCard);
    }
    lostCard.replaceChildren(el('p', 'lr-banner__body', TEXT.contextLost.waiting));
    announce(TEXT.contextLost.waiting);
    lostTimer = window.setTimeout(() => {
      if (!lostCard) return;
      lostCard.replaceChildren(
        el('p', 'lr-banner__body', TEXT.contextLost.stalled),
        button(TEXT.contextLost.retry, () => window.location.reload(), { variant: 'quiet', className: 'lr-banner__btn' }),
      );
      announce(TEXT.contextLost.stalled);
    }, 5000);
  };

  // ───────── 필수 모형 대체 안내(평가 지침 PG6: 같은 선택 ID의 기본 도형으로 대체하고 안내·재시도)
  let assetCard: HTMLElement | null = null;
  const knownFallbacks = new Set<string>();
  const setAssetFallbacks = (ids: readonly string[]) => {
    const fresh = ids.filter((id) => !knownFallbacks.has(id));
    if (!fresh.length) return;
    for (const id of fresh) knownFallbacks.add(id);
    const t = TEXT.assetFallback;
    if (!assetCard) {
      assetCard = el('section', 'lr-banner lr-banner--status');
      assetCard.dataset.notice = 'asset-fallback';
      notices.append(assetCard);
    }
    const close = button(t.close, () => {
      assetCard?.remove();
      assetCard = null;
    }, { variant: 'quiet', className: 'lr-banner__btn' });
    assetCard.replaceChildren(
      el('p', 'lr-banner__title', t.title),
      el('p', 'lr-banner__body', t.body),
      el(
        'div',
        'lr-banner__row',
        button(t.retry, () => window.location.reload(), { variant: 'quiet', className: 'lr-banner__btn' }),
        close,
        el('span', 'lr-banner__code', t.code(knownFallbacks.size)),
      ),
    );
    announce(`${t.title}. ${t.body}`);
  };

  // ───────── 화면 전환
  let current: Screen | null = null;
  let view: GameView = app.getView();
  let gen = 0;
  let prevStep = -1;
  let minigameHost: HTMLElement | null = null;
  let frozenStats: GameView['run'] = null;
  let portraitsQueued = false;

  const onHostChange = (host: HTMLElement | null) => {
    minigameHost = host;
    opts.onMinigameHost?.(host);
    if (!disposed) updateHud(view);
  };

  function eventFor(v: GameView): EventView | null {
    return v.run?.event ?? null;
  }

  function screenKey(v: GameView): string {
    const p = v.phase;
    switch (p.kind) {
      case 'boot':
      case 'title':
      case 'intro':
      case 'reality':
        return p.kind;
      case 'event-read':
      case 'preview': {
        const ev = eventFor(v);
        return ev ? `event:${ev.n}:${ev.id}` : `event:${p.n}`;
      }
      case 'resolving':
        // 확정 연출 중에는 직전 사건 화면을 그대로 둔다(판 상태는 이미 다음 사건이다).
        return current && current.key.startsWith(`event:${p.n}:`) ? current.key : `resolving:${p.n}`;
      case 'result':
        return `result:${p.outcome.n}:${p.outcome.eventId}`;
      case 'work':
        return p.result ? 'work-reward' : `work:${p.eventId}`;
      case 'rest':
        return p.result ? 'rest-reward' : 'rest';
      case 'ending':
        return `ending:${p.ending.kind}:${p.ending.step}`;
    }
  }

  function createScreen(v: GameView): Screen {
    const p = v.phase;
    switch (p.kind) {
      case 'title':
        return new TitleScreen(v, ctx);
      case 'intro':
        return new IntroScreen(v, ctx);
      case 'event-read':
      case 'preview': {
        const ev = eventFor(v);
        if (ev) {
          const s = new EventScreen(v, ev, ctx);
          announce(TEXT.event.eventAnnounce(ev.n, ev.total, ev.title));
          return s;
        }
        return simpleScreen(`event:${p.n}`, TEXT.common.loading);
      }
      case 'resolving':
        return simpleScreen(`resolving:${p.n}`, TEXT.event.resolving, true);
      case 'result':
        return new ResultScreen(v, p.outcome, ctx);
      case 'work':
        return p.result ? new WindowRewardScreen(v, p.result, ctx) : new WindowPlayScreen(v, 'work', ctx, minigameLayer, onHostChange);
      case 'rest':
        return p.result ? new WindowRewardScreen(v, p.result, ctx) : new WindowPlayScreen(v, 'rest', ctx, minigameLayer, onHostChange);
      case 'ending':
        return new EndingScreen(v, p.ending, p.record, ctx);
      case 'reality':
        return new RealityScreen(v, ctx);
      case 'boot':
        return simpleScreen('boot', TEXT.common.loading);
    }
  }

  function simpleScreen(key: string, message: string, withSkip = false): Screen {
    const element = el('section', 'lr-panel lr-panel--simple', el('p', 'lr-body', message));
    element.setAttribute('role', 'status');
    if (withSkip) element.append(button(TEXT.event.skipStaging, () => dispatch({ type: 'staging/skip' }), { variant: 'quiet' }));
    return { key, element, placement: key === 'boot' ? 'none' : 'bottom', update() {}, initialFocus: () => null };
  }

  function updateHud(v: GameView): void {
    const p = v.phase;
    const runForHud = p.kind === 'resolving' ? frozenStats : v.run;
    let n: number | null = null;
    if (p.kind === 'event-read' || p.kind === 'preview' || p.kind === 'resolving') n = p.n;
    else if (p.kind === 'result') n = p.outcome.n;
    else if ((p.kind === 'work' || p.kind === 'rest') && v.run?.event) n = v.run.event.n;
    // 놀이가 실제로 도는 동안에는 앱이 메뉴·지난 이야기를 열지 않으므로 단추도 잠가 둔다.
    const playing = current instanceof WindowPlayScreen && current.minigameActive;
    hud.update({
      visible: HUD_PHASES.has(p.kind) && !!runForHud,
      name: v.story.character,
      n,
      total: v.run?.total ?? v.story.slots.length,
      stats: runForHud?.stats ?? null,
      thresholds: runForHud?.thresholds ?? null,
      canLog: LOG_PHASES.has(p.kind) && !playing,
      canMenu: p.kind !== 'resolving' && !playing,
      temporary: v.save.mode === 'temporary',
      reducedMotion: v.reducedMotion,
    });
  }

  function render(v: GameView): void {
    view = v;
    const p = v.phase;
    // 새 판(단계가 앞으로 되돌아감)이면 같은 번호의 사건이라도 화면을 새로 만든다.
    const step = v.run?.step ?? -1;
    if (step < prevStep) gen += 1;
    prevStep = step;

    doc.dataset.lrTextSize = v.settings.textSize;
    root.dataset.phase = p.kind;
    root.classList.toggle('is-reduced-motion', v.reducedMotion);
    doc.classList.toggle('lr-reduced-motion', v.reducedMotion);

    const key = `${gen}|${screenKey(v)}`;
    const changed = !current || (current as Screen & { fullKey?: string }).fullKey !== key;
    if (changed) {
      const prev = current;
      prev?.dispose?.();
      const next = createScreen(v) as Screen & { fullKey?: string };
      next.fullKey = key;
      current = next;
      main.dataset.placement = next.placement;
      main.replaceChildren(next.element);
      if (!v.overlay) focusEl(next.initialFocus());
      if (!portraitsQueued && p.kind !== 'boot') {
        // 타이틀이 조작 가능해진 뒤 유휴 시간에 표정 그림을 받아 둔다(초기 전송량에 넣지 않는다).
        portraitsQueued = true;
        const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
        if (idle) idle(() => preloadPortraits());
        else window.setTimeout(preloadPortraits, 1500);
      }
    } else {
      current?.update(v);
    }

    // 상단 막대. 확정 연출 중에는 직전 값을 유지했다가 결과에서 바꾼다.
    if (p.kind !== 'resolving') frozenStats = v.run;
    updateHud(v);

    // 표식
    const ev = p.kind === 'event-read' || p.kind === 'preview' ? eventFor(v) : null;
    if (ev) {
      markers.setTargets(ev.choices.map((c) => ({ targetId: c.targetId, index: c.index, letter: c.letter, label: c.label })));
    }
    markers.setState({
      shown: opts.webgl && !!ev && !contextLost && !v.overlay,
      enabled: !v.inputLocked,
      selected: p.kind === 'preview' ? p.targetId : null,
    });

    // 글로 진행할 때 무대 자리에 사건의 하늘 그림을 둔다.
    if (!opts.webgl) {
      const fx: Fx = v.run?.event?.fx ?? 'dusk';
      stage.style.setProperty('--lr-sky', `url("${assetUrl(`images/sky/${SKY_FOR_FX[fx]}.webp`)}")`);
    }

    overlay.update(v);
    scheduleInsets();
  }

  // ───────── 무대 여백(insets)
  let lastInsets: StageInsets | null = null;
  let insetsQueued = false;
  let stageOffset = { x: 0, y: 0 };
  const computeInsets = (): StageInsets => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let top = 0;
    let right = 0;
    let bottom = 0;
    let left = 0;
    if (!hud.element.hidden) top = Math.max(top, hud.element.getBoundingClientRect().bottom);
    const scr = current?.element;
    if (scr && !scr.hidden && current?.placement !== 'none' && current?.placement !== 'page') {
      const r = scr.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const hugsBottom = r.bottom >= vh - 2 && r.top > vh * 0.15;
        const hugsLeft = r.left <= 64 && r.right < vw * 0.75 && r.height > vh * 0.5;
        const hugsRight = r.right >= vw - 64 && r.left > vw * 0.25 && r.height > vh * 0.5;
        if (hugsLeft) left = r.right;
        else if (hugsRight) right = vw - r.left;
        else if (hugsBottom) bottom = vh - r.top;
        else bottom = Math.max(0, vh - r.top);
      }
    }
    return { top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom), left: Math.round(left) };
  };
  const flushInsets = () => {
    insetsQueued = false;
    if (disposed) return;
    const r = stage.getBoundingClientRect();
    stageOffset = { x: r.left, y: r.top };
    const next = computeInsets();
    root.style.setProperty('--lr-inset-top', `${next.top}px`);
    root.style.setProperty('--lr-inset-bottom', `${next.bottom}px`);
    if (sameInsets(lastInsets, next)) return;
    lastInsets = next;
    opts.onInsets(next);
  };
  function scheduleInsets(): void {
    if (insetsQueued) return;
    insetsQueued = true;
    window.requestAnimationFrame(flushInsets);
  }
  const resizeObserver = new ResizeObserver(() => scheduleInsets());
  resizeObserver.observe(hud.element);
  resizeObserver.observe(main);
  resizeObserver.observe(stage);
  window.addEventListener('resize', scheduleInsets);

  // ───────── 키보드
  const onKeyCapture = (e: KeyboardEvent) => {
    // 키를 누르고 있어도(반복) 단추가 여러 번 눌리지 않게 한다.
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    const t = e.target instanceof HTMLElement ? e.target : null;
    const onField = !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    const onButton = !!t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY');
    const evScreen = current instanceof EventScreen ? current : null;
    const winScreen = current instanceof WindowPlayScreen ? current : null;
    const kctx: KeyContext = {
      phase: view.phase.kind,
      overlay: view.overlay?.kind ?? null,
      inputLocked: view.inputLocked,
      minigameActive: !!winScreen?.minigameActive,
      textAnimating: !!evScreen?.textAnimating,
      windowReward: current instanceof WindowRewardScreen,
    };
    const action = mapKey(
      {
        key: e.key,
        code: e.code,
        repeat: e.repeat,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        onButton,
        onField,
        defaultPrevented: e.defaultPrevented,
      },
      kctx,
    );
    if (!action) return;
    e.preventDefault();
    if (action.kind === 'complete-text') {
      evScreen?.completeText();
      return;
    }
    dispatch(action.intent);
  };
  window.addEventListener('keydown', onKeyCapture, true);
  window.addEventListener('keydown', onKey);

  // ───────── 자막
  const offCaption = opts.onCaption((key) => captions.show(key));

  // ───────── 프레임
  let disposed = false;
  let contextLost = false;
  let lastExternal = 0;
  let lastLocal = performance.now();
  const tick = (dt: number) => {
    current?.tick?.(dt);
    if (opts.webgl && !contextLost && !markers.element.hidden) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const ins = lastInsets ?? { top: 0, right: 0, bottom: 0, left: 0 };
      markers.place(
        opts.getTargetScreenPositions(),
        { left: ins.left + 4, top: ins.top + 4, right: vw - ins.right - 4, bottom: vh - ins.bottom - 4 },
        stageOffset,
      );
    }
  };
  // 앱 루프가 update를 부르지 않는 동안(글로 진행, 탭 복귀 직후 등)에도 글 나타내기가 멈추지 않게 자체 루프를 둔다.
  let raf = 0;
  const localLoop = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.1, Math.max(0, (now - lastLocal) / 1000));
    lastLocal = now;
    if (now - lastExternal > 250) tick(dt);
    raf = window.requestAnimationFrame(localLoop);
  };
  raf = window.requestAnimationFrame(localLoop);

  const unsubscribe = app.subscribe((v) => {
    if (!disposed) render(v);
  });
  render(app.getView());

  return {
    getMinigameHost: () => minigameHost,
    stageElement: stage,
    update(dt: number) {
      if (disposed) return;
      lastExternal = performance.now();
      tick(dt);
    },
    setAssetFallbacks(ids: readonly string[]) {
      if (disposed) return;
      setAssetFallbacks(ids);
    },
    setContextLost(lost: boolean) {
      if (disposed) return;
      contextLost = lost;
      setContextLost(lost);
      markers.setState({ shown: false, enabled: false, selected: null });
      if (!lost) render(view);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(announceTimer);
      window.clearTimeout(lostTimer);
      unsubscribe();
      offCaption();
      resizeObserver.disconnect();
      window.removeEventListener('resize', scheduleInsets);
      window.removeEventListener('keydown', onKeyCapture, true);
      window.removeEventListener('keydown', onKey);
      current?.dispose?.();
      current = null;
      hud.dispose();
      captions.dispose();
      delete doc.dataset.lrTextSize;
      doc.classList.remove('lr-reduced-motion');
      root.classList.remove('lr-app', 'is-reduced-motion', 'is-context-lost');
      root.replaceChildren();
    },
  };
}
