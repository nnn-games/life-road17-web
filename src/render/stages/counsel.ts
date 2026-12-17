// 소형 무대 stage.counsel(9번 조합 상담실). 책상 (0, 0), 경계 말뚝 모형, 명함, 오른쪽 열린 칸의 회관 복도 게시판.
// 업체 사람·청년·박경작 자리는 사건(events/solar.ts)이 놓는다.
// 전등을 두지 않는다: 끼워 보기(tr.insert)로 주 무대를 비출 때 전등 점광원이 밭을 비추지 않게 한다(형광등 빛은 env.interior-dusk 반구광).
import { defineStage } from '../api.ts';
import { room } from '../events/b/room.ts';

export const COUNSEL_NODES = ['stage.disc', 'kit-counsel.static', 'prop.counsel-desk', 'prop.notice-board'] as const;

export default defineStage({
  id: 'stage.counsel',
  assets: ['kit-stage', 'kit-counsel', 'kit-villagers'],
  release: ['kit-counsel'],
  backEdge: -2.4,
  build(ctx) {
    return room(ctx, (r) => ctx.own(r), 'stage.counsel', COUNSEL_NODES);
  },
});
