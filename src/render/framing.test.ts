import { describe, expect, it } from 'vitest';
import { cameraToScreen, frameOrtho, MIN_SAFE_FRACTION, NO_INSETS, overlapFraction, rectInside, safeRect, type Insets } from './framing.ts';
import { CAMERA_PRESETS } from './presets.ts';

/** 맞출 범위(rangeW × rangeH, 대상점 중심)가 화면에서 차지하는 사각형 */
function rangeRect(viewW: number, viewH: number, insets: Insets, rangeW: number, rangeH: number) {
  const f = frameOrtho(viewW, viewH, insets, rangeW, rangeH);
  const a = cameraToScreen(f, viewW, viewH, -rangeW / 2, rangeH / 2);
  const b = cameraToScreen(f, viewW, viewH, rangeW / 2, -rangeH / 2);
  return { frame: f, rect: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } };
}

// 실험실 ?insets= 프리셋과 앱이 실제로 보낸 값(1280×720 사건 화면 아래 패널, 390×844 휴대폰 패널)
const DESKTOP: Insets = { top: 56, right: 400, bottom: 24, left: 0 };
const DESKTOP_BOTTOM_PANEL: Insets = { top: 56, right: 0, bottom: 232, left: 0 };
const MOBILE: Insets = { top: 48, right: 0, bottom: 360, left: 0 };

describe('safeRect', () => {
  it('인셋이 없으면 화면 전체다', () => {
    expect(safeRect(1280, 720, NO_INSETS)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
  });

  it('인셋만큼 줄어든다', () => {
    expect(safeRect(1280, 720, DESKTOP)).toEqual({ x: 0, y: 56, width: 880, height: 640 });
  });

  it('패널이 화면 대부분을 덮어도 최소 비율은 남긴다(제목 카드가 아래 인셋 578 px를 보낸 경우)', () => {
    const r = safeRect(1280, 720, { top: 0, right: 0, bottom: 578, left: 0 });
    expect(r.height).toBeCloseTo(720 * MIN_SAFE_FRACTION.height);
    expect(r.y).toBe(0);
    const w = safeRect(390, 844, { top: 0, right: 300, bottom: 0, left: 0 });
    expect(w.width).toBeCloseTo(390 * MIN_SAFE_FRACTION.width);
  });

  it('잘못된 값(NaN·음수·무한)은 0으로 본다', () => {
    const r = safeRect(800, 600, { top: Number.NaN, right: -20, bottom: Number.POSITIVE_INFINITY, left: 10 });
    for (const v of Object.values(r)) expect(Number.isFinite(v)).toBe(true);
    expect(r.x).toBe(10);
  });
});

describe('frameOrtho', () => {
  it('인셋이 없으면 대상점이 화면 중앙이고 큰 쪽(묶이는 축)에 꼭 맞는다', () => {
    const f = frameOrtho(1280, 720, NO_INSETS, 10.6, 6.4);
    expect(f.left).toBeCloseTo(-f.right);
    expect(f.top).toBeCloseTo(-f.bottom);
    // 10.6/1280 < 6.4/720 이므로 세로가 묶인다
    expect(f.top - f.bottom).toBeCloseTo(6.4);
    expect(f.right - f.left).toBeGreaterThanOrEqual(10.6);
  });

  it('세로 화면에서는 가로가 묶이고 범위를 줄이지 않는다', () => {
    const f = frameOrtho(390, 844, NO_INSETS, 10.6, 6.4);
    expect(f.right - f.left).toBeCloseTo(10.6);
    expect(f.top - f.bottom).toBeGreaterThan(6.4);
  });

  it.each([
    ['1280×720 오른쪽 패널', 1280, 720, DESKTOP],
    ['1280×720 아래 패널', 1280, 720, DESKTOP_BOTTOM_PANEL],
    ['768×1024 아래 패널', 768, 1024, MOBILE],
    ['390×844 아래 패널', 390, 844, MOBILE],
    ['390×844 인셋 없음', 390, 844, NO_INSETS],
  ])('%s: 모든 카메라 프리셋의 범위가 안전 영역 안에 다 들어온다(K6)', (_label, w, h, insets) => {
    const safe = safeRect(w, h, insets);
    for (const cam of Object.values(CAMERA_PRESETS)) {
      const { rect } = rangeRect(w, h, insets, cam.width, cam.height);
      expect(rectInside(rect, safe, 0.75), `${cam.id}`).toBe(true);
      // 묶이는 축에서는 안전 영역을 거의 다 쓴다(지나치게 작지 않다)
      const fill = Math.max(rect.width / safe.width, rect.height / safe.height);
      expect(fill, `${cam.id}`).toBeGreaterThan(0.99);
    }
  });

  it('안전 영역 중심이 대상점(카메라 원점)의 화면 위치다', () => {
    const f = frameOrtho(390, 844, MOBILE, 10.6, 6.4);
    const c = cameraToScreen(f, 390, 844, 0, 0);
    expect(c.x).toBeCloseTo(f.safe.x + f.safe.width / 2);
    expect(c.y).toBeCloseTo(f.safe.y + f.safe.height / 2);
  });

  it('zoom 2는 같은 화면에 범위 절반을 담는다', () => {
    const a = frameOrtho(1280, 720, NO_INSETS, 10, 6);
    const b = frameOrtho(1280, 720, NO_INSETS, 10, 6, 2);
    expect(b.pxPerMeter).toBeCloseTo(a.pxPerMeter * 2);
  });

  it('범위·화면 값이 이상해도 유한한 절두체를 낸다', () => {
    const f = frameOrtho(0, Number.NaN, NO_INSETS, Number.NaN, 0, -1);
    for (const v of [f.left, f.right, f.top, f.bottom, f.pxPerMeter]) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('overlapFraction · rectInside', () => {
  it('겹친 넓이 비율을 a 기준으로 낸다', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(overlapFraction(a, { x: 5, y: 0, width: 10, height: 10 })).toBeCloseTo(0.5);
    expect(overlapFraction(a, { x: 20, y: 0, width: 5, height: 5 })).toBe(0);
    expect(overlapFraction({ x: 0, y: 0, width: 0, height: 4 }, a)).toBe(0);
  });

  it('허용 오차 안이면 안에 있다고 본다', () => {
    const b = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectInside({ x: -0.4, y: 0, width: 100, height: 100 }, b)).toBe(true);
    expect(rectInside({ x: -2, y: 0, width: 100, height: 100 }, b)).toBe(false);
  });
});
