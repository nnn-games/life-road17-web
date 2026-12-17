// 09 · 밭을 빌려 달라는 말 `solar` (docs/scenes/02-staging.md 2절)
// stage.counsel · cam.stage.round · env.interior-dusk · 평상. 책상 뒤에 업체 사람(npc.agent), 앞에 박경작(앉음).
// 회상 contract: 업체 사람이 명함을 미는 팔에 상인 실루엣이 0.8 s 겹쳤다 사라짐(움직임 줄이기 생략).
// young: 청년이 진입 때부터 게시판 앞 (1.6, 0, 0.4)에 수첩을 들고 서 있고 C 대상이 수첩으로 바뀐다.
// A·B 확정은 tr.insert로 주 무대를 잠깐 끼워 보인다(무대 뿌리를 바꿔 보이고 끝나면 되돌림).
import { Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { defineEvent, type StageContext, type TargetSpec, type V3 } from '../api.ts';
import type { EnvPresetId } from '../presets.ts';
import { ease, lerp } from '../timeline.ts';
import { glint } from './b/fx.ts';
import { group, paper, prep, showState, sub, surface, type Surface, toStage, wobbleLine, worldOf } from './b/kit.ts';
import { doll, raiseArm } from './b/npc.ts';
import { enteredWith, hasFlag, SPOT } from './b/spots.ts';
import { mainFarmRoot } from './b/scene.ts';

const PARK_SEAT: readonly [number, number, number, number] = [-0.36, 0.45, 0.74, 180];
const AGENT_SEAT: V3 = [0, 0, -0.62];
const YOUTH_AT: V3 = [1.6, 0, 0.4];
/** 의자 둘째 자리(첫 자리 x 1.55는 청년(1.6, 0.4)과 화면에서 겹친다) */
const BENCH_2: V3 = [2.1, 0.44, -0.4];
const NOTE_AT: V3 = [2.2, 1.35, -0.585];
const PARK_SIT_H = 0.36;

/** 게시판 쪽지(글자 없음: 줄 넷과 작은 밭 그림) */
export function drawNote(s: Surface): void {
  const { g, w, h } = s;
  paper(g, w, h, '#fff7e0');
  g.strokeStyle = '#2f3b55';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) wobbleLine(g, w * 0.12, h * (0.18 + i * 0.12), w * (0.62 + (i % 2) * 0.22), h * (0.18 + i * 0.12), i + 3, 1.4);
  // 밭 그림: 이랑 여덟 줄과 절반 칸
  g.strokeStyle = '#6f8f3f';
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) wobbleLine(g, w * 0.14, h * (0.7 + i * 0.04), w * 0.86, h * (0.7 + i * 0.04), i + 9, 0.8);
  s.update();
}

/** 청년 수첩 쪽: 밭의 쉰 해를 받아 적는 줄(0~1만큼 찬다) */
export function drawNotebookPage(s: Surface, k: number): void {
  const { g, w, h } = s;
  paper(g, w, h, '#fdf8ec');
  g.strokeStyle = 'rgba(120, 150, 190, 0.45)';
  g.lineWidth = 1;
  for (let i = 1; i < 12; i++) {
    g.beginPath();
    g.moveTo(4, (h * i) / 12);
    g.lineTo(w - 4, (h * i) / 12);
    g.stroke();
  }
  g.strokeStyle = '#2f3b55';
  g.lineWidth = 2.4;
  const total = 10 * Math.max(0, Math.min(1, k));
  for (let i = 0; i < Math.ceil(total); i++) {
    const part = Math.min(1, total - i);
    const x1 = w * 0.1 + w * (0.62 + ((i * 13) % 5) * 0.05) * part;
    wobbleLine(g, w * 0.1, (h * (i + 1.6)) / 12, x1, (h * (i + 1.6)) / 12, i + 1, 1.0);
  }
  s.update();
}

function seatPark(ctx: StageContext): void {
  ctx.park.place(PARK_SEAT[0], PARK_SEAT[2], PARK_SEAT[3]);
  void ctx.park.pose('sit', null, 0);
  ctx.park.root.position.y = PARK_SEAT[1] - PARK_SIT_H;
}

/** 머리 대신 뿌리를 살짝 숙여 끄덕임(믹서가 머리 뼈를 덮어써서) */
async function nod(ctx: StageContext, times: number): Promise<void> {
  const r = ctx.park.root;
  const x0 = r.rotation.x;
  for (let i = 0; i < times; i++) {
    await ctx.tween(0.32, (k) => (r.rotation.x = x0 + Math.sin(Math.PI * k) * 0.12), ease.inOut);
  }
  r.rotation.x = x0;
}

/**
 * tr.insert: 주 무대를 잠깐 보인다. play 안에서 farm 뿌리에 물체를 더하고, 끝나면 무대·박경작·구도·환경을 되돌린다.
 * 건너뛰는 중이면 끼워 보기를 생략한다(끝 상태가 상담실이므로).
 */
async function insertFarm(ctx: StageContext, env: EnvPresetId, play: (farmRoot: Object3D, layer: Object3D) => Promise<void>, withPark: boolean): Promise<void> {
  const farmRoot = mainFarmRoot(ctx);
  if (!farmRoot || ctx.instant) return;
  const room = ctx.stageRoot;
  const saved = { pos: farmRoot.position.clone(), vis: farmRoot.visible };
  const park = ctx.park.root;
  const parkSaved = { parent: park.parent, pos: park.position.clone(), rot: park.rotation.clone(), vis: park.visible };
  const layer = group('insert.layer');
  farmRoot.add(layer);
  farmRoot.position.copy(room.position);
  farmRoot.visible = true;
  room.visible = false;
  if (withPark) {
    farmRoot.add(park);
    ctx.park.place(0, 1.0, 20);
  }
  try {
    await ctx.parallel(ctx.cameraTo('cam.farm.field', 0), ctx.envTo(env, 0));
    await play(farmRoot, layer);
  } finally {
    layer.removeFromParent();
    farmRoot.visible = saved.vis;
    farmRoot.position.copy(saved.pos);
    room.visible = true;
    if (withPark && parkSaved.parent) {
      parkSaved.parent.add(park);
      park.position.copy(parkSaved.pos);
      park.rotation.copy(parkSaved.rot);
      park.visible = parkSaved.vis;
    }
    await ctx.parallel(ctx.cameraTo('cam.stage.round', 0), ctx.envTo('env.interior-dusk', 0));
  }
}

export default defineEvent({
  id: 'solar',
  stage: 'stage.counsel',
  camera: 'cam.stage.round',
  env: 'env.interior-dusk',
  assets: ['kit-counsel', 'kit-villagers', 'kit-farm-life', 'ch.youth'],

  setup(ctx, view) {
    ctx.sound.clearScene();
    ctx.sound.sceneAmbience('amb.office', { fadeSeconds: 1.0 });
    // 업체 사람(책상 뒤, 앉음)과 박경작(책상 앞, 등이 보임)
    const agent = doll(ctx, 'npc.agent', AGENT_SEAT, 0, { seated: true });
    agent.userData.id = 'solar.agent';
    seatPark(ctx);
    // 경계 말뚝 모형과 명함은 사건마다 새로 놓는다(확정 연출이 움직이므로 무대 고정물에 두지 않는다). 키트에 구운 자리 그대로.
    // 모형은 곁탁자(x −1.3~−0.75) 안에서 조금 왼쪽으로 옮겨 앉은 박경작의 모자에 덜 가리게, 명함은 9×5.5 cm가 화면에서 읽히게 키운다.
    const model = prep(ctx.add('prop.stake-model'));
    model.position.x -= 0.05;
    const card = prep(ctx.add('prop.bizcard', undefined, { scale: 1.8 }));
    if (card) {
      // 광택 지나감에 쓸 재질(공용 재질을 건드리지 않게 복제)
      card.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && m.material instanceof MeshStandardMaterial) {
          m.material = ctx.own(m.material.clone());
          card.userData.gloss = m.material;
        }
      });
      card.userData.home = card.position.toArray();
    }
    const young = hasFlag(view, 'young');
    let c: TargetSpec | null = null;
    if (young) {
      const youth = prep(ctx.add('ch.youth', YOUTH_AT, { rotY: -35 }));
      youth.userData.id = 'echo.youth';
      const nb = prep(ctx.instance('prop.youth-notebook'));
      nb.userData.id = 'solar.notebook';
      const sock = sub(youth, 'socket.youth.notebook') ?? youth;
      ctx.add(nb, [0, 0, 0], { parent: sock });
      nb.rotation.x = -1.15;
      showState(nb, 'closed');
      const page = sub(nb, 'prop.youth-notebook.open.page');
      const s = surface((r) => ctx.own(r), page, [110, 156]);
      if (s) {
        drawNotebookPage(s, 0.25);
        nb.userData.page = s;
      }
      // 대상 물체는 청년(층 바로 아래)으로 둔다. 표지 좌표는 대상의 부모 기준이라 손 소켓에 붙은 수첩을 대상으로 두면 청년이 돌 때 표지가 화면 밖으로 간다.
      c = { object: youth, extra: [nb], label: [YOUTH_AT[0], 1.95, YOUTH_AT[2]], focus: [YOUTH_AT[0] - 0.5, 0, YOUTH_AT[2] + 0.3], hit: { center: [YOUTH_AT[0], 1.0, YOUTH_AT[2]], size: [0.7, 1.7, 0.6] } };
    } else {
      const board = ctx.node('prop.notice-board');
      if (board) c = { object: board, label: [1.9, 1.95, -0.6], focus: [1.9, 0, 0.1] };
    }
    const targets: (TargetSpec | null)[] = [
      model ? { object: model, label: [-1.0, 1.25, 0.0], focus: [-0.7, 0, 0.6] } : null,
      card ? { object: card, label: [0.1, 1.15, 0.2], focus: [0.0, 0, 0.7], hit: { center: [0.1, 0.8, 0.2], size: [0.6, 0.6, 0.6] } } : null,
      c,
    ];
    return targets;
  },

  async enter(ctx, view) {
    const agent = ctx.node('solar.agent');
    if (!agent) return;
    // 업체 사람이 명함을 앞으로 민다.
    const push = raiseArm(ctx, agent, 'r', 0.32, 0.5);
    if (hasFlag(view, 'contract') || enteredWith(view, 'contract')) {
      if (!ctx.reducedMotion && !ctx.instant) {
        // 2번 상인 실루엣이 0.8 s 겹쳤다 사라짐
        const ghost = doll(ctx, 'npc.merchant', AGENT_SEAT, 0, { seated: true });
        const mats: MeshStandardMaterial[] = [];
        ghost.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          const src = Array.isArray(m.material) ? m.material[0] : m.material;
          if (!(src instanceof MeshStandardMaterial)) return;
          const mat = ctx.own(src.clone());
          mat.transparent = true;
          mat.depthWrite = false;
          mat.opacity = 0;
          mat.color.multiplyScalar(0.55);
          m.material = mat;
          mats.push(mat);
        });
        ghost.position.x += 0.04;
        await ctx.parallel(
          push,
          raiseArm(ctx, ghost, 'r', 0.32, 0.5),
          ctx.tween(0.8, (k) => {
            for (const m of mats) m.opacity = 0.55 * Math.sin(Math.PI * k);
          }, ease.linear),
        );
        ghost.visible = false;
        return;
      }
    }
    await push;
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const spec = ctx.target(targetId);
    if (!spec) return;
    if (index === 0) {
      // 모형 절반에 작은 말뚝이 솟음
      const stakes = sub(spec.object, 'prop.stake-model.stakes');
      if (!stakes) return;
      const down = (stakes.userData.downY as number | undefined) ?? -0.007;
      const up = (stakes.userData.upY as number | undefined) ?? 0.04;
      ctx.signal('sfx.stake.hit#soft', { pan: -0.4, gainDb: -6 });
      await ctx.tween(0.3, (k) => (stakes.position.y = lerp(down, up, k)), ease.out);
      await ctx.wait(0.15);
      await ctx.tween(0.15, (k) => (stakes.position.y = lerp(up, down, k)), ease.in);
      stakes.position.y = down;
    } else if (index === 1) {
      // 명함 위로 광택이 지나감
      const mat = spec.object.userData.gloss as MeshStandardMaterial | undefined;
      glint(ctx, toStage(ctx, worldOf(spec.object, [0, 0.01, 0])), 5, '#ffffff', 0.04);
      if (mat) {
        mat.emissive.set('#ffffff');
        await ctx.tween(0.5, (k) => (mat.emissiveIntensity = 0.6 * Math.sin(Math.PI * k)), ease.linear);
        mat.emissiveIntensity = 0;
      }
    } else {
      const nb = ctx.node('solar.notebook');
      if (nb && spec.extra?.includes(nb)) {
        // 수첩이 반쯤 열림
        showState(nb, 'open');
        await ctx.wait(0.45);
        showState(nb, 'closed');
        return;
      }
      // 압정이 반짝
      const pins = sub(spec.object, 'prop.notice-board.pins');
      glint(ctx, pins ? toStage(ctx, worldOf(pins)) : new Vector3(1.9, 1.5, -0.55), 10, '#fff0c0', 0.3);
      ctx.signal('sfx.pin', { pan: 0.6, gainDb: -10 });
      await ctx.wait(0.5);
    }
  },

  async confirm(ctx, _p, index) {
    const park = ctx.park;
    const agent = ctx.node('solar.agent');
    if (index === 0) {
      // A 3.8 s: 서류가 박경작에게 → 끄덕임 → tr.insert 밭 동쪽 절반에 말뚝 10개(0.15 s 간격)
      const doc = prep(ctx.add('prop.claim-form', [0.05, 0.76, -0.3], { rotY: 180 }));
      ctx.signal('sfx.card.slide#long', { pan: 0 });
      if (agent) void raiseArm(ctx, agent, 'r', 0.3, 0.3);
      await ctx.moveTo(doc, [-0.3, 0.76, 0.22], 0.6, ease.out);
      await nod(ctx, 2);
      const model = ctx.target('e09.a')?.object ?? null;
      const stakes = sub(model, 'prop.stake-model.stakes');
      if (stakes) stakes.position.y = (stakes.userData.upY as number | undefined) ?? 0.04;
      await insertFarm(
        ctx,
        'env.dusk',
        async (_root, layer) => {
          for (const [i, [x, z]] of SPOT.stakes.entries()) {
            const st = prep(ctx.instance('prop.boundary-stake'));
            st.position.set(x, 0.6, z);
            layer.add(st);
            ctx.signal(`sfx.stake.hit#main.${(i % 3) + 1}`, { pan: lerp(-0.2, 0.6, x / 3.3), gainDb: -4 });
            await ctx.tween(0.12, (k) => (st.position.y = lerp(0.6, -0.15, k)), ease.in);
            await ctx.wait(0.03);
          }
          await ctx.wait(0.45);
        },
        false,
      );
      return;
    }
    if (index === 1) {
      // B 3.6 s: 명함을 밀어 돌려줌 → tr.insert 해 진 밭에 박경작 혼자 2.0 s, 하늘이 밤으로
      const card = ctx.target('e09.b')?.object ?? null;
      ctx.signal('sfx.card.slide#main', { pan: 0 });
      if (card) await ctx.moveTo(card, [0.02, card.position.y, -0.32], 0.5, ease.out);
      if (agent) await raiseArm(ctx, agent, 'r', 0, 0.3);
      await insertFarm(
        ctx,
        'env.dusk-deep',
        async () => {
          await ctx.parallel(ctx.envTo('env.hut-night', 2.0), ctx.cameraTo('cam.farm.intro', 2.0));
          await ctx.wait(0.2);
        },
        true,
      );
      return;
    }
    const nb = ctx.node('solar.notebook');
    if (nb) {
      // C+young 3.8 s: 청년이 수첩을 펼침 → 박경작이 옆(의자)에 앉음 → 수첩 쪽에 줄이 1.6 s 차오름
      const youth = ctx.node('echo.youth');
      showState(nb, 'open');
      ctx.signal('sfx.paper.flutter#main.2', { pan: 0.5, gainDb: -6 });
      park.root.position.y = 0;
      // 청년 뒤를 돌아(앞을 지나면 몸이 겹친다) 의자 둘째 자리에 앉는다. 청년은 박경작 쪽으로 몸을 돌려 수첩을 보인다.
      await park.walk([new Vector3(0.4, 0, 1.25), new Vector3(2.3, 0, 0.85), new Vector3(BENCH_2[0] + 0.15, 0, BENCH_2[2] + 0.35)], ctx.run, { duration: 1.3, sound: 'sfx.step.wood' });
      park.place(BENCH_2[0], BENCH_2[2], 0);
      await park.pose('sit', ctx.run, 0.25);
      park.root.position.y = BENCH_2[1] - PARK_SIT_H;
      if (youth) await ctx.rotateTo(youth, 110, 0.25);
      const s = nb.userData.page as Surface | undefined;
      ctx.signal('sfx.pen#long', { pan: 0.5, gainDb: -6 });
      await ctx.tween(1.6, (k) => s && drawNotebookPage(s, lerp(0.25, 1, k)), ease.linear);
      if (s) drawNotebookPage(s, 1);
      return;
    }
    // C 3.6 s: 게시판에 쪽지를 붙임 → 울리지 않는 전화 말풍선
    park.root.position.y = 0;
    await park.walk([new Vector3(0.4, 0, 1.25), new Vector3(1.6, 0, 0.45), new Vector3(2.05, 0, 0.05)], ctx.run, { duration: 1.3, facing: 160, sound: 'sfx.step.wood' });
    const note = prep(ctx.add('prop.notice-note', [NOTE_AT[0], NOTE_AT[1], NOTE_AT[2] + 0.012]));
    note.userData.id = 'solar.note';
    const s = surface((r) => ctx.own(r), note, [128, 160], { exclude: sub(note, 'prop.notice-note.pin') });
    if (s) drawNote(s);
    note.visible = false;
    await park.gesture('work', ctx.run, 0.25);
    await ctx.popIn(note, 0.2);
    ctx.signal('sfx.pin', { pan: 0.7 });
    await park.face(180, ctx.run, 0.3);
    await ctx.bubble('phone', park.root, 1.3);
  },

  exit(ctx) {
    ctx.park.root.position.y = 0;
    ctx.park.root.rotation.x = 0;
  },
});
