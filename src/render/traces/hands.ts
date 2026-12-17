// 3번 사건(hands)이 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 3A·3B·3C).
// 3A 말끔한 고랑과 승합차 바퀴 자국(칸 3·4·6), 3B 오른손 천(칸 3·4·6, 다른 무대 5·7은 그 사건 모듈),
// 3C 장화 자국(칸 3 이후 밭 장면과 결말. 4 서리 C·6 우박 C가 있으면 1겹씩 더한다).
// 장화 자국 겹은 한 모듈만 그린다: pumasi가 있으면 여기서 전부, 없으면 서리 C(traces/frost.ts)가, 둘 다 없으면 우박 C 모듈이 그린다.
import { Color, InstancedMesh, Matrix4, type Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { defineTraces, type StageContext } from '../api.ts';
import { BANK } from '../farm.ts';
import { PAL } from '../materials.ts';
import { rowZ } from '../onions.ts';
import { ease } from '../timeline.ts';
import { decalMaterial, groundQuad, handWrap } from '../events/support-a.ts';

type V2 = readonly [number, number];

/** 장화 자국 겹에 더하는 흔적(3C 품앗이, 4 서리 C, 6 우박 C) */
export const BOOT_LAYER_TRACES = ['trace.pumasi-boot-prints', 'trace.fleece-four-fields', 'trace.damage-map'] as const;

/** 이웃 셋이 지난 길(무대 x, z). 길(오른쪽) → 둑 → 고랑 김맨 자리 → 이웃 밭 쪽 */
export const BOOT_PRINT_PATHS: readonly (readonly V2[])[] = [
  [
    [6.4, 3.55],
    [4.4, 3.05],
    [2.9, 2.85],
    [2.6, 2.0],
    [1.3, 1.5],
  ],
  [
    [3.1, 2.85],
    [2.75, 1.95],
    [2.6, 1.0],
    [2.1, 0.5],
  ],
  [
    [2.1, 0.5],
    [3.25, -1.2],
    [3.85, -1.45],
  ],
];

/** 장화 자국 겹 수(3C·4C·6C 흔적 수) */
export function bootPrintLayers(has: (id: string) => boolean): number {
  return BOOT_LAYER_TRACES.filter((id) => has(id)).length;
}

/** 지면 높이: 둑 0.18, 이랑 두둑 0.12, 고랑·길 0 */
function groundY(x: number, z: number): number {
  if (z >= BANK.zMin && z <= BANK.zMax) return BANK.height + 0.006;
  if (Math.abs(x) <= 3.3) {
    for (let r = 1; r <= 8; r++) if (Math.abs(z - rowZ(r)) < 0.16) return 0.126;
  }
  return 0.012;
}

interface PrintSpot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** 겹 k의 자국 자리(같은 입력에 같은 결과). 겹마다 길에서 조금씩 비켜 찍힌다. */
export function bootPrintSpots(layer: number, paths: readonly (readonly V2[])[] = BOOT_PRINT_PATHS): PrintSpot[] {
  const out: PrintSpot[] = [];
  const stride = 0.42;
  const off = [
    [0, 0],
    [0.11, -0.09],
    [-0.1, 0.1],
  ][layer % 3]!;
  for (const path of paths) {
    let carry = (layer * 0.17) % stride;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      // 진행 방향에 수직인 비킴
      const nx = Math.cos(yaw);
      const nz = -Math.sin(yaw);
      for (let d = carry; d < len; d += stride) {
        const t = d / len;
        const n = out.length;
        out.push({ x: a[0] + dx * t + nx * off[0]! + dx / len * off[1]!, z: a[1] + dz * t + nz * off[0]! + dz / len * off[1]!, yaw: yaw + ((n * 37) % 7 - 3) * 0.04 });
      }
      carry = (carry + Math.ceil((len - carry) / stride) * stride) - len;
    }
  }
  return out;
}

let printGeometry: PlaneGeometry | null = null;

/**
 * 장화 자국 layers겹을 그리기 호출 하나(InstancedMesh)로 그린다. 색은 겹마다 이웃 장화 색(pal.neighbor-1~3).
 * animate면 마지막 겹을 seconds 동안 길 순서대로 찍는다.
 */
export async function drawBootPrints(
  ctx: StageContext,
  layers: number,
  opts: { readonly animate?: boolean; readonly seconds?: number; readonly paths?: readonly (readonly V2[])[]; readonly tag?: string; readonly from?: number } = {},
): Promise<Mesh | null> {
  if (layers <= 0 || (opts.from ?? 0) >= layers) return null;
  const spots: { s: PrintSpot; layer: number }[] = [];
  for (let k = opts.from ?? 0; k < layers; k++) for (const s of bootPrintSpots(k, opts.paths)) spots.push({ s, layer: k });
  if (!printGeometry) {
    printGeometry = new PlaneGeometry(1, 1);
    printGeometry.rotateX(-Math.PI / 2);
  }
  const mat = decalMaterial(ctx, 'tex.boot-print', '#ffffff', 0.78);
  const mesh = new InstancedMesh(printGeometry, mat, spots.length);
  mesh.name = 'trace.pumasi-boot-prints';
  mesh.userData.id = opts.tag ? `fx.boot-prints.${opts.tag}` : 'trace.pumasi-boot-prints';
  if (opts.tag) mesh.userData.bootPrints = opts.tag;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.raycast = () => {};
  ctx.own({ dispose: () => mesh.dispose() });
  const colors = [PAL['neighbor-1'], PAL['neighbor-2'], PAL['neighbor-3']].map((c) => new Color(c).multiplyScalar(0.8));
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const size = 0.3;
  const place = (i: number, scale: number) => {
    const { s } = spots[i]!;
    q.setFromAxisAngle(up, s.yaw);
    m.compose(new Vector3(s.x, groundY(s.x, s.z) + spots[i]!.layer * 0.0015, s.z), q, new Vector3(size * scale, 1, size * scale));
    mesh.setMatrixAt(i, m);
  };
  spots.forEach((sp, i) => {
    mesh.setColorAt(i, colors[sp.layer % 3]!);
    place(i, 1);
  });
  ctx.layer.add(mesh);
  if (!opts.animate || ctx.instant) return mesh;
  // 마지막 겹을 길 순서대로 찍는다.
  const last = spots.map((sp, i) => (sp.layer === layers - 1 ? i : -1)).filter((i) => i >= 0);
  for (const i of last) place(i, 0.001);
  mesh.instanceMatrix.needsUpdate = true;
  let shown = 0;
  await ctx.tween(
    opts.seconds ?? 1.2,
    (k) => {
      const n = Math.floor(k * last.length);
      while (shown < n && shown < last.length) place(last[shown++]!, 1);
      mesh.instanceMatrix.needsUpdate = true;
    },
    ease.linear,
  );
  for (const i of last) place(i, 1);
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** 승합차 바퀴 자국: 길 왼쪽에서 들어와 선 두 줄(승합차 바퀴 간격 1.6 m) */
function tireTracks(ctx: StageContext): Mesh[] {
  const mat = decalMaterial(ctx, 'tex.tire-track', '#4a3a30', 0.55);
  const out: Mesh[] = [];
  for (const z of [3.25, 4.0]) {
    const q = groundQuad(ctx, mat, [-5.1, 0.011, z], 0.26, 3.4, 90);
    q.name = 'trace.weeded-rows.tire';
    q.userData.id = 'trace.weeded-rows.tire';
    out.push(q);
  }
  return out;
}

export default defineTraces({
  ids: ['trace.weeded-rows', 'trace.blistered-hands', 'trace.pumasi-boot-prints'],
  async apply(ctx, trace, info) {
    const farm = ctx.farm;
    if (!farm) return;
    const slot = info.slot;
    switch (trace.id) {
      case 'trace.weeded-rows': {
        // 칸 3(확정 직후)·4·6에서 보인다.
        if (info.ending || slot >= 8) return;
        farm.onions.setWeeds(0);
        tireTracks(ctx);
        return;
      }
      case 'trace.blistered-hands': {
        if (info.ending || slot >= 8) return;
        const wrap = handWrap(ctx);
        if (wrap && info.isNew && info.eventId !== trace.eventId) await ctx.popIn(wrap, 0.25);
        return;
      }
      case 'trace.pumasi-boot-prints': {
        // 3C 이후 모든 밭 장면과 결말. 겹 수는 3C·4C·6C 흔적 수
        const layers = bootPrintLayers(ctx.hasTrace);
        const mesh = await drawBootPrints(ctx, layers);
        if (mesh && info.isNew && info.eventId !== trace.eventId) await ctx.settle(mesh, 0.3);
        return;
      }
    }
  },
});
