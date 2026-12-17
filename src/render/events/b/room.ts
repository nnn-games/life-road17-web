// 소형 무대(실내 칸) 조립 도우미. 원판(kit-stage)과 키트 고정물을 한 묶음으로 놓는다.
import { Mesh, type Object3D } from 'three';
import type { StageContext } from '../../api.ts';
import { PartsBuilder } from '../../geom.ts';
import { group, type Own, prep } from './kit.ts';

/** 키트가 없을 때의 원판(지름 5.2 m, 테두리 0.3 m) */
function fallbackDisc(ctx: StageContext, own: Own): Object3D {
  const b = new PartsBuilder()
    .cyl(2.6, 2.6, 0.3, [0, -0.15, 0], '#7a5640', { seg: 40, ao: 0.3 })
    .cyl(2.5, 2.5, 0.02, [0, 0.005, 0], '#d8c3a0', { seg: 40, ao: 0 });
  const m = new Mesh(own(b.build()), ctx.materials.kit);
  m.name = 'stage.disc';
  m.receiveShadow = true;
  return m;
}

/**
 * 키트 노드들을 구운 좌표 그대로 한 묶음에 넣는다. 고정물(*.static)이 없으면 건너뛰고,
 * 원판이 없으면 코드 원판을 쓴다. 소품은 없으면 같은 ID의 기본 도형이 된다.
 */
export function room(ctx: StageContext, own: Own, id: string, nodes: readonly string[]): Object3D {
  const root = group(id);
  for (const n of nodes) {
    const optional = n.endsWith('.static') || n.endsWith('.furniture') || n === 'stage.disc' || n.endsWith('.wall');
    const o = ctx.instance(n, { required: !optional });
    if (o.userData.fallback && optional) {
      if (n === 'stage.disc') root.add(fallbackDisc(ctx, own));
      continue;
    }
    prep(o);
    o.userData.stageNode = true;
    root.add(o);
  }
  return root;
}
