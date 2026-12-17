// 04 · 늦게 온 서리 `frost` · 돌발 (docs/scenes/02-staging.md 2절)
// tr.season → env.cold 저녁 → tr.nightfall → env.frost-night · cam.farm.night. 부직포 두루마리 넷이 창고 전등 아래, 박경작 입김.
// pumasi면 이웃 셋이 손전등(원뿔 빛 4 m, 25°)을 들고 오른쪽 마당에 이미 서 있고 C 대상이 이 무리로 바뀐다(e04.c+pumasi).
// 빛은 점광원을 더하지 않고 더하기 혼합 원뿔·빛 웅덩이로 그린다(셰이더 재컴파일 방지).
import { Group, type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { defineEvent, type StageContext, type TargetSpec } from '../api.ts';
import { FARM_MARKS } from '../farm.ts';
import { rowZ } from '../onions.ts';
import { ease, lerp } from '../timeline.ts';
import { FLEECE_STACK_AT, NEIGHBOR_ROWS, ROW_LENGTH, fleeceCover, fleeceMaterial } from '../traces/frost.ts';
import {
  beamCone,
  bendTo,
  deg,
  hop,
  kit,
  lightPool,
  parkBreath,
  parkUpright,
  part,
  peg,
  pegArm,
  nightReadable,
  sparkle,
} from './support-a.ts';

const BANK_AT = [0.6, 0.18, 2.85] as const;
const POST_HOOK = [3.8, 1.13, 2.92] as const;
/** 말뚝 고리 손전등 축척(세로 화면에서도 대상이 보이게 과장) */
const FLASHLIGHT_SCALE = 2.3;
const PUMASI_AT: readonly (readonly [number, number, number])[] = [
  [4.3, 0, 1.75],
  [4.85, 0, 2.05],
  [5.35, 0, 1.7],
];
const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

interface Light {
  readonly beam: Mesh;
  readonly pool: Mesh;
}

interface FrostState {
  rolls: Object3D[];
  rollGroup: Group;
  thermometer: Object3D;
  needle: Object3D | null;
  needleBase: number;
  flashlight: Object3D;
  flashLight: Light;
  pumasi: boolean;
  neighbors: Object3D[];
  neighborLights: Light[];
  covers: Mesh[];
}

let state: FrostState | null = null;

/** 손전등 빛(원뿔 + 땅 빛 웅덩이). parent의 +Z로 뻗는다. */
function flashBeam(ctx: StageContext, parent: Object3D, origin: readonly [number, number, number] = [0, 0, 0.176], length = 3.2): Light {
  const beam = beamCone(ctx, length, 25, '#ffe6b0', 0.24);
  beam.position.set(...origin);
  parent.add(beam);
  const pool = lightPool(ctx, 0.55, '#ffd89a', 0.35);
  ctx.layer.add(pool);
  return { beam, pool };
}

/** 빛 켜고 끄기. 웅덩이는 빛이 닿는 땅(원뿔 끝 방향 2.2 m, 높이 0.02)에 둔다. */
function setLight(light: Light, on: boolean): void {
  light.beam.visible = on;
  light.pool.visible = on;
  if (!on) return;
  const o = light.beam.getWorldPosition(new Vector3());
  const d = new Vector3(0, 0, 1).applyQuaternion(light.beam.getWorldQuaternion(light.beam.quaternion.clone()));
  // 땅과 만나는 점(아래로 향하지 않으면 2.2 m 앞)
  const t = d.y < -0.05 ? Math.min(3, o.y / -d.y) : 2.2;
  const parentRoot = light.pool.parent;
  const hit = o.clone().addScaledVector(d, t);
  if (parentRoot) parentRoot.worldToLocal(hit);
  light.pool.position.set(hit.x, 0.03, hit.z);
}

/** 이웃이 든 손전등(손 높이에서 앞·아래로) */
function neighborFlashlight(ctx: StageContext, n: Object3D): Light {
  const arm = pegArm(n, 'r') ?? n;
  const holder = new Group();
  holder.name = 'fx.neighbor-flashlight';
  // 오른팔 끝(어깨 원점에서 0.5 m 아래)에서 앞으로 25° 숙인 빛
  holder.position.set(0, -0.48, 0.06);
  // 팔(앞으로 60°)과 합쳐 앞쪽 25° 아래로 비춘다.
  holder.rotation.x = deg(85);
  arm.add(holder);
  if (arm !== n) arm.rotation.x = deg(-60);
  const torch = ctx.instance('prop.flashlight', { required: false });
  if (!torch.userData.fallback) {
    holder.add(torch);
    torch.scale.setScalar(1.2);
  } else torch.removeFromParent();
  return flashBeam(ctx, holder, [0, 0, 0.2], 2.8);
}

function rollStack(ctx: StageContext): { group: Group; rolls: Object3D[] } {
  const group = new Group();
  group.name = 'prop.fleece-roll.stack';
  group.userData.id = 'prop.fleece-roll.stack';
  ctx.layer.add(group);
  group.position.set(FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2]);
  group.rotation.y = deg(4);
  const rolls: Object3D[] = [];
  const at: [number, number, number][] = [
    [0, 0, -0.13],
    [0.04, 0, 0.13],
    [0.02, 0.22, 0],
    [-0.03, 0.22, 0.0],
  ];
  // 아래 둘, 위 하나 반 엇갈림(4개)
  at[3] = [0.02, 0.42, 0.0];
  for (const p of at) {
    const r = kit(ctx, 'prop.fleece-roll', p, { parent: group });
    rolls.push(r);
  }
  return { group, rolls };
}

function resetPreview(ctx: StageContext): void {
  const s = state;
  if (!s) return;
  const top = s.rolls[s.rolls.length - 1];
  const tail = top ? part(top, 'prop.fleece-roll.tail') : null;
  if (tail) {
    tail.visible = false;
    tail.scale.z = 1;
  }
  if (s.needle) s.needle.rotation.z = s.needleBase;
  setLight(s.flashLight, false);
  const lens = part(s.flashlight, 'prop.flashlight.lens');
  if (lens) lens.visible = false;
  for (const [i, n] of s.neighbors.entries()) n.rotation.y = s.neighbors.length ? neighborFacing(i) : n.rotation.y;
  for (const l of s.neighborLights) setLight(l, true);
  void ctx;
}

/** 이웃 무리가 박경작(밭) 쪽을 보는 방위 */
function neighborFacing(i: number): number {
  const p = PUMASI_AT[i]!;
  return Math.atan2(FARM_MARKS.home[0] - p[0], FARM_MARKS.home[1] - p[2]) + (i - 1) * 0.15;
}

/** 이랑 덮개를 서쪽에서 동쪽으로 펼친다 */
function unroll(ctx: StageContext, cover: Mesh, length: number, seconds: number): Promise<void> {
  cover.scale.x = 0.001;
  cover.visible = true;
  return ctx.tween(seconds, (k) => (cover.scale.x = Math.max(0.001, length * k)), ease.out);
}

export default defineEvent({
  id: 'frost',
  stage: 'main-farm',
  camera: 'cam.farm.night',
  env: 'env.cold',
  assets: ['kit-weather', 'kit-villagers'],

  setup(ctx, view) {
    const pumasi = view.run.flags.includes('pumasi') || !!view.targets[2]?.changed;
    const { group: rollGroup, rolls } = rollStack(ctx);
    const thermometer = kit(ctx, 'prop.thermometer', [...BANK_AT], { rotY: 10 });
    const needle = part(thermometer, 'prop.thermometer.needle');
    // 밤 둑 위에서도 보이게 달빛 같은 옅은 발광(빛을 더하지 않는다)
    nightReadable(ctx, thermometer, '#9fb4e0', 0.7);
    // 세로 화면(768 × 1024, cam.farm.night 70 px/m)에서도 대상이 읽히게 과장한다.
    thermometer.scale.setScalar(1.6);
    const flashlight = kit(ctx, 'prop.flashlight', [...POST_HOOK], { rotY: 200 });
    flashlight.rotation.order = 'YXZ';
    flashlight.rotation.x = Math.PI / 2;
    flashlight.scale.setScalar(FLASHLIGHT_SCALE);
    nightReadable(ctx, flashlight, '#ffd08a', 0.75);
    const flashLight = flashBeam(ctx, flashlight);
    setLight(flashLight, false);
    const neighbors: Object3D[] = [];
    const neighborLights: Light[] = [];
    if (pumasi) {
      (['npc.neighbor-1', 'npc.neighbor-2', 'npc.neighbor-3'] as const).forEach((id, i) => {
        const n = peg(ctx, id, [...PUMASI_AT[i]!], 0);
        n.rotation.y = neighborFacing(i);
        neighbors.push(n);
        neighborLights.push(neighborFlashlight(ctx, n));
      });
    }
    state = { rolls, rollGroup, thermometer, needle, needleBase: needle?.rotation.z ?? 0, flashlight, flashLight, pumasi, neighbors, neighborLights, covers: [] };
    const targets: TargetSpec[] = [
      {
        object: rollGroup,
        hit: { center: [FLEECE_STACK_AT[0], 0.3, FLEECE_STACK_AT[2]], size: [1.45, 0.75, 0.75] },
        label: [FLEECE_STACK_AT[0], 1.05, FLEECE_STACK_AT[2]],
        focus: [FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2] + 0.6],
      },
      {
        object: thermometer,
        hit: { center: [BANK_AT[0], 0.9, BANK_AT[2]], size: [0.6, 1.45, 0.6] },
        label: [BANK_AT[0], 1.85, BANK_AT[2]],
        focus: [BANK_AT[0], 0, BANK_AT[2] - 0.5],
      },
      pumasi
        ? {
            object: neighbors[1]!,
            extra: [neighbors[0]!, neighbors[2]!],
            hit: { center: [4.83, 0.8, 1.88], size: [1.7, 1.6, 0.9] },
            label: [4.85, 2.0, 1.95],
            focus: [4.2, 0, 1.6],
          }
        : {
            object: flashlight,
            hit: { center: [POST_HOOK[0], 0.95, POST_HOOK[2]], size: [0.6, 0.8, 0.6] },
            label: [POST_HOOK[0], 1.62, POST_HOOK[2]],
            focus: [POST_HOOK[0] - 0.5, 0, POST_HOOK[2] - 0.4],
          },
    ];
    // 이웃 손전등은 진입 연출에서 하나씩 켠다(건너뛰면 켜진 끝 상태).
    for (const l of neighborLights) setLight(l, false);
    return targets;
  },

  async enter(ctx) {
    const s = state;
    if (!s) return;
    const park = ctx.park;
    // 해 지기 2.0(창고 전등이 켜짐) ∥ 입김
    ctx.sound.sceneAmbience('amb.frost-night', { fadeSeconds: 2 });
    const breaths = (async () => {
      for (let i = 0; i < 3; i++) {
        parkBreath(ctx);
        await ctx.wait(0.7);
      }
    })();
    await ctx.parallel(ctx.envTo('env.frost-night', 2.0), breaths);
    // 두루마리를 본다
    await park.face(new Vector3(FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2]), ctx.run, 0.4);
    parkBreath(ctx);
    await ctx.wait(0.6);
    if (s.pumasi) {
      // 이웃 손전등이 하나씩 켜진다
      await park.face(new Vector3(PUMASI_AT[1]![0], 0, PUMASI_AT[1]![2]), ctx.run, 0.35);
      for (const l of s.neighborLights) {
        ctx.signal('sfx.flashlight.click', { pan: 0.7 });
        setLight(l, true);
        await ctx.wait(0.3);
      }
      ctx.signal('sfx.step.soil', { pan: 0.7, gainDb: -8 });
    }
    parkBreath(ctx);
    await park.face(FARM_MARKS.homeFacing, ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    resetPreview(ctx);
    const s = state;
    if (!targetId || index === null || !s) return;
    const park = ctx.park;
    if (index === 0) {
      // 맨 위 두루마리가 0.3 m 풀렸다 감김
      const top = s.rolls[s.rolls.length - 1];
      const tail = top ? part(top, 'prop.fleece-roll.tail') : null;
      ctx.signal('sfx.fleece.unroll#short', { pan: ctx.panOf(FLEECE_STACK_AT) });
      await ctx.parallel(
        park.face(new Vector3(FLEECE_STACK_AT[0], 0, FLEECE_STACK_AT[2]), ctx.run, 0.25),
        tail
          ? ctx.tween(
              0.55,
              (k) => {
                tail.visible = true;
                tail.scale.z = Math.max(0.01, Math.sin(Math.PI * k));
              },
              ease.linear,
            )
          : null,
      );
      if (tail) tail.visible = false;
    } else if (index === 1) {
      // 바늘이 한 칸 내려가고 잎끝 반짝임이 짙어짐
      const step = deg((s.thermometer.userData.stepDeg as number | undefined) ?? 24);
      const needle = s.needle;
      await ctx.parallel(
        park.face(new Vector3(BANK_AT[0], 0, BANK_AT[2]), ctx.run, 0.25),
        needle ? ctx.tween(0.35, (k) => (needle.rotation.z = s.needleBase + step * k), ease.outBack) : null,
      );
      for (const r of ALL_ROWS) sparkle(ctx, [0, 0, rowZ(r)], [6.4, 0.3], 10, '#eef6ff', 0.3);
    } else if (s.pumasi) {
      // 손전등 빛이 박경작 쪽을 한 번 훑음
      ctx.signal('sfx.flashlight.click', { pan: 0.7, gainDb: -6 });
      const n = s.neighbors[1]!;
      const base = n.rotation.y;
      await ctx.parallel(
        park.face(new Vector3(PUMASI_AT[1]![0], 0, PUMASI_AT[1]![2]), ctx.run, 0.25),
        ctx.tween(
          0.55,
          (k) => {
            n.rotation.y = base + Math.sin(Math.PI * 2 * k) * 0.35;
            setLight(s.neighborLights[1]!, true);
          },
          ease.linear,
        ),
      );
      n.rotation.y = base;
      setLight(s.neighborLights[1]!, true);
    } else {
      // 손전등이 한 번 켜졌다 꺼짐
      const lens = part(s.flashlight, 'prop.flashlight.lens');
      ctx.signal('sfx.flashlight.click', { pan: ctx.panOf(POST_HOOK) });
      await park.face(new Vector3(POST_HOOK[0], 0, POST_HOOK[2]), ctx.run, 0.25);
      setLight(s.flashLight, true);
      if (lens) lens.visible = true;
      await ctx.wait(0.3);
      setLight(s.flashLight, false);
      if (lens) lens.visible = false;
    }
  },

  async confirm(ctx, _p, index) {
    resetPreview(ctx);
    const s = state;
    const farm = ctx.farm;
    if (!s || !farm) return;
    const park = ctx.park;
    const mat = fleeceMaterial(ctx);
    const dawn = async (seconds: number, navy = false) => {
      ctx.sound.sceneAmbience(null, { fadeSeconds: seconds });
      await ctx.envTo('env.cold', seconds);
      if (navy) await ctx.skyTo('sky.frost-night', '#2f3b55', 0.3);
    };
    /** 확정 끝: 사건 층 덮개는 흔적이 같은 자리에 다시 그린다. */
    const clearCovers = () => {
      for (const c of s.covers) c.removeFromParent();
      s.covers = [];
    };
    if (index === 0) {
      // A 4.4 s: 손전등을 입에 묾 → 이랑마다 흰 천이 0.25 s씩 덮임(두루마리가 줄어듦) → 새벽빛 1.0 → 허리를 펴고 선다
      const head = park.socket('head');
      const torch = kit(ctx, 'prop.flashlight', [0, 0, 0], { parent: head });
      torch.userData.eventProp = true;
      // 머리 뼈 방향과 상관없이 몸 앞쪽 20° 아래로 비추게 놓는다(입에 문 자리).
      park.root.updateWorldMatrix(true, true);
      const rootQ = park.root.getWorldQuaternion(new Quaternion());
      const want = rootQ.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), deg(20)));
      torch.quaternion.copy(head.getWorldQuaternion(new Quaternion()).invert().multiply(want));
      torch.position.copy(head.worldToLocal(head.getWorldPosition(new Vector3()).add(new Vector3(0, -0.02, 0.05).applyQuaternion(rootQ))));
      const beam = flashBeam(ctx, torch, [0, 0, 0.18], 2.6);
      ctx.signal('sfx.flashlight.click', { pan: 0 });
      setLight(beam, true);
      const west = -ROW_LENGTH / 2 - 0.25;
      await park.walk([new Vector3(FLEECE_STACK_AT[0] + 0.2, 0, -1.3), new Vector3(west, 0, rowZ(1))], ctx.run, { duration: 0.9 });
      ctx.signal('sfx.fleece.unroll#cover', { pan: -0.6 });
      const covers = ALL_ROWS.map((r) => {
        const c = fleeceCover(ctx, mat, -ROW_LENGTH / 2, rowZ(r), ROW_LENGTH);
        c.visible = false;
        return c;
      });
      s.covers = covers;
      park.play('walk', 0.15, { timeScale: 1.1 });
      for (const [i, r] of ALL_ROWS.entries()) {
        const at = park.position.clone();
        await ctx.parallel(
          unroll(ctx, covers[i]!, ROW_LENGTH, 0.25),
          ctx.tween(0.25, (k) => {
            park.root.position.set(west, 0, lerp(at.z, rowZ(r) + 0.25, k));
            setLight(beam, true);
          }, ease.linear),
        );
        // 두 이랑마다 두루마리 하나가 없어진다.
        if (i % 2 === 1) {
          const roll = s.rolls[s.rolls.length - 1 - Math.floor(i / 2)];
          if (roll) roll.visible = false;
        }
        if (i === 3) ctx.signal('sfx.fleece.unroll#cover', { pan: -0.6, gainDb: -3 });
      }
      park.play('idle', 0.2);
      await ctx.parallel(dawn(1.0), ctx.tween(1.0, (k) => (beam.beam.scale.setScalar(Math.max(0.01, 1 - k))), ease.linear));
      setLight(beam, false);
      torch.removeFromParent();
      parkBreath(ctx);
      await park.face(160, ctx.run, 0.3);
      clearCovers();
      return;
    }
    if (index === 1) {
      // B 3.8 s: 아침으로 1.5 → row.5~7이 frost-tip → 이웃 인형이 다가옴 → 박경작이 좌우로 두 번 몸을 돌림(±20°) → 이웃이 돌아감
      await dawn(1.2);
      await farm.onions.sweep({ 5: 'frost-tip', 6: 'frost-tip', 7: 'frost-tip' }, ctx.run, 0.6);
      for (const r of [5, 6, 7]) sparkle(ctx, [0, 0, rowZ(r)], [6.4, 0.3], 14, '#eef6ff', 0.32);
      const n = peg(ctx, 'npc.neighbor-1', [4.6, 0, 1.75], -90);
      await hop(ctx, n, [1.25, 0, 1.5], 0.5, { height: 0.05 });
      await park.face(new Vector3(1.25, 0, 1.5), ctx.run, 0.15);
      const facing = park.root.rotation.y;
      await ctx.tween(
        0.6,
        (k) => {
          park.root.rotation.y = facing + Math.sin(k * Math.PI * 4) * deg(20);
        },
        ease.linear,
      );
      park.root.rotation.y = facing;
      await hop(ctx, n, [4.6, 0, 1.75], 0.4, { height: 0.05 });
      n.visible = false;
      return;
    }
    if (s.pumasi) {
      // C+pumasi 3.8 s: 이웃들이 곧장 흩어짐 → 이웃 이랑과 박경작 이랑이 함께 1.0 s에 덮임 → 불빛이 밖으로 0.8 → 별이 남은 남색 새벽
      ctx.signal('sfx.step.soil', { pan: 0.6 });
      const spots: [number, number, number][] = [
        [3.6, 0, 2.35],
        [-3.55, 0, 0.5],
        [3.7, 0, -1.0],
      ];
      await ctx.parallel(...s.neighbors.map((n, i) => hop(ctx, n, spots[i]!, 0.7, { height: 0.05 }).then(() => bendTo(ctx, n, 24, 0.12))));
      park.play('work', 0.2, { timeScale: 1.3 });
      ctx.signal('sfx.fleece.unroll#cover', { pan: 0 });
      const own = ALL_ROWS.map((r) => fleeceCover(ctx, mat, -ROW_LENGTH / 2, rowZ(r), ROW_LENGTH));
      const nb = NEIGHBOR_ROWS.map((r) => fleeceCover(ctx, mat, r.x - r.length / 2, r.z, r.length, 0.04));
      s.covers = [...own, ...nb];
      await ctx.parallel(
        ...own.map((c) => unroll(ctx, c, ROW_LENGTH, 1.0)),
        ...nb.map((c, i) => unroll(ctx, c, NEIGHBOR_ROWS[i]!.length, 1.0)),
        ctx.wait(0.2).then(() => s.rolls.forEach((r) => (r.visible = false))),
      );
      park.play('idle', 0.2);
      // 불빛이 밖으로(오른쪽 길) 0.8
      ctx.signal('sfx.step.soil', { pan: 0.9, gainDb: -6 });
      await ctx.parallel(
        ...s.neighbors.map((n, i) =>
          bendTo(ctx, n, 0, 0.1).then(() =>
            ctx.tween(0.7, (k) => {
              n.position.lerp(new Vector3(7.2, 0, 3.4 + i * 0.2), k * 0.35);
              setLight(s.neighborLights[i]!, true);
            }, ease.in),
          ),
        ),
      );
      for (const [i, n] of s.neighbors.entries()) {
        n.visible = false;
        setLight(s.neighborLights[i]!, false);
      }
      await dawn(0.8, true);
      clearCovers();
      return;
    }
    // C 4.6 s: 손전등을 듦 → 이웃 셋이 0.4 s 간격으로 옴 → 불빛 넷이 오른쪽 밖으로 나가 하늘 아래 점으로 → 이웃 두 이랑 덮임 → 박경작 이랑이 맨 마지막 1.2 s → 새벽
    const post = new Vector3(POST_HOOK[0] - 0.35, 0, POST_HOOK[2] - 0.5);
    const lens = part(s.flashlight, 'prop.flashlight.lens');
    const helpers = (['npc.neighbor-1', 'npc.neighbor-2', 'npc.neighbor-3'] as const).map((id, i) => {
      const n = peg(ctx, id, [6.8 + i * 0.3, 0, 3.5], -90);
      n.visible = false;
      return n;
    });
    const helperLights = helpers.map((n) => neighborFlashlight(ctx, n));
    for (const l of helperLights) setLight(l, false);
    const arrive = helpers.map(async (n, i) => {
      await ctx.wait(0.2 + i * 0.4);
      n.visible = true;
      ctx.signal('sfx.flashlight.click', { pan: 0.85, gainDb: -6 });
      await hop(ctx, n, [4.25 + i * 0.4, 0, 2.2 - (i % 2) * 0.35], 0.5, { height: 0.05 });
      n.rotation.y = deg(-120);
      setLight(helperLights[i]!, true);
    });
    const grab = (async () => {
      await park.walk([post], ctx.run, { duration: 1.1 });
      await park.face(new Vector3(POST_HOOK[0], 0, POST_HOOK[2]), ctx.run, 0.1);
      ctx.signal('sfx.flashlight.click', { pan: ctx.panOf(POST_HOOK) });
      park.socket('hand.r').add(s.flashlight);
      s.flashlight.userData.eventProp = true;
      s.flashlight.position.set(0, 0, 0.05);
      s.flashlight.rotation.set(deg(20), 0, 0);
      s.flashlight.scale.setScalar(1.0);
      if (lens) lens.visible = true;
      setLight(s.flashLight, true);
    })();
    await ctx.parallel(grab, ...arrive);
    // 넷이 오른쪽 밖으로 0.5 → 먼 이웃 밭의 불빛 점 넷 1.0(이웃 두 이랑 덮임)
    ctx.signal('sfx.step.soil', { pan: 0.9, gainDb: -6 });
    const outs = [...helpers.map((n, i) => ({ o: n, light: helperLights[i]! })), { o: park.root, light: s.flashLight }];
    await ctx.parallel(
      ...outs.map(({ o, light }, i) => {
        const from = o.position.clone();
        const to = new Vector3(6.9, 0, 2.2 + i * 0.3);
        return ctx.tween(0.5, (k) => {
          o.position.lerpVectors(from, to, k);
          if (o === park.root) o.rotation.y = deg(90);
          setLight(light, true);
        }, ease.in);
      }),
    );
    for (const { o, light } of outs) {
      setLight(light, false);
      if (o !== park.root) o.visible = false;
    }
    park.setVisible(false);
    // 먼 불빛 점(하늘 그림 아래, 이웃 밭 너머)
    const dots: Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const d = lightPool(ctx, 0.14, '#ffe2a8', 0.95);
      d.rotation.x = Math.PI / 2;
      d.position.set(1.5 + i * 0.5, 0.35 + (i % 2) * 0.05, -5.2 - i * 0.1);
      dots.push(d);
    }
    ctx.signal('sfx.fleece.unroll#cover', { pan: 0.8, gainDb: -6 });
    const nb = NEIGHBOR_ROWS.map((r) => fleeceCover(ctx, mat, r.x - r.length / 2, r.z, r.length, 0.04));
    await ctx.parallel(
      ...nb.map((c, i) => unroll(ctx, c, NEIGHBOR_ROWS[i]!.length, 0.8)),
      ctx.tween(1.0, (k) => dots.forEach((d, i) => (d.position.x = 1.5 + i * 0.5 - k * 0.5)), ease.linear),
    );
    // 박경작 이랑이 맨 마지막 1.2(불빛 점이 돌아오는 동안)
    ctx.signal('sfx.fleece.unroll#cover', { pan: 0 });
    const own = ALL_ROWS.map((r) => fleeceCover(ctx, mat, -ROW_LENGTH / 2, rowZ(r), ROW_LENGTH));
    s.covers = [...own, ...nb];
    s.rolls.forEach((r) => (r.visible = false));
    await ctx.parallel(...own.map((c, i) => ctx.wait(i * 0.05).then(() => unroll(ctx, c, ROW_LENGTH, 0.8))));
    for (const d of dots) d.visible = false;
    // 새벽: 박경작이 말뚝 곁에 돌아와 선다
    park.place(post.x, post.z, 200);
    park.setVisible(true);
    setLight(s.flashLight, false);
    if (lens) lens.visible = false;
    // 손전등은 말뚝 고리로 돌려 둔다.
    ctx.layer.add(s.flashlight);
    s.flashlight.position.set(...POST_HOOK);
    s.flashlight.rotation.set(Math.PI / 2, deg(200), 0);
    s.flashlight.scale.setScalar(FLASHLIGHT_SCALE);
    await dawn(0.4);
    parkBreath(ctx);
    clearCovers();
  },

  exit(ctx) {
    ctx.sound.sceneAmbience(null);
    parkUpright(ctx);
    ctx.park.setVisible(true);
    // 박경작 소켓에 붙인 소품(입에 문 손전등·든 손전등)을 뗀다(층 밖이라 자동으로 비워지지 않는다).
    for (const name of ['head', 'hand.r'] as const) {
      for (const c of [...ctx.park.socket(name).children]) if (c.userData.eventProp) c.removeFromParent();
    }
    state = null;
  },
});
