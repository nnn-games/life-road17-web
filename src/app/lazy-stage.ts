// 무대 묶음(three.js·로더·연출)을 타이틀 뒤에 불러오는 동안 앱이 쓰는 대리 무대.
// 앱 상태 기계는 처음부터 이 객체를 무대로 받는다. 실제 무대가 붙기 전의 호출은 순서대로 모아 두었다가
// attach() 때 그대로 다시 부른다. 실제 무대를 만들지 못하면 fail()로 모든 대기를 풀고 이후 호출은 즉시 끝낸다.
// 초기 JS 예산(평가 지침 성능 예산: 타이틀 조작 가능까지 JS ≤ 250 kB)을 맞추려는 1회차 통합 결정이다.
import type { RenderableStageDirector, StageDebugState, StageInsets, TargetScreenPosition } from '../render/index.ts';
import type { EndingResult, PendingWindow } from '../game/types.ts';
import type { TraceView } from '../game/traces.ts';
import type { ConfirmPresentation, StageEventView, StageMotionOptions, WindowAnchors, WindowFeedback } from './contracts.ts';

export interface LazyStage extends RenderableStageDirector {
  /** 붙은 실제 무대(준비 전·실패 뒤 null) */
  readonly real: RenderableStageDirector | null;
  /** 실제 무대를 붙이고 모아 둔 호출을 순서대로 다시 부른다. */
  attach(real: RenderableStageDirector): void;
  /** 실제 무대를 만들지 못했다. 기다리던 Promise를 모두 풀고 이후 호출은 즉시 끝낸다. */
  fail(): void;
}

const NO_ANCHORS: WindowAnchors = Object.freeze({ sack: null, crate: null, table: null, sky: null });

export function createLazyStage(log: Pick<Console, 'error'> = console): LazyStage {
  let real: RenderableStageDirector | null = null;
  let failed = false;
  let disposed = false;
  /** 실제 무대가 붙기 전의 호출(순서 유지) */
  let queue: ((s: RenderableStageDirector) => void)[] = [];
  /** 대기 중인 Promise의 resolve(실패·해제 때 한꺼번에 푼다) */
  const waiting = new Set<() => void>();
  let size: { width: number; height: number } | null = null;
  let insets: StageInsets | null = null;
  const pickListeners = new Set<(targetId: string) => void>();
  const hoverListeners = new Set<(targetId: string | null) => void>();
  const unsubs: (() => void)[] = [];

  const idle = (): boolean => failed || disposed;

  /** 반환값이 없는 호출: 붙어 있으면 바로, 아니면 모아 둔다. */
  const call = (fn: (s: RenderableStageDirector) => void): void => {
    if (idle()) return;
    if (real) fn(real);
    else queue.push(fn);
  };

  /** Promise 호출: 붙기 전이면 붙은 뒤 실제 호출의 Promise를 따른다. 실패·해제되면 바로 풀린다. */
  const callAsync = (fn: (s: RenderableStageDirector) => Promise<void>): Promise<void> => {
    if (idle()) return Promise.resolve();
    if (real) return fn(real);
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        waiting.delete(finish);
        resolve();
      };
      waiting.add(finish);
      queue.push((s) => {
        let p: Promise<void>;
        try {
          p = fn(s);
        } catch (error) {
          log.error('[LifeRoad17] 무대 호출 실패', error);
          finish();
          return;
        }
        p.then(finish, finish);
      });
    });
  };

  const releaseWaiting = (): void => {
    for (const finish of [...waiting]) finish();
    waiting.clear();
  };

  const stage: LazyStage = {
    get real() {
      return real;
    },
    attach(s) {
      if (idle() || real) {
        if (disposed) s.dispose();
        return;
      }
      real = s;
      if (size) s.resize(size.width, size.height);
      if (insets) s.setInsets(insets);
      unsubs.push(
        s.onPick((id) => {
          for (const l of pickListeners) l(id);
        }),
        s.onHover((id) => {
          for (const l of hoverListeners) l(id);
        }),
      );
      const pending = queue;
      queue = [];
      for (const fn of pending) {
        try {
          fn(s);
        } catch (error) {
          log.error('[LifeRoad17] 무대 호출 재생 실패', error);
        }
      }
    },
    fail() {
      if (idle()) return;
      failed = true;
      queue = [];
      releaseWaiting();
    },

    load: () => callAsync((s) => s.load()),
    showTitle: () => call((s) => s.showTitle()),
    showIntro: () => call((s) => s.showIntro()),
    setEvent: (view: StageEventView, opts: StageMotionOptions) => callAsync((s) => s.setEvent(view, opts)),
    previewChoice: (targetId: string | null) => call((s) => s.previewChoice(targetId)),
    setInteractive: (enabled: boolean) => call((s) => s.setInteractive(enabled)),
    playConfirm: (p: ConfirmPresentation) => callAsync((s) => s.playConfirm(p)),
    skipStaging: () => call((s) => s.skipStaging()),
    showWindow: (w: PendingWindow | null) => call((s) => s.showWindow(w)),
    showEnding: (e: EndingResult, traces: readonly TraceView[], opts: StageMotionOptions) => callAsync((s) => s.showEnding(e, traces, opts)),
    setReducedMotion: (reduce: boolean) => call((s) => s.setReducedMotion(reduce)),
    onPick(listener) {
      pickListeners.add(listener);
      return () => {
        pickListeners.delete(listener);
      };
    },
    onHover(listener) {
      hoverListeners.add(listener);
      return () => {
        hoverListeners.delete(listener);
      };
    },
    update(dt) {
      real?.update(dt);
    },
    render() {
      real?.render();
    },
    resize(width, height) {
      size = { width, height };
      real?.resize(width, height);
    },
    setInsets(next) {
      insets = next;
      real?.setInsets(next);
    },
    getTargetScreenPositions: (): readonly TargetScreenPosition[] => real?.getTargetScreenPositions() ?? [],
    getDebugState: (): StageDebugState =>
      real?.getDebugState() ?? { stage: failed ? 'failed' : 'loading', env: '', camera: '', busy: false, loaded: [], fallbacks: [], traces: [] },
    windowFeedback(f: WindowFeedback) {
      real?.windowFeedback(f);
    },
    getWindowAnchors: (): WindowAnchors => real?.getWindowAnchors() ?? NO_ANCHORS,
    dispose() {
      if (disposed) return;
      disposed = true;
      queue = [];
      for (const u of unsubs.splice(0)) u();
      pickListeners.clear();
      hoverListeners.clear();
      releaseWaiting();
      real?.dispose();
      real = null;
    },
  };
  return stage;
}
