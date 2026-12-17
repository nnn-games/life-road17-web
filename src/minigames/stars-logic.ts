// 원두막의 밤(별 잇기) 진행 규칙(DOM 없음). 별 배치, 누른 점 판정, 다음 별 차례, 성취율을 정한다.
import type { StoryData } from '../data/types.ts';
import { starsAccuracy } from '../game/windows.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 하늘 안전 영역의 정규 좌표(u 오른쪽, v 위). 양파 모양 1→7(연출 명세 3절) */
export const STAR_LAYOUT: readonly { readonly u: number; readonly v: number }[] = [
  { u: 0.5, v: 0.9 },
  { u: 0.4, v: 0.68 },
  { u: 0.28, v: 0.46 },
  { u: 0.36, v: 0.22 },
  { u: 0.64, v: 0.22 },
  { u: 0.72, v: 0.46 },
  { u: 0.6, v: 0.68 },
];

/** 판정 반지름(px). 별 중심에서 이 거리 안이면 그 별을 누른 것이다(가장 가까운 별). */
export const STAR_HIT_RADIUS = 44;
/** 쉬움에서 넓힌 판정 반지름(px) */
export const STAR_HIT_RADIUS_EASY = 60;
/** 끌기 중 다음 별을 지나며 바로 잇는 반지름 비율 */
export const STAR_PASS_RATIO = 0.7;

/**
 * 별을 놓을 영역. 하늘 영역이 너무 넓거나 좁으면 양파 모양이 눌리지 않게 가운데에서 가로세로 비를 [minAspect, maxAspect]로 맞추고,
 * 별 단추가 잘리지 않게 pad만큼 안쪽으로 들인다.
 */
export function fitStarField(sky: Rect, pad = 32, minAspect = 0.8, maxAspect = 1.6): Rect {
  const x0 = sky.x + pad;
  const y0 = sky.y + pad;
  const w0 = Math.max(1, sky.width - pad * 2);
  const h0 = Math.max(1, sky.height - pad * 2);
  let w = w0;
  let h = h0;
  if (w / h > maxAspect) w = h * maxAspect;
  else if (w / h < minAspect) h = w / minAspect;
  return { x: x0 + (w0 - w) / 2, y: y0 + (h0 - h) / 2, width: w, height: h };
}

/** 정규 좌표를 화면 좌표로(v는 위가 1) */
export function starPositions(field: Rect, layout = STAR_LAYOUT): Point[] {
  return layout.map(({ u, v }) => ({ x: field.x + u * field.width, y: field.y + (1 - v) * field.height }));
}

/** p에서 radius 안의 가장 가까운 별. 없으면 null */
export function hitStar(points: readonly Point[], p: Point, radius: number): number | null {
  let best = -1;
  let bestD = Infinity;
  const r = Math.max(0, radius);
  for (let i = 0; i < points.length; i++) {
    const q = points[i] as Point;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= r && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best >= 0 ? best : null;
}

export type StarDirection = 'left' | 'right' | 'up' | 'down';

/**
 * 방향키 초점 이동. 그 방향 ±60° 안에서 각도 차이를 덜 들인 가장 가까운 별로 간다.
 * 그 방향에 별이 없으면 번호 차례(→·↓ 다음, ←·↑ 이전, 끝에서 되돌아감)로 간다.
 */
export function nearestInDirection(points: readonly Point[], from: number, dir: StarDirection): number {
  const n = points.length;
  const o = points[from];
  if (!o || n < 2) return from;
  const want = dir === 'left' ? Math.PI : dir === 'right' ? 0 : dir === 'up' ? -Math.PI / 2 : Math.PI / 2;
  let best = -1;
  let bestScore = Infinity;
  points.forEach((q, i) => {
    if (i === from) return;
    const dx = q.x - o.x;
    const dy = q.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    let diff = Math.abs(Math.atan2(dy, dx) - want);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff > Math.PI / 3) return;
    const score = d * (1 + diff * 1.5);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  if (best >= 0) return best;
  const step = dir === 'right' || dir === 'down' ? 1 : -1;
  return (from + step + n) % n;
}

export type StarPick =
  /** 다음 별을 이었다. linked는 이은 별 수, from은 앞 별(첫 별이면 null) */
  | { readonly kind: 'link'; readonly index: number; readonly from: number | null; readonly linked: number; readonly done: boolean }
  /** 차례가 아닌 별을 눌렀다(틀린 횟수 +1) */
  | { readonly kind: 'miss'; readonly index: number; readonly next: number }
  /** 이미 이은 별이나 범위 밖. 아무 일도 없다. */
  | { readonly kind: 'none'; readonly index: number };

/** 별 잇기 한 판. 별 번호는 0부터, 화면 글자는 +1 */
export class StarsRound {
  readonly total: number;
  private linkedValue = 0;
  private missValue = 0;

  constructor(total: number) {
    this.total = Math.max(1, Math.floor(total));
  }

  /** 다음에 이을 별(0부터). 다 이었으면 null */
  get next(): number | null {
    return this.linkedValue < this.total ? this.linkedValue : null;
  }
  /** 마지막으로 이은 별. 없으면 null */
  get last(): number | null {
    return this.linkedValue > 0 ? this.linkedValue - 1 : null;
  }
  get linked(): number {
    return this.linkedValue;
  }
  get misses(): number {
    return this.missValue;
  }
  get done(): boolean {
    return this.linkedValue >= this.total;
  }
  isLinked(index: number): boolean {
    return index >= 0 && index < this.linkedValue;
  }

  pick(index: number): StarPick {
    if (this.done || !Number.isInteger(index) || index < 0 || index >= this.total) return { kind: 'none', index };
    if (index < this.linkedValue) return { kind: 'none', index };
    if (index === this.linkedValue) {
      const from = this.last;
      this.linkedValue++;
      return { kind: 'link', index, from, linked: this.linkedValue, done: this.done };
    }
    this.missValue++;
    return { kind: 'miss', index, next: this.linkedValue };
  }

  /** 성취율 = max(0.5, 1 − 틀린 횟수 × 0.1)(이야기 데이터 rest.minAccuracy·missPenalty) */
  accuracy(story: StoryData): number {
    return starsAccuracy(this.missValue, story);
  }
}
