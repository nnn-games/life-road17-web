// 놀이 한 판의 끝 처리(DOM 없음). 끝은 한 번만 알리고, 건너뛰기·정리 순서를 한곳에서 지킨다.
import type { MinigameSession } from '../app/contracts.ts';
import { clampAccuracy, type MinigameResult } from '../game/windows.ts';

export interface SessionHooks {
  /** 끝나기 전에 건너뛰거나 정리될 때 부른다(무대에 건너뜀 끝을 알린다). 한 판에 최대 한 번 */
  abort(): void;
  /** DOM·타이머·리스너를 정리한다. dispose에서 한 번만 부른다. */
  teardown(): void;
}

type Listener = (result: MinigameResult) => void;

function report(where: string, error: unknown): void {
  console.error(`[LifeRoad17] 놀이 ${where} 처리 중 오류`, error);
}

/** 결과를 0~1 성취율 또는 건너뛰기로 고친다. */
export function normalizeResult(result: MinigameResult): MinigameResult {
  if ('skipped' in result) return { skipped: true };
  return { accuracy: clampAccuracy(result.accuracy) };
}

/**
 * MinigameSession 계약 구현.
 * - finish·skip은 합쳐서 한 번만 결과를 낸다(이후 호출은 무시).
 * - dispose 뒤에는 아무것도 내지 않는다. 끝나기 전 dispose는 무대에 건너뜀 끝만 알리고 결과는 내지 않는다.
 */
export class SessionCore implements MinigameSession {
  private readonly listeners = new Set<Listener>();
  private result: MinigameResult | null = null;
  private aborted = false;
  private disposedFlag = false;
  private readonly hooks: SessionHooks;

  constructor(hooks: SessionHooks) {
    this.hooks = hooks;
  }

  /** 결과를 이미 냈다 */
  get finished(): boolean {
    return this.result !== null;
  }

  get disposed(): boolean {
    return this.disposedFlag;
  }

  /** 입력을 받아 진행할 수 있다 */
  get active(): boolean {
    return this.result === null && !this.disposedFlag && !this.aborted;
  }

  get outcome(): MinigameResult | null {
    return this.result;
  }

  onFinish(listener: Listener): () => void {
    if (this.disposedFlag) return () => {};
    if (this.result) {
      // 이미 끝난 판에 늦게 붙으면 그 자리에서 한 번 알린다.
      const r = this.result;
      try {
        listener(r);
      } catch (error) {
        report('끝 알림', error);
      }
      return () => {};
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** 놀이가 끝까지 갔을 때 결과를 낸다. 처음 한 번만 true */
  finish(result: MinigameResult): boolean {
    if (this.result || this.disposedFlag) return false;
    const r = normalizeResult(result);
    this.result = r;
    const ls = [...this.listeners];
    this.listeners.clear();
    for (const l of ls) {
      try {
        l(r);
      } catch (error) {
        report('끝 알림', error);
      }
    }
    return true;
  }

  /** ‘건너뛰기’·‘그냥 쉰다’. 끝났거나 정리된 판에서는 무시한다. */
  skip(): void {
    if (this.result || this.disposedFlag) return;
    this.runAbort();
    this.finish({ skipped: true });
  }

  dispose(): void {
    if (this.disposedFlag) return;
    if (!this.result) this.runAbort();
    this.disposedFlag = true;
    this.listeners.clear();
    try {
      this.hooks.teardown();
    } catch (error) {
      report('정리', error);
    }
  }

  private runAbort(): void {
    if (this.aborted) return;
    this.aborted = true;
    try {
      this.hooks.abort();
    } catch (error) {
      report('건너뛰기', error);
    }
  }
}
