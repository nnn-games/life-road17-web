// 7번 선별장 회의(sorting)가 남기는 흔적(docs/scenes/02-staging.md 5절 7A·7B·7C). 같은 입력에 같은 결과(멱등).
// 주 무대에서만 그린다(회의 무대의 끝 모습은 확정 연출이 남긴다). 7A 마을 띠 자루는 8번 장면과 결말, 7B·7C는 8번 장면까지.
// 10번 사무실의 회상(7A 봉투 주고받기, 7C 책상 위 명단)은 events/seed.ts가 그린다.
import { defineTraces } from '../api.ts';
import { mergeInstances, noShadow, prep, surface, sub } from '../events/b/kit.ts';
import { endingLook, SPOT } from '../events/b/spots.ts';
import { drawRosterSheet } from '../events/sorting.ts';

/** 7A 마을 띠 자루 셋(공동 선별장으로 나갈 자루) */
const COOP_SACKS = [
  [0, 0, 0, 10],
  [0.46, 0, 0.06, -14],
  [0.22, 0, -0.34, 32],
] as const;

export default defineTraces({
  ids: ['trace.coop-sorter', 'trace.private-crates', 'trace.meeting-board'],
  async apply(ctx, trace, info) {
    if (!ctx.farm) return;
    const later = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.coop-sorter': {
        const [x, , z] = SPOT.coopGoods;
        const items = COOP_SACKS.map(([dx, , dz, r]) => {
          const sack = prep(ctx.add('prop.onion-sack', [x + dx, 0, z + dz], { rotY: r }));
          const band = noShadow(prep(ctx.instance('prop.coop-band')));
          ctx.add(band, [0, 0, 0], { parent: sack });
          return sack;
        });
        if (later) await Promise.all(items.map((o) => ctx.settle(o)));
        // 내려앉은 뒤 자루 셋·띠 셋을 묶어 그린다(드로 콜 9 → 3).
        mergeInstances((r) => ctx.own(r), items, 'trace.coop-sorter');
        return;
      }
      case 'trace.private-crates': {
        if (endingLook(info)) return;
        const [x, , z] = SPOT.privateCrates;
        const boxes = [
          prep(ctx.add('prop.onion-box', [x, 0, z], { rotY: 8 })),
          prep(ctx.add('prop.onion-box', [x + 0.08, 0, z + 0.42], { rotY: -6 })),
          prep(ctx.add('prop.onion-box', [x + 0.03, 0.35, z + 0.02], { rotY: 14 })),
        ];
        if (later) await Promise.all(boxes.map((o) => ctx.settle(o)));
        mergeInstances((r) => ctx.own(r), boxes, 'trace.private-crates');
        return;
      }
      case 'trace.meeting-board': {
        if (endingLook(info)) return;
        // 창고 의자 왼쪽 끝에 세워 벽에 기댄 칠판 종이
        const board = prep(ctx.add('trace.meeting-board', [SPOT.meetingBoard[0], SPOT.meetingBoard[1] + 0.2, SPOT.meetingBoard[2]], { rotY: 6 }));
        board.rotation.x = Math.PI / 2 - 0.22;
        const s = surface((r) => ctx.own(r), board.userData.fallback ? null : (sub(board, 'trace.meeting-board') ?? board), [240, 336]);
        if (s) drawRosterSheet(s);
        if (later) await ctx.settle(board);
        return;
      }
    }
  },
});
