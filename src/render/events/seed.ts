// 10 · 다음 해의 씨앗 `seed` (docs/scenes/02-staging.md 2절)
// tr.stage-swap → stage.office · cam.stage.round · env.interior-warm · 결심. 창고 안 한 칸의 농장 사무실.
// 벽 값 종이는 주 무대 sign.price-sheet와 같은 그림(PriceSheet)이고, 진입 때 박경작이 올해 칸에 볼펜 획을 긋는다
// (펜 끝이 0.8 s 멈췄다 다시 움직임). 그 뒤 책상에 앉는다.
// 회상 coop: 문간에서 농가 인형 둘이 씨앗 봉투를 주고받는다(0.6 s).
// 책상 회상: 2A 계약 도장 장부, 2B 주소 공책, 7C 열두 집 명단(흔적 표 '다른 무대 10번 책상').
import { CanvasTexture, Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { defineEvent, type StageContext, type TargetSpec, type V3 } from '../api.ts';
import { PriceSheet } from '../price-sheet.ts';
import { ease } from '../timeline.ts';
import { glint } from './b/fx.ts';
import { paper, partsMesh, prep, rad, sub, surface, type Surface, toStage, wobbleLine, worldOf } from './b/kit.ts';
import { doll, dollWalk, raiseArm, turnTo } from './b/npc.ts';
import { hasFlag } from './b/spots.ts';
import { drawRosterSheet } from './sorting.ts';

const SHEET_CENTER: V3 = [-0.55, 1.4, -1.652];
const DESK_SEAT: readonly [number, number, number, number] = [-0.45, 0.47, -0.62, 0];
const ENVELOPES_AT: V3 = [-0.42, 0.755, 0.12];
const BOX_AT: V3 = [0.4, 0, 1.0];
const MORE_BOXES: readonly V3[] = [
  [0.76, 0, 1.06],
  [0.58, 0.225, 1.03],
  [0.06, 0, 1.1],
];
const CLINIC_AT: V3 = [1.8, 1.3, -0.5];
const DOORWAY: V3 = [-1.62, 0, 0.15];
const PARK_SIT_H = 0.36;

/** 씨앗 봉투 겉(누런 종이, 씨앗 그림, 날짜 획) */
export function drawEnvelope(s: Surface, dated: boolean): void {
  const { g, w, h } = s;
  paper(g, w, h, '#e9d6aa');
  g.fillStyle = '#7a5a3a';
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.ellipse(w * (0.3 + (i % 3) * 0.2), h * (0.55 + Math.floor(i / 3) * 0.1), 3, 2, 0.5, 0, Math.PI * 2);
    g.fill();
  }
  if (dated) {
    g.strokeStyle = '#2f3b55';
    g.lineWidth = 3;
    wobbleLine(g, w * 0.14, h * 0.2, w * 0.86, h * 0.2, 2, 1.2);
    wobbleLine(g, w * 0.14, h * 0.32, w * 0.6, h * 0.32, 5, 1.2);
  }
  s.update();
}

/** 진료 예약표(흰 카드, 붉은 십자, 시간 칸 하나에 동그라미) */
export function drawClinicCard(s: Surface): void {
  const { g, w, h } = s;
  paper(g, w, h, '#fbfbf6');
  g.fillStyle = '#c9423a';
  g.fillRect(w * 0.42, h * 0.08, w * 0.16, h * 0.18);
  g.fillRect(w * 0.32, h * 0.13, w * 0.36, h * 0.08);
  g.strokeStyle = 'rgba(60, 70, 90, 0.6)';
  g.lineWidth = 2;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.strokeRect(w * (0.12 + c * 0.26), h * (0.36 + r * 0.14), w * 0.22, h * 0.1);
  g.strokeStyle = '#c9423a';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(w * 0.49, h * 0.55, w * 0.16, h * 0.08, 0, 0, Math.PI * 2);
  g.stroke();
  s.update();
}

/** 계약 도장이 찍힌 종이 귀퉁이(2A 회상) */
function stampSlip(ctx: StageContext, at: V3): Mesh | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 90;
  const g = c.getContext('2d');
  if (!g) return null;
  paper(g, 120, 90, '#f5ecd8');
  g.strokeStyle = 'rgba(60, 60, 70, 0.6)';
  g.lineWidth = 2;
  for (let i = 0; i < 3; i++) wobbleLine(g, 12, 18 + i * 14, 70, 18 + i * 14, i + 4, 1);
  g.strokeStyle = '#c62f2f';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(84, 56, 20, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(198, 47, 47, 0.55)';
  g.fillRect(76, 48, 16, 16);
  const tex = ctx.own(new CanvasTexture(c));
  tex.colorSpace = SRGBColorSpace;
  const geo = ctx.own(new PlaneGeometry(0.16, 0.12));
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, ctx.own(new MeshStandardMaterial({ map: tex, roughness: 0.95 })));
  m.name = 'echo.contract-slip';
  m.position.set(at[0], at[1], at[2]);
  m.rotation.y = rad(-14);
  ctx.layer.add(m);
  return m;
}

function sitAtDesk(ctx: StageContext): void {
  ctx.park.place(DESK_SEAT[0], DESK_SEAT[2], DESK_SEAT[3]);
  void ctx.park.pose('sit', null, 0);
  ctx.park.root.position.y = DESK_SEAT[1] - PARK_SIT_H;
}

export default defineEvent({
  id: 'seed',
  stage: 'stage.office',
  camera: 'cam.stage.round',
  env: 'env.interior-warm',
  assets: ['kit-office', 'kit-farm-life', 'kit-villagers'],

  setup(ctx, view) {
    ctx.sound.clearScene();
    ctx.sound.sceneAmbience('amb.office', { fadeSeconds: 1.0 });
    // 값 종이(주 무대와 같은 그림)를 키트 빈 판 대신 건다.
    const kitSheet = ctx.node('stage.office.price-sheet');
    if (kitSheet) kitSheet.visible = false;
    const sheet = ctx.own(new PriceSheet());
    sheet.mesh.position.set(SHEET_CENTER[0], SHEET_CENTER[1], SHEET_CENTER[2]);
    sheet.mesh.userData.sheet = sheet;
    sheet.mesh.userData.id = 'office.price-sheet';
    ctx.add(sheet.mesh);

    // 책상 회상(2A·2B·7C)
    if (ctx.hasTrace('trace.ledger-contract-stamp') || ctx.hasTrace('trace.ledger-customer-addresses') || ctx.hasTrace('trace.ledger-blank-price')) {
      const ledger = prep(ctx.add('prop.ledger', [0.05, 0.75, 0.12], { rotY: 8 }));
      ledger.userData.id = 'echo.ledger';
    }
    if (ctx.hasTrace('trace.ledger-contract-stamp')) stampSlip(ctx, [0.2, 0.765, 0.24]);
    if (ctx.hasTrace('trace.ledger-customer-addresses')) prep(ctx.add('prop.address-book', [0.42, 0.75, 0.2], { rotY: -10 }));
    if (ctx.hasTrace('trace.meeting-board')) {
      const board = prep(ctx.add('trace.meeting-board', [0.42, 0.757, -0.12], { rotY: 78 }));
      const s = surface((r) => ctx.own(r), board.userData.fallback ? null : board, [240, 336]);
      if (s) drawRosterSheet(s);
    }

    // A: 책상 위 씨앗 봉투(하나)와 꽃대
    const env = prep(ctx.add('prop.seed-envelopes', ENVELOPES_AT, { rotY: 0, scale: 1.25 }));
    const first = sub(env, 'prop.seed-envelopes.1');
    const s = surface((r) => ctx.own(r), first, [90, 130]);
    if (s) {
      drawEnvelope(s, false);
      env.userData.surface = s;
      for (let i = 2; i <= 6; i++) {
        sub(env, `prop.seed-envelopes.${i}`)?.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) m.material = s.material;
        });
      }
    }
    // B: 씨앗 회사 상자
    const box = prep(ctx.add('prop.seed-company-box', BOX_AT, { rotY: -18, scale: 1.25 }));
    // C: 진료 예약표(오른쪽 사물함 앞면 z −0.5에 붙임, 카메라 쪽 +z를 본다)
    const card = prep(ctx.add('prop.clinic-card', [CLINIC_AT[0], CLINIC_AT[1], CLINIC_AT[2] + 0.015], { rotY: 0, scale: 1.8 }));
    const cs = surface((r) => ctx.own(r), card, [100, 140]);
    if (cs) drawClinicCard(cs);
    // 회상 coop: 문간의 농가 인형 둘(진입 연출에서 봉투를 주고받고 나감)
    if (hasFlag(view, 'coop')) {
      const a = doll(ctx, 'npc.farmer', [-1.3, 0, -0.1], 60, { variant: 'a' });
      const b = doll(ctx, 'npc.farmer', [-0.92, 0, 0.32], 235, { variant: 'c' });
      a.userData.id = 'echo.coop-a';
      b.userData.id = 'echo.coop-b';
      const envlp = partsMesh((r) => ctx.own(r), ctx, 'echo.coop-envelope', (p) => p.box([0.1, 0.14, 0.01], [0, 0, 0], '#e9d6aa'));
      envlp.position.set(-1.18, 1.05, 0.02);
      ctx.add(envlp);
    }
    const targets: (TargetSpec | null)[] = [
      { object: env, label: [ENVELOPES_AT[0], 1.2, ENVELOPES_AT[2]], focus: [ENVELOPES_AT[0], 0, 0.7], hit: { center: [ENVELOPES_AT[0], 0.85, ENVELOPES_AT[2]], size: [0.6, 0.6, 0.6] } },
      { object: box, label: [BOX_AT[0], 0.75, BOX_AT[2]], focus: [BOX_AT[0], 0, BOX_AT[2] + 0.2] },
      { object: card, label: [CLINIC_AT[0], 1.75, CLINIC_AT[2]], focus: [1.3, 0, 0.0], hit: { center: [CLINIC_AT[0], CLINIC_AT[1], CLINIC_AT[2]], size: [0.6, 0.6, 0.6] } },
    ];
    return targets;
  },

  async enter(ctx, view) {
    const park = ctx.park;
    const sheetMesh = ctx.node('office.price-sheet');
    const sheet = sheetMesh?.userData.sheet as PriceSheet | undefined;
    const coop = hasFlag(view, 'coop');
    const echo = (async () => {
      if (!coop) return;
      // 문간에서 봉투를 주고받음(0.6 s) → 둘이 문으로 나감
      const a = ctx.node('echo.coop-a');
      const b = ctx.node('echo.coop-b');
      const e = ctx.node('echo.coop-envelope');
      await ctx.wait(0.4);
      if (a) void raiseArm(ctx, a, 'r', 0.35, 0.2);
      if (e) await ctx.moveTo(e, [-1.02, 1.05, 0.22], 0.6, ease.inOut);
      ctx.signal('sfx.seed.rattle', { pan: -0.7, gainDb: -8 });
      if (b) void raiseArm(ctx, b, 'l', 0.3, 0.2);
      if (a) void raiseArm(ctx, a, 'r', 0, 0.2);
      await ctx.wait(0.5);
      if (e) e.visible = false;
      await Promise.all(
        [a, b].map(async (d, i) => {
          if (!d) return;
          await ctx.wait(i * 0.2);
          await dollWalk(ctx, d, [DOORWAY[0] - 0.6, 0, DOORWAY[2]], 0.9);
          await ctx.popOut(d, 0.15);
        }),
      );
    })();
    // 박경작: 값 종이 앞으로 → 펜 끝 0.8 s 멈춤 → 올해 칸에 볼펜 획(1.2 s) → 책상에 앉음
    // 책상(x −0.7~0.7, z −0.35~0.35) 오른쪽으로 돌아 의자 뒤를 지나 값 종이 앞에 선다(왼쪽 문간은 coop 인형 자리).
    await park.walk([new Vector3(0.95, 0, 0.6), new Vector3(0.95, 0, -1.0), new Vector3(-0.62, 0, -1.25)], ctx.run, { duration: 1.6, facing: 180, sound: 'sfx.step.wood' });
    park.play('work', 0.2, { timeScale: 0.0001 });
    ctx.signal('sfx.pen#short', { pan: -0.4, gainDb: -6 });
    await ctx.wait(0.4);
    await ctx.wait(0.8);
    ctx.signal('sfx.pen#long', { pan: -0.4, gainDb: -4 });
    await ctx.wait(0.8);
    sheet?.set({ thisYear: 'scribble' });
    park.play('idle', 0.2);
    await park.walk([new Vector3(-0.5, 0, -0.95), new Vector3(DESK_SEAT[0], 0, DESK_SEAT[2])], ctx.run, { duration: 0.7, facing: 0, sound: 'sfx.step.wood' });
    ctx.signal('sfx.chair#main.1', { pan: -0.3, gainDb: -8 });
    sitAtDesk(ctx);
    await echo;
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const spec = ctx.target(targetId);
    if (!spec) return;
    if (index === 0) {
      // 봉투 하나가 흔들리며 씨앗 소리
      const e = sub(spec.object, 'prop.seed-envelopes.1') ?? spec.object;
      const z0 = e.rotation.z;
      ctx.signal('sfx.seed.rattle', { pan: -0.3 });
      await ctx.tween(0.5, (k) => (e.rotation.z = z0 + Math.sin(k * Math.PI * 6) * 0.12 * (1 - k)), ease.linear);
      e.rotation.z = z0;
    } else if (index === 1) {
      // 덮개가 들리고 광택 봉투가 보임
      const lid = sub(spec.object, 'prop.seed-company-box.lid');
      const open = rad(((lid?.userData.openDeg as number | undefined) ?? -60) * 0.8);
      ctx.signal('sfx.box.fold#fold', { pan: 0.2, gainDb: -8 });
      if (lid) {
        await ctx.tween(0.25, (k) => (lid.rotation.x = open * k), ease.out);
        glint(ctx, toStage(ctx, worldOf(spec.object, [0, 0.14, 0])), 6, '#ffffff', 0.08);
        await ctx.wait(0.2);
        await ctx.tween(0.15, (k) => (lid.rotation.x = open * (1 - k)), ease.in);
        lid.rotation.x = 0;
      }
    } else {
      // 박경작 머리 위 아픔 말풍선
      await ctx.bubble('pain', ctx.park.root, 0.6);
    }
  },

  async confirm(ctx, _p, index) {
    const park = ctx.park;
    if (index === 0) {
      // A 3.6 s: 봉투가 1→6개로 놓이고 봉투마다 날짜 획
      const env = ctx.target('e10.a')?.object ?? null;
      const s = env?.userData.surface as Surface | undefined;
      park.play('work', 0.2, { timeScale: 0.6 });
      if (s) drawEnvelope(s, true);
      ctx.signal('sfx.pen#short', { pan: -0.3, gainDb: -6 });
      await ctx.wait(0.4);
      for (let i = 2; i <= 6; i++) {
        const e = sub(env, `prop.seed-envelopes.${i}`);
        if (e) {
          e.visible = true;
          await ctx.popIn(e, 0.12);
        }
        ctx.signal(i % 2 ? 'sfx.pen#short' : 'sfx.seed.rattle', { pan: -0.3, gainDb: -8 });
        await ctx.wait(0.4);
      }
      park.play('idle', 0.3);
      await ctx.wait(0.4);
      return;
    }
    if (index === 1) {
      // B 3.2 s: 전화 말풍선 → 상자가 1→4개로 쌓임
      ctx.signal('sfx.phone.ring#main', { pan: -0.2, gainDb: -4 });
      await ctx.bubble('phone', park.root, 0.9);
      const first = ctx.target('e10.b')?.object ?? null;
      for (const at of MORE_BOXES) {
        const b = prep(ctx.add('prop.seed-company-box', at, { rotY: -18 + at[0] * 20, scale: 1.25 }));
        b.visible = false;
        ctx.signal('sfx.box.fold#stack', { pan: 0.3, gainDb: -6 });
        await ctx.popIn(b, 0.18);
        await ctx.wait(0.22);
      }
      if (first) await ctx.bob(first, 0.02, 0.2);
      await ctx.wait(0.4);
      return;
    }
    // C 3.8 s: 문간에 이웃 인형이 옴 → 이랑 표식 끈 세 개가 이웃에게 → 박경작이 외투를 걸치고 나감
    const n = doll(ctx, 'npc.neighbor-1', [DOORWAY[0] - 0.4, 0, DOORWAY[2]], 90);
    n.visible = false;
    ctx.signal('sfx.step.wood', { pan: -0.8, gainDb: -8 });
    await ctx.parallel(dollWalk(ctx, n, [DOORWAY[0] + 0.3, 0, DOORWAY[2]], 0.6), ctx.popIn(n, 0.2));
    park.root.position.y = 0;
    // 책상 왼쪽 모서리(x −0.7)를 피해 돈다.
    await park.walk([new Vector3(-1.1, 0, -0.55), new Vector3(-1.1, 0, 0.2)], ctx.run, { duration: 0.8, facing: 270, sound: 'sfx.step.wood' });
    const strings: Object3D[] = [];
    for (let i = 0; i < 3; i++) {
      const s = prep(ctx.add('prop.lend-string', [-0.95, 1.0, 0.2 + (i - 1) * 0.06], { scale: 0.5 }));
      strings.push(s);
      ctx.signal('sfx.box.fold#string', { pan: -0.6, gainDb: -8 });
      await ctx.moveTo(s, [DOORWAY[0] + 0.45, 1.0 - i * 0.04, DOORWAY[2] + (i - 1) * 0.05], 0.22, ease.out);
    }
    await raiseArm(ctx, n, 'r', 0.35, 0.2);
    // 외투: 걸이에서 박경작 어깨로
    const coat = ctx.node('prop.office-coat');
    if (coat) {
      const from = coat.position.clone();
      const to = park.root.localToWorld(new Vector3(0, 1.2, -0.08));
      const local = coat.parent ? coat.parent.worldToLocal(to) : to;
      ctx.signal('sfx.paper.flutter#main.1', { pan: -0.5, gainDb: -10 });
      await ctx.tween(0.4, (k) => coat.position.lerpVectors(from, local, k), ease.inOut);
      coat.visible = false;
    }
    await park.gesture('lift', ctx.run, 0.3);
    await ctx.parallel(
      park.walk([new Vector3(DOORWAY[0] + 0.1, 0, DOORWAY[2] + 0.35), new Vector3(DOORWAY[0] - 0.7, 0, DOORWAY[2] + 0.35)], ctx.run, { duration: 1.0, sound: 'sfx.step.wood' }),
      (async () => {
        await ctx.wait(0.3);
        await turnTo(ctx, n, new Vector3(DOORWAY[0] - 0.7, 0, DOORWAY[2] + 0.4), 0.4);
      })(),
    );
    await ctx.popOut(park.root, 0.15);
    park.root.visible = false;
  },

  exit(ctx) {
    ctx.park.root.position.y = 0;
    ctx.park.root.visible = true;
  },
});
