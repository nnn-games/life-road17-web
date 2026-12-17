// 멈춘 길(docs/scenes/02-staging.md 4절): 그 사건의 계절 그대로 바람 부는 해 질 녘. 고랑에 풀이 1.5 s에 걸쳐 자라고
// 모종 상자는 비었다. 창고 문짝이 ±12°로 불규칙하게 덜컹, 마른 잎이 날린다. 박경작은 둑 끝 빈 상자에 등을 보이고 앉는다.
// K8: 개인의 실패가 아니라 구조의 무게로 읽히게 한다. 팔리지 않고 길가에 쌓인 자루(사 갈 차가 오지 않음), 값이 정해지지 않은
// 올해 칸(연필 동그라미), 같은 처지로 제 밭머리에 선 이웃 농가가 함께 보인다.
import { ease } from '../timeline.ts';
import { leaves } from '../events/b/fx.ts';
import { mergeInstances, rad } from '../events/b/kit.ts';
import { doll } from '../events/b/npc.ts';
import { emptyTrays, type EndingKit } from './common.ts';

const SIT_CRATE = [5.2, 0.18, 2.95] as const;
const PARK_SIT_H = 0.36;
const CRATE_TOP = 0.28;

export async function playBroken(kit: EndingKit): Promise<void> {
  const { ctx } = kit;
  const farm = ctx.farm;
  const park = ctx.park;
  emptyTrays(ctx);
  // 값이 정해지지 않은 올해 칸
  if (farm && farm.priceSheet.current.thisYear === 'empty') farm.priceSheet.set({ thisYear: 'circled' });
  // 길가에 쌓인 채 실려 가지 못한 자루(왼쪽 길)
  const sacks: readonly (readonly [number, number, number, number])[] = [
    [-4.9, 0, 3.55, 10],
    [-4.45, 0, 3.6, -15],
    [-4.0, 0, 3.52, 30],
    [-4.68, 0.42, 3.57, 75],
    [-4.22, 0.42, 3.56, -60],
  ];
  // 움직이지 않는 더미라 한 번에 그린다(드로 콜 절약).
  mergeInstances(kit.bin.own, sacks.map(([x, y, z, r]) => kit.put('prop.onion-sack', [x, y, z], { rotY: r, scale: 0.9 })), 'ending.unsold-sacks');
  // 같은 처지의 이웃 농가: 제 밭머리(이웃집 앞)에 고개를 숙이고 선다.
  const neighbor = doll(ctx, 'npc.farmer', [3.95, 0, -2.25], 200, { variant: 'b', parent: ctx.traceLayer });
  neighbor.rotation.x = rad(8);
  // 박경작이 앉을 빈 상자(둑 끝)
  kit.put('prop.onion-box', [...SIT_CRATE], { rotY: 12 });
  park.place(SIT_CRATE[0], SIT_CRATE[2] - 0.02, 205);
  void park.pose('sit', null, 0);
  park.root.position.y = SIT_CRATE[1] + CRATE_TOP - PARK_SIT_H;
  const door = farm?.node('bld.shed.door') ?? null;
  const rattle = async () => {
    if (!door) return;
    // 불규칙한 덜컹(±12°)
    const steps = [7, -4, 12, -2, 9, -11, 3, 0];
    let prev = 0;
    for (const [i, deg] of steps.entries()) {
      if (i === 0 || i === 2 || i === 5) ctx.signal('sfx.door.rattle', { pan: -0.8, gainDb: -2 - i });
      const from = prev;
      await ctx.tween(0.18 + (i % 3) * 0.09, (k) => (door.rotation.y = rad(from + (deg - from) * k)), ease.inOut);
      prev = deg;
    }
    door.rotation.y = 0;
  };
  await ctx.parallel(
    ctx.envTo('env.dusk-deep', 1.5),
    ctx.tween(1.5, (k) => farm?.onions.setWeeds(k), ease.out),
    leaves(ctx, 4.0, { x0: -6.2, x1: 6.2, z0: -1.5, z1: 3.4 }, 0.07),
    (async () => {
      await ctx.wait(0.6);
      await rattle();
      await ctx.wait(0.4);
      await rattle();
    })(),
  );
  farm?.onions.setWeeds(1);
  await ctx.bob(park.root, 0.02, 0.6);
  park.root.position.y = SIT_CRATE[1] + CRATE_TOP - PARK_SIT_H;
}
