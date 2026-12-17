// 나무 인형(npc.*)과 청년·우체부 배치 도우미. 인형은 원기둥 몸에 팔 회전축 하나(arm-l·arm-r)를 가진다.
import { type Mesh, type Object3D, Vector3 } from 'three';
import type { StageContext, V3 } from '../../api.ts';
import { ease, lerp } from '../../timeline.ts';
import { prep, showState, sub } from './kit.ts';

/** 의자에 앉은 인형은 이만큼 내려 둔다(엉덩이가 앉는 면 0.45 m에 오도록). 탁자·의자가 다리를 가린다. */
export const SEAT_DROP = 0.4;
/** 팔을 다 들었을 때 어깨 회전(라디안, 앞으로 들어 올림) */
const ARM_UP = -2.85;

export interface DollOptions {
  readonly variant?: string;
  readonly seated?: boolean;
  readonly parent?: Object3D;
  readonly scale?: number;
}

/** 인형 하나를 놓는다. rotY는 도(0이 카메라 쪽 +z). */
export function doll(ctx: StageContext, id: string, at: V3, rotY: number, opts: DollOptions = {}): Object3D {
  const o = prep(ctx.instance(id));
  if (opts.variant) showState(o, opts.variant);
  o.userData.doll = id;
  // 드로 콜 절약: 팔은 그림자를 드리우지 않는다. 앉은 인형은 탁자·의자 그림자에 묻히므로 몸도 끈다.
  for (const side of ['l', 'r'] as const) armOf(o, side)?.traverse((m) => ((m as Mesh).castShadow = false));
  if (opts.seated) o.traverse((m) => ((m as Mesh).castShadow = false));
  ctx.add(o, [at[0], at[1] - (opts.seated ? SEAT_DROP : 0), at[2]], { rotY, ...(opts.parent ? { parent: opts.parent } : {}), ...(opts.scale ? { scale: opts.scale } : {}) });
  return o;
}

export function armOf(d: Object3D, side: 'l' | 'r'): Object3D | null {
  const id = (d.userData.doll as string | undefined) ?? (d.userData.id as string | undefined) ?? '';
  return sub(d, `${id}.arm-${side}`);
}

/** 팔 들기(0 내림 ~ 1 머리 위) */
export async function raiseArm(ctx: StageContext, d: Object3D, side: 'l' | 'r', amount: number, seconds: number): Promise<void> {
  const arm = armOf(d, side);
  if (!arm) return;
  const from = arm.rotation.x;
  const to = ARM_UP * amount;
  await ctx.tween(seconds, (k) => (arm.rotation.x = lerp(from, to, k)), ease.out);
}

/** 고개 돌리듯 몸 전체를 점 쪽으로 돌린다. */
export async function turnTo(ctx: StageContext, d: Object3D, point: Vector3, seconds: number): Promise<void> {
  const to = Math.atan2(point.x - d.position.x, point.z - d.position.z);
  const from = d.rotation.y;
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  await ctx.tween(seconds, (k) => (d.rotation.y = from + delta * k), ease.inOut);
}

/** 인형 걷기: 몸을 살짝 흔들며 직선으로 옮긴다. */
export async function dollWalk(ctx: StageContext, d: Object3D, to: V3, seconds: number, face = true): Promise<void> {
  const a = d.position.clone();
  const b = new Vector3(to[0], to[1], to[2]);
  if (face && a.distanceToSquared(b) > 1e-4) d.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  const baseY = a.y;
  await ctx.tween(
    seconds,
    (k) => {
      d.position.lerpVectors(a, b, k);
      d.position.y = lerp(baseY, b.y, k) + Math.abs(Math.sin(k * seconds * Math.PI * 3.2)) * 0.035 * (k < 1 ? 1 : 0);
      d.rotation.z = Math.sin(k * seconds * Math.PI * 3.2) * 0.05 * (k < 1 ? 1 : 0);
    },
    ease.linear,
  );
  d.position.copy(b);
  d.rotation.z = 0;
}
