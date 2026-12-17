// 02 · 작년의 양파 값 `price` (docs/scenes/02-staging.md 2절)
// stage.market · cam.stage.round · env.dusk. 박경작이 왼쪽에서 걸어 들어와 (−0.2, 0, 1.1)에 선다.
// 상인 (−1.5, 0, −0.3). 시세판은 숫자 없이 막대(작년이 재작년의 절반, 올해는 빈 칸).
import { Mesh, type Object3D, Vector3 } from 'three';
import { defineEvent, type StageContext } from '../api.ts';
import { PartsBuilder } from '../geom.ts';
import { ease } from '../timeline.ts';
import {
  type CanvasSurface,
  arcTo,
  bendTo,
  canvasSurface,
  deg,
  drawPaper,
  drawStamp,
  flutter,
  hop,
  kit,
  paint,
  part,
  peg,
  pegArm,
  puff,
  showState,
  visibleBox,
} from './support-a.ts';

const MERCHANT_AT = [-1.5, 0, -0.3] as const;
const PARK_HOME = [-0.2, 0, 1.1] as const;
const PARK_START = [-2.55, 0, 1.55] as const;
const CONTRACT_BOX_AT = [-1.4, 0, 0.4] as const;
const BOX_KIT_AT = [0.3, 0, 1.6] as const;
const BOARD_AT = [1.7, 0, -0.4] as const;
const PILE_FOCUS = new Vector3(0, 0.8, -1.3);

interface PriceState {
  merchant: Object3D;
  contract: Object3D;
  flap: Object3D | null;
  flapBase: number;
  dojang: Object3D;
  dojangHome: Vector3;
  boxKit: Object3D;
  board: Object3D;
  contractPaper: { surface: CanvasSurface; stamp: number } | null;
  boardFace: { surface: CanvasSurface; lastAlpha: number; glow: number } | null;
  notebook: Object3D | null;
}

let state: PriceState | null = null;

/** 계약서 종이(빈 줄 + 도장 자리). 캔버스 판 하나를 본문과 접힌 끝(canvasV 0~0.27)이 함께 쓴다. */
function contractSurface(ctx: StageContext): PriceState['contractPaper'] {
  const holder = { stamp: 0 } as { surface: CanvasSurface; stamp: number };
  const surface = canvasSurface(
    ctx,
    210,
    300,
    (g, w, h) => {
      drawPaper(g, w, h, 8);
      // 위 머리 줄(굵게)과 아래 서명 칸
      g.fillStyle = 'rgba(90, 70, 60, 0.55)';
      g.fillRect(w * 0.2, h * 0.07, w * 0.6, h * 0.025);
      g.strokeStyle = 'rgba(90, 70, 60, 0.5)';
      g.lineWidth = 2;
      g.strokeRect(w * 0.56, h * 0.72, w * 0.32, h * 0.16);
      if (holder.stamp > 0) drawStamp(g, w * 0.72, h * 0.8, w * 0.11, holder.stamp);
    },
    { gltf: true },
  );
  if (!surface) return null;
  holder.surface = surface;
  return holder;
}

/** 시세판 칠판: 재작년 막대, 그 절반인 작년 막대, 점선 빈 칸인 올해 */
function boardSurface(ctx: StageContext): PriceState['boardFace'] {
  const holder = { lastAlpha: 1, glow: 0 } as { surface: CanvasSurface; lastAlpha: number; glow: number };
  const surface = canvasSurface(
    ctx,
    424,
    256,
    (g, w, h) => {
      g.fillStyle = '#2f4a3e';
      g.fillRect(0, 0, w, h);
      // 칠판 얼룩
      g.fillStyle = 'rgba(255,255,255,0.05)';
      for (let i = 0; i < 6; i++) g.fillRect((i * 71) % w, (i * 37) % h, 90, 30);
      const base = h * 0.86;
      const barW = w * 0.17;
      const xs = [w * 0.17, w * 0.42, w * 0.67];
      g.strokeStyle = 'rgba(245, 240, 225, 0.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w * 0.08, base);
      g.lineTo(w * 0.92, base);
      g.stroke();
      // 재작년
      g.fillStyle = 'rgba(245, 240, 225, 0.88)';
      g.fillRect(xs[0]!, base - h * 0.66, barW, h * 0.66);
      // 작년(절반)
      g.save();
      g.globalAlpha = holder.lastAlpha;
      g.fillStyle = 'rgba(242, 193, 78, 0.92)';
      g.fillRect(xs[1]!, base - h * 0.33, barW, h * 0.33);
      g.restore();
      // 올해: 점선 빈 칸
      g.save();
      g.setLineDash([10, 8]);
      g.lineWidth = 4;
      g.strokeStyle = holder.glow > 0 ? `rgba(255, 236, 170, ${0.75 + holder.glow * 0.25})` : 'rgba(245, 240, 225, 0.75)';
      if (holder.glow > 0) {
        g.shadowColor = 'rgba(255, 220, 140, 0.9)';
        g.shadowBlur = 18 * holder.glow;
      }
      g.strokeRect(xs[2]!, base - h * 0.66, barW, h * 0.66);
      g.restore();
      // 막대 아래 표시 점(1·2·3개, 글자 없음)
      g.fillStyle = 'rgba(245, 240, 225, 0.8)';
      xs.forEach((x, i) => {
        for (let d = 0; d <= i; d++) {
          g.beginPath();
          g.arc(x + barW / 2 + (d - i / 2) * 14, base + h * 0.07, 4, 0, Math.PI * 2);
          g.fill();
        }
      });
    },
    { gltf: true, emissive: '#ffffff', emissiveIntensity: 0.18 },
  );
  if (!surface) return null;
  holder.surface = surface;
  return holder;
}

/** 접는 상자(코드로 만든 골판지 상자 하나). 바닥 중앙이 원점 */
function cardboardBox(ctx: StageContext, tied: boolean): Mesh {
  const b = new PartsBuilder().box([0.42, 0.22, 0.3], [0, 0.11, 0], '#c9955e', { round: 0.01, ao: 0.25 });
  b.box([0.425, 0.012, 0.012], [0, 0.22, 0], '#a87a48', {});
  if (tied) {
    b.box([0.43, 0.225, 0.012], [0, 0.11, 0.06], '#f3e3c4', {});
    b.box([0.012, 0.225, 0.31], [0.08, 0.11, 0], '#f3e3c4', {});
  }
  const m = new Mesh(ctx.own(b.build()), ctx.materials.kit);
  m.name = tied ? 'prop.box-kit.tied' : 'prop.box-kit.box';
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function resetPreview(ctx: StageContext): void {
  const s = state;
  if (!s) return;
  const arm = pegArm(s.merchant, 'r');
  if (arm) arm.rotation.x = 0;
  if (s.flap) s.flap.rotation.x = s.flapBase;
  if (s.boardFace && s.boardFace.lastAlpha !== 1) {
    s.boardFace.lastAlpha = 1;
    s.boardFace.surface.redraw();
  }
  void ctx;
}

export default defineEvent({
  id: 'price',
  stage: 'stage.market',
  camera: 'cam.stage.round',
  env: 'env.dusk',
  assets: ['kit-market', 'kit-farm-life', 'kit-villagers'],

  setup(ctx) {
    ctx.sound.sceneAmbience('amb.market');
    const merchant = peg(ctx, 'npc.merchant', [...MERCHANT_AT], 43);
    const box = kit(ctx, 'prop.contract-box');
    if (box.userData.fallback) box.position.set(...CONTRACT_BOX_AT);
    const contract = kit(ctx, 'prop.contract');
    if (contract.userData.fallback) contract.position.set(-1.4, 0.55, 0.4);
    const flap = part(contract, 'prop.contract.flap');
    const dojang = kit(ctx, 'prop.dojang');
    if (dojang.userData.fallback) dojang.position.set(-1.165, 0.5, 0.365);
    const board = kit(ctx, 'prop.price-board');
    if (board.userData.fallback) board.position.set(...BOARD_AT);
    const boxKit = kit(ctx, 'prop.box-kit', [...BOX_KIT_AT], { rotY: -12 });
    showState(boxKit, 'flat');

    const contractPaper = contractSurface(ctx);
    if (contractPaper) paint(contract, contractPaper.surface.material);
    const face = part(board, 'prop.price-board.face');
    const boardFace = face ? boardSurface(ctx) : null;
    if (face && boardFace) paint(face, boardFace.surface.material);

    state = {
      merchant,
      contract,
      flap,
      flapBase: flap?.rotation.x ?? 0,
      dojang,
      dojangHome: dojang.position.clone(),
      boxKit,
      board,
      contractPaper,
      boardFace,
      notebook: null,
    };
    // 왼쪽 밖에서 걸어 들어온다(건너뛰면 진입 연출이 끝 자리로 옮긴다).
    ctx.park.place(PARK_START[0], PARK_START[2], 80);
    return [
      {
        object: contract,
        extra: [box],
        hit: { center: [-1.4, 0.42, 0.42], size: [0.72, 0.84, 0.66] },
        label: [-1.4, 0.92, 0.62],
        focus: [-1.4, 0, 0.4],
      },
      {
        object: boxKit,
        hit: { center: [BOX_KIT_AT[0], 0.22, BOX_KIT_AT[2]], size: [0.7, 0.5, 0.6] },
        label: [BOX_KIT_AT[0] + 0.08, 0.36, BOX_KIT_AT[2] + 0.12],
        focus: [...BOX_KIT_AT],
      },
      { object: board, label: [BOARD_AT[0], 1.95, BOARD_AT[2]], focus: [BOARD_AT[0], 0, BOARD_AT[2] + 0.6] },
    ];
  },

  async enter(ctx) {
    const park = ctx.park;
    const s = state;
    // 걸어 들어오기 2.0 → 망 더미를 올려다봄 0.6 → 상인 쪽 0.4 → 정면
    const walk = park.walk([new Vector3(-1.5, 0, 1.45), new Vector3(...PARK_HOME)], ctx.run, { duration: 2.0 });
    const flap = (async () => {
      await ctx.wait(0.8);
      if (s?.flap) {
        ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(s.contract.position), gainDb: -6 });
        await flutter(ctx, s.flap, 'x', -30, 0.7, 2);
      }
    })();
    await ctx.parallel(walk, flap);
    await park.face(PILE_FOCUS, ctx.run, 0.35);
    await ctx.wait(0.45);
    await park.face(new Vector3(...MERCHANT_AT), ctx.run, 0.3);
    if (s) {
      // 상인이 고개 숙여 인사(5°)하듯 살짝 기울었다 선다.
      await bendTo(ctx, s.merchant, 8, 0.25);
      await bendTo(ctx, s.merchant, 0, 0.25);
    }
    await park.face(20, ctx.run, 0.3);
  },

  async preview(ctx, targetId, index) {
    resetPreview(ctx);
    const s = state;
    if (!targetId || index === null || !s) return;
    const park = ctx.park;
    if (index === 0) {
      const arm = pegArm(s.merchant, 'r');
      ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(s.contract.position), gainDb: -8 });
      await ctx.parallel(
        park.face(new Vector3(...MERCHANT_AT), ctx.run, 0.25),
        arm ? ctx.tween(0.35, (k) => (arm.rotation.x = -1.05 * k), ease.out) : null,
        s.flap ? flutter(ctx, s.flap, 'x', -32, 0.55, 2) : null,
      );
    } else if (index === 1) {
      // 상자 하나가 반쯤 펼쳐짐(미리보기 층)
      const half = cardboardBox(ctx, false);
      const top = visibleBox(s.boxKit).max.y - ctx.stageRoot.position.y;
      ctx.add(half, [BOX_KIT_AT[0] + 0.02, Math.max(0.04, top), BOX_KIT_AT[2] - 0.02], { rotY: 8 });
      half.scale.set(1, 0.001, 1);
      ctx.signal('sfx.box.fold#fold', { pan: ctx.panOf(BOX_KIT_AT), gainDb: -8 });
      await ctx.parallel(
        park.stepToward(new Vector3(...BOX_KIT_AT), 0.3, ctx.run, 0.35),
        ctx.tween(0.45, (k) => half.scale.set(1, Math.max(0.001, 0.5 * k), 1), ease.outBack),
      );
    } else {
      const face = s.boardFace;
      await ctx.parallel(
        park.face(new Vector3(BOARD_AT[0], 0, BOARD_AT[2]), ctx.run, 0.25),
        face
          ? ctx.tween(
              0.55,
              (k) => {
                face.lastAlpha = 1 - Math.sin(Math.PI * k) * 0.75;
                face.surface.redraw();
              },
              ease.linear,
            )
          : null,
      );
      if (face) {
        face.lastAlpha = 1;
        face.surface.redraw();
      }
    }
  },

  async confirm(ctx, _p, index) {
    resetPreview(ctx);
    const s = state;
    if (!s) return;
    const park = ctx.park;
    const merchantPos = new Vector3(...MERCHANT_AT);
    if (index === 0) {
      // A 3.4 s: 다가섬 0.8 → 도장·붉은 자국 0.2(+누름) → 상인 절 0.4 → 종이를 접어 상인 주머니로
      await park.walk([new Vector3(-0.92, 0, 0.98)], ctx.run, { duration: 0.8, facing: -128 });
      const c = visibleBox(s.contract);
      const spot = new Vector3(c.min.x + (c.max.x - c.min.x) * 0.72, c.max.y, c.min.z + (c.max.z - c.min.z) * 0.8);
      const home = s.dojangHome.clone();
      void park.pose('carry', ctx.run, 0.25);
      await arcTo(ctx, s.dojang, new Vector3(spot.x, spot.y + 0.02, spot.z), 0.12, 0.35);
      ctx.signal('sfx.stamp', { pan: ctx.panOf(spot) });
      const paper = s.contractPaper;
      await ctx.tween(
        0.2,
        (k) => {
          s.dojang.position.y = spot.y + 0.02 - Math.sin(Math.PI * k) * 0.015;
          if (paper && k > 0.4 && paper.stamp === 0) {
            paper.stamp = 1;
            paper.surface.redraw();
          }
        },
        ease.linear,
      );
      if (paper && paper.stamp === 0) {
        paper.stamp = 1;
        paper.surface.redraw();
      }
      puff(ctx, spot, 5, '#c0392b', { up: 0.15, spread: 0.06, size: 0.02, life: 0.35, gravity: 0.5 });
      await arcTo(ctx, s.dojang, home, 0.08, 0.3);
      void park.pose('stand', ctx.run, 0.25);
      // 상인 절
      await bendTo(ctx, s.merchant, 28, 0.2);
      await ctx.wait(0.1);
      await bendTo(ctx, s.merchant, 0, 0.2);
      // 종이를 접어(본문을 납작하게) 상인 주머니로
      ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(merchantPos), gainDb: -4 });
      const pocket = new Vector3(MERCHANT_AT[0] + 0.12, 0.95, MERCHANT_AT[2] + 0.22);
      const sc = s.contract.scale.clone();
      await ctx.parallel(
        ctx.tween(0.35, (k) => s.contract.scale.set(sc.x * (1 - 0.5 * k), sc.y, sc.z * (1 - 0.55 * k)), ease.inOut),
        s.flap ? ctx.tween(0.35, (k) => s.flap && (s.flap.rotation.x = s.flapBase + deg(150) * k), ease.inOut) : null,
      );
      await arcTo(ctx, s.contract, pocket, 0.25, 0.45);
      await ctx.popOut(s.contract, 0.15);
      s.contract.scale.copy(sc);
      await park.walk([new Vector3(...PARK_HOME)], ctx.run, { duration: 0.6, facing: 20 });
      return;
    }
    if (index === 1) {
      // B 3.6 s: 쪼그려 주소 공책에 적음 1.4 → 상자 3개가 하나씩 접혀 쌓이고 끈이 감김 1.2
      await park.walk([new Vector3(-0.1, 0, 1.38)], ctx.run, { duration: 0.5, facing: 75 });
      await park.pose('crouch', ctx.run, 0.25);
      const book = kit(ctx, 'prop.address-book', [-0.02, 0.02, 1.72], { rotY: 20 });
      showState(book, 'thin');
      s.notebook = book;
      await ctx.popIn(book, 0.15);
      ctx.signal('sfx.pen#long', { pan: ctx.panOf(book.position) });
      const scribble = ctx.tween(
        1.0,
        (k) => {
          if (Math.floor(k * 12) % 3 === 0) puff(ctx, new Vector3(-0.02 + Math.sin(k * 30) * 0.04, 0.05, 1.72), 1, '#3d2a24', { up: 0.02, spread: 0.02, size: 0.01, life: 0.25, gravity: 0 });
        },
        ease.linear,
      );
      await scribble;
      await park.pose('stand', ctx.run, 0.25);
      // 상자 셋: 바닥 판(flat)이 한 장씩 줄고 접힌 상자(0.42 × 0.3 × 0.22)가 하나씩 쌓인다 → 끈 묶음(키트 'string' 상태)
      const kitBox = s.boxKit;
      const useKit = !kitBox.userData.fallback;
      const flat = part(kitBox, 'prop.box-kit.flat');
      const rotY = -12;
      const folded: Object3D[] = [];
      for (let i = 0; i < 3; i++) {
        const b = ctx.add(cardboardBox(ctx, false), [BOX_KIT_AT[0], i * 0.22, BOX_KIT_AT[2]], { rotY: rotY + (i - 1) * 3 });
        folded.push(b);
        ctx.signal('sfx.box.fold#fold', { pan: ctx.panOf(BOX_KIT_AT), gainDb: -3 });
        b.scale.set(1.6, 0.05, 1.6);
        if (flat) {
          const k0 = 1 - i / 3;
          await ctx.parallel(
            ctx.tween(0.26, (k) => b.scale.set(1.6 - 0.6 * k, Math.max(0.05, k), 1.6 - 0.6 * k), ease.outBack),
            ctx.tween(0.26, (k) => flat.scale.set(1, Math.max(0.02, k0 - k / 3), 1), ease.linear),
          );
        } else await ctx.tween(0.26, (k) => b.scale.set(1.6 - 0.6 * k, Math.max(0.05, k), 1.6 - 0.6 * k), ease.outBack);
        b.scale.set(1, 1, 1);
        if (i > 0) ctx.signal('sfx.box.fold#stack', { pan: ctx.panOf(BOX_KIT_AT), gainDb: -6 });
        await ctx.wait(0.08);
      }
      if (flat) flat.scale.set(1, 1, 1);
      ctx.signal('sfx.box.fold#string', { pan: ctx.panOf(BOX_KIT_AT) });
      if (useKit) {
        for (const b of folded) b.visible = false;
        showState(kitBox, 'string');
        kitBox.rotation.y = deg(rotY);
      } else for (const b of folded) b.add(cardboardBox(ctx, true));
      await ctx.bob(useKit ? kitBox : folded[2]!, 0.03, 0.2);
      await park.face(20, ctx.run, 0.25);
      return;
    }
    // C 3.0 s: 계약서를 상인에게 돌려줌 0.6 → 상인이 돌아섬 → 시세판의 빈 올해 막대를 본다 1.2
    await park.face(merchantPos, ctx.run, 0.2);
    const hand = new Vector3(MERCHANT_AT[0] + 0.3, 0.95, MERCHANT_AT[2] + 0.25);
    ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(merchantPos), gainDb: -6 });
    const arm = pegArm(s.merchant, 'r');
    await ctx.parallel(arcTo(ctx, s.contract, hand, 0.25, 0.6), arm ? ctx.tween(0.4, (k) => (arm.rotation.x = -0.9 * k), ease.out) : null);
    s.contract.visible = false;
    if (arm) arm.rotation.x = 0;
    await ctx.rotateTo(s.merchant, 43 + 180, 0.5);
    await hop(ctx, s.merchant, [MERCHANT_AT[0] - 0.35, 0, MERCHANT_AT[2] - 0.55], 0.4, { face: false });
    await park.face(new Vector3(BOARD_AT[0], 0, BOARD_AT[2]), ctx.run, 0.3);
    const face = s.boardFace;
    if (face) {
      await ctx.tween(
        1.2,
        (k) => {
          face.glow = Math.min(1, k * 2.5);
          face.surface.redraw();
        },
        ease.linear,
      );
    } else await ctx.wait(1.2);
  },

  exit(ctx) {
    ctx.sound.sceneAmbience(null);
    state = null;
  },
});
