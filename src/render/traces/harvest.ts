// 8번 갈아엎으라는 밭(harvest)이 남기는 흔적(docs/scenes/02-staging.md 5절 8A·8B·8C). 같은 입력에 같은 결과(멱등).
// 주 무대에서만 그린다. 8번 확정 직후와 결말(멈춘 길은 그때 모습)에서 보인다.
// 밭 노드(저장고 문)는 바꾸지 않고 흔적 층에 열린 문 복제와 문간 판을 둔다(다음 판에 남지 않게).
import { defineTraces } from '../api.ts';
import { mergeInstances, noShadow, prep, sub } from '../events/b/kit.ts';
import { SPOT } from '../events/b/spots.ts';
import { billSpots, jarTable, openStoreDoor, parcels, plowRows, STORE_OPEN, TIRE_Z, tireStrip } from '../events/harvest.ts';
import type { PlantState } from '../onions.ts';

export default defineTraces({
  ids: ['trace.plowed-under-rows', 'trace.storage-opened', 'trace.storage-power-bills', 'trace.processing-pots'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    const own = <T extends { dispose(): void }>(r: T): T => ctx.own(r);
    const later = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.plowed-under-rows': {
        // 묻힌 이랑(soil.buried)과 바퀴 골 넷. 8번 장면에서는 포기가 없다(결말의 모종은 결말 연출이 심는다).
        const rows = plowRows(ctx);
        if (!info.ending) farm.onions.set(Object.fromEntries(rows.map((r) => [r, 'none' as PlantState])));
        farm.setSoil(Object.fromEntries(rows.map((r) => [r, 'buried' as const])));
        // 네 줄이 기하·재질 하나를 함께 쓰고, 놓인 뒤에는 한 번에 그린다.
        const first = tireStrip(ctx, own, TIRE_Z[0]);
        const strips = TIRE_Z.map((z, i) => {
          const s = i === 0 ? first : first.clone();
          s.position.z = z;
          s.userData.id = 'trace.plowed-under-rows';
          ctx.add(s);
          return s;
        });
        if (later) await Promise.all(strips.map((s) => ctx.popIn(s, 0.3)));
        mergeInstances(own, strips, 'trace.plowed-under-rows');
        return;
      }
      case 'trace.storage-opened': {
        const opened = openStoreDoor(ctx, own, ctx.traceLayer);
        if (!opened) return;
        opened.door.rotation.y = ((opened.door.userData.baseRotY as number | undefined) ?? 0) + STORE_OPEN;
        return;
      }
      case 'trace.storage-power-bills': {
        const bills = billSpots(ctx).map((at, i) => {
          const b = noShadow(prep(ctx.add('prop.bill', [at.x, at.y, at.z], { rotY: (i - 1) * 14 })));
          b.userData.id = 'trace.storage-power-bills';
          return b;
        });
        if (later) await Promise.all(bills.map((b) => ctx.settle(b)));
        mergeInstances(own, bills, 'trace.storage-power-bills');
        return;
      }
      case 'trace.processing-pots': {
        const pots = prep(ctx.add('prop.cauldron-pair', [...SPOT.cauldron], { rotY: -20 }));
        pots.userData.id = 'trace.processing-pots';
        for (const side of ['l', 'r'] as const) {
          const lid = sub(pots, `prop.cauldron-pair.lid-${side}`);
          if (lid) noShadow(lid);
        }
        const table = jarTable(ctx, own, ctx.traceLayer, 6);
        // 2B 직거래(box) 판은 단골 꾸러미 상자
        const boxes = ctx.hasTrace('trace.ledger-customer-addresses') ? parcels(ctx, ctx.traceLayer, 5) : [];
        if (later) await Promise.all([pots, table.root, ...boxes].map((o) => ctx.settle(o)));
        // 병 여섯·이름표 여섯, 꾸러미 상자 다섯을 각각 한 번에 그린다.
        mergeInstances(own, table.jars, 'trace.processing-jars');
        if (boxes.length) mergeInstances(own, boxes, 'trace.processing-parcels');
        return;
      }
    }
  },
});
