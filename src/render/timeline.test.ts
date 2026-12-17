import { describe, expect, it, vi } from 'vitest';
import { ease, parallel, Timeline } from './timeline.ts';

/** 마이크로태스크(then 사슬)를 비운다 */
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('Timeline · Run', () => {
  it('wait는 update로 흐른 시간이 차야 끝난다', async () => {
    const tl = new Timeline();
    const run = tl.begin('t');
    let done = false;
    void run.wait(0.5).then(() => (done = true));
    tl.update(0.3);
    await flush();
    expect(done).toBe(false);
    tl.update(0.25);
    await flush();
    expect(done).toBe(true);
  });

  it('dt가 0·음수·NaN·무한이면 시간이 흐르지 않는다(메뉴·탭 숨김 정지)', () => {
    const tl = new Timeline();
    for (const dt of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) tl.update(dt);
    expect(tl.time).toBe(0);
  });

  it('tween은 이징을 적용한 값을 주고 마지막에 1을 준다', async () => {
    const tl = new Timeline();
    const run = tl.begin();
    const seen: number[] = [];
    const p = run.tween(1, (k) => seen.push(k), ease.linear);
    tl.update(0.25);
    tl.update(0.25);
    tl.update(0.6);
    await p;
    expect(seen[0]).toBeCloseTo(0.25);
    expect(seen[1]).toBeCloseTo(0.5);
    expect(seen.at(-1)).toBe(1);
    expect(tl.pending).toBe(0);
  });

  it('skip은 남은 대기·보간을 끝 상태로 즉시 끝내고, 이후 대기도 즉시 끝난다', async () => {
    const tl = new Timeline();
    const run = tl.begin();
    const apply = vi.fn();
    const order: string[] = [];
    const flow = (async () => {
      await run.wait(10);
      order.push('wait');
      await run.tween(5, apply);
      order.push('tween');
      await run.wait(3);
      order.push('end');
    })();
    expect(run.live).toBe(true);
    run.skip();
    await flow;
    expect(order).toEqual(['wait', 'tween', 'end']);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(1);
    expect(run.live).toBe(false);
    expect(tl.time).toBe(0);
  });

  it('at()은 건너뛰면 always 일만 부른다(소리 같은 일은 생략)', async () => {
    const tl = new Timeline();
    const run = tl.begin();
    const sound = vi.fn();
    const state = vi.fn();
    run.at(1, sound);
    run.at(1, state, true);
    run.skip();
    await flush();
    expect(sound).not.toHaveBeenCalled();
    expect(state).toHaveBeenCalledTimes(1);
  });

  it('onSkip은 한 번만 부르고, 이미 건너뛰는 중이면 바로 부른다', () => {
    const tl = new Timeline();
    const run = tl.begin();
    const a = vi.fn();
    run.onSkip(a);
    run.skip();
    run.skip();
    expect(a).toHaveBeenCalledTimes(1);
    const b = vi.fn();
    run.onSkip(b);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('finish는 Run을 시간표에서 빼고, skipAll(dispose)은 모든 Promise를 resolve한다(reject 없음)', async () => {
    const tl = new Timeline();
    const a = tl.begin('a');
    const b = tl.begin('b');
    expect(tl.activeRuns).toBe(2);
    const results = Promise.allSettled([a.wait(100), b.tween(100, () => {}), b.wait(50)]);
    tl.skipAll();
    const settled = await results;
    expect(settled.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(tl.activeRuns).toBe(0);
    expect(a.finished && b.finished).toBe(true);
    // 끝난 Run에 새 대기를 걸어도 바로 끝난다
    await expect(a.wait(10)).resolves.toBeUndefined();
  });

  it('다른 Run을 건너뛰어도 진행 중인 Run은 영향을 받지 않는다', async () => {
    const tl = new Timeline();
    const keep = tl.begin('keep');
    const drop = tl.begin('drop');
    let kept = false;
    void keep.wait(1).then(() => (kept = true));
    void drop.wait(1);
    drop.finish();
    await flush();
    expect(kept).toBe(false);
    tl.update(1);
    await flush();
    expect(kept).toBe(true);
  });

  it('parallel은 거짓 값을 건너뛰고 모두 기다린다', async () => {
    const tl = new Timeline();
    const run = tl.begin();
    const p = parallel(run.wait(0.2), null, false, undefined, run.wait(0.4));
    tl.update(0.5);
    await expect(p).resolves.toBeUndefined();
  });

  it('이징은 0에서 0, 1에서 1이다', () => {
    for (const [name, f] of Object.entries(ease)) {
      if (name === 'pulse') {
        expect(f(0)).toBeCloseTo(0);
        expect(f(0.5)).toBeCloseTo(1);
        continue;
      }
      expect(f(0), name).toBeCloseTo(0);
      expect(f(1), name).toBeCloseTo(1);
    }
  });
});
