// 숨은 결말(docs/scenes/02-staging.md 4절): 희망과 같은 모종 밭, 장화 자국 곁 청년 이름표 2.0 s → tr.stage-in stage.processing.
// 가공실 문이 열리고 창에 불. 품앗이 이웃 셋이 자루를 나르는 고리 동작, 청년이 병 6개에 이름표를 0.3 s씩,
// 우체부가 첫 상자(소포가 있으면 자루도 함께)를 싣고 오른쪽으로 2.0 s → tr.stage-out → 희망과 같은 값 종이 장면.
// 박경작은 가공실 문간 옆에서 지켜본다(키트 watch 자리는 이웃이 나르는 길 끝과 겹쳐 문 오른쪽으로 옮겼다).
import type { Mesh, Object3D } from 'three';
import { Vector3 } from 'three';
import { rowZ } from '../onions.ts';
import { ease } from '../timeline.ts';
import { drawJarLabel } from '../events/harvest.ts';
import { glint } from '../events/b/fx.ts';
import { prep, rad, showState, sub, surface, type Surface } from '../events/b/kit.ts';
import { doll, dollWalk } from '../events/b/npc.ts';
import { cameraRight, SLIDE_M, SLIDE_S, slideRoots, worldOf } from '../events/b/scene.ts';
import { buildProcessing } from '../stages/processing.ts';
import { type EndingKit, nextYearLine } from './common.ts';
import { hopeField } from './hope.ts';

const WATCH = [-0.45, 0.12, 330] as const;
const CARRY_FROM = new Vector3(-1.7, 0, 0.6);
const CARRY_TO = new Vector3(-1.05, 0, 0.15);
const YOUTH_AT = [0.6, 0, 0.2, 0] as const;
const BIKE_STOP = new Vector3(1.0, 0, 1.3);
const BIKE_EXIT = new Vector3(4.2, 0, 1.35);

/** 이웃이 자루를 이고 나르는 고리(cycles번) */
async function carryLoop(kit: EndingKit, root: Object3D, pumasi: boolean, cycles: number): Promise<void> {
  const { ctx } = kit;
  const ids = pumasi ? ['npc.neighbor-1', 'npc.neighbor-2', 'npc.neighbor-3'] : ['npc.farmer', 'npc.farmer', 'npc.farmer'];
  const people = ids.map((id, i) => {
    const d = doll(ctx, id, [CARRY_FROM.x, 0, CARRY_FROM.z], 0, { parent: root, ...(pumasi ? {} : { variant: 'abc'[i] }) });
    const sack = prep(ctx.instance('prop.onion-sack'));
    d.add(sack);
    sack.position.set(0, 1.25, 0.12);
    sack.rotation.z = rad(80);
    sack.scale.setScalar(0.62);
    d.visible = false;
    return d;
  });
  await Promise.all(
    people.map(async (d, i) => {
      await ctx.wait(i * 0.4);
      for (let c = 0; c < cycles; c++) {
        d.position.copy(CARRY_FROM);
        d.visible = true;
        await dollWalk(ctx, d, [CARRY_TO.x, 0, CARRY_TO.z], 1.0);
        ctx.signal('sfx.sack.drop', { pan: -0.5, gainDb: -12 });
        await ctx.popOut(d, 0.12);
      }
    }),
  );
}

/** 청년이 병 여섯에 이름표를 0.3 s씩 */
async function labelJars(kit: EndingKit, root: Object3D): Promise<void> {
  const { ctx, bin } = kit;
  const youth = prep(ctx.instance('ch.youth'));
  youth.position.set(YOUTH_AT[0], YOUTH_AT[1], YOUTH_AT[2]);
  youth.rotation.y = rad(YOUTH_AT[3]);
  root.add(youth);
  const table = sub(root, 'prop.label-table');
  let label: Surface | null = null;
  const tags: Object3D[] = [];
  for (let i = 1; i <= 6; i++) {
    const tag = sub(table, `prop.label-table.tag-${i}`);
    if (!tag) continue;
    if (!label) {
      label = surface(bin.own, tag, [72, 60]);
      if (label) drawJarLabel(label, 0);
    } else {
      const mat = label.material;
      tag.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) m.material = mat;
      });
    }
    tag.visible = false;
    tags.push(tag);
  }
  await ctx.wait(0.3);
  for (const tag of tags) {
    tag.visible = true;
    ctx.signal('sfx.label', { pan: 0.2, gainDb: -6 });
    const at = tag.getWorldPosition(new Vector3()).sub(ctx.stageRoot.position);
    glint(ctx, at, 3, '#fff2c8', 0.04);
    await ctx.wait(0.3);
  }
}

/** 우체부가 첫 상자(와 자루)를 싣고 오른쪽으로 */
async function postman(kit: EndingKit, root: Object3D, withSack: boolean): Promise<void> {
  const { ctx } = kit;
  const bike = prep(ctx.instance('ch.postman'));
  bike.position.copy(BIKE_EXIT);
  bike.rotation.y = rad(-90);
  root.add(bike);
  ctx.signal('sfx.bike#arrive', { pan: 0.7, gainDb: -2 });
  ctx.signal('sfx.postman.motif', { pan: 0.4, delay: 1.0 });
  await ctx.tween(1.0, (k) => bike.position.lerpVectors(BIKE_EXIT, BIKE_STOP, k), ease.out);
  const rack = sub(bike, 'socket.rack') ?? bike;
  const parcel = sub(root, 'prop.first-parcel');
  const load = (o: Object3D, off: Vector3) => {
    o.removeFromParent();
    rack.add(o);
    o.position.copy(off);
    o.rotation.set(0, 0, 0);
  };
  await ctx.wait(0.3);
  if (parcel) load(parcel, new Vector3(0, 0.0, 0));
  if (withSack) {
    const sack = prep(ctx.instance('prop.onion-sack'));
    sack.scale.setScalar(0.7);
    load(sack, new Vector3(0, 0.26, 0.05));
  }
  ctx.signal('sfx.parcel.load', { pan: 0.3 });
  await ctx.wait(0.4);
  await ctx.tween(0.35, (k) => (bike.rotation.y = rad(-90 + 180 * k)), ease.inOut);
  ctx.signal('sfx.bike#depart', { pan: 0.7 });
  const from = bike.position.clone();
  await ctx.tween(2.0, (k) => bike.position.lerpVectors(from, BIKE_EXIT.clone().setX(BIKE_EXIT.x + 2.5), k), ease.in);
  bike.visible = false;
}

export async function playSecret(kit: EndingKit, parcel: boolean): Promise<void> {
  const { ctx, bin } = kit;
  const park = ctx.park;
  // 1. 희망과 같은 모종 밭 + 청년 이름표(2.0 s)
  await hopeField(kit);
  for (const r of [7, 8]) glint(ctx, new Vector3(-3.35, 0.35, rowZ(r)), 6, '#fff3c4', 0.18);
  ctx.signal('sfx.star.link#3', { pan: -0.7, gainDb: -8 });
  await ctx.wait(2.0);

  // 2. 가공실로(tr.stage-in)
  const main = ctx.stageRoot;
  const right = cameraRight(ctx);
  const room = buildProcessing(ctx, bin.own);
  room.name = 'ending:processing';
  room.position.copy(right).multiplyScalar(SLIDE_M);
  worldOf(ctx).add(room);
  bin.own({ dispose: () => room.removeFromParent() });
  const parkSaved = { parent: park.root.parent, pos: park.root.position.clone(), rot: park.root.rotation.clone() };
  await ctx.parallel(
    slideRoots(ctx, [
      { obj: main, to: main.position.clone().addScaledVector(right, -SLIDE_M), hide: true },
      { obj: room, to: new Vector3(0, 0, 0) },
    ], SLIDE_S),
    ctx.cameraTo('cam.stage.round', SLIDE_S),
  );
  room.add(park.root);
  park.place(WATCH[0], WATCH[1], WATCH[2]);

  // 3. 문이 열리고 창에 불 → 나르기·이름표·첫 상자
  const door = sub(room, 'bld.processing-room.door');
  showState(sub(room, 'bld.processing-room.window-light'), 'on');
  ctx.signal('sfx.store.door', { pan: -0.4 });
  if (door) {
    const open = rad((door.userData.openDeg as number | undefined) ?? -100);
    await ctx.tween(0.6, (k) => (door.rotation.y = open * k), ease.out);
  }
  await ctx.parallel(
    carryLoop(kit, room, ctx.hasTrace('trace.pumasi-boot-prints'), 2),
    labelJars(kit, room),
    (async () => {
      await ctx.wait(1.4);
      await postman(kit, room, parcel);
    })(),
  );
  await ctx.wait(0.4);

  // 4. 밭으로(tr.stage-out) → 희망과 같은 값 종이 장면
  main.position.copy(right).multiplyScalar(-SLIDE_M);
  main.visible = true;
  if (parkSaved.parent) parkSaved.parent.add(park.root);
  park.root.position.copy(parkSaved.pos);
  park.root.rotation.copy(parkSaved.rot);
  await ctx.parallel(
    slideRoots(ctx, [
      { obj: room, to: right.clone().multiplyScalar(SLIDE_M), hide: true },
      { obj: main, to: new Vector3(0, 0, 0) },
    ], SLIDE_S),
    ctx.cameraTo('cam.farm.intro', SLIDE_S),
  );
  main.position.set(0, 0, 0);
  main.visible = true;
  room.removeFromParent();
  await nextYearLine(ctx);
  await ctx.wait(0.6);
}
