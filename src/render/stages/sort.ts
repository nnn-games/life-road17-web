// 소형 무대 stage.sort(양파 고르기: 조합 선별장 벽 앞 선별대). docs/scenes/02-staging.md 3절 '양파 고르기'.
// 일 창 모듈(src/render/windows/work.ts)이 buildSort로 세운다. 내려놓는 점 (0, 0.95, 0.1), 자루 (−0.9, 0, 0.5), 상자 (0.9, 0, 0.5).
// 7번 결정 전이므로 공동 선별 참여를 암시하는 물건(마을 띠·칠판 글씨)은 두지 않는다.
import type { Object3D } from 'three';
import { defineStage, type StageContext } from '../api.ts';
import { doll } from '../events/b/npc.ts';
import { type Own, sub } from '../events/b/kit.ts';
import { room } from '../events/b/room.ts';

export const SORT_NODES = ['stage.disc', 'stage.sort.wall', 'prop.sort-table', 'prop.onion-sack-open', 'prop.reject-crate', 'prop.invoice'] as const;
export const SORT_ASSETS = ['kit-stage', 'kit-sort', 'kit-villagers', 'prop.onion-sack'] as const;
export const SORT_DROP = [0, 0.95, 0.1] as const;
export const SACK_MOUTH = [-0.9, 0.55, 0.5] as const;
export const CRATE_MOUTH = [0.9, 0.3, 0.5] as const;
/** 옆 선별대 일꾼 자리(stage.sort.wall extras.workers) */
const WORKERS: readonly (readonly [number, number, number, number])[] = [
  [1.05, 0, -0.45, 180],
  [1.65, 0, -0.45, 180],
];

export function buildSort(ctx: StageContext, own: Own): Object3D {
  const root = room(ctx, own, 'stage.sort', SORT_NODES);
  const wall = sub(root, 'stage.sort.wall');
  const raw = wall?.userData.workers as number[] | undefined;
  const spots = raw && raw.length >= 8 ? [raw.slice(0, 4), raw.slice(4, 8)] : WORKERS;
  spots.forEach((w, i) => {
    const d = doll(ctx, 'npc.worker', [w[0] ?? 0, w[1] ?? 0, w[2] ?? 0], w[3] ?? 180, { variant: i === 0 ? 'a' : 'b', parent: root });
    d.name = `sort.worker.${i + 1}`;
  });
  // 송장은 끝날 때 밀려 나온다.
  const invoice = sub(root, 'prop.invoice');
  if (invoice) invoice.visible = false;
  return root;
}

export default defineStage({
  id: 'stage.sort',
  assets: SORT_ASSETS,
  backEdge: -1.4,
  lamp: [0, 2.1, 0.2],
  build(ctx) {
    return buildSort(ctx, (r) => ctx.own(r));
  },
});
