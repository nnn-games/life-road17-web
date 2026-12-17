// 1번 사건(plant)이 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 1A·1B·1C).
// 같은 입력에 같은 결과(멱등). 주 무대에서만 그리며 다른 무대의 회상은 그 사건 모듈이 맡는다.
import { defineTraces } from '../api.ts';
import { barleyStageOfSlot, compostScaleOfSlot, neighborWindowClosed } from '../baseline.ts';
import { barleyShape } from '../onions.ts';

const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export default defineTraces({
  ids: ['trace.fertilizer-empty-sacks', 'trace.compost-heap', 'trace.neighbor-window-closed', 'trace.barley-rows'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    // 1번 확정 연출이 직접 보여 준 흔적은 그대로 두고, 나중에 처음 보이는 흔적만 내려앉힌다.
    const animate = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.fertilizer-empty-sacks': {
        // 창고 앞 (−4.6, −1.2) 빈 포대 묶음
        const sacks = ctx.add('trace.fertilizer-empty-sacks', [-4.6, 0, -1.2], { rotY: 18 });
        sacks.userData.id = 'trace.fertilizer-empty-sacks';
        if (info.isNew && info.eventId === trace.eventId) await ctx.popIn(sacks, 0.25);
        else if (animate) await ctx.settle(sacks);
        return;
      }
      case 'trace.compost-heap': {
        // spot.compost 퇴비 더미(3번 0.85 → 8번 0.6)와 퇴비 흙
        const heap = ctx.add('prop.compost', [1.2, 0, -2.6], { rotY: -10, scale: compostScaleOfSlot(info.ending ? 8 : info.slot) });
        heap.userData.id = 'trace.compost-heap';
        if (!info.ending) farm.setSoil(Object.fromEntries(ALL_ROWS.map((r) => [r, 'rich'])));
        if (animate) await ctx.settle(heap);
        return;
      }
      case 'trace.neighbor-window-closed': {
        // 3C(품앗이) 확정에서 열리고 6번부터는 늘 열림. 결말에는 열려 있다.
        const closed = !info.ending && neighborWindowClosed(info.slot, ctx.hasTrace('trace.pumasi-boot-prints'));
        await farm.setWindowClosed(closed, null);
        return;
      }
      case 'trace.barley-rows': {
        if (info.ending) {
          // 결말: 보리를 갈아 넣은 검은 흙
          farm.setSoil({ 1: 'rich', 2: 'rich', 3: 'rich' });
          return;
        }
        farm.onions.setShape('barley', barleyShape(barleyStageOfSlot(info.slot)));
        farm.onions.set({ 1: 'barley', 2: 'barley', 3: 'barley' });
        return;
      }
    }
  },
});
