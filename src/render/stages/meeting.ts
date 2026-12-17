// 소형 무대 stage.meeting(7번 선별장 회의, docs/scenes/02-staging.md 1절 '소형 무대').
// 뒷벽·왼벽, 긴 탁자 (0, −0.2), 의자, 종이컵 8. 선별기·분담금 통·칠판·인형은 사건(events/sorting.ts)이 놓는다.
import { defineStage } from '../api.ts';
import { room } from '../events/b/room.ts';

export const MEETING_NODES = ['stage.disc', 'kit-meeting.static', 'kit-meeting.furniture', 'prop.meeting-table', 'prop.paper-cup', 'prop.stool'] as const;

export default defineStage({
  id: 'stage.meeting',
  assets: ['kit-stage', 'kit-meeting', 'kit-villagers'],
  release: ['kit-meeting'],
  backEdge: -2.4,
  // 탁자 위 형광등(env.interior-warm lamps 0.6)
  lamp: [0.2, 2.25, -0.3],
  build(ctx) {
    return room(ctx, (r) => ctx.own(r), 'stage.meeting', MEETING_NODES);
  },
});
