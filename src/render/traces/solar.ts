// 9번 밭을 빌려 달라는 말(solar)이 남기는 흔적(docs/scenes/02-staging.md 5절 9A·9B·9C). 같은 입력에 같은 결과(멱등).
// 9A 경계 말뚝: 결말(멈춘 길 포함)에서 동쪽 절반이 말뚝만 선 빈 흙. 9B 돌려준 명함: 무대에 그리지 않는다.
// 9C 게시판 쪽지 사본·청년 수첩: 결말에서 창고 의자 쪽. 9·10번 소형 무대에서는 사건 모듈의 끝 모습이 대신한다.
import { defineTraces } from '../api.ts';
import { mergeInstances, prep, showState, sub, surface } from '../events/b/kit.ts';
import { EAST_HALF, SPOT } from '../events/b/spots.ts';
import { drawNote, drawNotebookPage } from '../events/solar.ts';

export default defineTraces({
  ids: ['trace.boundary-stakes', 'trace.returned-card', 'trace.notice-board-note', 'trace.youth-notebook'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm || !info.ending) return;
    switch (trace.id) {
      case 'trace.boundary-stakes': {
        for (let r = 1; r <= 8; r++) farm.onions.removeRange(r, EAST_HALF.x0, EAST_HALF.x1);
        const stakes = SPOT.stakes.map(([x, z], i) => prep(ctx.add('prop.boundary-stake', [x, -0.15, z], { rotY: i * 23 })));
        // 말뚝 열 개를 한 번에 그린다(드로 콜 20 → 2).
        mergeInstances((r) => ctx.own(r), stakes, 'trace.boundary-stakes');
        return;
      }
      case 'trace.returned-card':
        return;
      case 'trace.notice-board-note': {
        const note = prep(ctx.add('prop.notice-note', [...SPOT.wallNote], { rotY: 4 }));
        note.userData.id = 'trace.notice-board-note';
        const s = surface((r) => ctx.own(r), note, [128, 160], { exclude: sub(note, 'prop.notice-note.pin') });
        if (s) drawNote(s);
        return;
      }
      case 'trace.youth-notebook': {
        const nb = prep(ctx.add('prop.youth-notebook', [...SPOT.benchNotebook], { rotY: 14, scale: 1.3 }));
        nb.userData.id = 'trace.youth-notebook';
        showState(nb, 'open');
        const s = surface((r) => ctx.own(r), sub(nb, 'prop.youth-notebook.open.page'), [110, 156]);
        if (s) drawNotebookPage(s, 1);
        return;
      }
    }
  },
});
