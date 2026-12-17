// 04 · 비 없는 봄 `drought` · 돌발 (docs/scenes/02-staging.md 2절)
// tr.season → env.dry · cam.farm.field · 걱정. 흙은 갈라진 흙, 포기는 onion.dry-yellow(기본 상태 baseline.ts).
// 대상: A 관정 기계(−4.3, 0, 2.05: 명세 (−4.9, 1.9)는 화면 왼쪽 끝에 잘림) · B 호스 감개(spot.bank) · C 길가 말뚝의 물 순서표.
// compost면 B가 5~8번 네 줄만 깔고(감개에 절반이 남음) 1~4번 이랑은 퇴비 흙이 물을 머금는다(e04.b+compost).
import { type Mesh, type Object3D, Vector3 } from 'three';
import { defineEvent, type StageContext, type TargetSpec } from '../api.ts';
import { FARM_MARKS } from '../farm.ts';
import { rowZ } from '../onions.ts';
import { ease } from '../timeline.ts';
import {
  type DripLines,
  HALF_ROWS,
  HEADER_X,
  PUMP_AT,
  REEL_BANK,
  REEL_REST,
  ROSTER_POST,
  ROSTER_SCALE,
  ROSTER_WALL,
  WATERED_ROWS,
  dripLines,
  dripReel,
  droughtEndState,
  headerPipe,
  hoseMaterial,
  pumpPipes,
  setCoil,
  waterRoster,
  waterStrips,
  wellPump,
} from '../traces/drought.ts';
import { deg, flutter, kit, lightPool, part, peg, puff, sparkle } from './support-a.ts';

const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
/** 먼 길 위 이웃(오른쪽 길 끝) */
const NEIGHBOR_AT = [6.05, 0, 3.5] as const;

interface DroughtState {
  rig: Object3D;
  mast: Object3D | null;
  drill: Object3D | null;
  reel: Object3D;
  roster: Object3D;
  rosterSheet: Object3D | null;
  compost: boolean;
  /** 확정에서 층에 놓은, 흔적이 같은 자리에 다시 그리는 물체 */
  temp: Object3D[];
}

let state: DroughtState | null = null;

function resetPreview(): void {
  const s = state;
  if (!s) return;
  if (s.mast) s.mast.rotation.x = 0;
  setCoil(s.reel, 1);
  const coil = part(s.reel, 'prop.drip-reel.coil');
  if (coil) coil.rotation.x = 0;
  if (s.rosterSheet) s.rosterSheet.rotation.x = 0;
}

/** 물줄기(펌프 출구 → 두렁) */
function waterJet(ctx: StageContext, from: Vector3, dir: Vector3, n: number): void {
  ctx.emit(n, (_i, p) => {
    p.x = from.x + (Math.random() - 0.5) * 0.04;
    p.y = from.y + (Math.random() - 0.5) * 0.03;
    p.z = from.z + (Math.random() - 0.5) * 0.06;
    p.vx = dir.x * (1.1 + Math.random() * 0.4);
    p.vy = dir.y * (1.1 + Math.random() * 0.4) + 0.4;
    p.vz = dir.z + (Math.random() - 0.5) * 0.15;
    p.life = 0.45 + Math.random() * 0.25;
    p.size = 0.035 + Math.random() * 0.02;
    p.grow = 0.6;
    p.color = Math.random() < 0.5 ? '#9cc8e6' : '#d9eefa';
    p.alpha = 0.9;
    p.gravity = 2.2;
    p.drag = 0.3;
    p.floor = 0.02;
  });
}

export default defineEvent({
  id: 'drought',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.dry',
  assets: ['kit-weather', 'kit-villagers'],

  setup(ctx, view) {
    const compost = view.run.flags.includes('compost') || !!view.targets[1]?.changed;
    const rig = kit(ctx, 'prop.well-rig', PUMP_AT, { rotY: 90 });
    const mast = part(rig, 'prop.well-rig.mast');
    const drill = part(rig, 'prop.well-rig.mast.drill');
    const reel = dripReel(ctx, REEL_BANK, 90, 1);
    const roster = waterRoster(ctx, ROSTER_POST, 0, ROSTER_SCALE.post);
    const rosterSheet = part(roster, 'prop.water-roster.sheet');
    state = { rig, mast, drill, reel, roster, rosterSheet, compost, temp: [] };
    const targets: TargetSpec[] = [
      {
        object: rig,
        hit: { center: [PUMP_AT[0] + 0.1, 0.9, PUMP_AT[2]], size: [1.3, 1.8, 1.3] },
        label: [PUMP_AT[0] + 0.25, 2.05, PUMP_AT[2] + 0.3],
        focus: [PUMP_AT[0] + 0.8, 0, PUMP_AT[2]],
      },
      {
        object: reel,
        hit: { center: [REEL_BANK[0], REEL_BANK[1] + 0.28, REEL_BANK[2]], size: [0.75, 0.62, 0.65] },
        label: [REEL_BANK[0], REEL_BANK[1] + 0.85, REEL_BANK[2]],
        focus: [REEL_BANK[0], 0, REEL_BANK[2] - 0.5],
      },
      {
        object: roster,
        hit: { center: [ROSTER_POST[0], ROSTER_POST[1] - 0.28, ROSTER_POST[2]], size: [0.55, 0.75, 0.4] },
        label: [ROSTER_POST[0], ROSTER_POST[1] + 0.4, ROSTER_POST[2]],
        focus: [ROSTER_POST[0] - 0.5, 0, ROSTER_POST[2] - 0.4],
      },
    ];
    return targets;
  },

  async enter(ctx) {
    const s = state;
    if (!s) return;
    const park = ctx.park;
    // 박경작이 쪼그려 갈라진 흙을 손끝으로 부스러뜨림 → 하늘을 봄 → 한숨
    await park.pose('crouch', ctx.run, 0.35);
    const hand = ctx.stageRoot.worldToLocal(park.socket('hand.r').getWorldPosition(new Vector3()));
    ctx.signal('sfx.step.soil', { pan: 0, gainDb: -6 });
    puff(ctx, [hand.x, 0.08, hand.z], 10, '#b59a72', { up: 0.25, spread: 0.12, size: 0.03, life: 0.9 });
    await ctx.wait(0.7);
    puff(ctx, [hand.x, 0.06, hand.z], 6, '#b59a72', { up: 0.2, spread: 0.1, size: 0.025, life: 0.8 });
    await ctx.wait(0.4);
    await park.pose('stand', ctx.run, 0.35);
    await park.face(new Vector3(PUMP_AT[0], 0, PUMP_AT[2]), ctx.run, 0.4);
    await ctx.wait(0.3);
    await park.face(new Vector3(ROSTER_POST[0], 0, ROSTER_POST[2]), ctx.run, 0.45);
    await ctx.bubble('sigh', park.root, 0.9);
    await park.face(FARM_MARKS.homeFacing, ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    resetPreview();
    const s = state;
    if (!targetId || index === null || !s) return;
    const park = ctx.park;
    if (index === 0) {
      // 기둥이 10° 들리고 먼 쿵 소리
      ctx.signal('sfx.drill#far', { pan: ctx.panOf(PUMP_AT) });
      const mast = s.mast;
      const lift = deg((mast?.userData.liftDeg as number | undefined) ?? -10);
      await ctx.parallel(
        park.face(new Vector3(PUMP_AT[0], 0, PUMP_AT[2]), ctx.run, 0.25),
        mast ? ctx.tween(0.5, (k) => (mast.rotation.x = lift * Math.sin(Math.PI * Math.min(1, k * 1.25))), ease.linear) : null,
      );
      if (mast) mast.rotation.x = 0;
      puff(ctx, [PUMP_AT[0], 0.05, PUMP_AT[2]], 6, '#c2a57a', { up: 0.2, spread: 0.5 });
    } else if (index === 1) {
      // 8번 이랑 쪽으로 호스가 0.4 m 풀리고 물방울 반짝
      const mat = hoseMaterial(ctx);
      const hose = headerPipe(ctx, mat, REEL_BANK[2] - 0.12, REEL_BANK[2] - 0.12);
      hose.position.x = REEL_BANK[0];
      hose.position.y = 0.2;
      const coil = part(s.reel, 'prop.drip-reel.coil');
      await ctx.parallel(
        park.face(new Vector3(REEL_BANK[0], 0, REEL_BANK[2]), ctx.run, 0.25),
        ctx.tween(
          0.45,
          (k) => {
            hose.scale.z = Math.max(0.0001, 0.4 * k);
            hose.position.y = 0.2 - 0.17 * k;
            if (coil) coil.rotation.x = -k * 2.4;
          },
          ease.out,
        ),
      );
      ctx.signal('sfx.drip', { pan: ctx.panOf(REEL_BANK), gainDb: -4 });
      sparkle(ctx, [REEL_BANK[0], 0, REEL_BANK[2] - 0.55], [0.2, 0.1], 6, '#cfe9fb', 0.05);
    } else {
      // 순서표가 펄럭
      ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(ROSTER_POST) });
      await ctx.parallel(
        park.face(new Vector3(ROSTER_POST[0], 0, ROSTER_POST[2]), ctx.run, 0.25),
        s.rosterSheet ? flutter(ctx, s.rosterSheet, 'x', 22, 0.55, 3) : flutter(ctx, s.roster, 'x', 10, 0.55, 3),
      );
    }
  },

  async confirm(ctx, _p, index) {
    resetPreview();
    const s = state;
    const farm = ctx.farm;
    if (!s || !farm) return;
    const park = ctx.park;
    /** 흔적이 같은 자리에 다시 그리는 사건 층 물체를 치운다 */
    const clearTemp = () => {
      for (const o of s.temp) o.removeFromParent();
      s.temp = [];
    };
    if (index === 0) {
      // A 4.4 s: 드릴 회전과 흙먼지 2.0 → 펌프와 관 → 물줄기, 포기가 young으로 1.2 → 먼 길 위 이웃 실루엣에 한숨
      await park.face(new Vector3(PUMP_AT[0], 0, PUMP_AT[2]), ctx.run, 0.2);
      ctx.signal('sfx.drill#run', { pan: ctx.panOf(PUMP_AT) });
      const mast = s.mast;
      const drill = s.drill;
      const lift = deg((mast?.userData.liftDeg as number | undefined) ?? -10);
      let dust = 0;
      await ctx.tween(
        1.8,
        (k) => {
          if (mast) mast.rotation.x = lift * Math.sin(Math.PI * Math.min(1, k * 3)) * (k < 0.33 ? 1 : 0);
          if (drill) drill.rotation.y = k * Math.PI * 16;
          s.rig.position.x = PUMP_AT[0] + Math.sin(k * 90) * 0.006;
          if (k * 9 > dust) {
            dust++;
            puff(ctx, [PUMP_AT[0] + 0.1, 0.04, PUMP_AT[2]], 5, '#c2a57a', { up: 0.35, spread: 0.6, size: 0.05, life: 0.9 });
          }
        },
        ease.linear,
      );
      ctx.shake(0.02, 0.3);
      s.rig.position.x = PUMP_AT[0];
      // 기계가 왼쪽 길로 물러나고 펌프가 놓임
      const pump = wellPump(ctx);
      pump.visible = false;
      const mat = hoseMaterial(ctx);
      const pipes = pumpPipes(ctx, mat);
      const outletLen = pipes.outlet.scale.x;
      const headerLen = pipes.header.scale.z;
      pipes.outlet.scale.x = 0.0001;
      pipes.header.scale.z = 0.0001;
      s.temp.push(pump, pipes.outlet, pipes.header);
      ctx.signal('sfx.step.soil', { pan: -0.8, gainDb: -6 });
      await ctx.parallel(
        ctx.tween(0.45, (k) => (s.rig.position.x = PUMP_AT[0] - 1.6 * k), ease.in).then(() => (s.rig.visible = false)),
        ctx.wait(0.15).then(() => ctx.popIn(pump, 0.3)),
      );
      await ctx.tween(0.35, (k) => {
        pipes.outlet.scale.x = Math.max(0.0001, outletLen * Math.min(1, k * 2));
        pipes.header.scale.z = Math.max(0.0001, headerLen * Math.max(0, k * 2 - 1));
      });
      // 물줄기 → 포기 회복 1.2
      ctx.signal('sfx.water.flow', { pan: ctx.panOf(PUMP_AT) });
      const outlet = new Vector3(PUMP_AT[0] + 0.72, 0.16, PUMP_AT[2]);
      farm.setEnvSoil('normal');
      farm.setSoil(Object.fromEntries(ALL_ROWS.map((r) => [r, 'wet'])));
      let jets = 0;
      const neighbor = peg(ctx, 'npc.neighbor-2', [...NEIGHBOR_AT], -110);
      neighbor.visible = false;
      await ctx.parallel(
        farm.onions.sweep(Object.fromEntries(ALL_ROWS.map((r) => [r, 'young'])), ctx.run, 1.2),
        ctx.tween(
          1.2,
          (k) => {
            if (k * 10 > jets) {
              jets++;
              waterJet(ctx, outlet, new Vector3(1, -0.3, 0), 6);
              sparkle(ctx, [HEADER_X + 0.1, 0, rowZ(1 + (jets % 8))], [0.3, 0.2], 3, '#cfe9fb', 0.12);
            }
          },
          ease.linear,
        ),
        ctx.wait(0.5).then(async () => {
          neighbor.visible = true;
          await ctx.bubble('sigh', [NEIGHBOR_AT[0], 1.75, NEIGHBOR_AT[2]], 0.7);
        }),
      );
      neighbor.visible = false;
      await park.face(FARM_MARKS.homeFacing, ctx.run, 0.2);
      droughtEndState(farm, 'pump');
      clearTemp();
      return;
    }
    if (index === 1) {
      // B 4.0 s: 둑을 따라 걸으며 서쪽 두렁에 본관 → 이랑마다 가는 호스 0.25 s → 뿌리 곁 물방울 → 포기 회복
      // B+compost 3.4 s: 5~8번 네 줄만 1.0 → 1~4번은 퇴비 흙이 젖어 갈라짐이 사라짐 → 감개에 절반이 남음
      const half = s.compost;
      const rows: readonly number[] = half ? HALF_ROWS : ALL_ROWS;
      const mat = hoseMaterial(ctx);
      const reel = s.reel;
      const coil = part(reel, 'prop.drip-reel.coil');
      // 박경작이 감개 곁으로 가서 감개와 함께 둑을 따라 서쪽으로
      await park.walk([new Vector3(REEL_BANK[0] + 0.1, 0, 2.5)], ctx.run, { duration: 0.45 });
      ctx.signal('sfx.step.soil', { pan: ctx.panOf(REEL_BANK), gainDb: -4 });
      const from = reel.position.clone();
      const to = new Vector3(...REEL_REST);
      park.play('walk', 0.1, { timeScale: 1.25 });
      park.root.rotation.y = deg(-90);
      const pathFrom = park.position.clone();
      await ctx.tween(
        0.75,
        (k) => {
          reel.position.lerpVectors(from, to, k);
          park.root.position.set(pathFrom.x + (REEL_REST[0] + 0.2 - pathFrom.x) * k, 0, 2.5);
          if (coil) coil.rotation.x = -k * 6;
        },
        ease.inOut,
      );
      park.play('idle', 0.15);
      await park.face(new Vector3(HEADER_X, 0, 0), ctx.run, 0.15);
      // 본관(서쪽 두렁) → 이랑마다 가는 호스
      const header = headerPipe(ctx, mat, REEL_REST[2] - 0.3, rowZ(rows[0]!) - 0.05);
      const headerLen = header.scale.z;
      header.scale.z = 0.0001;
      await ctx.tween(half ? 0.2 : 0.3, (k) => (header.scale.z = Math.max(0.0001, headerLen * k)), ease.out);
      const lines: DripLines = dripLines(ctx, rows, mat, 0);
      s.temp.push(header, lines.mesh);
      park.play('work', 0.15, { timeScale: 1.2 });
      if (half) {
        ctx.signal('sfx.drip', { pan: 0 });
        await ctx.tween(
          1.0,
          (k) => {
            rows.forEach((_r, i) => lines.setLength(i, k));
            setCoil(reel, 1 - 0.3 * k);
            if (coil) coil.rotation.x = -6 - k * 4;
          },
          ease.out,
        );
      } else {
        // 8번(둑 쪽)부터 1번까지
        const order = [...rows.keys()].reverse();
        for (const [n, i] of order.entries()) {
          if (n % 2 === 0) ctx.signal('sfx.drip', { pan: -0.2, gainDb: -4 });
          await ctx.tween(
            0.25,
            (k) => {
              lines.setLength(i, k);
              setCoil(reel, 1 - (0.65 * (n + k)) / rows.length);
              if (coil) coil.rotation.x = -6 - (n + k) * 1.2;
            },
            ease.out,
          );
        }
      }
      park.play('idle', 0.2);
      // 뿌리 곁 물방울 → 흙이 젖고 포기 회복
      ctx.signal('sfx.drip', { pan: 0 });
      for (const r of rows) sparkle(ctx, [0, 0, rowZ(r)], [6.4, 0.2], 10, '#cfe9fb', 0.14);
      farm.setEnvSoil('normal');
      farm.setSoil(Object.fromEntries(ALL_ROWS.map((r) => [r, 'wet'])));
      await ctx.parallel(farm.onions.sweep(Object.fromEntries(ALL_ROWS.map((r) => [r, 'young'])), ctx.run, half ? 0.8 : 0.7));
      await park.face(FARM_MARKS.homeFacing, ctx.run, 0.15);
      droughtEndState(farm, half ? 'drip-half' : 'drip');
      // 감개·호스는 흔적이 둑 서쪽 끝에 다시 그린다.
      reel.visible = false;
      clearTemp();
      return;
    }
    // C 4.2 s: 순서표를 들고 오른쪽 길로 나감 → 짧은 해 지기와 먼 회관 불빛 → 날이 다섯 번 바뀜 → 고랑에 물이 차고 포기 회복(1·2번은 누렇게 남음)
    const roster = s.roster;
    await park.walk([new Vector3(ROSTER_POST[0] - 0.3, 0, ROSTER_POST[2] - 0.45)], ctx.run, { duration: 0.75 });
    ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(ROSTER_POST) });
    roster.visible = false;
    park.play('walk', 0.1, { timeScale: 1.3 });
    const out0 = park.position.clone();
    park.root.rotation.y = deg(80);
    await ctx.tween(0.4, (k) => park.root.position.set(out0.x + (6.6 - out0.x) * k, 0, out0.z + (3.5 - out0.z) * k), ease.in);
    park.setVisible(false);
    park.play('idle', 0.1);
    // 짧은 해 지기 + 먼 회관 불빛(이웃 밭 너머)
    const hall: Mesh = lightPool(ctx, 0.16, '#ffd89a', 0.95);
    hall.rotation.x = Math.PI / 2;
    hall.position.set(2.6, 0.45, -5.3);
    hall.visible = false;
    ctx.sound.sceneAmbience('amb.farm.dusk', { fadeSeconds: 0.5 });
    await ctx.parallel(ctx.envTo('env.dusk', 0.6), ctx.wait(0.3).then(() => (hall.visible = true)));
    await ctx.wait(0.25);
    // 날이 다섯 번 바뀜 1.6 · 그동안 고랑에 물이 찬다
    ctx.sound.sceneAmbience(null, { fadeSeconds: 0.6 });
    await ctx.envTo('env.dry', 0.2);
    hall.visible = false;
    ctx.signal('sfx.water.flow', { pan: 0.6, gainDb: -3 });
    const strips = waterStrips(ctx, WATERED_ROWS, 0);
    s.temp.push(strips.mesh);
    farm.setEnvSoil('normal');
    const days = (async () => {
      for (let d = 0; d < 5; d++) {
        await ctx.sunScale(0.3, 0.14);
        await ctx.sunScale(1, 0.14);
      }
    })();
    await ctx.parallel(days, ctx.tween(1.4, (k) => strips.set(k), ease.inOut));
    // 포기 회복(물이 닿은 이랑만) · 박경작이 돌아와 선다
    farm.setSoil(Object.fromEntries(WATERED_ROWS.map((r) => [r, 'wet'])));
    farm.setSoil({ 1: 'cracked', 2: 'cracked' });
    park.place(FARM_MARKS.home[0], FARM_MARKS.home[1], FARM_MARKS.homeFacing);
    park.setVisible(true);
    for (const r of WATERED_ROWS) sparkle(ctx, [0, 0, rowZ(r) - 0.25], [6.4, 0.1], 6, '#cfe9fb', 0.05);
    await farm.onions.sweep(Object.fromEntries(WATERED_ROWS.map((r) => [r, 'young'])), ctx.run, 0.6);
    // 순서표는 창고 앞벽에(흔적이 다시 그린다)
    const wall = waterRoster(ctx, ROSTER_WALL, 0);
    s.temp.push(wall);
    await ctx.popIn(wall, 0.25);
    await ctx.sunScale(1, 0);
    droughtEndState(farm, 'schedule');
    clearTemp();
  },

  exit(ctx) {
    ctx.park.setVisible(true);
    // 해 세기는 사건 사이에 남으므로 되돌린다.
    void ctx.sunScale(1, 0);
    state = null;
  },
});
