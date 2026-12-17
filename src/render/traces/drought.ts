// 4번 돌발 가뭄(drought)이 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 4 가뭄 A·B·C). 칸 6·8과 결말에 보인다.
// 칸 4(확정 직후·이어하기)는 그 봄의 끝 모습(젖은 흙과 되살아난 포기, C는 고랑 물)도 함께 그린다.
// 자리: 펌프·관정 기계는 명세 (−4.9, 1.9)에서 (−4.3, 2.05)로 옮겼다(명세 자리는 cam.farm.field 왼쪽 끝에 걸려 대상이 잘린다). 점적 호스 감개는 둑 서쪽 끝 (−3.15, 둑, 2.85)에 둔다(둑 가운데 spot.bank는 6번 우박 B 서류판 자리).
// 물 순서표는 창고 앞벽 값 종이 왼쪽(−4.3): 오른쪽은 6B 서류 사본·9C 쪽지·10C 예약표 자리다.
import { CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { defineTraces, type StageContext, type V3 } from '../api.ts';
import type { FarmStage } from '../farm.ts';
import { type PlantState, ROW_COUNT, rowZ } from '../onions.ts';
import { canvasSurface, kitOr, paint, part } from '../events/support-a.ts';

export const PUMP_AT: V3 = [-4.3, 0, 2.05];
/** 감개의 처음 자리(spot.bank)와 흔적 자리(둑 서쪽 끝) */
export const REEL_BANK: V3 = [0.6, 0.18, 2.85];
export const REEL_REST: V3 = [-3.15, 0.18, 2.85];
/** 길가 말뚝 고리의 물 순서표 */
export const ROSTER_POST: V3 = [3.8, 1.2, 2.96];
/** 창고 앞벽(값 종이 왼쪽, 문 오른쪽) */
export const ROSTER_WALL: V3 = [-4.3, 1.47, -1.9];
/** 순서표 축척: 말뚝(선택 대상, 멀리서 알아보게) · 창고 벽(흔적) */
export const ROSTER_SCALE = { post: 1.75, wall: 1.35 } as const;
/** 서쪽 두렁의 본관(이랑 끝 x −3.3 바로 바깥) */
export const HEADER_X = -3.48;
const LINE_X0 = -3.42;
const LINE_X1 = 3.3;
export const LINE_LENGTH = LINE_X1 - LINE_X0;
const BED_TOP = 0.128;
const ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
/** 반쪽 호스(퇴비): 5~8번 이랑 */
export const HALF_ROWS = [5, 6, 7, 8] as const;
/** 물 순서(C): 고랑에 물이 차는 이랑. 1·2번은 차례가 늦어 잎끝이 누렇게 남는다 */
export const WATERED_ROWS = [3, 4, 5, 6, 7, 8] as const;

export type DroughtChoice = 'pump' | 'drip' | 'drip-half' | 'schedule';

/** 호스·관 재질(검은 점적 호스) */
export function hoseMaterial(ctx: StageContext): MeshStandardMaterial {
  return ctx.own(new MeshStandardMaterial({ color: '#2a2826', roughness: 0.55, metalness: 0.05 }));
}

let lineGeometry: CylinderGeometry | null = null;
/** 길이 1 m, 서쪽 끝이 원점·+x로 뻗는 가는 호스 */
function lineGeo(): CylinderGeometry {
  if (!lineGeometry) {
    const g = new CylinderGeometry(0.014, 0.014, 1, 6, 1);
    g.rotateZ(-Math.PI / 2);
    g.translate(0.5, 0, 0);
    lineGeometry = g;
  }
  return lineGeometry;
}

const m4 = new Matrix4();
const q0 = new Quaternion();
const s0 = new Vector3();
const p0 = new Vector3();

/** 이랑마다 점적 호스(한 번의 그리기). setLength(i, 0~1)로 서쪽에서 동쪽으로 풀린다 */
export interface DripLines {
  readonly mesh: InstancedMesh;
  readonly rows: readonly number[];
  setLength(i: number, k: number): void;
}

export function dripLines(ctx: StageContext, rows: readonly number[], material: MeshStandardMaterial, k = 1): DripLines {
  const mesh = new InstancedMesh(lineGeo(), material, rows.length);
  mesh.name = 'fx.drip-line';
  mesh.userData.id = 'fx.drip-line';
  mesh.raycast = () => {};
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const setLength = (i: number, kk: number) => {
    const r = rows[i];
    if (r === undefined) return;
    p0.set(LINE_X0, BED_TOP, rowZ(r) + 0.02);
    s0.set(Math.max(0.0001, LINE_LENGTH * kk), 1, 1);
    mesh.setMatrixAt(i, m4.compose(p0, q0, s0));
    mesh.instanceMatrix.needsUpdate = true;
  };
  rows.forEach((_r, i) => setLength(i, k));
  ctx.layer.add(mesh);
  return { mesh, rows, setLength };
}

/** 서쪽 두렁을 따라 놓인 본관(z0 → z1). scale.z로 늘린다 */
export function headerPipe(ctx: StageContext, material: MeshStandardMaterial, z0: number, z1: number): Mesh {
  const g = ctx.own(new CylinderGeometry(0.024, 0.024, 1, 8, 1));
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  const m = new Mesh(g, material);
  m.name = 'fx.drip-header';
  m.position.set(HEADER_X, 0.03, z0);
  m.rotation.y = z1 < z0 ? Math.PI : 0;
  m.scale.z = Math.max(0.0001, Math.abs(z1 - z0));
  m.raycast = () => {};
  m.receiveShadow = true;
  ctx.layer.add(m);
  return m;
}

/** 펌프 출구에서 서쪽 두렁까지 관 + 두렁 본관. 출구는 펌프 extras.outlet */
export function pumpPipes(ctx: StageContext, material: MeshStandardMaterial): { outlet: Mesh; header: Mesh } {
  const x0 = PUMP_AT[0] + 0.72;
  const g = ctx.own(new CylinderGeometry(0.035, 0.035, 1, 8, 1));
  g.rotateZ(-Math.PI / 2);
  g.translate(0.5, 0, 0);
  const outlet = new Mesh(g, material);
  outlet.name = 'fx.pump-pipe';
  outlet.position.set(x0, 0.05, PUMP_AT[2]);
  outlet.scale.x = HEADER_X - x0;
  outlet.raycast = () => {};
  outlet.receiveShadow = true;
  ctx.layer.add(outlet);
  const header = headerPipe(ctx, material, PUMP_AT[2], rowZ(1) - 0.1);
  return { outlet, header };
}

/** 관정 펌프(키트 없으면 코드 형상) */
export function wellPump(ctx: StageContext): Object3D {
  const pump = kitOr(ctx, 'prop.well-pump', PUMP_AT, { rotY: 0 }, (b) =>
    b
      .box([0.7, 0.08, 0.5], [0.12, 0.04, 0], '#8c8a86', { round: 0.02 })
      .cyl(0.16, 0.16, 0.42, [0, 0.3, 0], '#3f6f9a', { seg: 14 })
      .box([0.3, 0.24, 0.3], [0.32, 0.2, 0], '#3a5e84', { round: 0.03 })
      .cyl(0.05, 0.05, 0.3, [0.6, 0.16, 0], '#5c5a57', { rot: [0, 0, Math.PI / 2] })
      .cyl(0.06, 0.06, 0.62, [-0.3, 0.31, 0], '#6d6b68'),
  );
  pump.userData.id = 'prop.well-pump';
  return pump;
}

/** 호스 감개. coil은 남은 호스(1 가득 → 0.3 거의 빔) */
export function dripReel(ctx: StageContext, at: V3, rotY: number, coil: number): Object3D {
  const reel = kitOr(ctx, 'prop.drip-reel', at, { rotY }, (b) =>
    b
      .box([0.06, 0.5, 0.06], [-0.2, 0.25, 0], '#7a5a3c')
      .box([0.06, 0.5, 0.06], [0.2, 0.25, 0], '#7a5a3c')
      .box([0.46, 0.05, 0.4], [0, 0.025, 0], '#7a5a3c')
      .cyl(0.2, 0.2, 0.32, [0, 0.32, 0], '#2a2826', { rot: [0, 0, Math.PI / 2], seg: 16 }),
  );
  reel.userData.id = 'prop.drip-reel';
  setCoil(reel, coil);
  return reel;
}

/** 감개에 남은 호스 굵기(축 x: y·z로 줄인다) */
export function setCoil(reel: Object3D, k: number): void {
  const coil = part(reel, 'prop.drip-reel.coil');
  if (coil) coil.scale.set(1, k, k);
}

/** 물 순서표 종이 그림: 집 여섯 줄 × 닷새 칸. 물방울 표시가 차례로 찍히고 박경작 줄(아래에서 둘째)은 동그라미. 글자 없음 */
export function drawRoster(g: CanvasRenderingContext2D, w: number, h: number, filled = 5): void {
  g.fillStyle = '#f2e6cc';
  g.fillRect(0, 0, w, h);
  // 맨 위 물방울 머리표
  g.fillStyle = '#4f86b0';
  g.beginPath();
  g.moveTo(w * 0.5, h * 0.05);
  g.quadraticCurveTo(w * 0.6, h * 0.12, w * 0.5, h * 0.15);
  g.quadraticCurveTo(w * 0.4, h * 0.12, w * 0.5, h * 0.05);
  g.fill();
  const x0 = w * 0.12;
  const x1 = w * 0.9;
  const y0 = h * 0.2;
  const y1 = h * 0.92;
  const rows = 6;
  const cols = 5;
  g.strokeStyle = 'rgba(90, 70, 56, 0.75)';
  g.lineWidth = Math.max(1.5, w / 90);
  for (let r = 0; r <= rows; r++) {
    const y = y0 + ((y1 - y0) * r) / rows;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
  }
  const nameW = (x1 - x0) * 0.28;
  for (let c = 0; c <= cols; c++) {
    const x = x0 + nameW + ((x1 - x0 - nameW) * c) / cols;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y1);
    g.stroke();
  }
  // 집 이름 칸(짧은 획)
  g.lineWidth = Math.max(1.5, w / 80);
  for (let r = 0; r < rows; r++) {
    const y = y0 + ((y1 - y0) * (r + 0.5)) / rows;
    g.beginPath();
    g.moveTo(x0 + nameW * 0.18, y);
    g.lineTo(x0 + nameW * (0.55 + ((r * 37) % 5) * 0.06), y);
    g.stroke();
  }
  // 차례: 하루에 한 집씩 물방울 표시(대각선)
  const cellW = (x1 - x0 - nameW) / cols;
  const cellH = (y1 - y0) / rows;
  for (let c = 0; c < Math.min(cols, filled); c++) {
    const r = c;
    const cx = x0 + nameW + cellW * (c + 0.5);
    const cy = y0 + cellH * (r + 0.55);
    g.fillStyle = r === 4 ? '#2f6f9c' : '#5d93ba';
    g.beginPath();
    g.moveTo(cx, cy - cellH * 0.32);
    g.quadraticCurveTo(cx + cellW * 0.3, cy + cellH * 0.05, cx, cy + cellH * 0.3);
    g.quadraticCurveTo(cx - cellW * 0.3, cy + cellH * 0.05, cx, cy - cellH * 0.32);
    g.fill();
  }
  // 박경작 줄 동그라미(연필)
  g.strokeStyle = 'rgba(176, 66, 48, 0.85)';
  g.lineWidth = Math.max(2, w / 60);
  g.beginPath();
  g.ellipse(x0 + nameW * 0.45, y0 + cellH * 4.5, nameW * 0.5, cellH * 0.48, -0.08, 0, Math.PI * 2);
  g.stroke();
}

/** 물 순서표(종이 그림을 입힘). 원점에서 아래로 매달린다 */
export function waterRoster(ctx: StageContext, at: V3, rotY: number, scale: number = ROSTER_SCALE.wall): Object3D {
  const roster = kitOr(ctx, 'prop.water-roster', at, { rotY }, (b) =>
    b.box([0.23, 0.32, 0.012], [0, -0.165, -0.004], '#c9a77a', { round: 0.004 }).box([0.03, 0.03, 0.02], [0, -0.01, 0], '#6d6b68'),
  );
  roster.userData.id = 'prop.water-roster';
  roster.scale.setScalar(scale);
  const sheet = part(roster, 'prop.water-roster.sheet');
  const surface = canvasSurface(ctx, 168, 240, (g, w, h) => drawRoster(g, w, h), { gltf: true });
  if (surface) {
    if (sheet) paint(sheet, surface.material);
    else {
      // 코드 형상: 앞면 종이
      const geo = ctx.own(new PlaneGeometry(0.21, 0.3));
      surface.texture.flipY = true;
      const p = new Mesh(geo, surface.material);
      p.position.set(0, -0.165, 0.004);
      roster.add(p);
    }
  }
  return roster;
}

let stripGeometry: PlaneGeometry | null = null;
/** 고랑 물(동쪽 끝이 원점, −x로 뻗는 길이 1 m 띠) */
function stripGeo(): PlaneGeometry {
  if (!stripGeometry) {
    const g = new PlaneGeometry(1, 0.13);
    g.rotateX(-Math.PI / 2);
    g.translate(-0.5, 0, 0);
    stripGeometry = g;
  }
  return stripGeometry;
}

/** 물이 찬 고랑(물 순서). 이랑 r의 북쪽 고랑(z − 0.25). k 0~1로 동쪽에서 서쪽으로 찬다 */
export function waterStrips(ctx: StageContext, rows: readonly number[], k = 1): { mesh: InstancedMesh; set(k: number): void } {
  const mat = ctx.own(new MeshStandardMaterial({ color: '#5a86a6', roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.82, depthWrite: false }));
  const mesh = new InstancedMesh(stripGeo(), mat, rows.length + 1);
  mesh.name = 'fx.furrow-water';
  mesh.raycast = () => {};
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  // 물을 받는 이랑의 양쪽 고랑(이랑 사이 고랑 + 맨 앞 이랑 남쪽)
  const zs = [...rows.map((r) => rowZ(r) - 0.25), rowZ(rows[rows.length - 1]!) + 0.25];
  const set = (kk: number) => {
    zs.forEach((z, i) => {
      // 고랑마다 조금씩 늦게(동쪽 물꼬에서 흘러듦)
      const local = Math.min(1, Math.max(0, kk * 1.25 - i * 0.05));
      p0.set(3.35, 0.012, z);
      s0.set(Math.max(0.0001, 6.75 * local), 1, 1);
      mesh.setMatrixAt(i, m4.compose(p0, q0, s0));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  set(k);
  ctx.layer.add(mesh);
  return { mesh, set };
}

/** 확정 끝(같은 칸) 밭 모습: 흙과 포기 */
export function droughtEndState(farm: FarmStage, choice: DroughtChoice): void {
  farm.setEnvSoil('normal');
  if (choice === 'schedule') {
    const soil: Record<number, 'wet' | 'cracked'> = {};
    const plants: Record<number, PlantState> = {};
    for (let r = 1; r <= ROW_COUNT; r++) {
      const watered = (WATERED_ROWS as readonly number[]).includes(r);
      soil[r] = watered ? 'wet' : 'cracked';
      plants[r] = watered ? 'young' : 'dry-yellow';
    }
    farm.setSoil(soil);
    farm.onions.set(plants);
    return;
  }
  farm.setSoil(Object.fromEntries(ALL_ROWS.map((r) => [r, 'wet'])));
  farm.onions.set(Object.fromEntries(ALL_ROWS.map((r) => [r, 'young'])));
}

/** 흔적 ID → 선택 */
export function choiceOfTrace(id: string): DroughtChoice | null {
  switch (id) {
    case 'trace.well-pump':
      return 'pump';
    case 'trace.drip-hose-full':
      return 'drip';
    case 'trace.drip-hose-half':
      return 'drip-half';
    case 'trace.water-schedule':
      return 'schedule';
    default:
      return null;
  }
}

export default defineTraces({
  ids: ['trace.well-pump', 'trace.drip-hose-full', 'trace.drip-hose-half', 'trace.water-schedule'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    const choice = choiceOfTrace(trace.id);
    if (!farm || !choice) return;
    // 같은 칸(4번 확정 직후·이어하기)은 그 봄의 끝 모습까지
    const same = !info.ending && info.slot === trace.n;
    const animate = info.isNew && info.eventId !== trace.eventId;
    if (same) droughtEndState(farm, choice);
    const settle: Object3D[] = [];
    switch (choice) {
      case 'pump': {
        const pump = wellPump(ctx);
        pump.userData.id = 'trace.well-pump';
        pumpPipes(ctx, hoseMaterial(ctx));
        settle.push(pump);
        break;
      }
      case 'drip':
      case 'drip-half': {
        const rows = choice === 'drip' ? ALL_ROWS : HALF_ROWS;
        const mat = hoseMaterial(ctx);
        headerPipe(ctx, mat, REEL_REST[2] - 0.3, rowZ(rows[0]!) - 0.05);
        dripLines(ctx, rows, mat);
        const reel = dripReel(ctx, REEL_REST, 90, choice === 'drip' ? 0.35 : 0.7);
        reel.userData.id = trace.id;
        settle.push(reel);
        break;
      }
      case 'schedule': {
        const roster = waterRoster(ctx, ROSTER_WALL, 0);
        roster.userData.traceId = 'trace.water-schedule';
        if (same) waterStrips(ctx, WATERED_ROWS);
        settle.push(roster);
        break;
      }
    }
    if (animate) await ctx.parallel(...settle.map((o) => ctx.settle(o)));
  },
});
