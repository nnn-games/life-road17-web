// 소형 무대 stage.office(10번 농장 사무실: 창고 안 한 칸). 책상, 선반, 창과 비스듬한 빛줄기(fx.light-shaft).
// 벽 값 종이는 주 무대 sign.price-sheet와 상태를 공유하므로 사건(events/seed.ts)이 PriceSheet로 그린다.
import { AdditiveBlending, BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D, Quaternion, Vector3 } from 'three';
import { defineStage, type StageContext } from '../api.ts';
import { sub } from '../events/b/kit.ts';
import { room } from '../events/b/room.ts';

export const OFFICE_NODES = ['stage.disc', 'kit-office.static', 'prop.office-desk', 'prop.office-shelf', 'stage.office.window', 'stage.office.price-sheet'] as const;

interface Shaft {
  readonly from: readonly number[];
  readonly dir: readonly number[];
  readonly width: number;
  readonly height: number;
}

/** 창에서 바닥으로 비스듬히 드는 빛줄기. 깊이를 쓰지 않는 더하기 혼합 상자 하나 */
export function lightShaft(ctx: StageContext, root: Object3D): Mesh | null {
  const win = sub(root, 'stage.office.window');
  const s = (win?.userData.shaft as Shaft | undefined) ?? { from: [0.55, 1.35, -1.7], dir: [-0.419, -0.499, 0.758], width: 0.9, height: 0.8 };
  const len = 2.3;
  const geo = ctx.own(new BoxGeometry(s.width * 0.9, s.height * 0.8, len));
  geo.translate(0, 0, len / 2);
  const mat = ctx.own(new MeshBasicMaterial({ color: '#ffd9a8', transparent: true, opacity: 0.075, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
  const m = new Mesh(geo, mat);
  m.name = 'fx.light-shaft';
  m.userData.id = 'fx.light-shaft';
  m.position.set(s.from[0] ?? 0, s.from[1] ?? 0, s.from[2] ?? 0);
  const dir = new Vector3(s.dir[0] ?? 0, s.dir[1] ?? 0, s.dir[2] ?? 1).normalize();
  m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir));
  m.renderOrder = 4;
  m.raycast = () => {};
  root.add(m);
  return m;
}

export default defineStage({
  id: 'stage.office',
  assets: ['kit-stage', 'kit-office', 'kit-villagers', 'kit-farm-life'],
  release: ['kit-office'],
  backEdge: -2.4,
  lamp: [0.1, 2.2, 0.1],
  build(ctx) {
    const root = room(ctx, (r) => ctx.own(r), 'stage.office', OFFICE_NODES);
    lightShaft(ctx, root);
    return root;
  },
});
