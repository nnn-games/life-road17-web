// 무대 사이 이동 도우미: 주 무대 뿌리 찾기, 화면 투영(뷰포트 CSS px), 뿌리 미끄러짐.
// 일·쉼 창과 결말·끼워 보기(tr.insert)가 연출자 밖에서 무대를 잠시 바꿀 때 쓴다.
import { type Object3D, Vector3 } from 'three';
import type { ScreenPoint } from '../../../app/contracts.ts';
import type { StageContext } from '../../api.ts';
import { ease } from '../../timeline.ts';

/** 미끄러짐 거리(연출자 SLIDE와 같은 14 m) */
export const SLIDE_M = 14;
export const SLIDE_S = 1.2;

/** 주 무대 뿌리(연출자 makeMount의 이름 규칙 'stage:main-farm') */
export function mainFarmRoot(ctx: StageContext): Object3D | null {
  return ctx.scene.getObjectByName('stage:main-farm') ?? null;
}

/** 무대 뿌리들이 들어 있는 묶음(stage.world) */
export function worldOf(ctx: StageContext): Object3D {
  return ctx.stageRoot.parent ?? ctx.scene;
}

/** 렌더러 캔버스의 화면 사각형. 게임은 .lr-stage, 실험실은 #stage 안의 캔버스이고 없으면 가장 큰 캔버스 */
export function canvasRect(): { left: number; top: number; width: number; height: number } | null {
  if (typeof document === 'undefined') return null;
  const direct = document.querySelector<HTMLCanvasElement>('.lr-stage canvas, #stage canvas');
  let best: DOMRect | null = direct?.isConnected ? direct.getBoundingClientRect() : null;
  if (!best || best.width < 2) {
    best = null;
    for (const c of Array.from(document.querySelectorAll('canvas'))) {
      const r = c.getBoundingClientRect();
      if (r.width * r.height > (best ? best.width * best.height : 0)) best = r;
    }
  }
  return best && best.width > 1 ? { left: best.left, top: best.top, width: best.width, height: best.height } : null;
}

/** 월드 점 → 뷰포트 CSS px */
export function screenOf(ctx: StageContext, world: Vector3): ScreenPoint | null {
  const rect = canvasRect();
  if (!rect) return null;
  ctx.camera3.updateMatrixWorld();
  const p = world.clone().project(ctx.camera3);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
}

/** 카메라 화면 오른쪽(수평) */
export function cameraRight(ctx: StageContext): Vector3 {
  ctx.camera3.updateMatrixWorld();
  const v = new Vector3().setFromMatrixColumn(ctx.camera3.matrixWorld, 0);
  v.y = 0;
  return v.lengthSq() > 1e-6 ? v.normalize() : new Vector3(1, 0, 0);
}

export interface SlideItem {
  readonly obj: Object3D;
  readonly to: Vector3;
  /** 끝나면 숨긴다(밀려난 무대) */
  readonly hide?: boolean;
}

/**
 * 뿌리 여럿을 함께 미끄러뜨린다. 도중에 다른 쪽(연출자의 다음 전환)이 위치를 바꾸면 그 뿌리에서 손을 뗀다.
 * 돌려주는 값: 끝까지 옮긴 물체 집합.
 */
export async function slideRoots(ctx: StageContext, items: readonly SlideItem[], seconds = SLIDE_S): Promise<Set<Object3D>> {
  const state = items.map((it) => ({ it, from: it.obj.position.clone(), last: it.obj.position.clone(), live: true }));
  for (const s of state) s.it.obj.visible = true;
  await ctx.tween(
    seconds,
    (k) => {
      for (const s of state) {
        if (!s.live) continue;
        if (s.it.obj.position.distanceToSquared(s.last) > 1e-6) {
          s.live = false;
          continue;
        }
        s.it.obj.position.lerpVectors(s.from, s.it.to, k);
        s.last.copy(s.it.obj.position);
      }
    },
    ease.inOut,
  );
  const done = new Set<Object3D>();
  for (const s of state) {
    if (!s.live) continue;
    if (s.it.hide) s.it.obj.visible = false;
    done.add(s.it.obj);
  }
  return done;
}
