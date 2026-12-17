// 희망의 길(docs/scenes/02-staging.md 4절): 모든 이랑에 모종이 줄지어 섬(1.5 s), 둑의 장화 자국 기본 3겹(+3C·4C·6C마다 1겹),
// 값 종이 내년 칸 세로선(cam.farm.shed), 박경작은 모종 상자 옆에서 밭을 본다. 혼자가 아니라 이웃과 함께 심은 밭이다.
import { BANK } from '../farm.ts';
import { bootPrintLayers, drawBootPrints } from '../traces/hands.ts';
import { doll, dollWalk } from '../events/b/npc.ts';
import { rad } from '../events/b/kit.ts';
import { type EndingKit, nextYearLine, seedlingField, vec } from './common.ts';

/**
 * 이웃 셋이 함께 심고 둑(높이 BANK.height) 가운데로 올라서는 자리. 소포 이륜차가 서는 오른쪽 길 (2.8, 3.6)과
 * 박경작이 싣는 자리보다 왼쪽에 서서 그들을 가리지 않는다.
 */
const NEIGHBORS = [
  { id: 'npc.neighbor-1', from: [2.6, 0, 0.75], to: [0.55, BANK.height, 2.86], face: 200 },
  { id: 'npc.neighbor-2', from: [1.2, 0, 1.75], to: [1.15, BANK.height, 2.9], face: 195 },
  { id: 'npc.neighbor-3', from: [-0.4, 0, 0.25], to: [1.75, BANK.height, 2.84], face: 190 },
] as const;

/** 희망 밭(숨은 결말도 같은 밭을 쓴다). 돌려주는 값: 이웃 인형 */
export async function hopeField(kit: EndingKit): Promise<void> {
  const { ctx, tctx } = kit;
  const park = ctx.park;
  park.place(-2.0, 2.2, 200);
  // 이웃 셋이 이랑에서 모종을 심다가 둑으로 올라선다.
  const dolls = NEIGHBORS.map((n) => {
    const d = doll(ctx, n.id, n.from, 0, { parent: ctx.traceLayer });
    return { d, n };
  });
  const n = bootPrintLayers(ctx.hasTrace);
  await ctx.parallel(
    seedlingField(ctx, 1.5),
    drawBootPrints(tctx, n + 3, { from: n, animate: true, seconds: 1.4, tag: 'hope' }),
    (async () => {
      await ctx.wait(0.9);
      await Promise.all(
        dolls.map(async ({ d, n: spec }, i) => {
          await ctx.wait(i * 0.2);
          await dollWalk(ctx, d, spec.to, 1.4);
          d.rotation.y = rad(spec.face);
        }),
      );
    })(),
  );
  await park.face(vec(0.4, 0.6), ctx.run, 0.4);
}

export async function playHope(kit: EndingKit): Promise<void> {
  const { ctx } = kit;
  await hopeField(kit);
  await ctx.wait(0.4);
  await nextYearLine(ctx);
  await ctx.wait(0.6);
}
