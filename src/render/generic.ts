// 사건·소형 무대 모듈이 아직 없을 때 쓰는 기본 연출. 진행이 막히지 않도록(K1·K10) 세 대상을 늘 만든다.
// render-events가 events/<사건>.ts·stages/<무대>.ts를 더하면 자동으로 그것을 쓴다.
import { Group, Mesh, type Object3D, Vector3 } from 'three';
import { type StageContext, type StageEventModule, type StageSetModule, MAIN_FARM, EVENT_STAGE } from './api.ts';
import { PartsBuilder } from './geom.ts';
import type { TargetSpec } from './targets.ts';

/** 주 무대 기본 대상 자리(마당 쪽, 박경작 둘레) */
const FARM_SPOTS: readonly [number, number, number][] = [
  [-2.7, 0, 1.0],
  [0.4, 0, 2.05],
  [2.9, 0, 0.7],
];
/** 소형 무대 기본 대상 자리 */
const ROUND_SPOTS: readonly [number, number, number][] = [
  [-1.5, 0, 0.1],
  [0, 0, 0.95],
  [1.5, 0, 0.1],
];
const SPOT_COLORS = ['#d9a63e', '#8e6a5b', '#6f8f3f'] as const;

function placeholderProp(ctx: StageContext, id: string, color: string): Object3D {
  const b = new PartsBuilder()
    .box([0.5, 0.42, 0.42], [0, 0.21, 0], color, { round: 0.05, ao: 0.3 })
    .box([0.54, 0.06, 0.46], [0, 0.45, 0], '#f3e3c4', { round: 0.02 });
  const g = new Group();
  g.name = id;
  g.userData.id = id;
  const mesh = new Mesh(ctx.own(b.build()), ctx.materials.kit);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

/** 모듈이 없는 사건의 기본 모듈 */
export function genericEvent(eventId: string): StageEventModule {
  const stage = EVENT_STAGE[eventId] ?? MAIN_FARM;
  const spots = stage === MAIN_FARM ? FARM_SPOTS : ROUND_SPOTS;
  return {
    kind: 'event',
    id: eventId,
    stage,
    setup(ctx, view) {
      return view.targets.map((_t, i) => {
        const at = spots[i % spots.length]!;
        const id = `generic.${eventId}.${String.fromCharCode(97 + i)}`;
        const obj = placeholderProp(ctx, id, SPOT_COLORS[i % SPOT_COLORS.length]!);
        ctx.add(obj, at, { rotY: (i - 1) * -12 });
        const spec: TargetSpec = { object: obj, label: [at[0], 1.0, at[2]] };
        return spec;
      });
    },
    async enter(ctx) {
      ctx.park.play('idle', 0.2);
      await ctx.wait(0.4);
    },
    async preview(ctx, targetId) {
      if (!targetId) return;
      const spec = ctx.node(targetId);
      if (spec) await ctx.park.face(spec.getWorldPosition(new Vector3()), ctx.run, 0.25);
    },
    async confirm(ctx, presentation) {
      const obj = ctx.node(presentation.targetId);
      if (!obj) return;
      const to = obj.getWorldPosition(new Vector3());
      const home = ctx.park.position.clone();
      const dir = home.clone().sub(to).setY(0).normalize().multiplyScalar(0.7);
      await ctx.park.walk([to.clone().add(dir)], ctx.run, { duration: 1.0 });
      await ctx.park.gesture('work', ctx.run, 0.9);
      await ctx.bob(obj, 0.12, 0.4);
      await ctx.park.walk([home], ctx.run, { duration: 1.0 });
    },
  };
}

/** 소형 무대 모듈이 없을 때: 둥근 판 하나(지름 6.4 m)와 뒤 가림막 */
export function genericStage(id: string): StageSetModule {
  return {
    kind: 'stage',
    id,
    assets: [],
    backEdge: -2.6,
    build(ctx) {
      const root = new Group();
      root.name = id;
      root.userData.id = id;
      const board = new PartsBuilder()
        .cyl(3.2, 3.2, 0.32, [0, -0.16, 0], '#7a5640', { seg: 40, ao: 0.3 })
        .cyl(3.08, 3.08, 0.02, [0, 0.005, 0], '#d8c3a0', { seg: 40, ao: 0 })
        .box([5.6, 1.6, 0.12], [0, 0.8, -2.55], '#c9b08a', { round: 0.04, ao: 0.3 });
      const mesh = new Mesh(board.build(), ctx.materials.kit);
      mesh.name = `${id}.board`;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      root.add(mesh);
      ctx.own(mesh.geometry);
      return root;
    },
  };
}
