// 05 · 청년의 제안 `young` (docs/scenes/02-staging.md 2절)
// tr.stage-in → stage.nursery · cam.stage.round · env.dusk · 희망. 작업대(1.4 × 0.6, 높이 0.8) 뒤 (0.3, 0, −0.5)에 청년 ch.youth.
// 청년은 정지 모델이라 기울이기·돌기·미끄러지기만 한다. 진입 때 수첩 쥔 손을 0.8 s 가까이 잡는다.
// 박경작은 작업대 오른쪽 끝(1.2, 0.55)에 선다: 정면 구도(방위 25°)에서 세 대상을 가리지 않는 자리.
// 회상 compost: 작업대 옆 (−1.2, 0, 0.9)에 퇴비 더미(0.6). 3B(trace.blistered-hands)면 오른손 천.
import { Group, type Object3D, Vector3 } from 'three';
import { defineEvent, type StageContext, type TargetSpec } from '../api.ts';
import type { EnvPresetId } from '../presets.ts';
import { ease } from '../timeline.ts';
import { NAMETAG_AT, YOUTH_FIELD_AT, nameStake, setRibbon, timesheet, youth, youthNotebook } from '../traces/young.ts';
import { arcTo, deg, handWrap, kitOr, part, showState, sparkle } from './support-a.ts';

const YOUTH_AT = [0.3, 0, -0.5] as const;
const YOUTH_FACING = 18;
const PARK_AT = [1.2, 0, 0.55] as const;
const PARK_FACING = -118;
const STAKES_AT = [-0.5, 0.8, 0.3] as const;
const NOTEBOOK_AT = [0.0, 0.8, 0.3] as const;
const ENVELOPE_AT = [0.5, 0.8, 0.3] as const;
const COMPOST_AT = [-1.2, 0, 0.9] as const;

interface YoungState {
  youth: Object3D;
  tray: Object3D;
  stakes: Object3D[];
  notebook: Object3D;
  envelope: Object3D;
  flap: Object3D | null;
}

let state: YoungState | null = null;

function resetPreview(): void {
  const s = state;
  if (!s) return;
  s.youth.rotation.x = 0;
  s.stakes.forEach((o, i) => (o.position.y = STAKES_AT[1] + 0.05 + (i ? 0.004 : 0)));
  s.notebook.position.set(...NOTEBOOK_AT);
  s.notebook.position.y += 0.002;
  s.notebook.rotation.set(0, deg(-8), 0);
  if (s.flap) s.flap.rotation.x = 0;
}

/** 주 무대 뿌리(연출자 무대 묶음 이름 규칙 'stage:<id>') */
function farmRoot(ctx: StageContext): Object3D | null {
  return ctx.scene.getObjectByName('stage:main-farm') ?? null;
}

/**
 * tr.insert: 주 무대를 잠깐 비춘다(2.4 s). 작은 무대를 숨기고 밭 뿌리를 그 자리로 옮겨 보인 뒤 되돌린다.
 * 건너뛰는 중이면 생략한다(끝 상태는 육묘장). 연출자 쪽 tr.insert가 생기면 그쪽으로 옮긴다(요청 사항).
 */
async function insertFarm(ctx: StageContext, play: (layer: Object3D) => Promise<void>): Promise<void> {
  const farm = farmRoot(ctx);
  if (!farm || ctx.instant) return;
  const room = ctx.stageRoot;
  const saved = { pos: farm.position.clone(), vis: farm.visible };
  const layer = new Group();
  layer.name = 'insert.young';
  farm.add(layer);
  farm.position.copy(room.position);
  farm.visible = true;
  room.visible = false;
  const parkVisible = ctx.park.root.visible;
  ctx.park.setVisible(false);
  const env: EnvPresetId = 'env.dusk';
  try {
    // cam.farm.close는 박경작을 따라가므로 밭 구도에 대상점·폭을 덮어쓴다.
    await ctx.parallel(ctx.cameraTo('cam.farm.field', 0, { target: [-2.4, 0.35, 1.5], width: 5.6, height: 3.5, elevation: 30 }), ctx.envTo(env, 0));
    await play(layer);
  } finally {
    layer.removeFromParent();
    farm.visible = saved.vis;
    farm.position.copy(saved.pos);
    room.visible = true;
    ctx.park.setVisible(parkVisible);
    await ctx.parallel(ctx.cameraTo('cam.stage.round', 0), ctx.envTo('env.dusk', 0));
  }
}

export default defineEvent({
  id: 'young',
  stage: 'stage.nursery',
  camera: 'cam.stage.round',
  env: 'env.dusk',
  assets: ['kit-nursery', 'kit-farm-life', 'kit-farm', 'ch.youth', 'prop.compost'],

  setup(ctx, view) {
    ctx.sound.sceneAmbience('amb.nursery', { fadeSeconds: 1.0 });
    ctx.park.place(PARK_AT[0], PARK_AT[2], PARK_FACING);
    if (ctx.hasTrace('trace.blistered-hands')) handWrap(ctx);
    // ch.youth 모델은 손에 수첩·연필을 쥐고 있다(손 소켓에 따로 붙이지 않는다).
    const { youth: y } = youth(ctx, [...YOUTH_AT], YOUTH_FACING, null);
    // A: 모판(작업대 왼쪽 칸)에 꽂힌 이름표 둘
    const tray = kitOr(ctx, 'prop.seedling-tray', [STAKES_AT[0], STAKES_AT[1], STAKES_AT[2]], { rotY: 6, scale: 0.85 }, (b) =>
      b.box([0.5, 0.08, 0.3], [0, 0.04, 0], '#6d7f4a', { round: 0.01 }),
    );
    tray.userData.id = 'young.tray';
    const stakes = [0, 1].map((i) => {
      const st = nameStake(ctx, [STAKES_AT[0] - 0.07 + i * 0.14, STAKES_AT[1] + 0.05 + (i ? 0.004 : 0), STAKES_AT[2] + (i ? 0.03 : -0.02)], i, false, { rotY: 12 - i * 18, scale: 1.25 });
      st.rotation.z = deg(i ? -5 : 4);
      return st;
    });
    // B: 펼친 수첩(작업대 가운데)
    const notebook = youthNotebook(ctx, [...NOTEBOOK_AT], true);
    notebook.position.y += 0.002;
    notebook.rotation.y = deg(-8);
    notebook.scale.setScalar(1.35);
    // C: 품삯 봉투(키트 배치 좌표)
    const envelope = kitOr(ctx, 'prop.wage-envelope', [...ENVELOPE_AT], { rotY: 10 }, (b) =>
      b.box([0.26, 0.012, 0.17], [0, 0.006, 0], '#d9c08f', { round: 0.004 }),
    );
    envelope.scale.setScalar(1.25);
    const flap = part(envelope, 'prop.wage-envelope.flap');
    // 회상 compost: 박경작이 가져온 퇴비 더미
    if (view.run.flags.includes('compost')) {
      const heap = ctx.add(ctx.instance('prop.compost', { required: false }), [...COMPOST_AT], { rotY: 20, scale: 0.6 });
      heap.userData.id = 'young.compost';
    }
    state = { youth: y, tray, stakes, notebook, envelope, flap };
    const targets: TargetSpec[] = [
      {
        object: tray,
        extra: stakes,
        hit: { center: [STAKES_AT[0], 0.98, STAKES_AT[2]], size: [0.5, 0.5, 0.4] },
        label: [STAKES_AT[0] - 0.05, 1.5, STAKES_AT[2]],
        focus: [STAKES_AT[0], 0, STAKES_AT[2] + 0.4],
      },
      {
        object: notebook,
        hit: { center: [NOTEBOOK_AT[0], 0.86, NOTEBOOK_AT[2]], size: [0.42, 0.2, 0.36] },
        label: [NOTEBOOK_AT[0], 1.22, NOTEBOOK_AT[2]],
        focus: [NOTEBOOK_AT[0], 0, NOTEBOOK_AT[2] + 0.4],
      },
      {
        object: envelope,
        hit: { center: [ENVELOPE_AT[0], 0.86, ENVELOPE_AT[2]], size: [0.42, 0.2, 0.34] },
        label: [ENVELOPE_AT[0] + 0.05, 1.22, ENVELOPE_AT[2]],
        focus: [ENVELOPE_AT[0], 0, ENVELOPE_AT[2] + 0.4],
      },
    ];
    resetPreview();
    return targets;
  },

  async enter(ctx, view) {
    const s = state;
    if (!s) return;
    const park = ctx.park;
    // 청년의 수첩 쥔 손을 0.8 s 가까이 → 청년이 숙여 계획 쪽을 작업대에 펼쳐 놓음
    s.notebook.visible = false;
    const sock = part(s.youth, 'socket.youth.notebook') ?? s.youth;
    const handAt = ctx.stageRoot.worldToLocal(sock.getWorldPosition(new Vector3()));
    await ctx.cameraTo('cam.stage.round', 0.5, { target: [handAt.x, handAt.y - 0.1, handAt.z], width: 2.2, height: 1.4 });
    ctx.signal('sfx.paper.flutter', { pan: 0, gainDb: -6 });
    await ctx.wait(0.8);
    await ctx.parallel(
      ctx.cameraTo('cam.stage.round', 0.6),
      ctx.tween(0.35, (k) => (s.youth.rotation.x = deg(12) * Math.sin(Math.PI * k)), ease.inOut),
    );
    s.notebook.visible = true;
    await ctx.popIn(s.notebook, 0.25);
    ctx.signal('sfx.pen#short', { pan: 0, gainDb: -6 });
    // 회상 compost: 청년이 더미 쪽으로 돌아 15° 숙였다가 물음 말풍선
    if (view.run.flags.includes('compost')) {
      const face = Math.atan2(COMPOST_AT[0] - YOUTH_AT[0], COMPOST_AT[2] - YOUTH_AT[2]);
      const base = s.youth.rotation.y;
      await ctx.tween(0.3, (k) => (s.youth.rotation.y = base + (face - base) * k), ease.inOut);
      await ctx.tween(0.3, (k) => (s.youth.rotation.x = deg(15) * k), ease.inOut);
      await ctx.parallel(
        ctx.bubble('question', [YOUTH_AT[0], 1.85, YOUTH_AT[2]], 0.8),
        ctx.wait(0.4).then(() => ctx.tween(0.3, (k) => (s.youth.rotation.x = deg(15) * (1 - k)), ease.inOut)),
      );
      await ctx.tween(0.3, (k) => (s.youth.rotation.y = face + (base - face) * k), ease.inOut);
    }
    await park.face(new Vector3(YOUTH_AT[0], 0, YOUTH_AT[2]), ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    resetPreview();
    const s = state;
    if (!targetId || index === null || !s) return;
    const park = ctx.park;
    if (index === 0) {
      // 이름표가 0.05 m 솟고 청년이 앞으로 기울어짐
      ctx.signal('sfx.stake.hit#soft', { pan: ctx.panOf(STAKES_AT), gainDb: -8 });
      await ctx.parallel(
        park.face(new Vector3(STAKES_AT[0], 0, STAKES_AT[2]), ctx.run, 0.25),
        ctx.tween(0.3, (k) => s.stakes.forEach((o, i) => (o.position.y = STAKES_AT[1] + 0.05 + (i ? 0.004 : 0) + 0.05 * k)), ease.outBack),
        ctx.tween(0.35, (k) => (s.youth.rotation.x = deg(10) * k), ease.inOut),
      );
    } else if (index === 1) {
      // 수첩이 덮이며 청년 쪽으로 밀림
      ctx.signal('sfx.card.slide', { pan: ctx.panOf(NOTEBOOK_AT), gainDb: -4 });
      const from = s.notebook.position.clone();
      await ctx.parallel(
        park.face(new Vector3(NOTEBOOK_AT[0], 0, NOTEBOOK_AT[2]), ctx.run, 0.25),
        ctx.tween(0.4, (k) => s.notebook.position.set(from.x + 0.05 * k, from.y, from.z - 0.14 * k), ease.inOut),
        ctx.tween(0.4, (k) => (s.notebook.rotation.z = deg(-30) * Math.sin(Math.PI * k)), ease.inOut),
      );
    } else {
      // 덮개가 들리고 동전이 반짝
      ctx.signal('sfx.coin', { pan: ctx.panOf(ENVELOPE_AT), gainDb: -6 });
      const flap = s.flap;
      const lift = deg((flap?.userData.lift as number | undefined) ?? -70);
      await ctx.parallel(
        park.face(new Vector3(ENVELOPE_AT[0], 0, ENVELOPE_AT[2]), ctx.run, 0.25),
        flap ? ctx.tween(0.3, (k) => (flap.rotation.x = lift * k), ease.outBack) : null,
      );
      sparkle(ctx, [ENVELOPE_AT[0], 0, ENVELOPE_AT[2]], [0.18, 0.1], 6, '#ffe7a0', ENVELOPE_AT[1] + 0.05);
    }
  },

  async confirm(ctx, _p, index) {
    resetPreview();
    const s = state;
    if (!s) return;
    const park = ctx.park;
    const y = s.youth;
    if (index === 0) {
      // A 4.2 s: 이름표가 청년에게 0.6 → 파란 띠 → tr.insert 밭 row.7·row.8 서쪽 끝에 꽂히고 청년이 두 이랑 사이에 선다
      await park.gesture('lift', ctx.run, 0.5);
      const handAt = ctx.stageRoot.worldToLocal((part(y, 'socket.youth.notebook') ?? y).getWorldPosition(new Vector3()));
      ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(YOUTH_AT), gainDb: -4 });
      await ctx.parallel(...s.stakes.map((o, i) => arcTo(ctx, o, [handAt.x - 0.06 + i * 0.12, handAt.y - 0.05, handAt.z + 0.08], 0.18, 0.6)));
      // 파란 띠가 생김
      const ribbons = s.stakes.map((o) => setRibbon(o, true));
      ctx.signal('sfx.pin', { pan: ctx.panOf(YOUTH_AT), gainDb: -6 });
      await ctx.parallel(...ribbons.map((r) => (r ? ctx.popIn(r, 0.3) : null)), ctx.tween(0.35, (k) => (y.rotation.x = deg(12) * Math.sin(Math.PI * k)), ease.inOut));
      // 밭에 꽂힘(2.4 s)
      await insertFarm(ctx, async (layer) => {
        const field = NAMETAG_AT.map((p, i) => {
          const st = nameStake(ctx, [p[0], 0.6, p[2]], i, true, { rotY: 70 + i * 14, parent: layer, scale: 1.3 });
          st.rotation.z = deg(i ? -4 : 3);
          st.visible = false;
          return st;
        });
        const fy = ctx.add(ctx.instance('ch.youth', { required: false }), [YOUTH_FIELD_AT[0] - 0.6, 0, YOUTH_FIELD_AT[2]], { rotY: 55, parent: layer });
        fy.visible = false;
        await ctx.wait(0.3);
        for (const [i, st] of field.entries()) {
          st.visible = true;
          ctx.signal('sfx.stake.hit', { pan: -0.7 });
          await ctx.tween(0.25, (k) => (st.position.y = 0.6 * (1 - k)), ease.in);
          if (i === 0) await ctx.wait(0.1);
        }
        fy.visible = true;
        await ctx.tween(0.6, (k) => (fy.position.x = YOUTH_FIELD_AT[0] - 0.6 * (1 - k)), ease.out);
        await ctx.wait(0.9);
      });
      // 이름표는 밭에 있다(육묘장 작업대에서는 사라진 끝 상태)
      for (const o of s.stakes) o.visible = false;
      y.rotation.x = 0;
      return;
    }
    if (index === 1) {
      // B 3.2 s: 수첩을 밀어 돌려줌 → 청년이 20° 숙임 → 돌아서서 오른쪽 밖으로 1.2
      ctx.signal('sfx.card.slide#long', { pan: ctx.panOf(NOTEBOOK_AT) });
      await park.gesture('lift', ctx.run, 0.4);
      const from = s.notebook.position.clone();
      await ctx.parallel(
        ctx.tween(0.5, (k) => s.notebook.position.set(from.x + 0.1 * k, from.y, from.z - 0.28 * k), ease.inOut),
        ctx.tween(0.5, (k) => (s.notebook.rotation.z = deg(-40) * Math.sin(Math.PI * k)), ease.inOut),
      );
      showState(s.notebook, 'closed');
      await ctx.popOut(s.notebook, 0.15);
      await ctx.tween(0.5, (k) => (y.rotation.x = deg(20) * Math.sin(Math.PI * k)), ease.inOut);
      y.rotation.x = 0;
      const base = y.rotation.y;
      await ctx.tween(0.3, (k) => (y.rotation.y = base + (deg(90) - base) * k), ease.inOut);
      const x0 = y.position.x;
      await ctx.tween(
        1.2,
        (k) => {
          y.position.x = x0 + 3.0 * k;
          y.position.y = Math.abs(Math.sin(k * Math.PI * 6)) * 0.03;
        },
        ease.in,
      );
      y.visible = false;
      await park.face(90, ctx.run, 0.3);
      return;
    }
    // C 3.6 s: 봉투가 청년에게 → 청년이 수첩을 덮음 → 시간 칸 줄이 그어지는 말풍선
    ctx.signal('sfx.card.slide', { pan: ctx.panOf(ENVELOPE_AT) });
    await park.gesture('lift', ctx.run, 0.4);
    const handAt = ctx.stageRoot.worldToLocal((part(y, 'socket.youth.notebook') ?? y).getWorldPosition(new Vector3()));
    await arcTo(ctx, s.envelope, [handAt.x + 0.12, handAt.y - 0.18, handAt.z + 0.05], 0.2, 0.6);
    ctx.signal('sfx.coin', { pan: ctx.panOf(YOUTH_AT) });
    s.envelope.visible = false;
    // 청년이 계획 수첩을 덮어 거둠(제안 대신 품삯)
    showState(s.notebook, 'closed');
    await ctx.parallel(ctx.tween(0.3, (k) => (y.rotation.x = deg(14) * Math.sin(Math.PI * k)), ease.inOut), ctx.popOut(s.notebook, 0.3));
    // 작업 시간표에 줄이 그어짐 + 말풍선
    const sheet = timesheet(ctx, [NOTEBOOK_AT[0], NOTEBOOK_AT[1], NOTEBOOK_AT[2] + 0.05], 0);
    sheet.sheet.rotation.x = -Math.PI / 2;
    sheet.sheet.scale.setScalar(1.3);
    await ctx.popIn(sheet.sheet, 0.2);
    ctx.signal('sfx.pen#long', { pan: 0 });
    await ctx.parallel(ctx.bubble('note', [YOUTH_AT[0], 1.85, YOUTH_AT[2]], 1.3), ctx.tween(1.3, (k) => sheet.redraw(k), ease.linear));
    sheet.redraw(1);
    await ctx.tween(0.3, (k) => (y.rotation.x = deg(10) * Math.sin(Math.PI * k)), ease.inOut);
  },

  exit(ctx) {
    ctx.sound.sceneAmbience(null);
    state = null;
  },
});
