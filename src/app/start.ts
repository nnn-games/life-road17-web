// 브라우저 진입점의 조립. 렌더러·무대·소리·놀이·화면을 만들고 프레임 순서를 소유한다.
// 프레임 순서: 입력 큐 처리(app.frame: 입력 → 규칙 → 저장 → 보기) → stage.update(dt) → stage.render() → ui.update(dt)
// 무대 묶음(three.js·로더·연출, src/render/boot.ts)은 화면과 타이틀을 띄운 뒤 동적 import로 불러온다.
// 그동안 앱은 대리 무대(lazy-stage.ts)에 호출을 모아 두고, 무대가 붙으면 순서대로 다시 부른다.
import type { WebGLRenderer } from 'three';
import { createAudioDirector } from '../audio/index.ts';
import { createMinigameFactory } from '../minigames/index.ts';
import type { RenderableStageDirector } from '../render/index.ts';
import { clampDelta, GAME_CONTEXT_ATTRIBUTES, pixelRatioFor } from '../render/viewport.ts';
import { browserStorage } from '../save/storage.ts';
import { createSaveStore } from '../save/store.ts';
import { mountUi, type UiHandle, type UiOptions } from '../ui/index.ts';
import { createApp, type AppRuntime, type StartRunOptions } from './app.ts';
import { createLazyStage, type LazyStage } from './lazy-stage.ts';

export interface Game {
  /** 루프·관찰자·이벤트·GPU 자원·소리를 모두 해제하고 DOM을 비운다. */
  dispose(): void;
}

/** 개발 빌드 측정용 프레임 기록기(src/app/dev-hooks.ts). 프로덕션에서는 항상 null이다. */
export interface FrameProbe {
  frame(timestamp: number, updateMs: number, renderMs: number): void;
}

/** 개발 빌드 시험 손잡이에 넘기는 내부 객체 */
export interface DevContext {
  readonly app: AppRuntime;
  readonly stage: RenderableStageDirector | null;
  readonly renderer: WebGLRenderer | null;
  readonly audio: ReturnType<typeof createAudioDirector>;
  setProbe(probe: FrameProbe | null): void;
}

export interface DevHooks {
  /** title/new·run/restart에 덧씌울 새 판 옵션(URL ?seed=&events=&draws=) */
  newRunOptions(): StartRunOptions | null;
  dispose(): void;
}

/**
 * three를 불러오기 전에 같은 캔버스에서 WebGL2 컨텍스트를 만들어 본다. 실패하면 null이고, 무대 묶음을 받지 않고
 * 글과 단추로 진행한다(K10). three가 만들 때 내는 콘솔 오류도 생기지 않는다.
 */
function probeWebGL2(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  if (typeof WebGL2RenderingContext === 'undefined') return null;
  try {
    return canvas.getContext('webgl2', GAME_CONTEXT_ATTRIBUTES);
  } catch {
    return null;
  }
}

export function startGame(root: HTMLElement): Game {
  const assetBase = import.meta.env.BASE_URL + 'assets/';
  const { storage, failure } = browserStorage();
  const saveStore = createSaveStore({ storage, failure });
  const audio = createAudioDirector({ assetBase });

  // ───── 렌더러와 무대. WebGL2가 없으면 무대 없이 글과 단추로 진행한다(K10).
  const canvas = document.createElement('canvas');
  canvas.className = 'stage__canvas';
  const context = probeWebGL2(canvas);
  let renderer: WebGLRenderer | null = null;
  const stage: LazyStage | null = context ? createLazyStage() : null;
  const webglFailure: string | null = context ? null : 'webgl2-unsupported';
  if (!context) console.warn('[LifeRoad17] WebGL2를 쓸 수 없어 글과 단추로 진행합니다.');

  let ui: UiHandle | null = null;
  let devHooks: DevHooks | null = null;
  let probe: FrameProbe | null = null;

  const minigames = createMinigameFactory({
    assetBase,
    sound: audio,
    feedback: (f) => stage?.windowFeedback(f),
    getAnchors: () => stage?.getWindowAnchors() ?? { sack: null, crate: null, table: null, sky: null },
  });

  const app = createApp({
    saveStore,
    stage,
    audio,
    minigames,
    getMinigameHost: () => ui?.getMinigameHost() ?? null,
    matchMedia: (q) => (typeof window.matchMedia === 'function' ? window.matchMedia(q) : null),
    now: () => performance.now(),
    activeElementId: () => {
      const el = document.activeElement;
      return el && el !== document.body && el.id ? el.id : null;
    },
    newRunOptions: import.meta.env.DEV ? () => devHooks?.newRunOptions() ?? null : undefined,
  });

  const uiOptions = (webgl: boolean, failureCode: string | null): UiOptions => ({
    webgl,
    webglFailure: failureCode,
    onInsets: (insets) => stage?.setInsets(insets),
    getTargetScreenPositions: () => stage?.getTargetScreenPositions() ?? [],
    onCaption: (listener) => audio.onCaption(listener),
  });
  ui = mountUi(root, app, uiOptions(stage !== null, webglFailure));
  let uiHandle: UiHandle = ui;
  const cleanups: (() => void)[] = [];
  const listen = <K extends string>(target: EventTarget, type: K, fn: (e: Event) => void, opts?: AddEventListenerOptions): void => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  // ───── 크기와 픽셀 비율
  let needsRender = true;
  const resize = (): void => {
    if (!stage || !renderer) return;
    const width = uiHandle.stageElement.clientWidth;
    const height = uiHandle.stageElement.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio));
    stage.resize(width, height);
    // 크기를 바꾸면 캔버스가 비워진다. 다음 루프 전에 화면이 보여도 빈 프레임이 없도록 바로 그린다.
    stage.render();
    needsRender = true;
  };
  let observer: ResizeObserver | null = null;
  let pixelRatioQuery: MediaQueryList | null = null;
  const onPixelRatioChange = (): void => {
    watchPixelRatio();
    resize();
  };
  // 표시 크기는 그대로이고 픽셀 비율만 바뀌는 경우(브라우저 배율, 다른 모니터)를 따로 감지한다.
  const watchPixelRatio = (): void => {
    pixelRatioQuery?.removeEventListener('change', onPixelRatioChange);
    pixelRatioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    pixelRatioQuery.addEventListener('change', onPixelRatioChange);
  };

  let disposed = false;
  if (stage && context) {
    uiHandle.stageElement.append(canvas);
    // WebGL 컨텍스트 손실·복구. three가 preventDefault로 복구를 요청하고, 화면은 안내만 한다.
    listen(canvas, 'webglcontextlost', () => uiHandle.setContextLost(true));
    listen(canvas, 'webglcontextrestored', () => {
      uiHandle.setContextLost(false);
      resize();
    });
    // 무대 묶음을 받아 렌더러와 무대를 만든다. 실패하면 대리 무대의 대기를 풀고 화면을 글 진행으로 다시 연다(K10).
    const fallBackToText = (code: string, detail: unknown): void => {
      if (disposed) return;
      console.error(`[LifeRoad17] 무대를 만들지 못해 글과 단추로 진행합니다 (${code})`, detail);
      stage.fail();
      uiHandle.dispose();
      ui = mountUi(root, app, uiOptions(false, code));
      uiHandle = ui;
    };
    import('../render/boot.ts').then(
      (m) => {
        if (disposed) return;
        const booted = m.bootStage({ canvas, context, assetBase, sound: audio });
        if (!booted.ok) {
          fallBackToText(booted.reason, booted.detail);
          return;
        }
        renderer = booted.renderer;
        stage.attach(booted.stage);
        observer = new ResizeObserver(resize);
        observer.observe(uiHandle.stageElement);
        watchPixelRatio();
        resize();
      },
      (error: unknown) => fallBackToText('stage-load-failed', error),
    );
  }

  // ───── 환경 신호: 첫 사용자 입력(소리 잠금 해제), 탭 숨김
  const onGesture = (): void => {
    app.system({ type: 'system/first-gesture' });
    if (app.inspect().audio.unlocked) {
      for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(type, onGesture, true);
    }
  };
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) listen(window, type, onGesture, { capture: true });
  listen(document, 'visibilitychange', () => app.system({ type: 'system/visibility', hidden: document.visibilityState === 'hidden' }));
  listen(window, 'pagehide', () => app.system({ type: 'system/visibility', hidden: true }));
  listen(window, 'pageshow', () => app.system({ type: 'system/visibility', hidden: document.visibilityState === 'hidden' }));

  // ───── 프레임 루프. 탭이 가려졌다 돌아오면 첫 프레임의 경과 시간을 0으로 둔다(누적 갱신 방지, dt ≤ 0.1초).
  let lastTimestamp: number | null = null;
  let fallbackCheck = 1;
  listen(document, 'visibilitychange', () => {
    lastTimestamp = null;
  });
  const loop = (timestamp: number): void => {
    const dt = lastTimestamp === null ? 0 : clampDelta((timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    // 측정은 개발 빌드에서 __lr17.perf.start() 뒤에만 한다. 프로덕션에서는 이 분기가 상수 false로 빠진다.
    const measure = import.meta.env.DEV && probe !== null;
    const t0 = measure ? performance.now() : 0;
    app.frame(dt);
    // 현실 속 이야기에서는 마지막 장면을 남기고 무대 갱신·그리기를 멈춘다(크기가 바뀌면 한 번 다시 그린다).
    const drawStage = stage !== null && (!app.stageIdle || needsRender);
    if (drawStage) stage?.update(app.stagePaused ? 0 : dt);
    const t1 = measure ? performance.now() : 0;
    if (drawStage) {
      stage?.render();
      needsRender = false;
    }
    const t2 = measure ? performance.now() : 0;
    // 필수 모형 대체 안내: 무대 상태를 1초마다 본다(상태를 바꾸지 않는 읽기).
    fallbackCheck -= dt;
    if (fallbackCheck <= 0 && stage?.real) {
      fallbackCheck = 1;
      uiHandle.setAssetFallbacks(stage.real.getDebugState().fallbacks);
    }
    uiHandle.update(dt);
    if (measure) probe?.frame(timestamp, t1 - t0, t2 - t1);
  };
  let rafId = 0;
  const tick = (t: number): void => {
    rafId = requestAnimationFrame(tick);
    loop(t);
  };
  rafId = requestAnimationFrame(tick);

  // ───── 개발 빌드 시험 손잡이. 프로덕션 번들에서는 이 블록과 모듈이 통째로 빠진다(K9).
  if (import.meta.env.DEV) {
    void import('./dev-hooks.ts').then((m) => {
      if (disposed) return;
      devHooks = m.installDevHooks({
        app,
        get stage(): RenderableStageDirector | null {
          return stage?.real ?? null;
        },
        get renderer(): WebGLRenderer | null {
          return renderer;
        },
        audio,
        setProbe: (p) => (probe = p),
      });
    });
  }

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      devHooks?.dispose();
      devHooks = null;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      pixelRatioQuery?.removeEventListener('change', onPixelRatioChange);
      for (const c of cleanups.splice(0)) c();
      for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(type, onGesture, true);
      app.dispose();
      uiHandle.dispose();
      stage?.dispose();
      audio.dispose();
      renderer?.dispose();
      root.replaceChildren();
    },
  };
}
