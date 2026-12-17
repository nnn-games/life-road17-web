import { describe, expect, it } from 'vitest';
import type { TargetScreenPosition } from '../render/index.ts';
import { CaptionGate, CAPTION_REPEAT_MS } from './captions.ts';
import { layoutMarkers, MARKER_SIZE } from './markers.ts';
import { revealCount } from './typewriter.ts';

const pos = (targetId: string, x: number, y: number, visible = true): TargetScreenPosition => ({
  targetId,
  x,
  y,
  width: 80,
  height: 80,
  occluded: 0,
  visible,
});

const B = { left: 0, top: 60, right: 1280, bottom: 480 };

describe('표식 배치', () => {
  it('안전 영역 안의 대상은 그 자리에 둔다', () => {
    const out = layoutMarkers([pos('e01.a', 300, 200), pos('e01.b', 640, 220), pos('e01.c', 980, 240)], B);
    expect(out.map((m) => [m.x, m.y, m.visible])).toEqual([
      [300, 200, true],
      [640, 220, true],
      [980, 240, true],
    ]);
  });

  it('패널 아래·HUD 위로 나간 대상은 안전 영역 가장자리로 끌어들인다', () => {
    const half = MARKER_SIZE / 2;
    const [a, b] = layoutMarkers([pos('a', 200, 600), pos('b', 1279, 10)], B);
    expect(a).toMatchObject({ x: 200, y: B.bottom - half, visible: true });
    expect(b).toMatchObject({ x: B.right - half, y: B.top + half, visible: true });
  });

  it('겹치는 표식은 가로로 벌려 44 px 대상이 서로 덮지 않게 한다', () => {
    const out = layoutMarkers([pos('a', 640, 300), pos('b', 650, 305), pos('c', 645, 310)], B);
    const xs = out.map((m) => m.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(MARKER_SIZE);
    for (const m of out) {
      expect(m.x).toBeGreaterThanOrEqual(B.left + MARKER_SIZE / 2);
      expect(m.x).toBeLessThanOrEqual(B.right - MARKER_SIZE / 2);
    }
  });

  it('보이지 않는 대상, 숫자가 아닌 위치, 표식보다 좁은 안전 영역은 숨긴다', () => {
    const out = layoutMarkers([pos('a', 300, 200, false), pos('b', Number.NaN, 200)], B);
    expect(out.map((m) => m.visible)).toEqual([false, false]);
    const tiny = layoutMarkers([pos('a', 300, 200)], { left: 0, top: 100, right: 1280, bottom: 120 });
    expect(tiny[0]?.visible).toBe(false);
  });
});

describe('자막 반복 막기', () => {
  it('같은 자막은 10 s 안에 다시 내지 않고, 다른 자막은 바로 낸다', () => {
    const g = new CaptionGate();
    expect(g.accept('hail-roof', 0)).toBe(true);
    expect(g.accept('hail-roof', CAPTION_REPEAT_MS - 1)).toBe(false);
    expect(g.accept('phone-ring', 100)).toBe(true);
    expect(g.accept('hail-roof', CAPTION_REPEAT_MS)).toBe(true);
  });
});

describe('글 나타내기', () => {
  it('속도별로 드러나는 글자 수가 다르고, 바로는 전체다', () => {
    expect(revealCount(1, 200, 'fast')).toBe(42);
    expect(revealCount(1, 200, 'slow')).toBe(16);
    expect(revealCount(0, 200, 'now')).toBe(200);
    expect(revealCount(100, 200, 'slow')).toBe(200);
    expect(revealCount(-1, 200, 'fast')).toBe(0);
  });
});
