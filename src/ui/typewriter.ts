// 본문 글 나타내기. 화면 읽기에는 처음부터 전체 문장을 주고, 눈에 보이는 글만 차례로 드러낸다.
// 아직 드러나지 않은 글도 자리를 차지하게 두어(visibility: hidden) 패널 높이가 흔들리지 않는다.
import type { TextSpeed } from '../save/settings.ts';

/** 초당 글자 수. now는 바로 모두 보인다. */
export const CHARS_PER_SECOND: Readonly<Record<TextSpeed, number>> = { now: Infinity, fast: 42, slow: 16 };

/** 지난 시간(초)에 드러날 글자 수 */
export function revealCount(elapsedSeconds: number, total: number, speed: TextSpeed): number {
  const cps = CHARS_PER_SECOND[speed];
  if (!Number.isFinite(cps)) return total;
  return Math.max(0, Math.min(total, Math.floor(Math.max(0, elapsedSeconds) * cps)));
}

export class Typewriter {
  readonly element: HTMLElement;
  private readonly shown: HTMLSpanElement;
  private readonly rest: HTMLSpanElement;
  private chars: string[] = [];
  private elapsed = 0;
  private count = 0;
  private speed: TextSpeed = 'fast';

  constructor(className: string) {
    this.element = document.createElement('p');
    this.element.className = className;
    const sr = document.createElement('span');
    sr.className = 'lr-sr';
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    this.shown = document.createElement('span');
    this.rest = document.createElement('span');
    this.rest.className = 'lr-type-rest';
    visual.append(this.shown, this.rest);
    this.element.append(sr, visual);
  }

  start(text: string, speed: TextSpeed): void {
    // 서로게이트 쌍이 끊기지 않게 코드 포인트 단위로 나눈다.
    this.chars = Array.from(text);
    this.speed = speed;
    this.elapsed = 0;
    this.count = revealCount(0, this.chars.length, speed);
    const sr = this.element.firstElementChild as HTMLElement;
    sr.textContent = text;
    this.render();
  }

  get animating(): boolean {
    return this.count < this.chars.length;
  }

  setSpeed(speed: TextSpeed): void {
    this.speed = speed;
    if (speed === 'now') this.complete();
  }

  complete(): void {
    this.count = this.chars.length;
    this.render();
  }

  update(dt: number): void {
    if (!this.animating) return;
    this.elapsed += dt;
    const next = revealCount(this.elapsed, this.chars.length, this.speed);
    if (next !== this.count) {
      this.count = next;
      this.render();
    }
  }

  private render(): void {
    this.shown.textContent = this.chars.slice(0, this.count).join('');
    this.rest.textContent = this.chars.slice(this.count).join('');
    this.element.classList.toggle('is-typing', this.animating);
  }
}
