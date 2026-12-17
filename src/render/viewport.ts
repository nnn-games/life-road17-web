// 렌더링 크기와 프레임 시간에 쓰는 순수 계산. DOM과 WebGL 없이 테스트한다.

/**
 * WebGLRenderer({ antialias: true }) 기본값과 같은 컨텍스트 속성. 앱이 three를 불러오기 전에 같은 캔버스에서
 * WebGL2를 확인하며 컨텍스트를 만들 때 쓴다(src/app/start.ts). 이 파일은 three를 가져오지 않는다.
 */
export const GAME_CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: false,
  depth: true,
  stencil: false,
  antialias: true,
  premultipliedAlpha: true,
  preserveDrawingBuffer: false,
  powerPreference: 'default',
  failIfMajorPerformanceCaveat: false,
};

/** 고해상도 화면의 픽셀 비율 상한. 목표 기기에서 측정한 뒤 조정한다. */
export const MAX_PIXEL_RATIO = 1.5;

/** 한 프레임에 반영할 최대 경과 시간(초). 탭 복귀나 멈춤 뒤 누적 갱신을 막는다. */
export const MAX_FRAME_DELTA = 0.1;

export function pixelRatioFor(devicePixelRatio: number, cap: number = MAX_PIXEL_RATIO): number {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) return 1;
  return Math.min(devicePixelRatio, cap);
}

export function clampDelta(seconds: number, max: number = MAX_FRAME_DELTA): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(seconds, max);
}

export interface OrthoFrustum {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * 카메라에서 본 무대 영역(stageWidth × stageHeight)이 화면 비율과 관계없이 모두 보이도록
 * 직교 카메라의 절두체를 정한다. 넓은 화면은 좌우, 좁은 화면은 위아래로 여백이 생긴다.
 */
export function fitOrthoFrustum(aspect: number, stageWidth: number, stageHeight: number): OrthoFrustum {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfHeight = Math.max(stageHeight, stageWidth / safeAspect) / 2;
  const halfWidth = halfHeight * safeAspect;
  return { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight };
}
