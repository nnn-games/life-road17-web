import { WebGLRenderer } from 'three';

/** 렌더러를 만들지 못한 이유. 화면의 문제 코드로도 보여 준다. */
export type RendererFailure = 'webgl2-unsupported' | 'context-creation-failed';

export type CreateResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: RendererFailure; detail: string };

/** 렌더러 생성 판단만 분리한 함수. 테스트에서는 create에 가짜 생성기를 넣는다. */
export function tryCreate<T>(hasWebGL2: boolean, create: () => T): CreateResult<T> {
  if (!hasWebGL2) {
    return { ok: false, reason: 'webgl2-unsupported', detail: 'WebGL2RenderingContext is not available' };
  }
  try {
    return { ok: true, value: create() };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: 'context-creation-failed', detail };
  }
}

export function createGameRenderer(canvas: HTMLCanvasElement, context?: WebGL2RenderingContext): CreateResult<WebGLRenderer> {
  return tryCreate(typeof WebGL2RenderingContext !== 'undefined', () => {
    // 그림자·후처리는 목표 기기에서 측정한 뒤 켠다.
    return context ? new WebGLRenderer({ canvas, context, antialias: true }) : new WebGLRenderer({ canvas, antialias: true });
  });
}
