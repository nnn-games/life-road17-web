// 6번 병해(blight)가 남기는 흔적(docs/scenes/02-staging.md 5절 6 병해 A·B·C). 같은 입력에 같은 결과(멱등).
// A 분무기와 빈 약병 셋(개구리 소리 없음은 8번 사건이 소리로 낸다), B 길가의 찬 자루와 이랑 빈자리, C 앞당긴 달력과 이웃 얼룩.
import { defineTraces } from '../api.ts';
import { drawCalendar, neighborStains, setStains } from '../events/blight.ts';
import { prep, showState, sub, surface } from '../events/b/kit.ts';
import { endingLook, SPOT } from '../events/b/spots.ts';

export const BLIGHT_SACKS: Readonly<Record<string, { count: number; rows: readonly number[]; x1: number }>> = {
  'trace.blight-sacks-seven': { count: 7, rows: [5, 6], x1: 3.3 },
  'trace.blight-sacks-three': { count: 3, rows: [6], x1: 0 },
};

export default defineTraces({
  ids: ['trace.sprayer', 'trace.blight-sacks-seven', 'trace.blight-sacks-three', 'trace.early-harvest'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    // 6 병해 흔적은 8번 장면까지 보이고 결말(희망·버팀·숨은) 열에는 없다. 멈춘 길은 그때 모습 그대로 둔다.
    if (endingLook(info)) return;
    const same = info.isNew && info.eventId === trace.eventId;
    const later = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.sprayer': {
        const g = prep(ctx.add('prop.sprayer', [...SPOT.sprayer], { rotY: 25 }));
        g.userData.id = 'trace.sprayer';
        const bottles = [0, 1, 2].map((i) => prep(ctx.add('prop.pesticide-bottle', [SPOT.sprayer[0] + 0.32 + i * 0.13, 0, SPOT.sprayer[2] + 0.18 - (i % 2) * 0.1], { rotY: i * 40 })));
        // 하나는 쓰러진 빈 병
        const last = bottles[2];
        if (last) {
          last.rotation.z = Math.PI / 2;
          last.position.y = 0.04;
        }
        if (same) await ctx.popIn(g, 0.2);
        else if (later) await Promise.all([g, ...bottles].map((o) => ctx.settle(o)));
        return;
      }
      case 'trace.blight-sacks-seven':
      case 'trace.blight-sacks-three': {
        const spec = BLIGHT_SACKS[trace.id]!;
        // 이랑 빈자리
        for (const r of spec.rows) farm.onions.removeRange(r, -3.3, spec.x1);
        const { x0, x1, z } = SPOT.sackPath;
        const step = spec.count > 1 ? (x1 - x0) / (spec.count - 1) : 0;
        const sacks = Array.from({ length: spec.count }, (_, i) => {
          const s = prep(ctx.add('prop.collect-sack', [x0 + step * i, 0, z + (i % 2) * 0.06], { rotY: -8 + i * 11, scale: 0.78 }));
          showState(s, 'full');
          s.userData.id = trace.id;
          return s;
        });
        if (same) {
          // 0.25 s 간격으로 하나씩
          for (const s of sacks) s.visible = false;
          for (const s of sacks) {
            ctx.signal('sfx.sack.fill', { pan: 0.7, gainDb: -6 });
            void ctx.popIn(s, 0.2);
            await ctx.wait(0.25);
          }
        } else if (later) await Promise.all(sacks.map((s) => ctx.settle(s)));
        return;
      }
      case 'trace.early-harvest': {
        const cal = prep(ctx.add('prop.harvest-calendar', [SPOT.postBoard[0], SPOT.postBoard[1] - 0.22, SPOT.postBoard[2]], { scale: 1.15 }));
        cal.userData.id = 'trace.early-harvest';
        const s = surface((r) => ctx.own(r), sub(cal, 'prop.harvest-calendar.page'), [232, 312]);
        if (s) drawCalendar(s, 9);
        const stains = ctx.add(neighborStains((r) => ctx.own(r)));
        setStains(stains, 1);
        if (later) await ctx.settle(cal);
        return;
      }
    }
  },
});
