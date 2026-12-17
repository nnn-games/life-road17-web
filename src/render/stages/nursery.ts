// 5번 사건 소형 무대 `stage.nursery` (docs/scenes/02-staging.md 1절 소형 무대 표, 2절 05)
// 둥근 판 위에 육묘장 고정 소품(kit-nursery.static: 모판 바닥), 뒤 (0, −1.1)에 비닐 틀 `bld.vinyl-frame`(폭 4, 높이 2.2),
// 그 앞 선반 둘 `prop.nursery-shelf`, 가운데 작업대 `prop.potting-table`(1.4 × 0.6, 윗면 0.8). 키트 노드는 배치 좌표에 구워져 있다.
// 청년·이름표·수첩·품삯 봉투는 사건 모듈(events/young.ts)이 놓는다.
import { Group, Mesh, type Object3D } from 'three';
import { defineStage, type StageContext } from '../api.ts';
import { prepKit } from '../events/support-a.ts';
import { PartsBuilder } from '../geom.ts';

/** 키트가 없을 때의 판·작업대·비닐 틀(알아볼 수 있는 최소 형상) */
function fallbackSet(ctx: StageContext, root: Object3D, missing: ReadonlySet<string>): void {
  const b = new PartsBuilder();
  if (missing.has('stage.disc')) {
    b.cyl(3.2, 3.2, 0.32, [0, -0.16, 0], '#7a5640', { seg: 40, ao: 0.3 }).cyl(3.08, 3.08, 0.02, [0, 0.005, 0], '#cdb38c', { seg: 40, ao: 0 });
  }
  if (missing.has('prop.potting-table')) {
    b.box([1.4, 0.06, 0.6], [0, 0.77, 0.3], '#a8805a', { round: 0.02 });
    for (const [x, z] of [[-0.64, 0.05], [0.64, 0.05], [-0.64, 0.55], [0.64, 0.55]] as const) b.box([0.06, 0.74, 0.06], [x, 0.37, z], '#7a5a3c');
  }
  if (missing.has('bld.vinyl-frame')) {
    for (const x of [-2, -1, 0, 1, 2]) b.box([0.05, 2.2, 0.05], [x, 1.1, -1.65], '#d9d9d2');
    b.box([4.05, 0.05, 0.05], [0, 2.2, -1.65], '#d9d9d2');
  }
  const mesh = new Mesh(ctx.own(b.build()), ctx.materials.kit);
  mesh.name = 'stage.nursery.fallback';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  root.add(mesh);
}

export default defineStage({
  id: 'stage.nursery',
  assets: ['kit-stage', 'kit-nursery', 'kit-farm-life', 'kit-villagers', 'ch.youth', 'prop.compost'],
  backEdge: -2.6,
  release: ['kit-nursery'],
  // 비닐 틀 아래 작업등(작업대 위)
  lamp: [0, 2.0, -0.3],
  build(ctx) {
    const root = new Group();
    root.name = 'stage.nursery';
    root.userData.id = 'stage.nursery';
    const missing = new Set<string>();
    for (const id of ['stage.disc', 'kit-nursery.static', 'bld.vinyl-frame', 'prop.nursery-shelf', 'prop.potting-table']) {
      const o = ctx.instance(id, { required: false });
      if (o.userData.fallback) {
        missing.add(id);
        continue;
      }
      root.add(prepKit(o));
    }
    if (missing.size) fallbackSet(ctx, root, missing);
    return root;
  },
});
