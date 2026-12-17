// 03 · 일손이 없는 봄 `hands` (docs/scenes/02-staging.md 2절)
// 주 무대 · cam.farm.field · env.cold. 포기 onion.young, 고랑 풀 0.32 m(기본 상태 baseline.ts). 이웃 이랑에 허리 굽은 이웃 인형.
// 진입: 박경작이 호미를 들고 와 mark.home 옆에 꽂는다 → (box) 전화 두 번 → 우체부가 오른쪽 길에서 들어와 고지서 → 손 가까이.
// 확정 A 승합차 일꾼 / B 혼자 김매기와 손의 천 / C 품앗이(장화 자국). 흔적은 traces/hands.ts.
import { InstancedMesh, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { defineEvent, type StageContext } from '../api.ts';
import { FARM_MARKS } from '../farm.ts';
import { ease, lerp } from '../timeline.ts';
import { BOOT_PRINT_PATHS, drawBootPrints } from '../traces/hands.ts';
import {
  arcTo,
  bendTo,
  deg,
  flutter,
  handPoint,
  hop,
  kit,
  parkBreath,
  parkLie,
  parkUpright,
  part,
  peg,
  pegArm,
  puff,
  v3,
} from './support-a.ts';

const HOMI_AT = [0.4, 0, 1.0] as const;
// 명세는 왼쪽 길. 세로 화면(768 × 1024)에서 차 절반이 화면 밖으로 나가 오른쪽으로 당겼다(−3.95 → −3.35).
const VAN_AT = [-3.35, 0, 3.62] as const;
const POSTMAN_AT = [2.8, 0, 3.6] as const;
const POSTMAN_FROM = [7.6, 0, 3.6] as const;
const PARK_FROM = [-3.6, 0, 1.0] as const;
// 이웃 두 이랑(x 3.7~5.8, z −1.87~−1.03)의 원두막 지붕에 가리지 않는 왼쪽 끝
const NEIGHBOR_AT = [3.85, 0, -1.72] as const;
/** 호미는 풀 덮인 고랑에서도 알아보게 1.5배(미니어처 강조) */
const HOMI_SCALE = 1.9;
/** 원두막 마루(높이 0.9) 앞쪽. 발이 원점이고 머리는 방위 반대쪽 */
const LIE_FEET = [5.45, 0.9, 0.72] as const;
const LIE_HEADING = 75;
/** 일꾼 여섯이 흩어지는 고랑 자리(왼쪽 절반, 승합차 가까이) */
const WORKER_SPOTS: readonly (readonly [number, number, number])[] = [
  [-2.7, 0, 2.0],
  [-1.6, 0, 1.5],
  [-2.2, 0, 0.5],
  [-0.9, 0, 0.0],
  [-2.6, 0, -0.5],
  [-1.3, 0, -1.0],
];
/** 품앗이 이웃 셋이 함께 김매는 자리(박경작 둘레) */
const NEIGHBOR_SPOTS: readonly (readonly [number, number, number])[] = [
  [1.3, 0, 1.5],
  [2.1, 0, 0.5],
  [2.6, 0, 1.0],
];
const FURROW_Z = (f: number) => -1.5 + f * 0.5;

interface HandsState {
  homi: Object3D;
  van: Object3D;
  door: Object3D | null;
  doorHome: Vector3;
  lights: Object3D | null;
  postman: Object3D;
  note: Object3D;
  neighbor: Object3D;
  bill: Object3D | null;
}

let state: HandsState | null = null;

/** 호미를 손에 쥔다(손잡이 anchor가 손 소켓에) */
function homiToHand(ctx: StageContext, homi: Object3D): void {
  const anchor = (homi.userData.anchor as number[] | undefined) ?? [0, 0.225, -0.17];
  ctx.park.socket('hand.r').add(homi);
  homi.scale.setScalar(HOMI_SCALE);
  homi.position.set(-anchor[0]! * HOMI_SCALE, -anchor[1]! * HOMI_SCALE, -anchor[2]! * HOMI_SCALE);
  homi.rotation.set(0, 0, 0);
}

/** 호미를 땅에 꽂는다(날이 흙에 0.03 m 묻힘) */
function homiToGround(ctx: StageContext, homi: Object3D): void {
  ctx.layer.add(homi);
  const bury = (homi.userData.bury as number | undefined) ?? 0.03;
  homi.scale.setScalar(HOMI_SCALE);
  homi.position.set(HOMI_AT[0], -bury * HOMI_SCALE, HOMI_AT[2]);
  homi.rotation.set(0, deg(-35), 0);
  // 꽂은 자리 둘레 고랑 풀을 걷어 호미가 보이게 한다.
  clearFurrow(ctx, 5, HOMI_AT[0] - 0.35, HOMI_AT[0] + 0.35);
}

/** 풀 덩이 인스턴스(onions.ts 'weed.clump') */
function weedMesh(ctx: StageContext): InstancedMesh | null {
  const m = ctx.farm?.onions.group.getObjectByName('weed.clump');
  return m && (m as InstancedMesh).isInstancedMesh ? (m as InstancedMesh) : null;
}

/** 고랑 f의 x ≤ upTo 풀을 지운다(박경작이 지나간 자리). 풀 층을 다시 만들면(setWeeds) 되살아난다. */
function clearFurrow(ctx: StageContext, f: number, from: number, upTo: number): void {
  const m = weedMesh(ctx);
  if (!m) return;
  const per = 16;
  const mat = new Matrix4();
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  let changed = false;
  for (let j = 0; j < per; j++) {
    const i = f * per + j;
    if (i >= m.count) break;
    m.getMatrixAt(i, mat);
    mat.decompose(p, q, s);
    if (p.x >= from && p.x <= upTo && s.y > 0) {
      s.set(0, 0, 0);
      mat.compose(p, q, s);
      m.setMatrixAt(i, mat);
      changed = true;
    }
  }
  if (changed) m.instanceMatrix.needsUpdate = true;
}

/** 일꾼·이웃이 허리 굽혀 김매는 동작(팔을 번갈아 앞으로) */
function weedingLoop(ctx: StageContext, o: Object3D, seconds: number, phase: number): Promise<void> {
  const l = pegArm(o, 'l');
  const r = pegArm(o, 'r');
  return ctx
    .tween(
      seconds,
      (k) => {
        const t = k * seconds * 5 + phase;
        if (l) l.rotation.x = -0.9 - Math.sin(t) * 0.35;
        if (r) r.rotation.x = -0.9 + Math.sin(t) * 0.35;
      },
      ease.linear,
    )
    .then(() => {
      if (l) l.rotation.x = -0.9;
      if (r) r.rotation.x = -0.9;
    });
}

function resetPreview(ctx: StageContext): void {
  const s = state;
  if (!s) return;
  if (s.door) s.door.position.copy(s.doorHome);
  if (s.lights) s.lights.visible = false;
  const note = s.note;
  note.rotation.z = 0;
  void ctx;
}

export default defineEvent({
  id: 'hands',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.cold',
  assets: ['kit-farm-life', 'kit-villagers', 'ch.postman'],

  setup(ctx) {
    // 이웃 두 이랑에서 허리 굽혀 김매는 이웃
    const neighbor = peg(ctx, 'npc.neighbor-2', [...NEIGHBOR_AT], -100);
    neighbor.rotation.x = deg(20);
    for (const side of ['l', 'r'] as const) {
      const a = pegArm(neighbor, side);
      if (a) a.rotation.x = -0.8;
    }
    // 호미(꽂힌 끝 상태), 승합차, 우체부와 쪽지
    // 박경작은 서쪽 고랑 끝에서 호미를 쥐고 시작한다(진입 연출이 걸어와 꽂는다. 건너뛰면 끝 자리).
    const homi = kit(ctx, 'prop.homi');
    ctx.park.place(PARK_FROM[0], PARK_FROM[2], 90);
    homiToHand(ctx, homi);
    const van = kit(ctx, 'prop.van', [...VAN_AT], { rotY: 90 });
    const door = part(van, 'prop.van.door');
    const lights = part(van, 'prop.van.lights');
    const postman = kit(ctx, 'ch.postman', [...POSTMAN_FROM], { rotY: -90 });
    postman.visible = false;
    // 우체부 국소 +x가 화면 앞(+z) 쪽이다. 손 높이에 쪽지
    const note = kit(ctx, 'prop.postman-note', [0.34, 1.02, 0.12], { parent: postman });
    note.rotation.set(deg(-55), 0, 0);
    note.scale.setScalar(1.25);
    state = { homi, van, door, doorHome: door?.position.clone() ?? new Vector3(), lights, postman, note, neighbor, bill: null };

    const notePos = new Vector3(POSTMAN_AT[0] - 0.12, 1.02, POSTMAN_AT[2] + 0.34);
    return [
      {
        object: van,
        hit: { center: [VAN_AT[0] + 0.6, 0.95, VAN_AT[2]], size: [3.0, 1.9, 1.9] },
        label: [VAN_AT[0] + 1.0, 2.15, VAN_AT[2]],
        focus: [VAN_AT[0] + 1.6, 0, VAN_AT[2] - 1.2],
      },
      {
        object: homi,
        hit: { center: [HOMI_AT[0], 0.2, HOMI_AT[2]], size: [0.6, 0.5, 0.6] },
        label: [HOMI_AT[0] + 0.05, 0.75, HOMI_AT[2]],
        focus: [...HOMI_AT],
      },
      {
        // 쪽지는 우체부 자식이라 우체부를 대상 물체로 둔다(선택 영역·표식은 무대 좌표).
        object: postman,
        extra: [note],
        hit: { center: [POSTMAN_AT[0], 0.85, POSTMAN_AT[2]], size: [1.6, 1.6, 0.9] },
        label: [notePos.x, 1.75, notePos.z - 0.1],
        focus: [POSTMAN_AT[0] - 0.4, 0, POSTMAN_AT[2] - 1.0],
      },
    ];
  },

  async enter(ctx, view) {
    const s = state;
    const park = ctx.park;
    if (!s) return;
    // 1) 호미를 들고 고랑으로 걸어 나와 꽂는다(2.4 + 0.4)
    await park.walk([new Vector3(FARM_MARKS.home[0] + 0.05, 0, FARM_MARKS.home[1])], ctx.run, { duration: 2.4, facing: 90 });
    parkBreath(ctx);
    await park.pose('crouch', ctx.run, 0.25);
    homiToGround(ctx, s.homi);
    ctx.signal('sfx.hoe', { pan: ctx.panOf(HOMI_AT), gainDb: -6 });
    puff(ctx, HOMI_AT, 6, '#6d4d46', { up: 0.25, spread: 0.12, size: 0.025, life: 0.45, gravity: 2 });
    await park.pose('stand', ctx.run, 0.25);
    await park.face(FARM_MARKS.homeFacing, ctx.run, 0.2);

    // 2) (box) 전화 두 번 1.6 ∥ 우체부 도착 2.0(위아래 0.02 m 흔들림)
    const flags = view.run.flags;
    const phone = flags.includes('box')
      ? (async () => {
          for (let i = 0; i < 2; i++) {
            ctx.signal('sfx.phone.ring', { pan: ctx.panOf(park.position) });
            await ctx.bubble('phone', park.root, 0.7);
            await ctx.wait(0.1);
          }
        })()
      : null;
    s.postman.visible = true;
    ctx.signal('sfx.bike#arrive', { pan: 0.9 });
    const from = v3(POSTMAN_FROM);
    const to = v3(POSTMAN_AT);
    const ride = ctx.tween(
      2.0,
      (k) => {
        s.postman.position.lerpVectors(from, to, k);
        s.postman.position.y = k < 1 ? Math.abs(Math.sin(k * 26)) * 0.02 : 0;
      },
      ease.out,
    );
    await ctx.parallel(phone, ride, park.face(new Vector3(POSTMAN_AT[0], 0, POSTMAN_AT[2]), ctx.run, 0.4));
    s.postman.position.copy(to);
    ctx.signal('sfx.postman.motif', { pan: ctx.panOf(POSTMAN_AT) });

    // 3) 고지서가 박경작 손으로 0.6 s 포물선
    const bill = kit(ctx, 'prop.bill', [POSTMAN_AT[0] - 0.1, 1.1, POSTMAN_AT[2] + 0.2]);
    s.bill = bill;
    ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(POSTMAN_AT) });
    await arcTo(ctx, bill, handPoint(ctx), 0.7, 0.6);
    const sock = park.socket('hand.r');
    sock.add(bill);
    bill.position.set(0, -0.02, 0.06);
    bill.rotation.set(deg(-70), 0, 0);

    // 4) 풀 덮인 이랑과 손을 가까이 1.2 s 비춘 뒤 돌아옴
    await ctx.cameraTo('cam.farm.close', 0.5);
    parkBreath(ctx);
    await ctx.wait(0.7);
    await ctx.popOut(bill, 0.15);
    bill.removeFromParent();
    s.bill = null;
    await ctx.parallel(ctx.cameraTo('cam.farm.field', 0.6), park.face(FARM_MARKS.homeFacing, ctx.run, 0.4));
  },

  async preview(ctx, targetId, index) {
    resetPreview(ctx);
    const s = state;
    if (!targetId || index === null || !s) return;
    const park = ctx.park;
    if (index === 0) {
      // 승합차로 돈다. 전조등 두 번, 문 0.1 m
      const peek = (s.door?.userData.peekOffset as number[] | undefined) ?? [-0.07, 0, -0.1];
      ctx.signal('sfx.van.door#nudge', { pan: ctx.panOf(VAN_AT) });
      const blink = (async () => {
        if (!s.lights) return;
        for (let i = 0; i < 2; i++) {
          s.lights.visible = true;
          await ctx.wait(0.12);
          s.lights.visible = false;
          await ctx.wait(0.1);
        }
      })();
      const door = s.door;
      await ctx.parallel(
        park.face(new Vector3(VAN_AT[0], 0, VAN_AT[2]), ctx.run, 0.25),
        blink,
        door ? ctx.tween(0.3, (k) => door.position.set(s.doorHome.x + peek[0]! * k, s.doorHome.y + peek[1]! * k, s.doorHome.z + peek[2]! * k), ease.out) : null,
      );
    } else if (index === 1) {
      // 호미를 내려다본다. 입김이 커짐
      await park.stepToward(new Vector3(...HOMI_AT), 0.2, ctx.run, 0.3);
      parkBreath(ctx);
      await ctx.wait(0.15);
      parkBreath(ctx);
    } else {
      // 우체부 쪽으로 돈다. 쪽지 펄럭, 쪽지 말풍선
      ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(POSTMAN_AT), gainDb: -8 });
      await ctx.parallel(
        park.face(new Vector3(POSTMAN_AT[0], 0, POSTMAN_AT[2]), ctx.run, 0.25),
        flutter(ctx, s.note, 'z', 25, 0.5, 2),
        ctx.bubble('note', s.postman, 0.55),
      );
    }
  },

  async confirm(ctx, _p, index) {
    resetPreview(ctx);
    const s = state;
    const farm = ctx.farm;
    if (!s || !farm) return;
    const park = ctx.park;
    if (index === 0) {
      // A 4.2 s: 문 열림 0.4 → 일꾼 6이 0.15 s 간격으로 내려 흩어짐 → 풀이 1.6 s에 사라지고 흙먼지 → 박경작은 원두막 마루에 누움
      const door = s.door;
      const open = (door?.userData.openOffset as number[] | undefined) ?? [-0.07, 0, -0.98];
      ctx.signal('sfx.van.door#open', { pan: ctx.panOf(VAN_AT) });
      const parkRest = (async () => {
        await ctx.wait(0.3);
        await park.walk([new Vector3(3.2, 0, 1.55), new Vector3(LIE_FEET[0] - 0.1, 0, 1.45)], ctx.run, { duration: 2.3 });
        await park.face(-30, ctx.run, 0.15);
        // 마루에 올라 눕는다(0.3)
        ctx.signal('sfx.step.wood', { pan: ctx.panOf(LIE_FEET), gainDb: -4 });
        await park.pose('lie', ctx.run, 0.1);
        parkLie(ctx, LIE_FEET, LIE_HEADING);
      })();
      if (door) await ctx.tween(0.4, (k) => door.position.set(s.doorHome.x + open[0]! * k, s.doorHome.y + open[1]! * k, s.doorHome.z + open[2]! * k), ease.inOut);
      // 문 앞(무대 좌표): 승합차 국소 문 위치를 월드로
      const doorAt = door ? door.getWorldPosition(new Vector3()) : new Vector3(VAN_AT[0], 0, VAN_AT[2] + 0.9);
      doorAt.y = 0;
      doorAt.z += 0.35;
      const workers: Object3D[] = [];
      const hops: Promise<void>[] = [];
      for (let i = 0; i < WORKER_SPOTS.length; i++) {
        const w = peg(ctx, 'npc.worker', [doorAt.x, 0, doorAt.z], 0, i % 2 ? 'b' : 'a');
        w.visible = false;
        workers.push(w);
        hops.push(
          (async () => {
            await ctx.wait(i * 0.15);
            w.visible = true;
            await hop(ctx, w, WORKER_SPOTS[i]!, 0.9, { height: 0.08 });
            await bendTo(ctx, w, 28, 0.15);
          })(),
        );
      }
      await ctx.wait(0.75);
      // 풀이 1.6 s에 사라지고 흙먼지
      let lastDust = 0;
      const weeds = ctx.tween(
        1.6,
        (k) => {
          farm.onions.setWeeds(1 - k);
          if (k - lastDust > 0.08) {
            lastDust = k;
            const f = 1 + Math.floor(Math.random() * 7);
            puff(ctx, [lerp(-3, 3, Math.random()), 0.05, FURROW_Z(f)], 5, '#a88964', { up: 0.35, spread: 0.4, size: 0.05, life: 0.7 });
          }
        },
        ease.inOut,
      );
      for (const t of [0, 0.5, 1.0]) ctx.run.at(0.75 + t, () => ctx.signal('sfx.weed.pull', { pan: -0.4 + t * 0.4 }));
      await ctx.parallel(weeds, ...hops, ...workers.map((w, i) => ctx.wait(1.0 + i * 0.15).then(() => weedingLoop(ctx, w, 1.0, i))));
      farm.onions.setWeeds(0);
      await parkRest;
      await ctx.wait(0.2);
      return;
    }
    if (index === 1) {
      // B 4.4 s: 호미를 들고 쪼그려 고랑을 따라 2 m 나아가며 풀 제거 ∥ 하늘이 새벽·낮·밤으로 2.0 s → 가까이 0.8 s, 오른손에 천
      await park.walk([new Vector3(HOMI_AT[0] - 0.15, 0, HOMI_AT[2])], ctx.run, { duration: 0.4, facing: 90 });
      homiToHand(ctx, s.homi);
      park.play('work', 0.2, { timeScale: 1.4 });
      const startX = park.position.x;
      const f = 5; // z = 1.0 고랑
      for (const t of [0, 0.5, 1.0, 1.5]) ctx.run.at(t, () => ctx.signal('sfx.hoe', { pan: ctx.panOf(park.position) }));
      const crawl = ctx.tween(
        2.0,
        (k) => {
          const x = startX + 2.0 * k;
          park.root.position.x = x;
          clearFurrow(ctx, f, startX - 0.2, x + 0.15);
          if (Math.random() < 0.25) puff(ctx, [x + 0.25, 0.04, FURROW_Z(f)], 2, '#5a3e34', { up: 0.3, spread: 0.15, size: 0.025, life: 0.4, gravity: 2 });
        },
        ease.linear,
      );
      const sky = (async () => {
        await ctx.envTo('env.dry', 0.6);
        await ctx.envTo('env.frost-night', 0.7);
        await ctx.envTo('env.cold', 0.7);
      })();
      await ctx.parallel(crawl, sky);
      // 며칠을 혼자 매도 고랑 풀은 반쯤 남는다.
      farm.onions.setWeeds(0.45);
      clearFurrow(ctx, f, startX - 0.2, startX + 2.15);
      park.play('idle', 0.25);
      // 손 가까이: 오른손에 감은 천
      await ctx.cameraTo('cam.farm.close', 0.4);
      s.homi.visible = false;
      const wrap = kit(ctx, 'acc.park.hand-wrap', [0, 0, 0], { parent: park.socket('hand.r') });
      wrap.name = 'confirm.hand-wrap';
      await ctx.popIn(wrap, 0.25);
      ctx.signal('sfx.paper.flutter', { gainDb: -12 });
      await ctx.wait(0.5);
      // 흔적(trace.blistered-hands)이 같은 천을 그린다.
      wrap.removeFromParent();
      await ctx.cameraTo('cam.farm.field', 0.5);
      return;
    }
    // C 4.6 s: 쪽지가 가방으로 → 이륜차가 오른쪽으로 떠남 1.2 → 이웃 셋이 길에서 들어와 함께 김맴 1.6 → 장화 자국, 모두 이웃 밭 쪽으로
    await park.face(new Vector3(POSTMAN_AT[0], 0, POSTMAN_AT[2]), ctx.run, 0.2);
    ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(POSTMAN_AT), gainDb: -6 });
    await ctx.scaleTo(s.note, 0.01, 0.2);
    s.note.visible = false;
    ctx.signal('sfx.bike#depart', { pan: 0.8 });
    const from = s.postman.position.clone();
    const away = v3(POSTMAN_FROM);
    const leave = ctx.tween(1.2, (k) => s.postman.position.lerpVectors(from, away, k), ease.in).then(() => {
      s.postman.visible = false;
    });
    const ids = ['npc.neighbor-1', 'npc.neighbor-2', 'npc.neighbor-3'] as const;
    // 이웃집 앞 이웃(neighbor-2)도 품앗이에 온다.
    s.neighbor.visible = false;
    const helpers = ids.map((id, i) => peg(ctx, id, [6.2 + i * 0.4, 0, 3.55 - i * 0.12], -90));
    for (const h of helpers) h.visible = false;
    const arrive = helpers.map(async (h, i) => {
      await ctx.wait(0.3 + i * 0.2);
      h.visible = true;
      await hop(ctx, h, [2.9 - i * 0.2, 0, 2.85], 0.45, { height: 0.06 });
      await hop(ctx, h, NEIGHBOR_SPOTS[i]!, 0.45, { height: 0.06 });
      await bendTo(ctx, h, 26, 0.12);
    });
    const prints = (async () => {
      await ctx.wait(0.6);
      // 이웃이 지나간 자리에 장화 자국(사건 층, 끝나면 흔적이 같은 자리에 다시 그린다)
      await drawBootPrints(ctx, 1, { animate: true, seconds: 2.4, paths: BOOT_PRINT_PATHS.slice(0, 2), tag: 'confirm' });
    })();
    await ctx.parallel(leave, ...arrive);
    // 함께 김맴 1.4(박경작도 쪼그려 일함)
    park.play('work', 0.2, { timeScale: 1.4 });
    let lastDust = 0;
    await ctx.parallel(
      ctx.tween(
        1.4,
        (k) => {
          farm.onions.setWeeds(1 - 0.8 * k);
          if (k - lastDust > 0.12) {
            lastDust = k;
            const spot = NEIGHBOR_SPOTS[Math.floor(Math.random() * 3)]!;
            puff(ctx, [spot[0] + 0.3, 0.05, spot[2]], 4, '#a88964', { up: 0.3, spread: 0.3, size: 0.045, life: 0.6 });
          }
        },
        ease.inOut,
      ),
      ...helpers.map((h, i) => weedingLoop(ctx, h, 1.4, i * 1.3)),
    );
    for (const t of [0, 0.6]) ctx.run.at(t, () => ctx.signal('sfx.weed.pull', { pan: 0.3 }));
    farm.onions.setWeeds(0.2);
    park.play('idle', 0.2);
    // 모두 이웃 밭 쪽으로(닫힌 창이 있으면 열림)
    const windowOpen = farm.windowClosed
      ? (async () => {
          ctx.signal('sfx.window.shut', { pan: 0.7, gainDb: -6 });
          await farm.setWindowClosed(false, ctx.run, 0.5);
        })()
      : null;
    const exits = helpers.map(async (h, i) => {
      await bendTo(ctx, h, 0, 0.1);
      for (const side of ['l', 'r'] as const) {
        const a = pegArm(h, side);
        if (a) a.rotation.x = 0;
      }
      await hop(ctx, h, [3.2 - i * 0.15, 0, -1.15 - i * 0.12], 0.4, { height: 0.06 });
      await hop(ctx, h, [3.85 + i * 0.55, 0, -1.4 - (i % 2) * 0.2], 0.3, { height: 0.06 });
    });
    await ctx.parallel(
      ...exits,
      windowOpen,
      prints,
      park.walk([new Vector3(2.7, 0, 0.0)], ctx.run, { duration: 0.8, facing: 60 }),
    );
    // 사건 층 장화 자국은 흔적(trace.pumasi-boot-prints)이 같은 자리에 다시 그린다.
    for (const c of [...ctx.layer.children]) if (c.userData.bootPrints === 'confirm') c.removeFromParent();
  },

  exit(ctx) {
    parkUpright(ctx);
    // 손에 쥔 호미·고지서(박경작 소켓은 층 밖이라 자동으로 비워지지 않는다)
    const s = state;
    for (const o of [s?.homi, s?.bill]) if (o && o.parent && !o.parent.name.endsWith('.layer')) o.removeFromParent();
    for (const c of [...ctx.park.socket('hand.r').children]) if (c.name === 'confirm.hand-wrap') c.removeFromParent();
    state = null;
  },
});
