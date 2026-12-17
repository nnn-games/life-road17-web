// 작은 DOM 도우미. 문자열은 항상 textContent로 넣는다(원고 문구를 HTML로 해석하지 않는다).

type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export interface ButtonOptions {
  readonly id?: string;
  readonly className?: string;
  readonly variant?: 'primary' | 'secondary' | 'quiet';
  readonly ariaLabel?: string;
}

/**
 * 단추. 잠금은 disabled 대신 aria-disabled로 둔다(초점과 화면 읽기에서 사라지지 않게).
 * 처리기는 aria-disabled="true"면 부르지 않는다.
 */
export function button(label: string | Node, onClick: (e: MouseEvent) => void, opts: ButtonOptions = {}): HTMLButtonElement {
  const b = el('button', ['lr-btn', `lr-btn--${opts.variant ?? 'secondary'}`, opts.className].filter(Boolean).join(' '));
  b.type = 'button';
  if (opts.id) b.id = opts.id;
  if (opts.ariaLabel) b.setAttribute('aria-label', opts.ariaLabel);
  b.append(label);
  b.addEventListener('click', (e) => {
    if (b.getAttribute('aria-disabled') === 'true') {
      e.preventDefault();
      return;
    }
    onClick(e);
  });
  return b;
}

export function setLocked(b: HTMLElement, locked: boolean): void {
  if (locked) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
}

export function heading(level: 1 | 2 | 3, className: string | null, text: string, id?: string): HTMLHeadingElement {
  const h = el(`h${level}` as 'h1' | 'h2' | 'h3', className, text);
  if (id) h.id = id;
  return h;
}

/** 초점을 옮긴다. 화면이 이동하지 않게 preventScroll */
/** 초점을 옮기고, 패널 안에서 가려져 있으면 그 패널만 넘겨 보이게 한다(바깥 화면은 움직이지 않는다). */
export function focusEl(node: HTMLElement | null | undefined): void {
  if (!node || !node.isConnected) return;
  node.focus({ preventScroll: true });
  revealInScroller(node);
}

/** 가장 가까운 스크롤 상자 안에서 요소가 보이도록 그 상자의 scrollTop만 조정한다. */
export function revealInScroller(node: HTMLElement, margin = 8): void {
  let p = node.parentElement;
  while (p && p !== document.body) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) {
      const box = p.getBoundingClientRect();
      const r = node.getBoundingClientRect();
      if (r.bottom > box.bottom - margin) p.scrollTop += Math.min(r.bottom - box.bottom + margin, r.top - box.top - margin);
      else if (r.top < box.top + margin) p.scrollTop -= box.top + margin - r.top;
      return;
    }
    p = p.parentElement;
  }
}

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (n) => !n.hidden && n.offsetParent !== null && !n.closest('[hidden],[inert]'),
  );
}

let uid = 0;
export function nextId(prefix: string): string {
  uid += 1;
  return `${prefix}-${uid}`;
}

/** 공개 에셋 경로를 문서 기준 절대 주소로 바꾼다(CSS 사용자 속성에서도 같은 곳을 가리키게). */
export function assetUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}assets/${path}`, document.baseURI).href;
}
