import { describe, expect, it, vi } from 'vitest';
import type { RenderableStageDirector } from '../render/index.ts';
import { createLazyStage } from './lazy-stage.ts';

/** 호출을 기록하는 가짜 무대. setEvent는 resolveEnter를 부를 때까지 끝나지 않는다. */
function fakeStage() {
  const calls: string[] = [];
  let resolveEnter: () => void = () => {};
  let pick: (id: string) => void = () => {};
  const s = {
    load: vi.fn(async () => {
      calls.push('load');
    }),
    showTitle: () => calls.push('showTitle'),
    showIntro: () => calls.push('showIntro'),
    setEvent: () => {
      calls.push('setEvent');
      return new Promise<void>((r) => (resolveEnter = r));
    },
    previewChoice: (id: string | null) => calls.push(`preview:${id}`),
    setInteractive: (on: boolean) => calls.push(`interactive:${on}`),
    playConfirm: async () => {
      calls.push('playConfirm');
    },
    skipStaging: () => calls.push('skip'),
    showWindow: () => calls.push('showWindow'),
    showEnding: async () => {
      calls.push('showEnding');
    },
    setReducedMotion: (r: boolean) => calls.push(`reduced:${r}`),
    onPick: (l: (id: string) => void) => {
      pick = l;
      return () => (pick = () => {});
    },
    onHover: () => () => {},
    update: () => calls.push('update'),
    render: () => calls.push('render'),
    resize: (w: number, h: number) => calls.push(`resize:${w}x${h}`),
    setInsets: () => calls.push('insets'),
    getTargetScreenPositions: () => [{ targetId: 'e01.a', x: 1, y: 2, width: 50, height: 50, occluded: 0, visible: true }],
    getDebugState: () => ({ stage: 'main-farm', env: 'env.dusk', camera: 'cam', busy: false, loaded: [], fallbacks: [], traces: [] }),
    windowFeedback: () => calls.push('feedback'),
    getWindowAnchors: () => ({ sack: { x: 1, y: 1 }, crate: null, table: null, sky: null }),
    dispose: () => calls.push('dispose'),
  };
  return { stage: s as unknown as RenderableStageDirector, calls, finishEnter: () => resolveEnter(), pick: (id: string) => pick(id) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const view = {} as Parameters<RenderableStageDirector['setEvent']>[0];

describe('createLazyStage', () => {
  it('붙기 전 호출을 순서대로 모았다가 붙을 때 크기·여백 다음에 다시 부른다', async () => {
    const lazy = createLazyStage();
    void lazy.load();
    lazy.showTitle();
    lazy.resize(800, 600);
    lazy.setReducedMotion(true);
    lazy.update(0.016);
    lazy.render();
    expect(lazy.getTargetScreenPositions()).toEqual([]);
    expect(lazy.getWindowAnchors()).toEqual({ sack: null, crate: null, table: null, sky: null });
    expect(lazy.getDebugState().stage).toBe('loading');
    const f = fakeStage();
    lazy.attach(f.stage);
    expect(f.calls).toEqual(['resize:800x600', 'load', 'showTitle', 'reduced:true']);
    lazy.update(0.016);
    expect(f.calls.at(-1)).toBe('update');
    expect(lazy.getTargetScreenPositions()).toHaveLength(1);
    expect(lazy.real).toBe(f.stage);
  });

  it('붙기 전 setEvent의 Promise는 실제 setEvent가 끝날 때 풀린다', async () => {
    const lazy = createLazyStage();
    let done = false;
    void lazy.setEvent(view, { instant: false }).then(() => (done = true));
    await flush();
    expect(done).toBe(false);
    const f = fakeStage();
    lazy.attach(f.stage);
    await flush();
    expect(done).toBe(false);
    f.finishEnter();
    await flush();
    expect(done).toBe(true);
  });

  it('실패하면 기다리던 Promise를 모두 풀고 이후 호출을 무시한다', async () => {
    const lazy = createLazyStage();
    let done = 0;
    void lazy.setEvent(view, { instant: false }).then(() => done++);
    void lazy.playConfirm({ targetId: 'e01.a', outcome: {} as never, tracesAdded: [], reducedMotion: false }).then(() => done++);
    lazy.fail();
    await flush();
    expect(done).toBe(2);
    await lazy.load();
    const f = fakeStage();
    lazy.attach(f.stage);
    expect(f.calls).toEqual([]);
    expect(lazy.getDebugState().stage).toBe('failed');
  });

  it('소품 선택 구독은 붙기 전에 등록해도 실제 무대의 선택을 받는다', () => {
    const lazy = createLazyStage();
    const picks: string[] = [];
    const off = lazy.onPick((id) => picks.push(id));
    const f = fakeStage();
    lazy.attach(f.stage);
    f.pick('e01.b');
    off();
    f.pick('e01.c');
    expect(picks).toEqual(['e01.b']);
  });

  it('해제 뒤 늦게 도착한 무대는 바로 해제하고 대기를 푼다', async () => {
    const lazy = createLazyStage();
    let done = false;
    void lazy.showEnding({} as never, [], { instant: true }).then(() => (done = true));
    lazy.dispose();
    await flush();
    expect(done).toBe(true);
    const f = fakeStage();
    lazy.attach(f.stage);
    expect(f.calls).toEqual(['dispose']);
  });
});
