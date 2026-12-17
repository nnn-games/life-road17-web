// 직교 카메라 프레이밍 계산. UI가 덮는 가장자리(insets)를 뺀 안전 영역에 맞출 범위가 다 들어오게 한다.
// docs/scenes/02-staging.md '카메라 프리셋': 폭과 높이 중 큰 쪽에 맞추고, 좁은 화면에서는 범위를 줄이지 않고
// 중심을 패널 위로 올린다(setViewOffset과 같은 비대칭 절두체). DOM·three 없이 시험한다.

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FrameResult {
  /** 카메라 공간 절두체(m). 대상점이 원점이다. */
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** 1 m가 차지하는 CSS px */
  readonly pxPerMeter: number;
  /** 실제로 쓴 안전 영역(CSS px, 캔버스 왼쪽 위 기준) */
  readonly safe: Rect;
}

/** 안전 영역이 이보다 작아지면 인셋을 무시하고 이 비율까지는 확보한다(가로 0.5, 세로 0.34). */
export const MIN_SAFE_FRACTION = { width: 0.5, height: 0.34 } as const;

function finite(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

/** 인셋을 뺀 안전 영역. 너무 작으면 최소 비율을 보장하도록 패널 쪽으로 넓힌다. */
export function safeRect(viewW: number, viewH: number, insets: Insets): Rect {
  const w = Math.max(1, finite(viewW, 1));
  const h = Math.max(1, finite(viewH, 1));
  const l = Math.max(0, finite(insets.left, 0));
  const r = Math.max(0, finite(insets.right, 0));
  const t = Math.max(0, finite(insets.top, 0));
  const b = Math.max(0, finite(insets.bottom, 0));
  let x = Math.min(l, w);
  let width = Math.max(0, w - l - r);
  const minW = w * MIN_SAFE_FRACTION.width;
  if (width < minW) {
    // 좌우 인셋 비율대로 줄여 최소 폭을 맞춘다.
    const over = minW - width;
    const total = l + r || 1;
    x = Math.max(0, l - (over * l) / total);
    width = minW;
  }
  let y = Math.min(t, h);
  let height = Math.max(0, h - t - b);
  const minH = h * MIN_SAFE_FRACTION.height;
  if (height < minH) {
    const over = minH - height;
    const total = t + b || 1;
    y = Math.max(0, t - (over * t) / total);
    height = minH;
  }
  return { x, y, width, height };
}

/**
 * 맞출 범위(rangeW × rangeH m)가 안전 영역 안에 다 들어오는 절두체.
 * zoom은 1보다 크면 확대(범위를 그만큼 줄여 맞춤)다. 전환 보간에 쓴다.
 */
export function frameOrtho(viewW: number, viewH: number, insets: Insets, rangeW: number, rangeH: number, zoom = 1): FrameResult {
  const w = Math.max(1, finite(viewW, 1));
  const h = Math.max(1, finite(viewH, 1));
  const safe = safeRect(w, h, insets);
  const z = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const rw = Math.max(0.01, finite(rangeW, 1)) / z;
  const rh = Math.max(0.01, finite(rangeH, 1)) / z;
  // 1 px가 차지하는 m. 큰 쪽에 맞춘다(contain).
  const mPerPx = Math.max(rw / safe.width, rh / safe.height);
  const cx = safe.x + safe.width / 2;
  const cy = safe.y + safe.height / 2;
  return {
    left: -cx * mPerPx,
    right: (w - cx) * mPerPx,
    top: cy * mPerPx,
    bottom: -(h - cy) * mPerPx,
    pxPerMeter: 1 / mPerPx,
    safe,
  };
}

/** 카메라 공간 좌표(m, 대상점 원점, x 오른쪽 y 위)를 CSS px로 바꾼다. */
export function cameraToScreen(frame: FrameResult, viewW: number, viewH: number, cx: number, cy: number): { x: number; y: number } {
  const x = ((cx - frame.left) / (frame.right - frame.left)) * viewW;
  const y = ((frame.top - cy) / (frame.top - frame.bottom)) * viewH;
  return { x, y };
}

/** 두 사각형이 겹치는 넓이 비율(a 기준, 0~1) */
export function overlapFraction(a: Rect, b: Rect): number {
  const area = a.width * a.height;
  if (area <= 0) return 0;
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / area;
}

/** a가 b 안에 완전히 들어 있는지 */
export function rectInside(a: Rect, b: Rect, tolerance = 0.5): boolean {
  return a.x >= b.x - tolerance && a.y >= b.y - tolerance && a.x + a.width <= b.x + b.width + tolerance && a.y + a.height <= b.y + b.height + tolerance;
}
