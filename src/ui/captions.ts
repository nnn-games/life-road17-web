// 중요한 소리의 자막(docs/assets/02-audio.md 7절). 하단 패널 위 왼쪽에 2.5 s 보이고 aria-live polite로 읽힌다.
// 같은 자막은 10 s 안에 다시 내지 않는다. 소리가 꺼져 있어도 신호가 오면 낸다.
import type { CaptionKey } from '../app/contracts.ts';
import { TEXT } from './text.ts';

export const CAPTION_SHOW_MS = 2500;
export const CAPTION_REPEAT_MS = 10_000;
/** 동시에 보이는 자막 수 */
export const CAPTION_MAX = 2;

/** 같은 자막 반복을 막는 문지기(순수 로직) */
export class CaptionGate {
  private readonly last = new Map<CaptionKey, number>();
  private readonly repeatMs: number;
  constructor(repeatMs: number = CAPTION_REPEAT_MS) {
    this.repeatMs = repeatMs;
  }

  /** 지금 낼 수 있으면 기록하고 true */
  accept(key: CaptionKey, now: number): boolean {
    const prev = this.last.get(key);
    if (prev !== undefined && now - prev < this.repeatMs) return false;
    this.last.set(key, now);
    return true;
  }

  reset(): void {
    this.last.clear();
  }
}

export function captionText(key: CaptionKey): string {
  return TEXT.captions.lines[key];
}

/** 자막 층(DOM) */
export class CaptionLayer {
  readonly element: HTMLElement;
  private readonly gate = new CaptionGate();
  private readonly timers = new Set<number>();
  private readonly now: () => number;

  constructor(now: () => number = () => performance.now()) {
    this.now = now;
    this.element = document.createElement('div');
    this.element.className = 'lr-captions';
    this.element.setAttribute('role', 'log');
    this.element.setAttribute('aria-live', 'polite');
    this.element.setAttribute('aria-label', TEXT.captions.heading);
  }

  show(key: CaptionKey): void {
    if (!this.gate.accept(key, this.now())) return;
    const line = document.createElement('p');
    line.className = 'lr-caption';
    line.textContent = captionText(key);
    this.element.append(line);
    while (this.element.childElementCount > CAPTION_MAX) this.element.firstElementChild?.remove();
    const t = window.setTimeout(() => {
      this.timers.delete(t);
      line.remove();
    }, CAPTION_SHOW_MS);
    this.timers.add(t);
  }

  dispose(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear();
    this.element.replaceChildren();
  }
}
