// 소형 무대 stage.processing(숨은 결말: 선별장 벽과 가공실, 이름표 탁자, 병, 첫 상자). 하늘은 sky.dusk.
// 연출자는 사건 무대만 올리므로 결말 모듈(src/render/endings/secret.ts)이 buildProcessing으로 직접 세운다.
import type { Object3D } from 'three';
import { defineStage, type StageContext } from '../api.ts';
import type { Own } from '../events/b/kit.ts';
import { room } from '../events/b/room.ts';

export const PROCESSING_NODES = ['stage.disc', 'kit-processing.static', 'bld.processing-room', 'prop.label-table', 'prop.first-parcel'] as const;
export const PROCESSING_ASSETS = ['kit-stage', 'kit-processing', 'kit-villagers', 'kit-farm-life', 'ch.youth', 'ch.postman', 'prop.onion-sack'] as const;

export function buildProcessing(ctx: StageContext, own: Own): Object3D {
  return room(ctx, own, 'stage.processing', PROCESSING_NODES);
}

export default defineStage({
  id: 'stage.processing',
  assets: PROCESSING_ASSETS,
  release: ['kit-processing'],
  backEdge: -2.6,
  lamp: [0.35, 1.7, -0.9],
  build(ctx) {
    return buildProcessing(ctx, (r) => ctx.own(r));
  },
});
