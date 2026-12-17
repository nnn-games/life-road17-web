// 07 · 선별장 회의 `sorting` · 일 (docs/scenes/02-staging.md 2절)
// stage.meeting · cam.stage.round · env.interior-warm · 결심. 긴 탁자에 농가 인형 6과 박경작(pose.sit, (0, 0, 0.6)).
// pumasi면 3번의 이웃 셋이 탁자 왼쪽에 앉는다. 회상 young: 청년이 맨 뒤 (−0.4, 0, −1.5)에서 수첩을 편다(0.4 s).
import { Vector3, type Object3D, type MeshStandardMaterial } from 'three';
import { defineEvent, type StageContext, type TargetSpec } from '../api.ts';
import { ease, lerp } from '../timeline.ts';
import { arc, glint, steam } from './b/fx.ts';
import { prep, rad, showState, sub, surface, type Surface } from './b/kit.ts';
import { doll, raiseArm, turnTo } from './b/npc.ts';
import { hasFlag } from './b/spots.ts';
import { handWrap } from './support-a.ts';

/** 탁자 자리(kit-meeting prop.meeting-table extras.seats): x, 앉는 면 y, z, 방위 */
type Seat = readonly [number, number, number, number];
const PARK_SEAT: Seat = [0, 0.45, 0.6, 180];
const SEATS: Readonly<Record<string, Seat>> = {
  backL2: [-0.9, 0.45, -0.98, 0],
  backL1: [-0.3, 0.45, -0.98, 0],
  backR1: [0.3, 0.45, -0.98, 0],
  backR2: [0.9, 0.45, -0.98, 0],
  frontL: [-0.8, 0.45, 0.6, 180],
  frontR: [0.8, 0.45, 0.6, 180],
  end: [1.58, 0.45, -0.2, 270],
};
const CUPS_FALLBACK = [-0.14, 0.835, 0.16, -0.598, 0.835, -0.56, -0.386, 0.835, -0.56, 0.386, 0.835, -0.56, 0.598, 0.835, -0.56, -0.516, 0.835, 0.16, 0.516, 0.835, 0.16, 1.1, 0.835, 0];
const BOX_AT = [0.3, 0, 1.4] as const;
const YOUTH_AT = [-0.4, 0, -1.5] as const;
/** 박경작이 앉은 자세에서 엉덩이 높이(ch.park sit 0.36 m) */
const PARK_SEAT_H = 0.36;
const CHALK_PX = [600, 360] as const;

interface Seated {
  readonly doll: Object3D;
  readonly group: 'farmer' | 'pumasi';
}

/** 칠판 바탕(분필 지운 자국) */
function boardBase(s: Surface): void {
  const { g, w, h } = s;
  g.fillStyle = '#2f4a3e';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(230, 236, 226, ${0.03 + (i % 5) * 0.012})`;
    const x = (Math.sin(i * 12.7) * 0.5 + 0.5) * w;
    const y = (Math.sin(i * 7.9 + 2) * 0.5 + 0.5) * h;
    g.beginPath();
    g.ellipse(x, y, 30 + (i % 7) * 9, 6 + (i % 3) * 4, Math.sin(i) * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  // 나무 테 안쪽 그림자
  g.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  g.lineWidth = 10;
  g.strokeRect(0, 0, w, h);
}

function chalk(g: CanvasRenderingContext2D, width: number): void {
  g.strokeStyle = 'rgba(244, 242, 232, 0.92)';
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
}

/** 큰 손글씨 무늬(마을 이름, 글자 아님) 0~1 */
function drawBigWord(s: Surface, k: number): void {
  boardBase(s);
  const { g, w, h } = s;
  chalk(g, 9);
  const n = Math.floor(160 * k);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const t = i / 160;
    const x = w * (0.12 + 0.76 * t) + Math.sin(t * 38) * 16;
    const y = h * 0.45 - Math.cos(t * 38) * 34 * (0.7 + 0.3 * Math.sin(t * 7)) + Math.sin(t * 5) * 10;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  if (k >= 1) {
    // 밑줄 두 번
    chalk(g, 6);
    g.beginPath();
    g.moveTo(w * 0.14, h * 0.74);
    g.quadraticCurveTo(w * 0.5, h * 0.79, w * 0.86, h * 0.72);
    g.stroke();
  }
  s.update();
}

/** 열두 집 명단(짧은 분필 획 열두 줄) 0~12 */
function drawRoster(s: Surface, lines: number): void {
  boardBase(s);
  const { g, w, h } = s;
  chalk(g, 6);
  const n = Math.max(0, Math.min(12, Math.floor(lines)));
  for (let i = 0; i < n; i++) {
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    const x0 = w * (0.1 + col * 0.45);
    const y = h * (0.15 + row * 0.135);
    const len = w * (0.22 + ((i * 7) % 5) * 0.025);
    // 점(집 표시)과 흔들리는 이름 획
    g.beginPath();
    g.arc(x0, y, 4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x0 + 16, y);
    for (let k = 1; k <= 10; k++) g.lineTo(x0 + 16 + (len * k) / 10, y + Math.sin(i * 3.1 + k * 1.9) * 5);
    g.stroke();
  }
  s.update();
}

/** 7C 흔적 칠판 종이(trace.meeting-board, 세로 0.3×0.42 m): 열두 집 명단 한 줄씩. 10번 책상에도 같은 그림 */
export function drawRosterSheet(s: Surface): void {
  const { g, w, h } = s;
  g.fillStyle = '#34503f';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  g.lineWidth = 8;
  g.strokeRect(0, 0, w, h);
  chalk(g, 4);
  for (let i = 0; i < 12; i++) {
    const y = h * (0.09 + i * 0.072);
    const x0 = w * 0.14;
    const len = w * (0.42 + ((i * 7) % 5) * 0.07);
    g.beginPath();
    g.arc(x0, y, 3, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x0 + 12, y);
    for (let k = 1; k <= 8; k++) g.lineTo(x0 + 12 + (len * k) / 8, y + Math.sin(i * 2.7 + k * 1.9) * 3);
    g.stroke();
  }
  s.update();
}

function seatPark(ctx: StageContext): void {
  const park = ctx.park;
  park.place(PARK_SEAT[0], PARK_SEAT[2], PARK_SEAT[3]);
  void park.pose('sit', null, 0);
  park.root.position.y = PARK_SEAT[1] - PARK_SEAT_H;
}

function cupsOf(ctx: StageContext): Vector3[] {
  const cupNode = ctx.node('prop.paper-cup');
  const raw = (cupNode?.userData.cups as number[] | undefined) ?? CUPS_FALLBACK;
  const out: Vector3[] = [];
  for (let i = 0; i + 2 < raw.length; i += 3) out.push(new Vector3(raw[i]!, raw[i + 1]! + 0.06, raw[i + 2]!));
  return out;
}

export default defineEvent({
  id: 'sorting',
  stage: 'stage.meeting',
  camera: 'cam.stage.round',
  env: 'env.interior-warm',
  // kit-sort: 이어 하기로 일 창이 이 사건 위에서 열릴 때 선별장 키트가 있도록 함께 받는다.
  assets: ['kit-meeting', 'kit-villagers', 'kit-farm-life', 'ch.youth', 'kit-sort'],

  setup(ctx, view) {
    ctx.sound.clearScene();
    ctx.sound.sceneAmbience('amb.meeting', { fadeSeconds: 1.0 });
    const pumasi = hasFlag(view, 'pumasi');
    // 인형: 품앗이 이웃 셋은 탁자 왼쪽(모자·장화 색으로 알아본다)
    const seated: Seated[] = [];
    const put = (seat: Seat, id: string, variant: string | undefined, group: Seated['group']) => {
      const d = doll(ctx, id, [seat[0], 0, seat[2]], seat[3], { seated: true, ...(variant ? { variant } : {}) });
      d.userData.seatGroup = group;
      seated.push({ doll: d, group });
    };
    if (pumasi) {
      put(SEATS.backL2!, 'npc.neighbor-1', undefined, 'pumasi');
      put(SEATS.backL1!, 'npc.neighbor-2', undefined, 'pumasi');
      put(SEATS.frontL!, 'npc.neighbor-3', undefined, 'pumasi');
      put(SEATS.backR1!, 'npc.farmer', 'a', 'farmer');
      put(SEATS.backR2!, 'npc.farmer', 'b', 'farmer');
      put(SEATS.frontR!, 'npc.farmer', 'c', 'farmer');
      put(SEATS.end!, 'npc.farmer', 'a', 'farmer');
    } else {
      put(SEATS.backL2!, 'npc.farmer', 'a', 'farmer');
      put(SEATS.backL1!, 'npc.farmer', 'b', 'farmer');
      put(SEATS.backR1!, 'npc.farmer', 'c', 'farmer');
      put(SEATS.backR2!, 'npc.farmer', 'a', 'farmer');
      put(SEATS.frontR!, 'npc.farmer', 'b', 'farmer');
      put(SEATS.end!, 'npc.farmer', 'c', 'farmer');
    }
    ctx.layer.userData.seated = seated;
    seatPark(ctx);
    // 3B 오른손 천은 7번 회의에서도 보인다(흔적 표 '다른 무대 5·7번').
    if (ctx.hasTrace('trace.blistered-hands')) handWrap(ctx);

    // A: 선별기와 분담금 통(키트 좌표)
    const sorter = prep(ctx.add('prop.sorter'));
    showState(sub(sorter, 'prop.sorter.lamp'), 'off');
    const jar = prep(ctx.add('prop.coin-jar'));
    // B: 박경작 발치의 개인 상자
    const box = prep(ctx.add('prop.onion-box', [...BOX_AT], { rotY: -12 }));
    // C: 뒷벽 칠판
    const board = prep(ctx.add('prop.chalkboard'));
    const s = surface((r) => ctx.own(r), sub(board, 'prop.chalkboard.surface'), CHALK_PX, { emissive: '#ffffff', emissiveIntensity: 0.05 });
    if (s) {
      boardBase(s);
      s.update();
      board.userData.surface = s;
    }
    // 회상 young: 맨 뒤의 청년(진입에서 수첩을 편다)
    if (hasFlag(view, 'young')) {
      const youth = prep(ctx.add('ch.youth', [...YOUTH_AT], { rotY: 10 }));
      youth.name = 'echo.youth';
      youth.userData.id = 'echo.youth';
      const nb = prep(ctx.instance('prop.youth-notebook'));
      const sock = sub(youth, 'socket.youth.notebook') ?? youth;
      ctx.add(nb, [0, 0, 0], { parent: sock, scale: 1.0 });
      nb.rotation.x = -1.1;
      nb.name = 'echo.notebook';
      nb.userData.id = 'echo.notebook';
      showState(nb, 'closed');
    }
    const jp = jar.position;
    const bp = board.position;
    const targets: TargetSpec[] = [
      { object: sorter, extra: [jar], label: [-1.45, 1.6, -0.45], focus: [jp.x - 0.3, 0, jp.z + 0.2] },
      { object: box, label: [BOX_AT[0], 0.75, BOX_AT[2]], focus: [BOX_AT[0], 0, BOX_AT[2]] },
      {
        object: board,
        label: [bp.x + 0.15, 1.95, bp.z + 0.1],
        focus: [bp.x, 0, bp.z + 0.6],
        hit: { center: [bp.x, 1.3, bp.z + 0.05], size: [1.7, 1.1, 0.3] },
      },
    ];
    return targets;
  },

  async enter(ctx, view) {
    const cups = cupsOf(ctx);
    const youth = ctx.node('echo.youth');
    await ctx.parallel(
      // 종이컵 김(진입 동안 점점 옅어진다)
      ...cups.map((c, i) => steam(ctx, c, 2.6 + (i % 3) * 0.4, { rate: 0.22, spread: 0.02, alpha: 0.32 })),
      (async () => {
        await ctx.wait(0.6);
        if (!youth || !hasFlag(view, 'young')) return;
        // 청년이 수첩을 편다(0.4 s)
        const nb = sub(youth, 'echo.notebook') ?? ctx.node('echo.notebook');
        await ctx.bob(youth, 0.04, 0.4);
        if (nb) {
          showState(nb, 'open');
          ctx.signal('sfx.paper.flutter#main.1', { pan: -0.2, gainDb: -8 });
        }
      })(),
    );
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const spec = ctx.target(targetId);
    if (!spec) return;
    if (index === 0) {
      // 롤러가 0.6 s 돌고 멈춤(품앗이 판은 이웃 셋이 손을 반쯤 든다)
      const roller = sub(spec.object, 'prop.sorter.roller');
      ctx.signal('sfx.sorter.start#nudge', { pan: -0.6, gainDb: -4 });
      const z0 = roller?.rotation.z ?? 0;
      const pumasi = ((ctx.layer.userData.seated as Seated[] | undefined) ?? []).filter((s) => s.group === 'pumasi');
      await ctx.parallel(
        roller ? ctx.tween(0.6, (k) => (roller.rotation.z = z0 - Math.PI * 2 * k), ease.out) : null,
        ...pumasi.map((s) => (async () => {
          await raiseArm(ctx, s.doll, 'r', 0.45, 0.25);
          await raiseArm(ctx, s.doll, 'r', 0, 0.3);
        })()),
      );
      if (roller) roller.rotation.z = z0;
    } else if (index === 1) {
      // 뚜껑이 들썩
      const lid = sub(spec.object, 'prop.onion-box.lid');
      const open = rad((lid?.userData.openDeg as number | undefined) ?? -70) * 0.3;
      const x0 = lid?.rotation.x ?? 0;
      if (lid) await ctx.tween(0.5, (k) => (lid.rotation.x = x0 + open * Math.sin(Math.PI * k)), ease.linear);
      if (lid) lid.rotation.x = x0;
    } else {
      // 분필이 빛나고 분필 소리
      const s = spec.object.userData.surface as Surface | undefined;
      ctx.signal('sfx.chalk#stroke.1', { pan: 0.5, gainDb: -4 });
      glint(ctx, new Vector3(spec.object.position.x + 0.62, 0.86, spec.object.position.z + 0.08), 8, '#fffbe8', 0.08);
      if (s) {
        await ctx.tween(0.5, (k) => (s.material.emissiveIntensity = 0.05 + 0.35 * Math.sin(Math.PI * k)), ease.linear);
        s.material.emissiveIntensity = 0.05;
      }
    }
  },

  async confirm(ctx, _p, index) {
    const park = ctx.park;
    const seated = (ctx.layer.userData.seated as Seated[] | undefined) ?? [];
    const board = ctx.target('e07.c')?.object ?? null;
    const s = board?.userData.surface as Surface | undefined;
    if (index === 0) {
      // A 4.0 s(품앗이 3.4 s): 인형이 0.3 s 간격으로 팔을 듦 → 통에 돈 → 선별기 불 → 칠판에 큰 분필 글씨 1.2 s
      const pumasi = seated.some((x) => x.group === 'pumasi');
      const order = [...seated].sort((a, b) => (a.group === b.group ? 0 : a.group === 'pumasi' ? -1 : 1));
      const gap = pumasi ? 0.22 : 0.3;
      const raises: Promise<void>[] = [];
      for (const [i, x] of order.entries()) {
        raises.push(raiseArm(ctx, x.doll, i % 2 ? 'l' : 'r', 0.9, 0.25));
        ctx.signal('sfx.chair#main.' + ((i % 2) + 1), { pan: lerp(-0.5, 0.5, x.doll.position.x / 2 + 0.5), gainDb: -14 });
        await ctx.wait(gap);
      }
      await Promise.all(raises);
      // 박경작이 통에 돈을 넣는다.
      const jar = ctx.target('e07.a')?.extra?.[0] ?? null;
      const hand = park.socket('hand.r').getWorldPosition(new Vector3()).sub(ctx.stageRoot.position);
      const slot = jar ? jar.position.clone().add(new Vector3(0, 0.22, 0)) : new Vector3(-0.98, 0.97, -0.12);
      await park.face(slot, ctx.run, 0.2);
      arc(ctx, hand, slot, 0.4);
      await ctx.wait(0.4);
      ctx.signal('sfx.coin', { pan: -0.4 });
      if (jar) await ctx.bob(jar, 0.03, 0.15);
      // 선별기 불
      const sorter = ctx.target('e07.a')?.object ?? null;
      showState(sub(sorter, 'prop.sorter.lamp'), 'on');
      ctx.signal('sfx.sorter.start#start', { pan: -0.7 });
      const roller = sub(sorter, 'prop.sorter.roller');
      const lower = Promise.all(order.map((x, i) => raiseArm(ctx, x.doll, i % 2 ? 'l' : 'r', 0, 0.4)));
      ctx.signal('sfx.chalk#word', { pan: 0.5 });
      await ctx.parallel(
        s ? ctx.tween(1.2, (k) => drawBigWord(s, k), ease.inOut) : ctx.wait(1.2),
        roller ? ctx.tween(1.2, (k) => (roller.rotation.z = -Math.PI * 4 * k), ease.linear) : null,
        lower,
      );
      if (s) drawBigWord(s, 1);
      return;
    }
    if (index === 1) {
      // B 3.6 s: 상자를 들고 무대 앞으로 걸어 나감 → 남은 인형들이 돌아봄 → 자리가 빔
      const box = ctx.target('e07.b')?.object ?? null;
      park.root.position.y = 0;
      await park.pose('stand', ctx.run, 0.3);
      if (box) {
        box.removeFromParent();
        ctx.add(box, [0, 0.78, 0.3], { parent: park.root, rotY: 0 });
      }
      const exit = new Vector3(2.0, 0, 2.6);
      const turns = Promise.all(
        seated.map(async (x, i) => {
          await ctx.wait(0.5 + i * 0.08);
          await turnTo(ctx, x.doll, exit, 0.5);
        }),
      );
      await ctx.parallel(park.walk([new Vector3(0.5, 0, 1.6), exit], ctx.run, { duration: 1.9, sound: 'sfx.step.wood' }), turns);
      await ctx.popOut(park.root, 0.2);
      park.root.visible = false;
      await ctx.wait(0.6);
      return;
    }
    // C 4.2 s: 칠판에 열두 줄을 0.1 s씩 → 조명이 밤으로 → 전화 말풍선이 0.4 s 간격으로 세 번
    park.root.position.y = 0;
    await park.pose('stand', ctx.run, 0.25);
    const boardFront = board ? new Vector3(board.position.x + 0.15, 0, board.position.z + 0.55) : new Vector3(1.1, 0, -1.35);
    await park.walk([new Vector3(1.1, 0, 1.05), new Vector3(2.05, 0, 0.3), boardFront], ctx.run, { duration: 1.1, facing: 180, sound: 'sfx.step.wood' });
    park.play('work', 0.15, { timeScale: 0.0001 });
    park.play('idle', 0.2);
    for (let i = 1; i <= 12; i++) {
      if (s) drawRoster(s, i);
      if (i % 3 === 1) ctx.signal(`sfx.chalk#stroke.${((i / 3) | 0) % 3 + 1}`, { pan: 0.5, gainDb: -4 });
      await ctx.wait(0.1);
    }
    if (s) drawRoster(s, 12);
    await park.face(new Vector3(0.6, 0, 2), ctx.run, 0.2);
    await ctx.parallel(
      ctx.envTo('env.interior-dusk', 0.8),
      (async () => {
        for (let i = 0; i < 3; i++) {
          ctx.signal('sfx.phone.ring#main', { pan: 0.4, gainDb: -6 - i * 2 });
          void ctx.bubble('phone', park.root, 0.55);
          await ctx.wait(0.4);
        }
        await ctx.wait(0.3);
      })(),
    );
  },

  exit(ctx) {
    // 다음 무대에서 박경작 자세가 앉은 채로 남지 않게
    ctx.park.root.position.y = 0;
    ctx.park.root.visible = true;
    const s = ctx.target('e07.c')?.object.userData.surface as Surface | undefined;
    if (s) (s.material as MeshStandardMaterial).emissiveIntensity = 0.05;
  },
});
