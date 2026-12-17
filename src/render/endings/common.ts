// 결말 연출 공용 도구(docs/scenes/02-staging.md 4절). 기본 내보내기가 없으므로 등록되지 않는다(events/ending.ts가 부른다).
// 결말 ctx의 층(ctx.layer)은 주 무대 사건 층인데 제목·소개로 돌아갈 때 비워지지 않는다. 그래서 결말 물체는 모두 흔적 층
// (제목·소개·다음 판의 흔적 다시 그리기에서 비움)에 두고, 코드로 만든 자원은 결말 묶음(Bin)이 다음 결말 때 해제한다.
import { type Object3D, Vector3 } from 'three';
import type { StageContext, V3 } from '../api.ts';
import type { PlantState } from '../onions.ts';
import { ease } from '../timeline.ts';
import { Bin, prep } from '../events/b/kit.ts';

export interface EndingKit {
  readonly ctx: StageContext;
  /** 층을 흔적 층으로, 자원 등록을 결말 묶음으로 바꾼 ctx(공용 도우미에 넘긴다) */
  readonly tctx: StageContext;
  readonly bin: Bin;
  /** 흔적 층에 놓기 */
  put(id: string | Object3D, at?: V3, opts?: { rotY?: number; scale?: number }): Object3D;
}

let previous: Bin | null = null;

export function endingKit(ctx: StageContext): EndingKit {
  previous?.dispose();
  const bin = new Bin();
  previous = bin;
  const tctx = Object.create(ctx, {
    layer: { value: ctx.traceLayer },
    own: { value: bin.own },
  }) as StageContext;
  return {
    ctx,
    tctx,
    bin,
    put(id, at, opts = {}) {
      const o = typeof id === 'string' ? prep(ctx.instance(id)) : id;
      return ctx.add(o, at, { ...opts, parent: ctx.traceLayer });
    },
  };
}

export const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function rowsTo(state: PlantState): Record<number, PlantState> {
  return Object.fromEntries(ALL_ROWS.map((r) => [r, state]));
}

/** 희망·숨은 결말의 밭: 모든 이랑에 모종이 줄지어 섬(1.5 s) */
export async function seedlingField(ctx: StageContext, seconds = 1.5): Promise<void> {
  const farm = ctx.farm;
  if (!farm) return;
  ctx.signal('sfx.seed.sow#plant', { pan: 0, gainDb: -6 });
  await farm.onions.sweep(rowsTo('seedling'), ctx.run, seconds);
}

/** 내년 칸 세로선(1.0 s)과 새 칸의 빛. cam.farm.shed로 다가갔다가 도입 구도로 돌아온다. */
export async function nextYearLine(ctx: StageContext): Promise<void> {
  const sheet = ctx.farm?.priceSheet;
  if (!sheet) return;
  await ctx.cameraTo('cam.farm.shed', 1.0);
  ctx.signal('sfx.pen#long', { pan: -0.6, gainDb: -4 });
  await ctx.tween(1.0, (k) => sheet.set({ nextLine: k }), ease.inOut);
  sheet.set({ nextLine: 1 });
  ctx.signal('sfx.star.rise', { pan: -0.6 });
  await ctx.tween(0.8, (k) => sheet.set({ glow: k }), ease.out);
  sheet.set({ glow: 1 });
  await ctx.wait(0.6);
  await ctx.cameraTo('cam.farm.intro', 1.0);
}

/** 모종 상자 비우기(버팀·멈춤) */
export function emptyTrays(ctx: StageContext): void {
  for (const t of ctx.farm?.seedlingTrays ?? []) ctx.setVariant(t, 'empty');
}

/** 무대 좌표 벡터 */
export const vec = (x: number, z: number): Vector3 => new Vector3(x, 0, z);
