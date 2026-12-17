// 입자 연출 묶음(무대 좌표). 건너뛰기·움직임 줄이기에서는 ctx.emit이 알아서 내지 않거나 15%만 낸다.
import { Vector3 } from 'three';
import type { StageContext } from '../../api.ts';
import { ease } from '../../timeline.ts';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** 흙·가루가 튀는 작은 뭉치 */
export function puff(ctx: StageContext, at: Vector3, n: number, color: string, up: number, spread = 0.25, life = 0.7): void {
  ctx.emit(n, (_i, p) => {
    p.x = at.x + rnd(-0.5, 0.5) * spread;
    p.y = at.y + rnd(0, 0.05);
    p.z = at.z + rnd(-0.5, 0.5) * spread;
    p.vx = rnd(-0.18, 0.18);
    p.vy = up * rnd(0.6, 1.2);
    p.vz = rnd(-0.18, 0.18);
    p.life = life * rnd(0.7, 1.2);
    p.size = rnd(0.025, 0.045);
    p.grow = 1.5;
    p.color = color;
    p.alpha = 0.85;
    p.gravity = up > 0.6 ? 0.2 : 2.2;
    p.drag = 1.6;
    p.floor = 0.02;
  });
}

/** 노즐 안개 한 번 */
export function mist(ctx: StageContext, from: Vector3, dir: Vector3, n: number, color = '#eef4f0'): void {
  ctx.emit(n, (_i, p) => {
    p.x = from.x;
    p.y = from.y;
    p.z = from.z;
    const s = rnd(0.6, 1.3);
    p.vx = dir.x * s + rnd(-0.15, 0.15);
    p.vy = dir.y * s + rnd(-0.05, 0.12);
    p.vz = dir.z * s + rnd(-0.15, 0.15);
    p.life = rnd(0.6, 1.0);
    p.size = rnd(0.05, 0.08);
    p.grow = 3.2;
    p.color = color;
    p.alpha = 0.42;
    p.gravity = 0.15;
    p.drag = 1.8;
    p.floor = null;
  });
}

/** 김(seconds 동안 줄기 둘) */
export function steam(ctx: StageContext, at: Vector3, seconds: number, opts: { rate?: number; spread?: number; alpha?: number } = {}): Promise<void> {
  const rate = opts.rate ?? 0.07;
  const spread = opts.spread ?? 0.12;
  let acc = 0;
  let last = 0;
  return ctx.tween(
    seconds,
    (k) => {
      const t = k * seconds;
      acc += t - last;
      last = t;
      while (acc > rate) {
        acc -= rate;
        ctx.emit(1, (_i, p) => {
          p.x = at.x + rnd(-1, 1) * spread;
          p.y = at.y;
          p.z = at.z + rnd(-1, 1) * spread * 0.5;
          p.vx = rnd(0.02, 0.08);
          p.vy = rnd(0.3, 0.45);
          p.vz = 0;
          p.life = 1.0;
          p.size = 0.07;
          p.grow = 2.4;
          p.color = '#f4ece0';
          p.alpha = opts.alpha ?? 0.45;
          p.gravity = 0;
          p.drag = 0.6;
          p.floor = null;
        });
      }
    },
    ease.linear,
  );
}

/** 장작불(불꽃 + 불티) */
export function fire(ctx: StageContext, at: Vector3, seconds: number): Promise<void> {
  let acc = 0;
  let last = 0;
  return ctx.tween(
    seconds,
    (k) => {
      const t = k * seconds;
      acc += t - last;
      last = t;
      while (acc > 0.05) {
        acc -= 0.05;
        ctx.emit(2, (i, p) => {
          p.x = at.x + rnd(-0.08, 0.08);
          p.y = at.y + rnd(0, 0.04);
          p.z = at.z + rnd(-0.05, 0.05);
          p.vx = rnd(-0.05, 0.05);
          p.vy = i === 0 ? rnd(0.35, 0.6) : rnd(0.8, 1.3);
          p.vz = rnd(-0.05, 0.05);
          p.life = i === 0 ? rnd(0.3, 0.45) : rnd(0.5, 0.8);
          p.size = i === 0 ? rnd(0.06, 0.09) : 0.018;
          p.grow = i === 0 ? 0.3 : 1;
          p.color = i === 0 ? (Math.random() < 0.5 ? '#ffb347' : '#ff7a2e') : '#ffd27a';
          p.alpha = 0.95;
          p.gravity = 0;
          p.drag = 0.8;
          p.floor = null;
        });
      }
    },
    ease.linear,
  );
}

/** 반짝임 몇 점 */
export function glint(ctx: StageContext, at: Vector3, n = 6, color = '#fff6d8', spread = 0.12): void {
  ctx.emit(n, (_i, p) => {
    p.x = at.x + rnd(-1, 1) * spread;
    p.y = at.y + rnd(-0.5, 1) * spread;
    p.z = at.z + rnd(-1, 1) * spread * 0.4 + 0.03;
    p.vx = 0;
    p.vy = rnd(0.05, 0.15);
    p.vz = 0;
    p.life = rnd(0.35, 0.55);
    p.size = rnd(0.03, 0.05);
    p.grow = 0.2;
    p.color = color;
    p.alpha = 1;
    p.gravity = 0;
    p.drag = 0;
    p.floor = null;
  });
}

/** 냄새·포자처럼 떠오르며 퍼지는 가루 */
export function drift(ctx: StageContext, at: Vector3, n: number, color: string, opts: { spread?: number; push?: Vector3; alpha?: number; size?: number; life?: number } = {}): void {
  const spread = opts.spread ?? 0.4;
  const push = opts.push ?? new Vector3(0, 0, 0.5);
  ctx.emit(n, (_i, p) => {
    p.x = at.x + rnd(-1, 1) * spread;
    p.y = at.y + rnd(0, 0.6);
    p.z = at.z + rnd(-0.3, 0.3);
    p.vx = push.x * rnd(0.5, 1.2) + rnd(-0.1, 0.1);
    p.vy = push.y * rnd(0.5, 1.2) + rnd(0.05, 0.25);
    p.vz = push.z * rnd(0.5, 1.2);
    p.life = (opts.life ?? 1.4) * rnd(0.7, 1.2);
    p.size = opts.size ?? rnd(0.05, 0.08);
    p.grow = 2.0;
    p.color = color;
    p.alpha = opts.alpha ?? 0.5;
    p.gravity = -0.05;
    p.drag = 0.9;
    p.floor = null;
  });
}

/** 동전 하나가 포물선으로 날아간다(flight 초) */
export function arc(ctx: StageContext, from: Vector3, to: Vector3, flight: number, color = '#e8c25a', size = 0.04): void {
  const g = 3.2;
  ctx.emit(1, (_i, p) => {
    p.x = from.x;
    p.y = from.y;
    p.z = from.z;
    p.vx = (to.x - from.x) / flight;
    p.vz = (to.z - from.z) / flight;
    p.vy = (to.y - from.y) / flight + 0.5 * g * flight;
    p.life = flight;
    p.size = size;
    p.grow = 1;
    p.color = color;
    p.alpha = 1;
    p.gravity = g;
    p.drag = 0;
    p.floor = null;
  });
}

/** 바람에 날리는 마른 잎(왼쪽 → 오른쪽) */
export function leaves(ctx: StageContext, seconds: number, area: { x0: number; x1: number; z0: number; z1: number }, rate = 0.08): Promise<void> {
  let acc = 0;
  let last = 0;
  return ctx.tween(
    seconds,
    (k) => {
      const t = k * seconds;
      acc += t - last;
      last = t;
      while (acc > rate) {
        acc -= rate;
        ctx.emit(1, (_i, p) => {
          p.x = area.x0 + rnd(-0.3, 0.3);
          p.y = rnd(0.2, 1.4);
          p.z = rnd(area.z0, area.z1);
          p.vx = rnd(2.2, 3.6);
          p.vy = rnd(-0.1, 0.35);
          p.vz = rnd(-0.3, 0.3);
          p.life = (area.x1 - area.x0) / 2.9;
          p.size = rnd(0.045, 0.07);
          p.grow = 1;
          p.color = Math.random() < 0.5 ? '#b5813f' : '#8f6a3a';
          p.alpha = 0.95;
          p.gravity = 0.25;
          p.drag = 0.1;
          p.floor = 0.03;
        });
      }
    },
    ease.linear,
  );
}
