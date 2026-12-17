// 버텨낸 길(docs/scenes/02-staging.md 4절): 거둔 뒤의 빈 이랑, 둑에 빈 모종 상자 더미, 값 종이 올해 칸 숫자 획(1.0 s),
// 의자 위 장부의 빽빽한 줄, 박경작이 모종 상자를 안고(pose.carry) 둑으로 2.0 s.
import { CanvasTexture, MeshBasicMaterial, type Object3D, SRGBColorSpace, Vector3 } from 'three';
import { BANK } from '../farm.ts';
import { overlayOn } from '../events/support-a.ts';
import { mergeInstances, showState, wobbleLine } from '../events/b/kit.ts';
import { emptyTrays, type EndingKit } from './common.ts';

/** 장부 쪽에 빽빽한 줄(투명 덧그림, k만큼) */
function ledgerLines(kit: EndingKit): ((k: number) => void) | null {
  const { ctx, tctx, bin } = kit;
  const page = ctx.farm?.node('prop.ledger.page') ?? ctx.farm?.node('prop.ledger') ?? null;
  if (!page || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 164;
  c.height = 228;
  const g = c.getContext('2d');
  if (!g) return null;
  const tex = bin.own(new CanvasTexture(c));
  tex.colorSpace = SRGBColorSpace;
  const mat = bin.own(new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const mesh = overlayOn(tctx, page, mat, 0.0015, 0.96);
  if (!mesh) return null;
  mesh.userData.id = 'ending.ledger-lines';
  const draw = (k: number) => {
    g.clearRect(0, 0, 164, 228);
    g.strokeStyle = 'rgba(40, 50, 80, 0.85)';
    g.lineWidth = 2;
    const n = Math.floor(18 * k);
    for (let i = 0; i < n; i++) wobbleLine(g, 14, 16 + i * 11.5, 150 - ((i * 13) % 40), 16 + i * 11.5, i + 2, 0.8);
    tex.needsUpdate = true;
  };
  draw(0);
  return draw;
}

/** 돌려주는 값: 박경작이 안고 있는 모종 상자(소포 발송 전에 내려놓는다) */
export async function playSurvive(kit: EndingKit): Promise<Object3D> {
  const { ctx } = kit;
  const farm = ctx.farm;
  const park = ctx.park;
  emptyTrays(ctx);
  // 둑 왼쪽 끝에 빈 모종 상자 더미
  const pile = [0, 1, 2, 3].map((i) => {
    const t = kit.put('prop.seedling-tray', [-4.25 + (i % 2) * 0.05, BANK.height + i * 0.07, 2.85], { rotY: i % 2 ? 6 : -4 });
    showState(t, 'empty');
    return t;
  });
  mergeInstances(kit.bin.own, pile, 'ending.empty-trays');
  park.place(-1.6, 1.4, 160);
  const lines = ledgerLines(kit);
  // 값 종이와 장부(cam.farm.shed): 올해 칸 숫자 획 1.0 s → 장부의 빽빽한 줄
  await ctx.cameraTo('cam.farm.shed', 1.0);
  ctx.signal('sfx.pen#long', { pan: -0.6, gainDb: -4 });
  await ctx.wait(0.5);
  farm?.priceSheet.set({ thisYear: 'scribble' });
  await ctx.wait(0.5);
  if (lines) {
    ctx.signal('sfx.pen#short', { pan: -0.6, gainDb: -8 });
    await ctx.tween(0.9, lines, (k) => k);
    lines(1);
  }
  await ctx.wait(0.4);
  await ctx.cameraTo('cam.farm.intro', 1.0);
  // 모종 상자를 안고 둑으로
  // 상자는 흔적 층에 두고 박경작 품 앞을 따라가게 한다(박경작 뿌리에 붙이면 제목 화면까지 남는다).
  const tray = kit.put('prop.seedling-tray', undefined, { scale: 0.9 });
  showState(tray, 'empty');
  const follow = () => {
    park.root.updateWorldMatrix(true, false);
    const w = park.root.localToWorld(new Vector3(0, 0.92, 0.32));
    tray.position.copy(ctx.stageRoot.worldToLocal(w));
    tray.rotation.y = park.root.rotation.y;
  };
  follow();
  await park.pose('carry', ctx.run, 0.3);
  await ctx.parallel(park.walk([new Vector3(-0.9, 0, 2.3)], ctx.run, { duration: 2.0 }), ctx.tween(2.0, follow, (k) => k));
  await park.pose('carry', ctx.run, 0.1);
  follow();
  await ctx.wait(0.6);
  return tray;
}
