// 쉼 창 · 원두막의 밤(docs/scenes/02-staging.md 3절). 판정은 놀이 모듈이 하고 무대는 그리기만 한다.
// 열림: 장소와 무관하게 주 무대의 현재 계절 상태로 간다(소형 무대면 주 무대를 오른쪽에서 들임, tr.stage-out).
// tr.nightfall → env.hut-night · cam.hut.sky. 박경작이 원두막으로 걸어가 마루에 눕는다(pose.lie). 반딧불 12개.
// 별 7개는 놀이 DOM이 원두막 위 하늘 안전 영역(anchors.sky)에 놓는다. 끝(stars-end)에 박경작이 일어나 앉는다.
// 닫힘: 박경작을 세우고 원래 자리로. 다음 사건 전환(연출자)이 곧 시작되면 무대·구도는 그쪽에 맡긴다.
import { Euler, type Object3D, Vector3 } from 'three';
import type { ScreenRect, WindowAnchors, WindowFeedback } from '../../app/contracts.ts';
import { defineWindow, type StageContext } from '../api.ts';
import { FX_ENV } from '../presets.ts';
import { canvasRect, cameraRight, mainFarmRoot, SLIDE_M, SLIDE_S, screenOf, slideRoots, worldOf } from '../events/b/scene.ts';
import { parkLie, parkUpright } from '../events/support-a.ts';

/** 마루 높이와 박경작 자리(발 위치·방위). 머리가 원두막 안쪽(−Z 방향 대각선)으로 간다. */
const FLOOR_Y = 0.9;
const LIE_FEET = [5.35, FLOOR_Y, 0.72] as const;
const LIE_HEADING = 45;
/** 일어나 앉는 마루 끝(카메라 쪽) */
const SIT_AT = [4.95, 1.12] as const;
const SIT_FACING = 25;
const PARK_SIT_H = 0.36;
/** 지붕 꼭대기(하늘 영역의 아래 끝) */
const ROOF_TOP = new Vector3(4.8, 2.75, 0.1);
const HUT_FRONT = new Vector3(4.35, 0, 1.75);

interface Session {
  readonly park: { parent: Object3D | null; pos: Vector3; rot: Euler; visible: boolean };
  /** 소형 무대에서 열었으면 그 뿌리 */
  readonly small: Object3D | null;
  readonly farmRoot: Object3D | null;
  closing: boolean;
  release: (() => void) | null;
}

let session: Session | null = null;

/** 반딧불(무대 좌표). 닫힐 때까지 12개 남짓이 원두막 둘레를 떠다닌다. */
async function fireflies(ctx: StageContext, s: Session): Promise<void> {
  if (ctx.reducedMotion) return;
  while (session === s && !s.closing && ctx.run.live) {
    ctx.emit(1, (_i, p) => {
      const a = Math.random() * Math.PI * 2;
      p.x = 4.6 + Math.cos(a) * (1.2 + Math.random() * 1.6);
      p.y = 0.4 + Math.random() * 1.6;
      p.z = 0.6 + Math.sin(a) * (0.9 + Math.random() * 1.2);
      p.vx = (Math.random() - 0.5) * 0.25;
      p.vy = (Math.random() - 0.3) * 0.12;
      p.vz = (Math.random() - 0.5) * 0.25;
      p.life = 3.0;
      p.size = 0.05;
      p.grow = 0.6;
      p.color = Math.random() < 0.5 ? '#f6f2a0' : '#d8f08a';
      p.alpha = 0.95;
      p.gravity = 0;
      p.drag = 0.2;
      p.floor = null;
    });
    await ctx.wait(0.25);
  }
}

function standPark(ctx: StageContext, s: Session): void {
  parkUpright(ctx);
  const root = ctx.park.root;
  root.rotation.order = 'XYZ';
  if (s.small && s.farmRoot && root.parent === s.farmRoot && s.park.parent) s.park.parent.add(root);
  root.position.copy(s.park.pos);
  root.rotation.copy(s.park.rot);
  root.visible = s.park.visible;
  void ctx.park.pose('stand', null, 0);
}

export default defineWindow({
  window: 'rest',

  async open(ctx) {
    session?.release?.();
    const pr = ctx.park.root;
    const farmRoot = ctx.farm ? ctx.stageRoot : mainFarmRoot(ctx);
    const small = ctx.farm ? null : ctx.stageRoot;
    const s: Session = {
      park: { parent: pr.parent, pos: pr.position.clone(), rot: pr.rotation.clone(), visible: pr.visible },
      small,
      farmRoot,
      closing: false,
      release: null,
    };
    session = s;
    ctx.sound.sceneAmbience(null);
    ctx.sound.sceneMusic(null);
    const slide: Promise<unknown>[] = [];
    if (small && farmRoot) {
      // 주 무대를 오른쪽에서 들이고 지금 무대를 왼쪽으로 민다.
      const right = cameraRight(ctx);
      farmRoot.position.copy(right).multiplyScalar(SLIDE_M);
      farmRoot.visible = true;
      farmRoot.add(pr);
      ctx.park.place(HUT_FRONT.x - 0.9, HUT_FRONT.z + 0.4, 20);
      slide.push(
        slideRoots(ctx, [
          { obj: small, to: small.position.clone().addScaledVector(right, -SLIDE_M), hide: true },
          { obj: farmRoot, to: new Vector3(0, 0, 0) },
        ]),
      );
    }
    await ctx.parallel(
      ...slide,
      ctx.envTo('env.hut-night', 1.5),
      ctx.cameraTo('cam.hut.sky', 1.5),
      small ? null : ctx.park.walk([HUT_FRONT], ctx.run, { speed: 1.4, facing: 300 }),
    );
    if (small && !small.visible && session === s) small.position.set(0, 0, 0);
    if (session !== s || s.closing) return;
    // 마루에 오르고 눕는다
    await ctx.popOut(pr, 0.15);
    parkLie(ctx, LIE_FEET, LIE_HEADING);
    void ctx.park.pose('lie', null, 0);
    await ctx.popIn(pr, 0.2);
    if (ctx.run.skipping) return;
    void fireflies(ctx, s);
    await new Promise<void>((resolve) => {
      s.release = resolve;
      ctx.run.onSkip(resolve);
    });
  },

  feedback(ctx, f: WindowFeedback) {
    const s = session;
    if (!s || s.closing || f.kind !== 'stars-end') return;
    // 일곱 별이 다 이어지면(또는 건너뛰면) 박경작이 일어나 마루 끝에 앉는다.
    void (async () => {
      const pr = ctx.park.root;
      await ctx.popOut(pr, 0.15);
      if (s.closing) return;
      parkUpright(ctx);
      pr.rotation.order = 'XYZ';
      ctx.park.place(SIT_AT[0], SIT_AT[1], SIT_FACING);
      await ctx.park.pose('sit', null, 0);
      pr.position.y = FLOOR_Y - PARK_SIT_H;
      await ctx.popIn(pr, 0.25);
    })();
  },

  anchors(ctx): WindowAnchors {
    const s = session;
    const rect = canvasRect();
    if (!s || s.closing || !rect) return { sack: null, crate: null, table: null, sky: null };
    const stageRoot = s.farmRoot ?? ctx.stageRoot;
    stageRoot.updateWorldMatrix(true, false);
    const roof = screenOf(ctx, stageRoot.localToWorld(ROOF_TOP.clone()));
    const hut = screenOf(ctx, stageRoot.localToWorld(new Vector3(4.8, 1.5, 0.1)));
    if (!roof || !hut) return { sack: null, crate: null, table: null, sky: null };
    const top = rect.top + rect.height * 0.06;
    const bottom = Math.min(roof.y - rect.height * 0.02, rect.top + rect.height * 0.62);
    const height = Math.max(rect.height * 0.25, bottom - top);
    const width = Math.min(rect.width * 0.8, height * 1.25);
    const cx = Math.max(rect.left + width / 2, Math.min(rect.left + rect.width - width / 2, hut.x));
    const sky: ScreenRect = { x: cx - width / 2, y: top, width, height };
    return { sack: null, crate: null, table: null, sky };
  },

  async close(ctx) {
    const s = session;
    if (!s) return;
    s.closing = true;
    s.release?.();
    standPark(ctx, s);
    const view = ctx.view;
    const small = s.small;
    const farmRoot = s.farmRoot;
    // 연출자가 다음 사건으로 넘어가면 그쪽이 무대·구도·환경을 정한다. 잠깐 기다려 보고 아니면 되돌린다.
    await ctx.wait(0.3);
    if (session !== s) return;
    const director = worldOf(ctx).children.some((c) => c.visible && c.name.startsWith('stage:') && c !== farmRoot && c !== small);
    if (small && farmRoot) {
      if (!director && !small.visible && farmRoot.position.lengthSq() < 1e-6) {
        const right = cameraRight(ctx);
        small.position.copy(right).multiplyScalar(SLIDE_M);
        await ctx.parallel(
          slideRoots(ctx, [
            { obj: farmRoot, to: new Vector3().addScaledVector(right, -SLIDE_M), hide: true },
            { obj: small, to: new Vector3(0, 0, 0) },
          ], SLIDE_S),
          ctx.cameraTo('cam.stage.round', SLIDE_S),
          ctx.envTo('env.interior-warm', SLIDE_S),
        );
        if (!farmRoot.visible) farmRoot.position.set(0, 0, 0);
      } else if (director && farmRoot.visible && farmRoot.position.lengthSq() < 1e-6) {
        // 다음 무대가 소형 무대면 주 무대를 함께 밀어낸다.
        const right = cameraRight(ctx);
        await slideRoots(ctx, [{ obj: farmRoot, to: new Vector3().addScaledVector(right, -SLIDE_M), hide: true }], SLIDE_S - 0.3);
        if (!farmRoot.visible) farmRoot.position.set(0, 0, 0);
      }
    } else if (!director) {
      await ctx.parallel(ctx.cameraTo('cam.farm.field', 0.8), view ? ctx.envTo(FX_ENV[view.fx], 0.8) : null);
    }
    if (session === s) session = null;
  },
});
