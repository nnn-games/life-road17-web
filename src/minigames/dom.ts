// 놀이 DOM 도우미. 문자열은 항상 textContent로 넣는다.
type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>> = {}, ...children: SVGElement[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.append(c);
  return node;
}

export interface ButtonOptions {
  readonly className?: string;
  readonly variant?: 'primary' | 'secondary' | 'quiet';
  readonly ariaLabel?: string;
  readonly mg?: string;
}

/** 단추. data-mg는 개발용 실험실·브라우저 검증에서 찾는 이름이다(동작에는 쓰지 않는다). */
export function button(label: Child | Child[], onClick: (e: MouseEvent) => void, opts: ButtonOptions = {}): HTMLButtonElement {
  const b = el('button', ['mg-btn', `mg-btn--${opts.variant ?? 'secondary'}`, opts.className].filter(Boolean).join(' '));
  b.type = 'button';
  if (opts.ariaLabel) b.setAttribute('aria-label', opts.ariaLabel);
  if (opts.mg) b.dataset.mg = opts.mg;
  for (const c of Array.isArray(label) ? label : [label]) {
    if (c === null || c === undefined || c === false) continue;
    b.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  b.addEventListener('click', onClick);
  return b;
}

export function focusEl(node: HTMLElement | null | undefined): void {
  if (!node || !node.isConnected) return;
  node.focus({ preventScroll: true });
}

/** 키 이름(한글 자판에서도 같은 물리 키) */
export function keyIs(e: KeyboardEvent, code: string, ...keys: string[]): boolean {
  return e.code === code || keys.includes(e.key);
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
