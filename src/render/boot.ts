// 무대 묶음의 지연 진입점. 앱(src/app/start.ts)이 화면·타이틀을 먼저 띄운 뒤 동적 import로 불러온다.
// three.js·GLTFLoader·연출 모듈은 모두 이 묶음에 들어가 첫 JS 전송량에서 빠진다(평가 지침 성능 예산).
import type { WebGLRenderer } from 'three';
import type { StageSoundSink } from '../app/contracts.ts';
import { createStageDirector, type RenderableStageDirector } from './index.ts';
import { createGameRenderer, type RendererFailure } from './renderer.ts';

export interface StageBootOptions {
  readonly canvas: HTMLCanvasElement;
  /** 앱이 미리 확인하며 만든 WebGL2 컨텍스트(같은 캔버스). 없으면 렌더러가 만든다. */
  readonly context?: WebGL2RenderingContext | null;
  readonly assetBase: string;
  readonly sound: StageSoundSink;
}

export type StageBootResult =
  | { readonly ok: true; readonly renderer: WebGLRenderer; readonly stage: RenderableStageDirector }
  | { readonly ok: false; readonly reason: RendererFailure | 'stage-init-failed'; readonly detail: string };

export function bootStage(opts: StageBootOptions): StageBootResult {
  const created = createGameRenderer(opts.canvas, opts.context ?? undefined);
  if (!created.ok) return created;
  const renderer = created.value;
  try {
    const stage = createStageDirector({ renderer, canvas: opts.canvas, assetBase: opts.assetBase, sound: opts.sound });
    return { ok: true, renderer, stage };
  } catch (error) {
    renderer.dispose();
    return { ok: false, reason: 'stage-init-failed', detail: error instanceof Error ? error.message : String(error) };
  }
}
