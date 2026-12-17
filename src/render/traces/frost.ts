// 4번 돌발 서리(frost)가 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 4 서리 A·B·C).
// 칸 4(확정 직후)는 그 밤의 끝 모습(이랑 덮개·언 잎끝), 칸 6·8은 접은 부직포와 흉터가 남는다. 결말에는 없다.
// 부직포 자리는 창고 옆 (−1.65, −1.75): 명세 (−2.6, −1.6)은 의자와 2B 상자 더미·1번 이랑에 겹쳐 옮겼다.
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { defineTraces, type StageContext } from '../api.ts';
import { PLANT_SHAPES, type PlantState, rowZ } from '../onions.ts';
import { kit } from '../events/support-a.ts';
import { PartsBuilder } from '../geom.ts';
import { bootPrintLayers, drawBootPrints } from './hands.ts';

export const FLEECE_STACK_AT = [-1.65, 0, -1.75] as const;
/** 이웃 두 이랑(bld.neighbor 앞, x 3.7~5.8) */
export const NEIGHBOR_ROWS: readonly { readonly x: number; readonly z: number; readonly length: number }[] = [
  { x: 4.75, z: -1.66, length: 2.0 },
  { x: 4.75, z: -1.24, length: 2.0 },
];
export const ROW_LENGTH = 6.7;
const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const TIP_ROWS = [5, 6, 7] as const;

let tunnelGeometry: CylinderGeometry | null = null;

/** 이랑 덮개 터널(반원 단면, 길이 1 m, 서쪽 끝이 원점·+x로 뻗음) */
function tunnel(): CylinderGeometry {
  if (!tunnelGeometry) {
    const g = new CylinderGeometry(0.23, 0.23, 1, 14, 1, true, -Math.PI / 2, Math.PI);
    g.rotateZ(-Math.PI / 2);
    g.translate(0.5, 0, 0);
    tunnelGeometry = g;
  }
  return tunnelGeometry;
}

/** 흰 부직포 재질(반투명, 포기가 비친다) */
export function fleeceMaterial(ctx: StageContext): MeshStandardMaterial {
  return ctx.own(
    new MeshStandardMaterial({ color: '#f4f6f6', emissive: '#c9d3e6', emissiveIntensity: 0.12, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false, side: DoubleSide }),
  );
}

/** 덮개 하나(층에 넣음). length m, 서쪽 끝 x0 */
export function fleeceCover(ctx: StageContext, material: MeshStandardMaterial, x0: number, z: number, length: number, y = 0.06): Mesh {
  const m = new Mesh(tunnel(), material);
  m.name = 'fx.fleece-cover';
  m.position.set(x0, y, z);
  m.scale.set(length, 1.6, 1);
  m.renderOrder = 2;
  m.raycast = () => {};
  m.receiveShadow = true;
  ctx.layer.add(m);
  return m;
}

/** 박경작 이랑 여덟 줄 덮개 */
export function ownCovers(ctx: StageContext, material: MeshStandardMaterial): Mesh[] {
  return ALL_ROWS.map((r) => fleeceCover(ctx, material, -ROW_LENGTH / 2, rowZ(r), ROW_LENGTH));
}

/** 이웃 두 이랑 덮개 */
export function neighborCovers(ctx: StageContext, material: MeshStandardMaterial): Mesh[] {
  return NEIGHBOR_ROWS.map((r) => fleeceCover(ctx, material, r.x - r.length / 2, r.z, r.length, 0.04));
}

/** 접은 부직포(나중 칸). 키트가 없으면 코드로 만든 접은 천 */
export function foldedFleece(ctx: StageContext, at: readonly [number, number, number], rotY: number): Object3D {
  const probe = ctx.instance('prop.fleece-folded', { required: false });
  if (!probe.userData.fallback) return kit(ctx, 'prop.fleece-folded', at, { rotY });
  const g = new PartsBuilder().box([0.62, 0.07, 0.42], [0, 0.035, 0], '#eef1f1', { round: 0.03 }).box([0.6, 0.06, 0.4], [0.01, 0.1, 0.01], '#e4e8e8', { round: 0.03 }).build();
  const m = new Mesh(ctx.own(g), ctx.materials.kit);
  m.receiveShadow = true;
  return ctx.add(m, at, { rotY });
}

/** 칸의 포기 모양을 유지한 채 잎끝만 흉터 색인 모양(나중 칸에서 tip-scar가 그 계절 크기로 보이게) */
function scarShapeLike(base: PlantState): Partial<(typeof PLANT_SHAPES)['tip-scar']> | null {
  if (base === 'none' || base === 'barley' || base === 'blight' || base === 'trimmed' || base === 'hail-torn' || base === 'tip-scar' || base === 'frost-tip') return null;
  const s = PLANT_SHAPES[base];
  return { ...s, tip: PLANT_SHAPES['tip-scar'].tip, tipStart: Math.min(s.tipStart, 0.74) };
}

export default defineTraces({
  ids: ['trace.fleece-own-field', 'trace.frost-bitten-tips', 'trace.fleece-four-fields'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm || info.ending || info.slot >= 9) return;
    const sameNight = info.slot === trace.n;
    const animate = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.fleece-own-field': {
        if (sameNight) {
          ownCovers(ctx, fleeceMaterial(ctx));
          return;
        }
        const f = foldedFleece(ctx, [FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2]], 8);
        f.userData.id = 'trace.fleece-own-field';
        if (animate) await ctx.settle(f);
        return;
      }
      case 'trace.frost-bitten-tips': {
        if (sameNight) {
          farm.onions.set(Object.fromEntries(TIP_ROWS.map((r) => [r, 'frost-tip'])));
          return;
        }
        // 나중 칸: 그 칸의 포기 크기 그대로 잎끝 흉터(병든 이랑 등 다른 상태는 그대로 둔다)
        const rows = TIP_ROWS.filter((r) => scarShapeLike(farm.onions.row(r)));
        const base = rows.length ? farm.onions.row(rows[0]!) : null;
        const shape = base ? scarShapeLike(base) : null;
        if (!shape) return;
        farm.onions.setShape('tip-scar', shape);
        farm.onions.set(Object.fromEntries(rows.map((r) => [r, 'tip-scar'])));
        return;
      }
      case 'trace.fleece-four-fields': {
        const g = new Group();
        g.name = 'trace.fleece-four-fields';
        g.userData.id = 'trace.fleece-four-fields';
        ctx.layer.add(g);
        if (sameNight) {
          const mat = fleeceMaterial(ctx);
          ownCovers(ctx, mat);
          neighborCovers(ctx, mat);
        } else {
          const f = foldedFleece(ctx, [FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2]], 8);
          // 이웃 이랑 끝에 걷어 둔 덮개 자국(접은 천 둘)
          const n1 = foldedFleece(ctx, [3.62, 0, -1.66], 84);
          const n2 = foldedFleece(ctx, [3.62, 0, -1.2], 96);
          n1.scale.setScalar(0.8);
          n2.scale.setScalar(0.8);
          if (animate) await ctx.parallel(ctx.settle(f), ctx.settle(n1), ctx.settle(n2));
        }
        // 장화 자국 +1겹: 3C가 있으면 그 모듈이 전부 그린다. 이 밤 확정 직후에는 더해진 겹만 여기서 그린다.
        const layers = bootPrintLayers(ctx.hasTrace);
        if (!ctx.hasTrace('trace.pumasi-boot-prints')) await drawBootPrints(ctx, layers, { animate: info.isNew, seconds: 0.8 });
        else if (info.isNew && info.eventId === trace.eventId) await drawBootPrints(ctx, layers, { from: layers - 1, animate: true, seconds: 0.8 });
        return;
      }
    }
  },
});
