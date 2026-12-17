// 5번 청년의 제안(young)이 주 무대에 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 5A·5C).
// 5A trace.youth-nametags: row.7·row.8 서쪽 끝 (−3.45, 0, 1.75 · 2.25)의 파란 띠 이름표 둘과 두 이랑 사이에 선 청년(칸 6·8, 결말).
// 5C trace.wage-envelope: (2.9, 0, 2.0)의 수첩 든 청년과 창고 앞벽 작업 시간표(칸 6·8).
// 시간표 자리: 값 종이 왼쪽(−4.3)은 4C 물 순서표 자리라, 순서표가 있으면 그 아래(y 0.8)에 붙인다.
import { Mesh, type Object3D, PlaneGeometry } from 'three';
import { defineTraces, type StageContext, type V3 } from '../api.ts';
import { rowZ } from '../onions.ts';
import { canvasSurface, deg, kitOr, paint, part, showState } from '../events/support-a.ts';
import { ROSTER_WALL } from './drought.ts';

export const NAMETAG_AT: readonly V3[] = [
  [-3.45, 0, rowZ(7)],
  [-3.45, 0, rowZ(8)],
];
/** 5A 청년: 두 이랑 사이 고랑 서쪽 */
export const YOUTH_FIELD_AT: V3 = [-2.95, 0, (rowZ(7) + rowZ(8)) / 2];
/** 5C 청년: 동쪽 고랑 끝 */
export const YOUTH_WAGE_AT: V3 = [2.9, 0, 2.0];
/** 시간표 아래 끝(키트 종이판은 세워져 있고 원점이 아래 끝, 높이 0.34) */
export const TIMESHEET_WALL: V3 = [ROSTER_WALL[0], 1.1, -1.905];
export const TIMESHEET_BELOW_ROSTER: V3 = [ROSTER_WALL[0], 0.62, -1.905];

/** 이름표 종이 그림(글자 없이 이름 획 둘과 새싹 표시). kind 0 박경작 · 1 청년 */
export function drawNametag(g: CanvasRenderingContext2D, w: number, h: number, kind: number): void {
  g.fillStyle = '#f6ecd6';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(70, 60, 52, 0.9)';
  g.lineWidth = Math.max(2, h / 14);
  g.lineCap = 'round';
  // 이름 두 획
  g.beginPath();
  g.moveTo(w * 0.36, h * 0.38);
  g.lineTo(w * (kind ? 0.8 : 0.72), h * 0.38);
  g.moveTo(w * 0.36, h * 0.66);
  g.lineTo(w * (kind ? 0.66 : 0.84), h * 0.66);
  g.stroke();
  // 새싹(박경작)·연필(청년) 표시
  g.fillStyle = kind ? '#3f6f8f' : '#5d8a3a';
  g.beginPath();
  if (kind) {
    g.moveTo(w * 0.12, h * 0.75);
    g.lineTo(w * 0.24, h * 0.25);
    g.lineTo(w * 0.3, h * 0.3);
    g.lineTo(w * 0.18, h * 0.8);
  } else {
    g.ellipse(w * 0.17, h * 0.42, w * 0.07, h * 0.16, -0.6, 0, Math.PI * 2);
    g.ellipse(w * 0.25, h * 0.4, w * 0.07, h * 0.16, 0.6, 0, Math.PI * 2);
  }
  g.fill();
}

/** 이름표 하나(라벨 그림, 띠 표시 여부) */
export function nameStake(ctx: StageContext, at: V3, kind: number, ribbon: boolean, opts: { readonly rotY?: number; readonly parent?: Object3D; readonly scale?: number } = {}): Object3D {
  const stake = kitOr(ctx, 'prop.name-stake', at, { rotY: opts.rotY ?? 0, ...(opts.parent ? { parent: opts.parent } : {}), ...(opts.scale ? { scale: opts.scale } : {}) }, (b) =>
    b.box([0.025, 0.3, 0.012], [0, 0.11, 0], '#c9a77a', { round: 0.004 }).box([0.13, 0.08, 0.012], [0, 0.31, 0], '#f2e6cc', { round: 0.006 }).box([0.03, 0.02, 0.016], [0, 0.25, 0], '#3f7fc0'),
  );
  stake.userData.id = 'prop.name-stake';
  const label = part(stake, 'prop.name-stake.label');
  const surface = canvasSurface(ctx, 96, 56, (g, w, h) => drawNametag(g, w, h, kind), { gltf: true });
  if (label && surface) paint(label, surface.material);
  setRibbon(stake, ribbon);
  return stake;
}

/** 파란 띠(키트 노드 ribbon, 처음엔 숨김) */
export function setRibbon(stake: Object3D, on: boolean): Object3D | null {
  const ribbon = part(stake, 'prop.name-stake.ribbon');
  if (ribbon) ribbon.visible = on;
  return ribbon;
}

/** 청년 수첩 쪽(그래프·줄). k 0~1 */
export function drawYouthPage(g: CanvasRenderingContext2D, w: number, h: number, k = 1): void {
  g.fillStyle = '#fbf6ea';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120, 150, 190, 0.45)';
  g.lineWidth = 1;
  for (let y = h * 0.1; y < h; y += h / 12) {
    g.beginPath();
    g.moveTo(w * 0.06, y);
    g.lineTo(w * 0.94, y);
    g.stroke();
  }
  // 올라가는 막대(모종 → 판로 계획)
  g.fillStyle = '#5d8a3a';
  const bars = 4;
  for (let i = 0; i < bars; i++) {
    const bh = h * 0.12 * (i + 1) * Math.min(1, k * 1.4);
    g.fillRect(w * (0.14 + i * 0.2), h * 0.55 - bh, w * 0.12, bh);
  }
  g.strokeStyle = 'rgba(60, 60, 70, 0.8)';
  g.lineWidth = Math.max(1.5, w / 50);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(w * 0.12, h * (0.66 + i * 0.1));
    g.lineTo(w * (0.5 + ((i * 29) % 4) * 0.1), h * (0.66 + i * 0.1));
    g.stroke();
  }
}

/** 청년 수첩(손에 들림). open이면 펼친 쪽을 그린다 */
export function youthNotebook(ctx: StageContext, at: V3, open: boolean, parent?: Object3D): Object3D {
  const nb = kitOr(ctx, 'prop.youth-notebook', at, parent ? { parent } : {}, (b) => b.box([0.13, 0.016, 0.18], [0, 0.008, 0], '#3f6f8f', { round: 0.004 }));
  nb.userData.id = 'prop.youth-notebook';
  showState(nb, open ? 'open' : 'closed');
  const page = part(nb, 'prop.youth-notebook.open.page');
  const surface = canvasSurface(ctx, 110, 156, (g, w, h) => drawYouthPage(g, w, h), { gltf: true });
  if (page && surface) paint(page, surface.material);
  return nb;
}

/** 청년(정지 모델). 손 소켓에 수첩 */
export function youth(ctx: StageContext, at: V3, rotY: number, withNotebook: 'open' | 'closed' | null): { youth: Object3D; notebook: Object3D | null } {
  // 흔적을 다시 그리는 칸의 사건이 ch.youth를 받지 않았으면 같은 색의 나무 인형 대체(대체 목록에는 넣지 않음)
  const y = ctx.add(ctx.instance('ch.youth', { required: false }), at, { rotY });
  y.rotation.order = 'YXZ';
  y.userData.id = 'ch.youth';
  let notebook: Object3D | null = null;
  if (withNotebook) {
    const sock = part(y, 'socket.youth.notebook') ?? y;
    notebook = youthNotebook(ctx, [0, 0, 0], withNotebook === 'open', sock);
    notebook.rotation.x = -1.15;
    if (sock === y) notebook.position.set(0.05, 1.12, 0.14);
  }
  return { youth: y, notebook };
}

/** 작업 시간표 그림: 날짜 칸에 시간 줄. k 0~1로 줄이 그어진다 */
export function drawTimesheet(g: CanvasRenderingContext2D, w: number, h: number, k = 1): void {
  g.fillStyle = '#f4ead4';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90, 70, 56, 0.6)';
  g.lineWidth = Math.max(1, w / 110);
  const rows = 8;
  for (let r = 0; r <= rows; r++) {
    const y = h * 0.12 + ((h * 0.8) / rows) * r;
    g.beginPath();
    g.moveTo(w * 0.08, y);
    g.lineTo(w * 0.92, y);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(w * 0.28, h * 0.12);
  g.lineTo(w * 0.28, h * 0.92);
  g.stroke();
  // 시간 줄(날마다 길이가 다름)
  g.strokeStyle = '#2f5f8f';
  g.lineWidth = Math.max(2, h / 50);
  g.lineCap = 'round';
  const shown = Math.floor(k * rows + 0.0001);
  for (let r = 0; r < rows; r++) {
    const part = r < shown ? 1 : r === shown ? k * rows - shown : 0;
    if (part <= 0) continue;
    const y = h * 0.12 + ((h * 0.8) / rows) * (r + 0.5);
    const len = (0.3 + ((r * 37) % 5) * 0.08) * part;
    g.beginPath();
    g.moveTo(w * 0.34, y);
    g.lineTo(w * (0.34 + len), y);
    g.stroke();
  }
}

/** 작업 시간표(벽에 세워 붙임) */
export function timesheet(ctx: StageContext, at: V3, k = 1): { sheet: Object3D; redraw: (k: number) => void } {
  const sheet = kitOr(ctx, 'prop.timesheet', at, {}, (b) => b.box([0.25, 0.34, 0.012], [0, 0.17, 0], '#c9a77a', { round: 0.004 }));
  sheet.userData.id = 'prop.timesheet';
  let kk = k;
  const surface = canvasSurface(ctx, 128, 170, (g, w, h) => drawTimesheet(g, w, h, kk), { gltf: true });
  const node = part(sheet, 'prop.timesheet.sheet');
  if (surface) {
    if (node) paint(node, surface.material);
    else {
      surface.texture.flipY = true;
      const p = new Mesh(ctx.own(new PlaneGeometry(0.21, 0.28)), surface.material);
      p.position.set(0, 0.17, 0.008);
      sheet.add(p);
    }
  }
  return {
    sheet,
    redraw: (v) => {
      kk = v;
      surface?.redraw();
    },
  };
}

/** 벽에 붙인 시간표(키트 종이판은 세워진 채 +z를 본다) */
export function wallTimesheet(ctx: StageContext, at: V3): Object3D {
  return timesheet(ctx, at, 1).sheet;
}

export default defineTraces({
  ids: ['trace.youth-nametags', 'trace.wage-envelope'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    const animate = info.isNew && info.eventId !== trace.eventId;
    const settle: Object3D[] = [];
    if (trace.id === 'trace.youth-nametags') {
      // 이름표 둘(띠 있음)과 두 이랑 사이의 청년
      NAMETAG_AT.forEach((p, i) => {
        const s = nameStake(ctx, p, i, true, { rotY: 70 + i * 14, scale: 1.3 });
        s.rotation.z = deg(i ? -4 : 3);
        s.userData.traceId = trace.id;
        settle.push(s);
      });
      const { youth: y } = youth(ctx, YOUTH_FIELD_AT, 55, null);
      y.userData.traceId = trace.id;
      settle.push(y);
    } else {
      if (info.ending) return;
      // ch.youth 모델이 수첩을 쥐고 있다(수첩 든 청년)
      const { youth: y } = youth(ctx, YOUTH_WAGE_AT, -35, null);
      y.userData.traceId = trace.id;
      const wallAt = ctx.hasTrace('trace.water-schedule') ? TIMESHEET_BELOW_ROSTER : TIMESHEET_WALL;
      const sheet = wallTimesheet(ctx, wallAt);
      sheet.userData.traceId = trace.id;
      settle.push(y, sheet);
    }
    if (animate) await ctx.parallel(...settle.map((o) => ctx.settle(o)));
  },
});
