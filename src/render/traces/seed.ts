// 10번 다음 해의 씨앗(seed)이 남기는 흔적(docs/scenes/02-staging.md 5절 10A·10B·10C). 같은 입력에 같은 결과(멱등).
// 결말(멈춘 길 포함)의 주 무대에서만 그린다. 10번 사무실의 끝 모습은 확정 연출이 남긴다.
// 10C 이웃에게 맡긴 세 이랑은 모종이 심긴 채 서쪽 끝에 이웃 끈이 달린다(9A 말뚝이 동쪽 절반을 차지할 수 있어 서쪽 끝).
import type { Mesh } from 'three';
import { defineTraces } from '../api.ts';
import { mergeInstances, prep, sub, surface } from '../events/b/kit.ts';
import { SPOT } from '../events/b/spots.ts';
import { drawClinicCard, drawEnvelope } from '../events/seed.ts';
import { rowZ } from '../onions.ts';

const ENTRUSTED = [4, 5, 6] as const;

export default defineTraces({
  ids: ['trace.seed-envelopes', 'trace.seed-company-boxes', 'trace.entrusted-rows'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm || !info.ending) return;
    switch (trace.id) {
      case 'trace.seed-envelopes': {
        // 창고 문간 벽에 매단 봉투 여섯과 꽃대
        const env = prep(ctx.add('prop.seed-envelopes', [...SPOT.seedHang], { scale: 1.3 }));
        env.rotation.x = Math.PI / 2 - 0.08;
        env.userData.id = 'trace.seed-envelopes';
        const s = surface((r) => ctx.own(r), sub(env, 'prop.seed-envelopes.1'), [90, 130]);
        for (let i = 1; i <= 6; i++) {
          const e = sub(env, `prop.seed-envelopes.${i}`);
          if (!e) continue;
          e.visible = true;
          if (s && i > 1) {
            e.traverse((o) => {
              const m = o as Mesh;
              if (m.isMesh) m.material = s.material;
            });
          }
        }
        if (s) drawEnvelope(s, true);
        // 같은 그림을 쓰는 봉투들을 한 번에 그린다.
        mergeInstances((r) => ctx.own(r), [env], 'trace.seed-envelopes');
        return;
      }
      case 'trace.seed-company-boxes': {
        const [x, , z] = SPOT.seedBoxes;
        const spots = [
          [0, 0, 0],
          [0.44, 0, 0.04],
          [0.2, 0.225 * 1.25, 0.02],
          [0.1, 0, 0.36],
        ] as const;
        const boxes = spots.map(([dx, y, dz], i) => prep(ctx.add('prop.seed-company-box', [x + dx, y, z + dz], { rotY: -10 + i * 9, scale: 1.25 })));
        mergeInstances((r) => ctx.own(r), boxes, 'trace.seed-company-boxes');
        return;
      }
      case 'trace.entrusted-rows': {
        farm.onions.set(Object.fromEntries(ENTRUSTED.map((r) => [r, 'seedling' as const])));
        const strings = ENTRUSTED.map((r) => prep(ctx.add('prop.lend-string', [-3.45, 0, rowZ(r)], { rotY: 90, scale: 0.9 })));
        mergeInstances((r) => ctx.own(r), strings, 'trace.entrusted-rows');
        const card = prep(ctx.add('prop.clinic-card', [...SPOT.clinicCard], { scale: 1.6 }));
        card.userData.id = 'trace.clinic-card';
        const s = surface((r) => ctx.own(r), card, [100, 140]);
        if (s) drawClinicCard(s);
        return;
      }
    }
  },
});
