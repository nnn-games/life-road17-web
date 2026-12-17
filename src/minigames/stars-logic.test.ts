import { describe, expect, it } from 'vitest';
import { getStory } from '../data/index.ts';
import { restReward } from '../game/windows.ts';
import {
  fitStarField,
  hitStar,
  nearestInDirection,
  STAR_HIT_RADIUS,
  STAR_HIT_RADIUS_EASY,
  STAR_LAYOUT,
  starPositions,
  StarsRound,
} from './stars-logic.ts';

const story = getStory(2);

describe('별 배치', () => {
  it('연출 명세의 정규 좌표 7개를 그대로 쓴다', () => {
    expect(STAR_LAYOUT).toEqual([
      { u: 0.5, v: 0.9 },
      { u: 0.4, v: 0.68 },
      { u: 0.28, v: 0.46 },
      { u: 0.36, v: 0.22 },
      { u: 0.64, v: 0.22 },
      { u: 0.72, v: 0.46 },
      { u: 0.6, v: 0.68 },
    ]);
    expect(story.rest.stars).toBe(7);
  });

  it('v는 위가 1이다(별 1이 가장 위)', () => {
    const pts = starPositions({ x: 100, y: 50, width: 400, height: 300 });
    expect(pts[0]).toEqual({ x: 300, y: 50 + 0.1 * 300 });
    const ys = pts.map((p) => p.y);
    expect(Math.min(...ys)).toBe(pts[0]?.y);
  });

  it('너무 넓은 하늘은 가운데에서 가로세로 비를 맞추고 여백을 둔다', () => {
    const f = fitStarField({ x: 0, y: 0, width: 1200, height: 400 }, 30);
    expect(f.height).toBe(340);
    expect(f.width).toBeCloseTo(340 * 1.6);
    expect(f.x + f.width / 2).toBeCloseTo(600);
    const tall = fitStarField({ x: 0, y: 0, width: 360, height: 700 }, 30);
    expect(tall.width).toBe(300);
    expect(tall.height).toBeCloseTo(300 / 0.8);
  });

  it('판정 반지름은 44 px 이상(쉬움은 더 넓다)', () => {
    expect(STAR_HIT_RADIUS).toBeGreaterThanOrEqual(44);
    expect(STAR_HIT_RADIUS_EASY).toBeGreaterThan(STAR_HIT_RADIUS);
  });

  it('반지름 안의 가장 가까운 별을 고르고, 밖이면 null', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ];
    expect(hitStar(pts, { x: 43, y: 0 }, 44)).toBe(0);
    expect(hitStar(pts, { x: 57, y: 0 }, 44)).toBe(1);
    expect(hitStar(pts, { x: 50, y: 30 }, 44)).toBeNull();
    expect(hitStar(pts, { x: 0, y: 44 }, 44)).toBe(0);
    expect(hitStar(pts, { x: 0, y: 44.5 }, 44)).toBeNull();
  });

  it('390×844 크기의 하늘에서도 별 사이가 판정 반지름의 1.5배 이상 떨어진다(겹치는 곳은 가까운 별)', () => {
    const field = fitStarField({ x: 0, y: 60, width: 390, height: 520 }, 24);
    const pts = starPositions(field);
    let min = Infinity;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot((pts[i]?.x ?? 0) - (pts[j]?.x ?? 0), (pts[i]?.y ?? 0) - (pts[j]?.y ?? 0)));
    expect(min).toBeGreaterThan(STAR_HIT_RADIUS * 1.5);
  });

  it('방향키는 그 방향의 가까운 별로, 없으면 번호 차례로 옮긴다', () => {
    const pts = starPositions({ x: 0, y: 0, width: 400, height: 400 });
    // 별 1(위 가운데)에서 아래로 → 별 2 또는 7(가까운 쪽)
    expect([1, 6]).toContain(nearestInDirection(pts, 0, 'down'));
    // 별 4(왼쪽 아래)에서 오른쪽 → 별 5
    expect(nearestInDirection(pts, 3, 'right')).toBe(4);
    // 별 5에서 왼쪽 → 별 4
    expect(nearestInDirection(pts, 4, 'left')).toBe(3);
    // 별 1에서 위로는 별이 없다 → 이전 번호(되돌아 7)
    expect(nearestInDirection(pts, 0, 'up')).toBe(6);
    // 모든 별에 방향키로 닿는다
    const reach = new Set<number>([0]);
    for (let k = 0; k < 20; k++)
      for (const i of [...reach]) for (const d of ['left', 'right', 'up', 'down'] as const) reach.add(nearestInDirection(pts, i, d));
    expect(reach.size).toBe(7);
  });
});

describe('별 잇기 진행과 성취율', () => {
  it('번호 차례대로 이으면 틀린 횟수 0, 성취율 1, 쉼 보상 3 + 5', () => {
    const r = new StarsRound(7);
    for (let i = 0; i < 7; i++) {
      const p = r.pick(i);
      expect(p).toMatchObject({ kind: 'link', index: i, from: i === 0 ? null : i - 1, linked: i + 1, done: i === 6 });
    }
    expect(r.done).toBe(true);
    expect(r.next).toBeNull();
    expect(r.misses).toBe(0);
    expect(r.accuracy(story)).toBe(1);
    expect(restReward(r.accuracy(story))).toBe(8);
  });

  it('차례가 아닌 별은 틀린 횟수 +1이고 진행은 그대로다', () => {
    const r = new StarsRound(7);
    expect(r.pick(3)).toEqual({ kind: 'miss', index: 3, next: 0 });
    expect(r.linked).toBe(0);
    expect(r.pick(0).kind).toBe('link');
    expect(r.pick(5)).toEqual({ kind: 'miss', index: 5, next: 1 });
    expect(r.misses).toBe(2);
    expect(r.accuracy(story)).toBeCloseTo(0.8);
  });

  it('이미 이은 별·범위 밖 번호는 아무 일도 없다(틀린 횟수 그대로)', () => {
    const r = new StarsRound(7);
    r.pick(0);
    r.pick(1);
    expect(r.pick(0)).toEqual({ kind: 'none', index: 0 });
    expect(r.pick(1)).toEqual({ kind: 'none', index: 1 });
    expect(r.pick(-1).kind).toBe('none');
    expect(r.pick(7).kind).toBe('none');
    expect(r.pick(1.5).kind).toBe('none');
    expect(r.misses).toBe(0);
  });

  it('성취율 = max(0.5, 1 − 틀린 횟수 × 0.1)', () => {
    const r = new StarsRound(7);
    const expected = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.5, 0.5];
    expected.forEach((acc, misses) => {
      expect(r.accuracy(story)).toBeCloseTo(acc);
      if (misses < expected.length - 1) r.pick(6);
    });
    expect(r.misses).toBe(7);
  });

  it('다 이은 뒤에는 더 세지 않는다', () => {
    const r = new StarsRound(7);
    for (let i = 0; i < 7; i++) r.pick(i);
    expect(r.pick(3)).toEqual({ kind: 'none', index: 3 });
    expect(r.misses).toBe(0);
  });
});
