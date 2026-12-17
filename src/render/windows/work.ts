// 일 창 · 양파 고르기(docs/scenes/02-staging.md 3절). 판정은 놀이 모듈(src/minigames)이 하고 무대는 그리기만 한다.
// 열림: 현재 무대를 왼쪽으로 밀고 stage.sort(조합 선별장 벽, 선별대, 입 벌린 자루, 골라낸 상자)를 오른쪽에서 들인다
// (tr.stage-in) → cam.stage.sort · env.interior-warm. 박경작은 선별대 뒤 (0, 0, −0.5)에서 카메라를 본다.
// 반응: 고른 쪽으로 박경작이 상체를 8° 기울이고, 맞게 넣은 수만큼 자루 안 양파가 차오른다. 골라낸 것은 상자에 쌓인다.
// 끝: 빈 자루가 묶은 prop.onion-sack으로 바뀌고 송장이 밀려 나온다(묶는 소리는 놀이가 낸다).
// 닫힘: 선별장을 왼쪽으로 밀어낸다. 다음 사건 전환(연출자)이 곧 시작되면 그쪽에 맡기고, 아니면 원래 무대를 되돌린다.
//
// 창 ctx는 현재 사건의 층·자원 목록을 쓰므로 선별장 물체는 무대 묶음(world)에 직접 두고 자원은 자체 묶음(Bin)이 해제한다.
import { Euler, type Object3D, Vector3 } from 'three';
import type { WindowAnchors, WindowFeedback } from '../../app/contracts.ts';
import { defineWindow, type StageContext } from '../api.ts';
import { FX_ENV } from '../presets.ts';
import { ease, lerp } from '../timeline.ts';
import { puff } from '../events/b/fx.ts';
import { Bin, prep, rad, sub } from '../events/b/kit.ts';
import { cameraRight, SLIDE_M, SLIDE_S, screenOf, slideRoots, worldOf } from '../events/b/scene.ts';
import { buildSort, CRATE_MOUTH, SACK_MOUTH, SORT_DROP } from '../stages/sort.ts';

interface ParkSaved {
  readonly parent: Object3D | null;
  readonly pos: Vector3;
  readonly rot: Euler;
  readonly visible: boolean;
}

interface Session {
  readonly bin: Bin;
  readonly root: Object3D;
  /** 창을 열 때 보이던 무대 뿌리 */
  readonly stage: Object3D;
  readonly park: ParkSaved;
  readonly fill: Object3D | null;
  readonly fillY: readonly [number, number];
  total: number;
  sackGood: number;
  crateCount: number;
  leanToken: number;
  ended: boolean;
  closing: boolean;
  release: (() => void) | null;
}

let session: Session | null = null;

const v = (p: readonly [number, number, number]): Vector3 => new Vector3(p[0], p[1], p[2]);

/** 박경작 상체 기울이기(+는 화면 왼쪽 = 자루 쪽). 뿌리 z 회전으로 대신한다. */
async function lean(ctx: StageContext, s: Session, deg: number): Promise<void> {
  const token = ++s.leanToken;
  const root = ctx.park.root;
  const from = root.rotation.z;
  const to = rad(deg);
  await ctx.tween(0.14, (k) => token === s.leanToken && (root.rotation.z = lerp(from, to, k)), ease.out);
  await ctx.wait(0.18);
  if (token !== s.leanToken) return;
  await ctx.tween(0.28, (k) => token === s.leanToken && (root.rotation.z = lerp(to, 0, k)), ease.inOut);
}

function setFill(s: Session, k: number): void {
  if (!s.fill) return;
  s.fill.visible = k > 0.02;
  s.fill.position.y = lerp(s.fillY[0], s.fillY[1], Math.max(0, Math.min(1, k)));
}

function restorePark(ctx: StageContext, s: Session): void {
  const root = ctx.park.root;
  root.rotation.z = 0;
  if (root.parent !== s.root) return;
  if (s.park.parent) s.park.parent.add(root);
  else root.removeFromParent();
  root.position.copy(s.park.pos);
  root.rotation.copy(s.park.rot);
  root.visible = s.park.visible;
}

/** 다른 무대 뿌리(연출자가 다음 무대를 들였는지) */
function otherStageVisible(ctx: StageContext, s: Session): boolean {
  return worldOf(ctx).children.some((c) => c !== s.root && c !== s.stage && c.visible && c.name.startsWith('stage:'));
}

export default defineWindow({
  window: 'work',

  async open(ctx) {
    if (session) {
      session.release?.();
      session.root.removeFromParent();
      session.bin.dispose();
      session = null;
    }
    const bin = new Bin();
    const root = buildSort(ctx, bin.own);
    root.name = 'window:work';
    const stage = ctx.stageRoot;
    const right = cameraRight(ctx);
    root.position.copy(right).multiplyScalar(SLIDE_M);
    worldOf(ctx).add(root);
    // 박경작을 선별대 뒤로(무대와 함께 미끄러진다)
    const pr = ctx.park.root;
    const saved: ParkSaved = { parent: pr.parent, pos: pr.position.clone(), rot: pr.rotation.clone(), visible: pr.visible };
    root.add(pr);
    ctx.park.place(0, -0.5, 0);
    ctx.park.setVisible(true);
    const fill = sub(root, 'prop.onion-sack-open.fill');
    const fillY: [number, number] = [(fill?.userData.emptyY as number | undefined) ?? 0.02, (fill?.userData.fullY as number | undefined) ?? 0.33];
    const s: Session = { bin, root, stage, park: saved, fill, fillY, total: 12, sackGood: 0, crateCount: 0, leanToken: 0, ended: false, closing: false, release: null };
    session = s;
    setFill(s, 0);
    ctx.sound.sceneAmbience('amb.sort-shed', { fadeSeconds: 1.0 });
    ctx.sound.sceneMusic('mus.furrow', { fadeSeconds: 1.0 });
    const done = await ctx.parallel(
      slideRoots(ctx, [
        { obj: stage, to: stage.position.clone().addScaledVector(right, -SLIDE_M), hide: true },
        { obj: root, to: new Vector3(0, 0, 0) },
      ]),
      ctx.cameraTo('cam.stage.sort', SLIDE_S),
      ctx.envTo('env.interior-warm', SLIDE_S),
    );
    void done;
    // 밀려난 무대는 숨긴 채 원점에 둔다(연출자의 다음 전환이 원점에서 출발한다).
    if (!stage.visible && session === s) stage.position.set(0, 0, 0);
    if (session !== s || s.closing || ctx.run.skipping) return;
    // 놀이가 이어지는 동안 반응 연출이 움직이도록 창이 닫힐 때까지 기다린다.
    await new Promise<void>((resolve) => {
      s.release = resolve;
      ctx.run.onSkip(resolve);
    });
  },

  feedback(ctx, f: WindowFeedback) {
    const s = session;
    if (!s || s.closing) return;
    switch (f.kind) {
      case 'sort-start':
        s.total = Math.max(1, f.total);
        s.sackGood = 0;
        s.crateCount = 0;
        s.ended = false;
        setFill(s, 0);
        return;
      case 'sort-item': {
        if (f.side === 'timeout') return;
        void lean(ctx, s, f.side === 'sack' ? 8 : -8);
        const mouth = s.root.localToWorld(v(f.side === 'sack' ? SACK_MOUTH : CRATE_MOUTH));
        puff(ctx, mouth, 5, f.side === 'sack' ? '#d9b98a' : '#a89a88', 0.5, 0.15, 0.5);
        if (f.side === 'sack') {
          if (!f.correct) return;
          s.sackGood++;
          const from = lerp(0, 1, (s.sackGood - 1) / Math.max(1, s.total / 2));
          const to = s.sackGood / Math.max(1, s.total / 2);
          void ctx.tween(0.3, (k) => setFill(s, lerp(from, to, k)), ease.out);
          return;
        }
        // 골라낸 것은 상자 안에 쌓인다(최대 6개 모양)
        if (s.crateCount >= 6) return;
        const item = prep(ctx.instance(f.item));
        const i = s.crateCount++;
        item.position.set(CRATE_MOUTH[0] + ((i % 3) - 1) * 0.12, CRATE_MOUTH[1] - 0.12 + Math.floor(i / 3) * 0.05, CRATE_MOUTH[2] + ((i * 7) % 3 - 1) * 0.06);
        item.rotation.set(i * 0.7, i * 1.3, 0);
        item.scale.multiplyScalar(0.8);
        s.root.add(item);
        void ctx.popIn(item, 0.18);
        return;
      }
      case 'sort-end': {
        if (s.ended) return;
        s.ended = true;
        // 빈 자루 → 묶은 자루
        const open = sub(s.root, 'prop.onion-sack-open');
        const tied = prep(ctx.instance('prop.onion-sack'));
        tied.position.set(SACK_MOUTH[0], 0, SACK_MOUTH[2]);
        tied.rotation.y = rad(12);
        tied.name = 'work.sack-tied';
        tied.visible = false;
        s.root.add(tied);
        if (open) open.visible = false;
        void ctx.popIn(tied, 0.2);
        // 송장이 밀려 나온다
        const invoice = sub(s.root, 'prop.invoice');
        if (invoice) {
          const home = invoice.position.clone();
          const off = (invoice.userData.inOffset as number[] | undefined) ?? [0, 0.03, -0.1];
          invoice.position.set(home.x + (off[0] ?? 0), home.y + (off[1] ?? 0), home.z + (off[2] ?? 0));
          invoice.visible = true;
          const from = invoice.position.clone();
          void ctx.tween(f.skipped ? 0.8 : 0.5, (k) => invoice.position.lerpVectors(from, home, k), ease.out);
        }
        return;
      }
      default:
        return;
    }
  },

  anchors(ctx): WindowAnchors {
    const s = session;
    if (!s || s.closing) return { sack: null, crate: null, table: null, sky: null };
    s.root.updateWorldMatrix(true, false);
    return {
      sack: screenOf(ctx, s.root.localToWorld(v(SACK_MOUTH))),
      crate: screenOf(ctx, s.root.localToWorld(v(CRATE_MOUTH))),
      table: screenOf(ctx, s.root.localToWorld(v(SORT_DROP))),
      sky: null,
    };
  },

  async close(ctx) {
    const s = session;
    if (!s) return;
    s.closing = true;
    s.release?.();
    s.leanToken++;
    ctx.park.root.rotation.z = 0;
    // 장면 소리는 다음 사건 준비(setup)보다 먼저 되돌린다.
    ctx.sound.sceneAmbience(null, { fadeSeconds: 0.8 });
    ctx.sound.sceneMusic(null, { fadeSeconds: 0.8 });
    const right = cameraRight(ctx);
    const out = s.root.position.clone().addScaledVector(right, -SLIDE_M);
    await ctx.parallel(
      slideRoots(ctx, [{ obj: s.root, to: out, hide: true }]),
      (async () => {
        // 연출자가 곧 다음 무대를 들이면(사건 전환) 그쪽에 맡긴다. 아니면 원래 무대를 오른쪽에서 되돌린다.
        await ctx.wait(0.3);
        if (session !== s) return;
        if (s.stage.visible || s.stage.position.lengthSq() > 1e-6 || otherStageVisible(ctx, s)) return;
        s.stage.position.copy(right).multiplyScalar(SLIDE_M);
        const back = await slideRoots(ctx, [{ obj: s.stage, to: new Vector3(0, 0, 0) }], SLIDE_S - 0.3);
        if (!back.has(s.stage)) return;
        restorePark(ctx, s);
        const view = ctx.view;
        await ctx.parallel(
          ctx.cameraTo(ctx.farm ? 'cam.farm.field' : 'cam.stage.round', 0.6),
          view ? ctx.envTo(FX_ENV[view.fx], 0.6) : null,
        );
      })(),
    );
    restorePark(ctx, s);
    s.root.removeFromParent();
    s.bin.dispose();
    if (session === s) session = null;
  },
});
