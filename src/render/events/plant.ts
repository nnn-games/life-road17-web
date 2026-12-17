// 01 · 모종 심는 가을 `plant` (docs/scenes/02-staging.md 2절)
// 주 무대 · cam.farm.field · env.dusk. 진입: 박경작이 고랑에 쪼그려 흙 한 줌 쥐었다 일어난다(1.2 s).
// 도입에서 이어 오면 먼저 창고 값 종이의 빈 올해 칸을 1.2 s 비춘 뒤 밭 구도로 돌아온다.
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { defineEvent, type StageContext } from '../api.ts';
import { PartsBuilder } from '../geom.ts';
import { barleyShape, rowZ } from '../onions.ts';
import { ease, lerp } from '../timeline.ts';

const FERTILIZER_AT = [-4.6, 0, -1.2] as const;
const COMPOST_AT = [1.2, 0, -2.6] as const;
// 명세 (3.55, 0, −0.75)는 cam.farm.field에서 원두막 마루·지붕에 가린다(K6). 3번 이랑 오른쪽 끝 앞 고랑으로 옮긴다.
const BASKET_AT = [3.05, 0, 0.02] as const;
const ROWS_C = [1, 2, 3] as const;
const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const rowsOf = (rows: readonly number[], state: 'seedling' | 'barley') => Object.fromEntries(rows.map((r) => [r, state]));

/** 모종을 심었으면 둑의 모종 상자는 빈다. */
function emptyTrays(ctx: StageContext): void {
  for (const t of ctx.farm?.seedlingTrays ?? []) ctx.setVariant(t, 'empty');
}

/** 손에 쥔 흙 한 줌 */
function soilClump(ctx: StageContext): Mesh {
  const g = new PartsBuilder()
    .sphere(0.055, [0, 0, 0], '#5a3e34', { scale: [1.2, 0.8, 1], jitter: 0.25 })
    .sphere(0.03, [0.04, 0.02, 0.02], '#6d4d46', { jitter: 0.3 })
    .build();
  const m = new Mesh(ctx.own(g), ctx.materials.kit);
  m.name = 'fx.soil-clump';
  m.castShadow = true;
  return m;
}

/** 쇠스랑(자루 1.2 m, 갈퀴 넷). 손 소켓 기준으로 비스듬히 든다. */
function pitchfork(ctx: StageContext): Mesh {
  const b = new PartsBuilder().cyl(0.018, 0.02, 1.2, [0, 0, 0], '#8e6a5b', { seg: 6 });
  b.box([0.22, 0.03, 0.03], [0, -0.62, 0], '#7d7f80');
  for (const x of [-0.09, -0.03, 0.03, 0.09]) b.box([0.014, 0.2, 0.014], [x, -0.73, 0], '#7d7f80');
  const m = new Mesh(ctx.own(b.build()), ctx.materials.kit);
  m.name = 'prop.fork';
  m.rotation.set(0.5, 0, 0.25);
  m.castShadow = true;
  return m;
}

/** 박경작 손의 월드 위치 */
function handOf(ctx: StageContext): Vector3 {
  return ctx.park.socket('hand.r').getWorldPosition(new Vector3());
}

/** 흰 가루·흙 부스러기 같은 작은 입자 */
function puff(ctx: StageContext, at: Vector3, n: number, color: string, up: number, spread = 0.25): void {
  ctx.emit(n, (_i, p) => {
    p.x = at.x + (Math.random() - 0.5) * spread;
    p.y = at.y + Math.random() * 0.05;
    p.z = at.z + (Math.random() - 0.5) * spread;
    p.vx = (Math.random() - 0.5) * 0.35;
    p.vy = up * (0.6 + Math.random() * 0.6);
    p.vz = (Math.random() - 0.5) * 0.35;
    p.life = 0.5 + Math.random() * 0.4;
    p.size = 0.03 + Math.random() * 0.02;
    p.grow = 1.4;
    p.color = color;
    p.alpha = 0.85;
    p.gravity = up > 0.6 ? 0.2 : 2.2;
    p.drag = 1.6;
    p.floor = 0.02;
  });
}

/** 김 두 줄기(퇴비 더미 미리보기·쇠스랑질) */
function steam(ctx: StageContext, at: Vector3, seconds: number): Promise<void> {
  let acc = 0;
  let last = 0;
  return ctx.tween(
    seconds,
    (k) => {
      const t = k * seconds;
      acc += t - last;
      last = t;
      while (acc > 0.06) {
        acc -= 0.06;
        for (const dx of [-0.12, 0.14]) {
          ctx.emit(1, (_i, p) => {
            p.x = at.x + dx + (Math.random() - 0.5) * 0.05;
            p.y = at.y;
            p.z = at.z + (Math.random() - 0.5) * 0.05;
            p.vx = 0.05 + Math.random() * 0.04;
            p.vy = 0.35 + Math.random() * 0.15;
            p.vz = 0;
            p.life = 0.9;
            p.size = 0.07;
            p.grow = 2.4;
            p.color = '#f4ece0';
            p.alpha = 0.45;
            p.gravity = 0;
            p.drag = 0.6;
            p.floor = null;
          });
        }
      }
    },
    ease.linear,
  );
}

/** 이랑 1~3 위 옅은 초록 물결(0.8 s). 미리보기 층에 두며 다음 미리보기에서 비운다. */
function greenWave(ctx: StageContext): Promise<void> {
  const mat = ctx.own(new MeshStandardMaterial({ color: '#b6d77a', emissive: '#6f8f3f', emissiveIntensity: 0.35, transparent: true, opacity: 0, depthWrite: false, roughness: 1 }));
  const geo = ctx.own(new PlaneGeometry(6.7, 0.42, 24, 1));
  geo.rotateX(-Math.PI / 2);
  const strips: Mesh[] = [];
  for (const r of ROWS_C) {
    const m = new Mesh(geo, mat);
    m.position.set(0, 0.16, rowZ(r));
    m.renderOrder = 3;
    m.raycast = () => {};
    ctx.layer.add(m);
    strips.push(m);
  }
  const base = geo.getAttribute('position').array.slice();
  return ctx
    .tween(
      0.8,
      (k) => {
        mat.opacity = Math.sin(Math.PI * k) * 0.32;
        // 왼쪽→오른쪽으로 지나가는 물결 높이
        const pos = geo.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3]!;
          const front = lerp(-3.6, 3.6, k);
          const w = Math.exp(-Math.pow((x - front) / 0.9, 2));
          pos.setY(i, base[i * 3 + 1]! + w * 0.08);
        }
        pos.needsUpdate = true;
      },
      ease.linear,
    )
    .then(() => {
      mat.opacity = 0;
    });
}

/** 들썩임: 크기 y를 잠깐 키웠다 되돌린다. */
function heave(ctx: StageContext, obj: Group | import('three').Object3D, amount: number, seconds: number): Promise<void> {
  const sy = obj.scale.y;
  const sx = obj.scale.x;
  return ctx
    .tween(seconds, (k) => {
      obj.scale.y = sy * (1 + amount * k);
      obj.scale.x = sx * (1 - amount * 0.4 * k);
    }, ease.pulse)
    .then(() => {
      obj.scale.y = sy;
      obj.scale.x = sx;
    });
}

export default defineEvent({
  id: 'plant',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.dusk',
  assets: ['prop.fertilizer', 'prop.compost'],

  setup(ctx) {
    const farm = ctx.farm;
    const fert = ctx.add('prop.fertilizer', [...FERTILIZER_AT], { rotY: 18 });
    const compost = ctx.add('prop.compost', [...COMPOST_AT], { rotY: -10, scale: 0.7 });
    const basket = ctx.add('prop.barley-basket', [...BASKET_AT], { rotY: 10 });
    const rows = ROWS_C.map((r) => farm?.node(`row.${r}`)).filter((o): o is NonNullable<typeof o> => !!o);
    const midZ = (rowZ(1) + rowZ(3)) / 2;
    return [
      { object: fert, label: [FERTILIZER_AT[0], 1.25, FERTILIZER_AT[2]], focus: [...FERTILIZER_AT] },
      { object: compost, label: [COMPOST_AT[0], 1.05, COMPOST_AT[2]], focus: [...COMPOST_AT] },
      {
        object: basket,
        extra: rows,
        // 세 이랑과 바구니를 한 선택 영역으로(이랑 앞뒤 고랑까지). 다른 대상과 겹치지 않는다.
        hit: { center: [0.15, 0.14, midZ + 0.12], size: [7.2, 0.4, 1.8] },
        label: [BASKET_AT[0] - 0.15, 0.85, BASKET_AT[2] - 0.2],
        frame: { center: [0, 0, midZ], width: 6.95, depth: 1.42 },
        focus: [1.6, 0, midZ],
      },
    ];
  },

  async enter(ctx) {
    const farm = ctx.farm;
    if (ctx.from === 'intro' && farm) {
      // 도입에서 이어짐: 값 종이의 빈 올해 칸
      await ctx.cameraTo('cam.farm.shed', 0.9);
      const sheet = farm.priceSheet;
      await ctx.tween(1.2, (k) => sheet.set({ glow: Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.9 }), ease.linear);
      sheet.set({ glow: 0 });
      await ctx.cameraTo('cam.farm.field', 0.9);
    }
    // 고랑에 쪼그려 흙 한 줌(1.2 s)
    const park = ctx.park;
    await park.pose('crouch', ctx.run, 0.35);
    const soil = ctx.add(soilClump(ctx), [0, 0, 0], { parent: park.socket('hand.r') });
    await ctx.popIn(soil, 0.15);
    puff(ctx, handOf(ctx), 8, '#6d4d46', 0.3, 0.08);
    await ctx.wait(0.35);
    await ctx.popOut(soil, 0.12);
    soil.removeFromParent();
    await park.pose('stand', ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const focus = ctx.focusOf(targetId);
    const spec = ctx.target(targetId);
    if (!focus || !spec) return;
    if (index === 0) {
      ctx.signal('sfx.sack.drop', { pan: ctx.panOf(focus), gainDb: -10 });
      await ctx.parallel(ctx.park.stepToward(focus, 0.4, ctx.run, 0.35), heave(ctx, spec.object, 0.07, 0.45));
      puff(ctx, new Vector3(focus.x, 0.75, focus.z), 16, '#f6f2ea', 0.9, 0.5);
    } else if (index === 1) {
      await ctx.parallel(ctx.park.stepToward(focus, 0.4, ctx.run, 0.35), steam(ctx, new Vector3(focus.x, 0.5, focus.z), 0.55));
    } else {
      await ctx.parallel(ctx.park.face(focus, ctx.run, 0.25), greenWave(ctx));
    }
  },

  async confirm(ctx, _p, index) {
    const farm = ctx.farm;
    if (!farm) return;
    const park = ctx.park;
    const fert = ctx.target('e01.a')?.object ?? null;
    const compost = ctx.target('e01.b')?.object ?? null;
    if (index === 0) {
      // A 4.0 s: 걸어감 1.0 → 더미가 네 번에 줄고 흰 알갱이가 이랑을 쓸어 감 1.6 → 모종 일제히 1.0 → 저녁빛이 진해짐
      await park.walk([new Vector3(-3.35, 0, -0.3)], ctx.run, { duration: 1.0, facing: 225 });
      const sy = fert?.scale.y ?? 1;
      const steps = [0.78, 0.58, 0.4, 0.24];
      const shrink = (async () => {
        for (const [i, s] of steps.entries()) {
          if (fert) {
            const from = fert.scale.y;
            await ctx.tween(0.12, (k) => fert && (fert.scale.y = lerp(from, sy * s, k)), ease.out);
          }
          ctx.signal('sfx.sack.drop', { pan: -0.8 });
          puff(ctx, new Vector3(FERTILIZER_AT[0], 0.35, FERTILIZER_AT[2]), 6, '#f6f2ea', 0.6, 0.4);
          await ctx.wait(i < steps.length - 1 ? 0.28 : 0.1);
        }
        if (fert) await ctx.popOut(fert, 0.2);
      })();
      ctx.signal('sfx.granule', { pan: 0 });
      let lastX = -3.3;
      const sweep = ctx.tween(
        1.6,
        (k) => {
          const x = lerp(-3.3, 3.3, k);
          if (x - lastX < 0.08) return;
          lastX = x;
          ctx.emit(10, (i, p) => {
            const row = ALL_ROWS[(i + Math.floor(k * 37)) % 8]!;
            p.x = x + (Math.random() - 0.5) * 0.3;
            p.y = 0.45 + Math.random() * 0.25;
            p.z = rowZ(row) + (Math.random() - 0.5) * 0.25;
            p.vx = 0.6;
            p.vy = 0.3;
            p.vz = 0;
            p.life = 0.7;
            p.size = 0.022;
            p.grow = 1;
            p.color = '#fbf8f2';
            p.alpha = 1;
            p.gravity = 2.6;
            p.drag = 0.4;
            p.floor = 0.1;
          });
        },
        ease.linear,
      );
      await ctx.parallel(shrink, sweep, park.gesture('work', ctx.run, 1.6));
      ctx.signal('sfx.seed.sow#plant', { pan: 0 });
      await farm.onions.sweep(rowsOf(ALL_ROWS, 'seedling'), ctx.run, 1.0);
      emptyTrays(ctx);
      await ctx.envTo('env.dusk-deep', 0.4);
      return;
    }
    if (index === 1) {
      // B 4.4 s: 걸어감 1.2 → 쇠스랑질 1.4(더미 0.7→1.0, 김) → 이웃 인형 0.6 → 덧창 0.5 → 모종 심김
      await park.walk([new Vector3(0.75, 0, -1.72)], ctx.run, { duration: 1.2, facing: 150 });
      const fork = ctx.add(pitchfork(ctx), [0, 0, 0], { parent: park.socket('hand.r') });
      park.play('work', 0.2);
      for (const t of [0, 0.45, 0.9]) ctx.run.at(t, () => ctx.signal('sfx.fork', { pan: ctx.panOf(COMPOST_AT) }));
      const base = compost?.scale.x ?? 0.7;
      await ctx.parallel(
        compost ? ctx.scaleTo(compost, (base / 0.7) * 1.0, 1.4, ease.out) : null,
        steam(ctx, new Vector3(COMPOST_AT[0], 0.55, COMPOST_AT[2]), 1.4),
      );
      park.play('idle', 0.25);
      fork.removeFromParent();
      // 이웃 인형이 창가에 0.6 s
      const win = farm.node('bld.neighbor.window');
      const at = win ? win.getWorldPosition(new Vector3()) : new Vector3(4.2, 1.15, -2.23);
      const neighbor = ctx.add('npc.neighbor-1', [at.x, Math.max(0, at.y - 0.62), at.z + 0.05], { rotY: 200, scale: 0.6 });
      await ctx.popIn(neighbor, 0.15);
      await ctx.wait(0.45);
      neighbor.visible = false;
      ctx.signal('sfx.window.shut', { pan: ctx.panOf(at) });
      await farm.setWindowClosed(true, ctx.run, 0.5);
      // 퇴비 흙과 모종
      farm.setSoil(Object.fromEntries(ALL_ROWS.map((r) => [r, 'rich'])));
      ctx.signal('sfx.seed.sow#plant', { pan: 0 });
      await farm.onions.sweep(rowsOf(ALL_ROWS, 'seedling'), ctx.run, 0.7);
      emptyTrays(ctx);
      // 흔적(trace.compost-heap)이 같은 자리에 놓이므로 사건 더미는 숨긴다.
      if (compost) compost.visible = false;
      return;
    }
    // C 4.2 s: 걸어감 1.4 → 씨 뿌리는 궤적 입자, 세 이랑이 보리 덮개로 1.5 → 4~8번에 모종 1.0
    await park.walk([new Vector3(2.45, 0, 0.05)], ctx.run, { duration: 1.4, facing: 250 });
    farm.onions.setShape('barley', barleyShape('short'));
    ctx.signal('sfx.seed.sow#sow', { pan: 0.5 });
    park.play('work', 0.2, { timeScale: 0.8 });
    let lastX = 3.6;
    const arcs = ctx.tween(
      1.5,
      (k) => {
        const x = lerp(3.3, -3.3, k);
        if (lastX - x < 0.12) return;
        lastX = x;
        const hand = handOf(ctx);
        ctx.emit(6, (i, p) => {
          const row = ROWS_C[i % 3]!;
          const tz = rowZ(row) + (Math.random() - 0.5) * 0.2;
          const flight = 0.55;
          p.x = hand.x;
          p.y = hand.y;
          p.z = hand.z;
          p.vx = (x - hand.x) / flight;
          p.vz = (tz - hand.z) / flight;
          p.vy = (0.12 - hand.y) / flight + 0.5 * 3.2 * flight;
          p.life = flight + 0.15;
          p.size = 0.025;
          p.grow = 1;
          p.color = '#e8d79a';
          p.alpha = 1;
          p.gravity = 3.2;
          p.drag = 0;
          p.floor = 0.1;
        });
      },
      ease.linear,
    );
    await ctx.parallel(arcs, farm.onions.sweep(rowsOf(ROWS_C, 'barley'), ctx.run, 1.5));
    park.play('idle', 0.25);
    ctx.signal('sfx.seed.sow#plant', { pan: 0 });
    await farm.onions.sweep(rowsOf([4, 5, 6, 7, 8], 'seedling'), ctx.run, 1.0);
    emptyTrays(ctx);
  },
});
