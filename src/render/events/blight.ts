// 06 · 잎에 번진 병 `blight` · 돌발 (docs/scenes/02-staging.md 2절)
// tr.revisit → env.warm · cam.farm.field · 걱정. row.5·row.6이 onion.blight(퇴비 흙 compost면 row.6만), 포자 가루·날벌레·개구리 소리.
// 진입: 박경작이 얼룩진 잎을 문지르고(1.0 s) 손끝에서 잿빛 가루가 인다.
import { Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, Vector3 } from 'three';
import { defineEvent, type StageContext } from '../api.ts';
import { rowZ, type PlantState } from '../onions.ts';
import { ease, lerp } from '../timeline.ts';
import { drift, mist, puff } from './b/fx.ts';
import { type Own, paper, prep, rad, showState, sub, surface, type Surface } from './b/kit.ts';
import { doll } from './b/npc.ts';
import { SPOT } from './b/spots.ts';

const COMPOST = 'trace.compost-heap';
/** 붉은 동그라미 칸(달력 4 × 7). 원래 수확일과 보름 앞당긴 날 */
const DAY_LATE = 24;
const DAY_EARLY = 9;

function blightRows(ctx: StageContext): number[] {
  return ctx.hasTrace(COMPOST) ? [6] : [5, 6];
}

/** 수확 달력 쪽(날짜 칸에 붉은 동그라미). 글자 없이 칸과 점으로 */
export function drawCalendar(s: Surface, day: number): void {
  const { g, w, h } = s;
  paper(g, w, h, '#f8f1e2');
  g.fillStyle = '#c4553a';
  g.fillRect(0, 0, w, h * 0.16);
  const cols = 7;
  const rows = 4;
  const cw = (w - 20) / cols;
  const ch = (h * 0.8 - 16) / rows;
  g.strokeStyle = 'rgba(80, 60, 50, 0.45)';
  g.lineWidth = 1.5;
  g.fillStyle = 'rgba(70, 55, 45, 0.7)';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = 10 + c * cw;
      const y = h * 0.18 + 8 + r * ch;
      g.strokeRect(x, y, cw, ch);
      g.fillRect(x + 4, y + 4, 5, 3);
    }
  }
  const di = Math.max(0, Math.min(27, Math.round(day)));
  const cx = 10 + (di % cols) * cw + cw / 2;
  const cy = h * 0.18 + 8 + Math.floor(di / cols) * ch + ch / 2;
  g.strokeStyle = '#d0342c';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(cx, cy, cw * 0.46, ch * 0.42, -0.2, 0, Math.PI * 2);
  g.stroke();
  s.update();
}

/** 이웃 두 이랑의 잿빛 얼룩(0~1) */
export function neighborStains(own: Own): Mesh {
  const mat = own(new MeshStandardMaterial({ color: '#9a9b8c', transparent: true, opacity: 0, depthWrite: false, roughness: 1 }));
  const geo = own(new PlaneGeometry(1, 1));
  geo.rotateX(-Math.PI / 2);
  const root = new Mesh();
  root.name = 'fx.neighbor-stains';
  root.userData.id = 'fx.neighbor-stains';
  for (const [x, z, s] of [[3.95, -1.7, 0.42], [4.6, -1.22, 0.5], [5.25, -1.68, 0.38], [5.55, -1.2, 0.3], [4.25, -1.25, 0.3]] as const) {
    const m = new Mesh(geo, mat);
    m.position.set(x, 0.135, z);
    m.scale.set(s, 1, s * 0.7);
    m.rotation.y = x * 2.1;
    m.raycast = () => {};
    root.add(m);
  }
  root.userData.material = mat;
  return root;
}

export function setStains(stains: Object3D | null, k: number): void {
  const mat = stains?.userData.material as MeshStandardMaterial | undefined;
  if (!mat || !stains) return;
  mat.opacity = 0.62 * k;
  stains.visible = k > 0.001;
}

/** 안개 자취 한 겹(밭 둘레 사각 띠) */
function mistRing(ctx: StageContext, y: number, inset: number): Mesh {
  const mat = ctx.own(new MeshStandardMaterial({ color: '#eef3ee', transparent: true, opacity: 0, depthWrite: false, roughness: 1 }));
  const w = 7.2 - inset * 2;
  const d = 4.1 - inset * 2;
  const geo = ctx.own(new PlaneGeometry(1, 1));
  geo.rotateX(-Math.PI / 2);
  const root = new Mesh();
  root.name = 'fx.spray-mist';
  for (const [cx, cz, sx, sz] of [[0, -1.6 + inset, w, 0.35], [0, 2.45 - inset, w, 0.35], [-3.6 + inset, 0.42, 0.35, d], [3.6 - inset, 0.42, 0.35, d]] as const) {
    const m = new Mesh(geo, mat);
    m.position.set(cx, y, cz);
    m.scale.set(sx, 1, sz);
    m.raycast = () => {};
    root.add(m);
  }
  root.userData.material = mat;
  ctx.add(root);
  return root;
}

export default defineEvent({
  id: 'blight',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.warm',
  // kit-sort: 이 사건 뒤에 열리는 일 창(선별장)이 쓴다. 창에는 자원 목록이 없어 앞 사건이 받아 둔다(99 KB).
  assets: ['kit-weather', 'kit-villagers', 'kit-sort'],

  setup(ctx) {
    ctx.sound.clearScene();
    const farm = ctx.farm;
    if (farm && ctx.hasTrace(COMPOST)) {
      // 흙이 살아 있는 밭: 병은 row.6에만
      if (farm.onions.row(5) === 'blight') farm.onions.set({ 5: 'grown' });
    }
    // A: 등짐 분무기
    const sprayer = prep(ctx.add('prop.sprayer', [...SPOT.sprayer], { rotY: 25 }));
    // B: 둑 가운데 접힌 수거 자루
    const sack = prep(ctx.add('prop.collect-sack', [SPOT.bank[0], SPOT.bank[1], SPOT.bank[2]], { rotY: -10 }));
    showState(sack, 'folded');
    // C: 원두막 기둥의 수확 달력
    const cal = prep(ctx.add('prop.harvest-calendar', [SPOT.postBoard[0], SPOT.postBoard[1] - 0.22, SPOT.postBoard[2]], { scale: 1.15 }));
    const page = sub(cal, 'prop.harvest-calendar.page');
    const s = surface((r) => ctx.own(r), page, [232, 312]);
    if (s) {
      drawCalendar(s, DAY_LATE);
      cal.userData.surface = s;
    }
    // 이웃 이랑 얼룩(C 확정에서 번진다)
    const stains = ctx.add(neighborStains((r) => ctx.own(r)));
    setStains(stains, 0);
    return [
      { object: sprayer, label: [SPOT.sprayer[0], 1.25, SPOT.sprayer[2]], focus: [SPOT.sprayer[0] + 0.4, 0, SPOT.sprayer[2] + 0.3] },
      { object: sack, label: [SPOT.bank[0], 0.9, SPOT.bank[2]], focus: [SPOT.bank[0], 0, SPOT.bank[2]] },
      { object: cal, label: [SPOT.postBoard[0], 1.8, SPOT.postBoard[2]], focus: [SPOT.postBoard[0], 0, SPOT.postBoard[2] + 0.3] },
    ];
  },

  async enter(ctx) {
    // 얼룩진 잎을 문지른다(1.0 s) → 손끝에서 잿빛 가루
    const park = ctx.park;
    const row = blightRows(ctx).includes(5) ? 5 : 6;
    await park.face(new Vector3(-0.3, 0, rowZ(row)), ctx.run, 0.3);
    await park.pose('crouch', ctx.run, 0.35);
    park.play('work', 0.2, { timeScale: 0.7 });
    await ctx.wait(0.6);
    const hand = park.socket('hand.r').getWorldPosition(new Vector3());
    drift(ctx, hand, 14, '#b8b8ad', { spread: 0.08, push: new Vector3(0.1, 0.2, 0.05), alpha: 0.7, size: 0.035, life: 1.1 });
    await ctx.wait(0.4);
    park.play('idle', 0.2);
    await park.pose('stand', ctx.run, 0.35);
    await park.face(20, ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const focus = ctx.focusOf(targetId);
    const spec = ctx.target(targetId);
    if (!focus || !spec) return;
    if (index === 0) {
      // 노즐에서 안개 한 번
      const o = spec.object;
      const nz = (o.userData.nozzle as number[] | undefined) ?? [0.22, 0.83, 0.03];
      const at = o.localToWorld(new Vector3(nz[0], nz[1], nz[2]));
      ctx.signal('sfx.sprayer#puff', { pan: ctx.panOf(focus), gainDb: -6 });
      mist(ctx, at.sub(ctx.stageRoot.position), new Vector3(0.6, 0.15, 0.5), 18);
      await ctx.park.stepToward(focus, 0.4, ctx.run, 0.35);
    } else if (index === 1) {
      // 맨 위 자루가 열림
      const o = spec.object;
      await ctx.parallel(ctx.park.face(focus, ctx.run, 0.25), (async () => {
        showState(o, 'full');
        const s0 = o.scale.clone();
        await ctx.tween(0.45, (k) => o.scale.set(s0.x, s0.y * (0.6 + 0.4 * k), s0.z), ease.outBack);
        o.scale.copy(s0);
        await ctx.wait(0.1);
        showState(o, 'folded');
      })());
    } else {
      // 한 장 넘어갔다 돌아옴
      const page = sub(spec.object, 'prop.harvest-calendar.page');
      const flip = rad((page?.userData.flipDeg as number | undefined) ?? -165);
      const x0 = page?.rotation.x ?? 0;
      ctx.signal('sfx.calendar.flip', { pan: 0.8, gainDb: -6 });
      await ctx.parallel(
        ctx.park.face(focus, ctx.run, 0.25),
        page ? ctx.tween(0.55, (k) => (page.rotation.x = x0 + flip * 0.5 * Math.sin(Math.PI * k)), ease.linear) : null,
      );
      if (page) page.rotation.x = x0;
    }
  },

  async confirm(ctx, _p, index) {
    const farm = ctx.farm;
    const park = ctx.park;
    if (!farm) return;
    const sick = blightRows(ctx);
    if (index === 0) {
      // A 4.2 s: 분무기를 메고 밭 둘레를 빠르게 세 바퀴(세 자리에서 뿌림) → 얼룩이 멈추고 onion.grown → 개구리 소리 끊김
      const sprayer = ctx.target('e06.a')?.object ?? null;
      await park.walk([new Vector3(SPOT.sprayer[0] + 0.45, 0, SPOT.sprayer[2] + 0.35)], ctx.run, { duration: 0.75, facing: 230 });
      if (sprayer) sprayer.visible = false;
      const worn = prep(ctx.instance('prop.sprayer'));
      ctx.add(worn, [0, 0.62, -0.2], { parent: park.root, rotY: 180, scale: 0.9 });
      await ctx.wait(0.15);
      ctx.signal('sfx.sprayer#run', { pan: 0 });
      const rings = [mistRing(ctx, 0.32, 0.0), mistRing(ctx, 0.5, 0.25), mistRing(ctx, 0.68, 0.5)];
      const laps: readonly (readonly [number, number, number])[] = [
        [-3.55, 2.35, 90],
        [3.55, 2.3, 0],
        [3.55, -1.55, 270],
      ];
      for (const [i, [x, z, face]] of laps.entries()) {
        // 한 바퀴: 둘레 한 자리에서 나타나 뿌리며 몇 걸음
        await ctx.popOut(park.root, 0.08);
        park.place(x, z, face);
        await ctx.popIn(park.root, 0.08);
        const dir = new Vector3(Math.sin(rad(face)), 0, Math.cos(rad(face)));
        const to = new Vector3(x, 0, z).addScaledVector(dir, 1.2);
        const ringMat = rings[i]!.userData.material as MeshStandardMaterial;
        await ctx.parallel(
          park.walk([to], ctx.run, { duration: 0.55, sound: 'sfx.step.soil' }),
          ctx.tween(0.55, (k) => {
            ringMat.opacity = 0.32 * k;
            const nozzle = park.root.localToWorld(new Vector3(0.25, 0.85, 0.1));
            if (k > 0.05) mist(ctx, nozzle.sub(ctx.stageRoot.position), new Vector3(dir.x * 0.4 + 0.3, -0.1, dir.z * 0.4 + 0.3), 2);
          }, ease.out),
        );
      }
      // 얼룩이 멈추고 자란 포기로
      await farm.onions.sweep(Object.fromEntries(sick.map((r) => [r, 'grown' as PlantState])), ctx.run, 0.6);
      if (ctx.run.live) ctx.sound.sceneEffect('frogs-off');
      // 창고 앞으로 돌아와 분무기를 내려놓는다(흔적 trace.sprayer가 같은 자리에 놓인다).
      await ctx.popOut(park.root, 0.08);
      // 분무기 오른쪽에 선다(카메라 앞에 서면 분무기를 가린다).
      park.place(SPOT.sprayer[0] + 0.8, SPOT.sprayer[2] - 0.12, 250);
      worn.removeFromParent();
      await ctx.popIn(park.root, 0.08);
      await ctx.parallel(
        ...rings.map((r) => ctx.tween(0.5, (k) => ((r.userData.material as MeshStandardMaterial).opacity = 0.32 * (1 - k)), ease.in)),
        ctx.wait(0.5),
      );
      for (const r of rings) r.visible = false;
      return;
    }
    if (index === 1) {
      // B 4.4 s(퇴비 흙 3.4 s): 쪼그려 병든 포기를 뽑는다 → 찬 자루가 길가에 0.25 s 간격(흔적이 놓는다)
      const sack = ctx.target('e06.b')?.object ?? null;
      const half = ctx.hasTrace(COMPOST);
      const x1 = half ? 0 : 3.3;
      await park.walk([new Vector3(-2.9, 0, 1.0)], ctx.run, { duration: 0.8, facing: 90 });
      if (sack) showState(sack, 'full');
      await park.pose('crouch', ctx.run, 0.25);
      park.play('work', 0.2, { timeScale: 1.4 });
      const steps = half ? 4 : 7;
      const span = x1 + 3.3;
      for (let i = 0; i < steps; i++) {
        const a = -3.3 + (span * i) / steps;
        const b = -3.3 + (span * (i + 1)) / steps;
        for (const r of sick) farm.onions.removeRange(r, a, b);
        ctx.signal('sfx.weed.pull', { pan: lerp(-0.6, 0.4, i / steps), gainDb: -4 });
        for (const r of sick) puff(ctx, new Vector3((a + b) / 2, 0.15, rowZ(r)), 6, '#5a3e34', 0.6, 0.6, 0.5);
        await ctx.wait(half ? 0.22 : 0.2);
      }
      park.play('idle', 0.2);
      await park.pose('stand', ctx.run, 0.2);
      if (sack) sack.visible = false;
      await park.walk([new Vector3(3.2, 0, 3.3)], ctx.run, { duration: half ? 0.6 : 0.75, facing: 90 });
      return;
    }
    // C 3.8 s: 붉은 동그라미가 보름 앞당겨짐 → 남은 얼룩이 이웃 두 이랑으로 1.0 s 번짐 → 이웃 인형의 한숨
    const cal = ctx.target('e06.c')?.object ?? null;
    await park.walk([new Vector3(3.75, 0, 1.4)], ctx.run, { duration: 0.85, facing: 40 });
    const page = cal ? sub(cal, 'prop.harvest-calendar.page') : null;
    const s = cal?.userData.surface as Surface | undefined;
    if (page) {
      const flip = rad((page.userData.flipDeg as number | undefined) ?? -165);
      ctx.signal('sfx.calendar.flip', { pan: 0.8 });
      const x0 = page.rotation.x;
      await ctx.tween(0.35, (k) => (page.rotation.x = x0 + flip * Math.sin(Math.PI * k)), ease.linear);
      page.rotation.x = x0;
    }
    if (s) {
      ctx.signal('sfx.pen#short', { pan: 0.8, gainDb: -4 });
      await ctx.tween(0.6, (k) => drawCalendar(s, lerp(DAY_LATE, DAY_EARLY, k)), ease.inOut);
    }
    const stains = ctx.node('fx.neighbor-stains');
    const n1 = doll(ctx, 'npc.neighbor-1', [4.85, 0, -0.85], 200);
    n1.visible = false;
    drift(ctx, new Vector3(3.4, 0.2, rowZ(5)), 16, '#b8b8ad', { push: new Vector3(0.9, 0.05, -1.2), spread: 0.5, life: 1.2 });
    await ctx.parallel(
      ctx.tween(1.0, (k) => setStains(stains, k), ease.out),
      (async () => {
        await ctx.wait(0.3);
        await ctx.popIn(n1, 0.2);
      })(),
    );
    await ctx.bubble('sigh', n1, 0.9);
    // 같은 자리에 흔적(trace.early-harvest: 앞당긴 달력·이웃 얼룩)이 놓인다.
    if (cal) cal.visible = false;
    setStains(stains, 0);
  },
});
