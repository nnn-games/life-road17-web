// 소포 발송(docs/scenes/02-staging.md 4절 '소포 발송'): 품앗이(pumasi)가 있는 판은 결말 종류와 무관하게 한 번 보인다.
// cam.farm.intro에서 빨간 이륜차가 오른쪽 길로 들어와 (2.8, 0, 3.6)에 선다(2.0 s). 박경작이 창고 옆의 묶은 자루를 메고
// 걸어가 짐칸 socket.rack에 올린다(0.4 s). 이륜차가 오른쪽으로 떠난다(2.0 s). 무대가 있으면 앱이 parcel 소리 신호를 내지
// 않으므로 여기서 sfx.bike·sfx.postman.motif·sfx.parcel.load를 낸다. 숨은 결말은 가공실 장면에서 첫 상자와 함께 한 번만 떠난다.
import { type Object3D, Vector3 } from 'three';
import { BANK } from '../farm.ts';
import { ease } from '../timeline.ts';
import { sub } from '../events/b/kit.ts';
import { SPOT } from '../events/b/spots.ts';
import type { EndingKit } from './common.ts';

const STOP = new Vector3(2.8, 0, 3.6);
const ENTER_X = 7.2;
const LEAVE_X = 8.4;
/** 이륜차가 왼쪽(−x)을 볼 때 짐칸 쪽에 박경작이 서는 자리 */
const LOAD_AT = new Vector3(3.4, 0, 3.05);

/** 박경작이 들고 있던 물체(버팀의 모종 상자)를 발치에 내려놓는다. */
export function setDown(kit: EndingKit, obj: Object3D | null): void {
  if (!obj) return;
  const p = kit.ctx.park.root.position;
  const onBank = p.z >= BANK.zMin - 0.3 && p.z <= BANK.zMax + 0.3;
  obj.position.set(p.x + 0.1, onBank ? BANK.height + 0.01 : 0.01, p.z + 0.35);
}

/** 짐칸 월드 점 → 무대 좌표 */
function rackOf(kit: EndingKit, bike: Object3D): Vector3 {
  const { ctx } = kit;
  const rack = sub(bike, 'socket.rack');
  bike.updateWorldMatrix(true, true);
  const w = rack ? rack.getWorldPosition(new Vector3()) : bike.localToWorld(new Vector3(-0.1, 1.0, -0.52));
  return ctx.stageRoot.worldToLocal(w);
}

export async function playParcel(kit: EndingKit, carried: Object3D | null): Promise<void> {
  const { ctx } = kit;
  const park = ctx.park;
  setDown(kit, carried);
  // 창고 옆의 묶은 자루(양파 고르기를 하지 않은 판도 같은 자리)
  const sack = kit.put('prop.onion-sack', [...SPOT.workSack], { rotY: 18 });
  const bike = kit.put('ch.postman', [ENTER_X, 0, STOP.z], { rotY: -90 });
  ctx.signal('sfx.bike#arrive', { pan: 0.9 });
  ctx.signal('sfx.postman.motif', { pan: 0.5, delay: 1.6 });
  await ctx.parallel(
    ctx.moveTo(bike, [STOP.x, 0, STOP.z], 2.0, ease.out),
    (async () => {
      await ctx.wait(0.4);
      park.root.position.y = 0;
      park.root.rotation.x = 0;
      await park.pose('stand', ctx.run, 0.25);
      await park.walk([new Vector3(SPOT.workSack[0] + 0.45, 0, SPOT.workSack[2] + 0.5)], ctx.run, { speed: 2.6, facing: 220 });
    })(),
  );
  // 자루를 멘다
  await park.gesture('lift', ctx.run, 0.3);
  ctx.signal('sfx.sack.drop#main.1', { pan: -0.4, gainDb: -10 });
  const follow = () => {
    park.root.updateWorldMatrix(true, false);
    sack.position.copy(ctx.stageRoot.worldToLocal(park.root.localToWorld(new Vector3(0, 0.95, -0.24))));
    sack.rotation.y = park.root.rotation.y;
  };
  follow();
  await ctx.parallel(park.walk([new Vector3(-0.2, 0, 3.35), LOAD_AT], ctx.run, { duration: 2.0, facing: 315 }), ctx.tween(2.0, follow, (k) => k));
  follow();
  // 짐칸에 올린다(0.4 s)
  const from = sack.position.clone();
  const to = rackOf(kit, bike);
  await ctx.tween(0.4, (k) => sack.position.lerpVectors(from, to, k).setY(from.y + (to.y - from.y) * k + Math.sin(Math.PI * k) * 0.15), ease.inOut);
  ctx.signal('sfx.parcel.load', { pan: 0.4 });
  sack.removeFromParent();
  bike.updateWorldMatrix(true, false);
  bike.add(sack);
  sack.position.copy(bike.worldToLocal(ctx.stageRoot.localToWorld(to.clone())));
  sack.rotation.set(0, 0, 0);
  sack.scale.setScalar(0.8 / Math.max(1e-3, bike.scale.x));
  await ctx.wait(0.3);
  await park.stepToward(new Vector3(STOP.x, 0, STOP.z + 1.2), 0.3, ctx.run, 0.35);
  // 돌아서 오른쪽으로 떠난다(2.0 s)
  await ctx.rotateTo(bike, 90, 0.4);
  ctx.signal('sfx.bike#depart', { pan: 0.6 });
  await ctx.parallel(ctx.moveTo(bike, [LEAVE_X, 0, STOP.z], 2.0, ease.in), park.face(new Vector3(LEAVE_X, 0, STOP.z), ctx.run, 0.6));
  bike.visible = false;
}
