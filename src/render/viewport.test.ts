import { describe, expect, it } from 'vitest';
import { clampDelta, fitOrthoFrustum, MAX_FRAME_DELTA, MAX_PIXEL_RATIO, pixelRatioFor } from './viewport.ts';

describe('pixelRatioFor', () => {
  it('고해상도 화면은 상한으로 제한한다', () => {
    expect(pixelRatioFor(2)).toBe(MAX_PIXEL_RATIO);
    expect(pixelRatioFor(3, 1.25)).toBe(1.25);
  });
  it('상한 이하의 값은 그대로 쓴다', () => {
    expect(pixelRatioFor(1)).toBe(1);
    expect(pixelRatioFor(1.25)).toBe(1.25);
  });
  it('잘못된 값은 1로 둔다', () => {
    expect(pixelRatioFor(Number.NaN)).toBe(1);
    expect(pixelRatioFor(0)).toBe(1);
    expect(pixelRatioFor(-2)).toBe(1);
  });
});

describe('clampDelta', () => {
  it('멈춤이나 탭 복귀 뒤의 큰 간격을 상한으로 줄인다', () => {
    expect(clampDelta(3)).toBe(MAX_FRAME_DELTA);
  });
  it('음수·NaN·무한대는 0으로 둔다', () => {
    expect(clampDelta(-0.016)).toBe(0);
    expect(clampDelta(Number.NaN)).toBe(0);
    expect(clampDelta(Number.POSITIVE_INFINITY)).toBe(0);
  });
  it('보통 프레임 간격은 그대로 쓴다', () => {
    expect(clampDelta(1 / 60)).toBeCloseTo(1 / 60);
  });
});

describe('fitOrthoFrustum', () => {
  const W = 7.5;
  const H = 5;
  const size = (f: ReturnType<typeof fitOrthoFrustum>) => ({ w: f.right - f.left, h: f.top - f.bottom });

  it.each([
    ['가로 16:9', 16 / 9],
    ['태블릿 가로 4:3', 4 / 3],
    ['태블릿 세로 3:4', 3 / 4],
    ['휴대전화 세로 9:19.5', 9 / 19.5],
    ['정사각형', 1],
  ])('%s 화면에서도 무대 전체가 들어온다', (_name, aspect) => {
    const { w, h } = size(fitOrthoFrustum(aspect, W, H));
    expect(w).toBeGreaterThanOrEqual(W - 1e-9);
    expect(h).toBeGreaterThanOrEqual(H - 1e-9);
    expect(w / h).toBeCloseTo(aspect);
  });

  it('무대 비율보다 넓은 화면은 높이를, 좁은 화면은 너비를 맞춘다', () => {
    expect(size(fitOrthoFrustum(16 / 9, W, H)).h).toBeCloseTo(H);
    expect(size(fitOrthoFrustum(3 / 4, W, H)).w).toBeCloseTo(W);
  });

  it('중심이 원점에 있다', () => {
    const f = fitOrthoFrustum(1.6, W, H);
    expect(f.left + f.right).toBeCloseTo(0);
    expect(f.top + f.bottom).toBeCloseTo(0);
  });

  it('비율 값이 잘못되면 1로 계산한다', () => {
    expect(fitOrthoFrustum(Number.NaN, W, H)).toEqual(fitOrthoFrustum(1, W, H));
    expect(fitOrthoFrustum(0, W, H)).toEqual(fitOrthoFrustum(1, W, H));
  });
});
