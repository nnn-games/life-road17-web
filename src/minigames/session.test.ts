import { describe, expect, it, vi } from 'vitest';
import type { MinigameResult } from '../game/windows.ts';
import { normalizeResult, SessionCore } from './session.ts';

function harness() {
  const calls: string[] = [];
  const core = new SessionCore({ abort: () => calls.push('abort'), teardown: () => calls.push('teardown') });
  const results: MinigameResult[] = [];
  core.onFinish((r) => results.push(r));
  return { core, calls, results };
}

describe('놀이 한 판의 끝', () => {
  it('끝은 한 번만 알린다(두 번째 finish·skip은 무시)', () => {
    const h = harness();
    expect(h.core.finish({ accuracy: 0.75 })).toBe(true);
    expect(h.core.finish({ accuracy: 1 })).toBe(false);
    h.core.skip();
    expect(h.results).toEqual([{ accuracy: 0.75 }]);
    expect(h.calls).toEqual([]);
    expect(h.core.finished).toBe(true);
    expect(h.core.active).toBe(false);
  });

  it('skip은 무대에 건너뜀 끝을 알리고 {skipped:true}를 한 번 낸다', () => {
    const h = harness();
    h.core.skip();
    h.core.skip();
    expect(h.results).toEqual([{ skipped: true }]);
    expect(h.calls).toEqual(['abort']);
  });

  it('끝난 뒤 dispose는 정리만 한다(건너뜀 알림 없음)', () => {
    const h = harness();
    h.core.finish({ accuracy: 1 });
    h.core.dispose();
    h.core.dispose();
    expect(h.calls).toEqual(['teardown']);
    expect(h.results).toHaveLength(1);
  });

  it('끝나기 전 dispose는 무대에 건너뜀 끝을 알리고 정리하며 결과는 내지 않는다', () => {
    const h = harness();
    h.core.dispose();
    expect(h.calls).toEqual(['abort', 'teardown']);
    expect(h.results).toEqual([]);
    // 정리 뒤 입력은 무시
    h.core.skip();
    expect(h.core.finish({ accuracy: 1 })).toBe(false);
    expect(h.results).toEqual([]);
    expect(h.calls).toEqual(['abort', 'teardown']);
  });

  it('skip 뒤 dispose는 건너뜀 알림을 다시 하지 않는다', () => {
    const h = harness();
    h.core.skip();
    h.core.dispose();
    expect(h.calls).toEqual(['abort', 'teardown']);
  });

  it('구독 해제한 리스너는 부르지 않고, 이미 끝난 판에 늦게 붙으면 한 번 알린다', () => {
    const h = harness();
    const late = vi.fn();
    const off = h.core.onFinish(late);
    off();
    h.core.finish({ accuracy: 0.5 });
    expect(late).not.toHaveBeenCalled();
    const after = vi.fn();
    h.core.onFinish(after);
    expect(after).toHaveBeenCalledWith({ accuracy: 0.5 });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('리스너가 예외를 던져도 다른 리스너는 알림을 받는다', () => {
    const core = new SessionCore({ abort: () => {}, teardown: () => {} });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ok = vi.fn();
    core.onFinish(() => {
      throw new Error('boom');
    });
    core.onFinish(ok);
    core.finish({ accuracy: 1 });
    expect(ok).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('성취율을 0~1로 고친다', () => {
    expect(normalizeResult({ accuracy: 1.4 })).toEqual({ accuracy: 1 });
    expect(normalizeResult({ accuracy: -0.2 })).toEqual({ accuracy: 0 });
    expect(normalizeResult({ accuracy: Number.NaN })).toEqual({ accuracy: 0 });
    expect(normalizeResult({ skipped: true })).toEqual({ skipped: true });
  });
});
