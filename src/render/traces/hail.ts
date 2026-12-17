// 6번 우박(hail)이 남기는 흔적(docs/scenes/02-staging.md 5절 6 우박 A·B·C). 같은 입력에 같은 결과(멱등).
// 주 무대에서만 그린다. 확정 직후(같은 사건의 새 흔적)는 확정 연출이 이어지도록 나타나기, 나중에 처음 보이면 내려앉기.
import { defineTraces } from '../api.ts';
import { prep, sub } from '../events/b/kit.ts';
import { endingLook, SPOT, traceSlot } from '../events/b/spots.ts';
import type { PlantState } from '../onions.ts';
import { bootPrintLayers, drawBootPrints } from './hands.ts';

const TRIM_ROWS = [4, 5, 6, 7, 8] as const;

export default defineTraces({
  ids: ['trace.trimmed-leaves', 'trace.claim-papers', 'trace.damage-map'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    const same = info.isNew && info.eventId === trace.eventId;
    const later = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.trimmed-leaves': {
        // 결말(희망·버팀·숨은) 열에는 없다.
        if (endingLook(info)) return;
        // 6번 장면은 정리한 포기(onion.trimmed), 8번은 이랑 끝 잎 더미만(포기는 수확기)
        const slot = traceSlot(info);
        if (slot <= 6) {
          const rows: Record<number, PlantState> = {};
          for (const r of TRIM_ROWS) if (farm.onions.row(r) !== 'barley' && farm.onions.row(r) !== 'none') rows[r] = 'trimmed';
          farm.onions.set(rows);
        }
        const pile = prep(ctx.add('prop.leaf-pile', [...SPOT.leafPile], { rotY: 15, scale: slot <= 6 ? 1.0 : 0.8 }));
        pile.userData.id = 'trace.trimmed-leaves';
        if (same) await ctx.popIn(pile, 0.3);
        else if (later) await ctx.settle(pile);
        return;
      }
      case 'trace.claim-papers': {
        // 창고 앞벽의 서류 사본(세워 붙임)
        const copy = prep(ctx.add('prop.claim-form', [...SPOT.claimCopy], { scale: 1.1 }));
        copy.rotation.x = Math.PI / 2;
        copy.userData.id = 'trace.claim-papers';
        const corner = sub(copy, 'prop.claim-form.corner');
        if (corner) corner.rotation.x = -0.25;
        if (same || later) await ctx.popIn(copy, 0.25);
        return;
      }
      case 'trace.damage-map': {
        // 원두막 기둥의 지도. 사진 넷이 모두 붙어 있고 박경작 밭 사진이 맨 아래
        const map = prep(ctx.add('prop.neighbor-map', [SPOT.postBoard[0], SPOT.postBoard[1] - 0.225, SPOT.postBoard[2]]));
        map.userData.id = 'trace.damage-map';
        const photos = sub(map, 'prop.neighbor-map.photos');
        if (photos) {
          photos.visible = true;
          for (const c of photos.children) c.visible = true;
        }
        if (later) await ctx.settle(map);
        // 장화 자국 겹은 한 모듈만 그린다(traces/hands.ts 머리말): 3C도 4 서리 C도 없으면 여기서 8번 장면과 결말에 그린다.
        if (!ctx.hasTrace('trace.pumasi-boot-prints') && !ctx.hasTrace('trace.fleece-four-fields') && (info.ending || traceSlot(info) >= 8)) {
          const prints = await drawBootPrints(ctx, bootPrintLayers(ctx.hasTrace));
          if (prints && later) await ctx.settle(prints, 0.3);
        }
        return;
      }
    }
  },
});
