// 2번 사건(price)이 남기는 흔적(docs/scenes/02-staging.md 5절 흔적 표 2A·2B·2C). 주 무대 창고 의자 장부와 그 옆.
// 같은 입력에 같은 결과(멱등). 덧그림·상자는 흔적 층에만 두고 밭 노드(장부·주소 공책)의 상태는 바꾸지 않는다.
// 다른 무대(10번 책상)의 회상은 그 사건 모듈이 맡는다.
import { Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry } from 'three';
import { defineTraces, type StageContext } from '../api.ts';
import { PartsBuilder } from '../geom.ts';
import { canvasSurface, drawPaper, drawStamp, kit, overlayOn, prepKit, showState, visibleBox } from '../events/support-a.ts';

/** 창고 의자(−3.87~−2.74, z −1.78~−1.42) 오른쪽 옆. 1번 이랑(z −1.45~)과 겹치지 않는 자리 */
export const BOX_STACK_AT = [-2.5, 0, -1.68] as const;

/** 장부 덧그림(투명 캔버스) */
function ledgerMark(ctx: StageContext, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): Mesh | null {
  const page = ctx.farm?.node('prop.ledger.page') ?? ctx.farm?.node('prop.ledger') ?? null;
  if (!page) return null;
  const surface = canvasSurface(ctx, 164, 228, draw, { transparent: true });
  if (!surface) return null;
  const basic = ctx.own(new MeshBasicMaterial({ map: surface.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const mesh = overlayOn(ctx, page, basic, 0.0015, 0.96);
  if (mesh) mesh.userData.id = 'trace.ledger.mark';
  return mesh;
}

/** 장부 밑에 끼운 도장 찍힌 계약서 귀퉁이(장부가 작아 멀리서도 붉은 자국이 읽히게) */
function contractSlip(ctx: StageContext): Mesh | null {
  const ledger = ctx.farm?.node('prop.ledger');
  if (!ledger) return null;
  const surface = canvasSurface(ctx, 120, 90, (g, w, h) => {
    drawPaper(g, w, h, 3);
    drawStamp(g, w * 0.62, h * 0.55, h * 0.3, 1);
  });
  if (!surface) return null;
  const geo = ctx.own(new PlaneGeometry(0.16, 0.12));
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, surface.material);
  m.name = 'trace.ledger-contract-slip';
  m.userData.id = 'trace.ledger-contract-slip';
  const b = visibleBox(ledger);
  // 장부 앞쪽 오른쪽 귀퉁이에서 비스듬히 비어져 나온 종이
  m.position.set(b.max.x - 0.02, b.min.y + 0.012, b.max.z - 0.01);
  m.rotation.y = -0.35;
  m.raycast = () => {};
  m.receiveShadow = true;
  ctx.layer.add(m);
  return m;
}

/** 끈으로 묶은 접은 상자 셋(키트 'string' 상태 하나가 세 상자 묶음)과 주소 공책(결말에는 두꺼운 공책). 키트가 없으면 코드로 만든 상자 */
export function boxStack(ctx: StageContext, at: readonly [number, number, number], thick: boolean, rotY = 14): Object3D[] {
  const out: Object3D[] = [];
  const probe = ctx.instance('prop.box-kit', { required: false });
  let top: number;
  if (probe.userData.fallback) {
    const pb = new PartsBuilder();
    for (let i = 0; i < 3; i++) {
      const y = i * 0.22;
      pb.box([0.42, 0.22, 0.3], [0, y + 0.11, 0], '#c9955e', { round: 0.01, ao: i === 0 ? 0.25 : 0.05 });
      pb.box([0.43, 0.225, 0.012], [0, y + 0.11, 0.06], '#f3e3c4', {});
    }
    pb.box([0.012, 0.67, 0.31], [0.08, 0.335, 0], '#f3e3c4', {});
    const m = new Mesh(ctx.own(pb.build()), ctx.materials.kit);
    m.castShadow = true;
    m.receiveShadow = true;
    ctx.add(m, [...at], { rotY });
    out.push(m);
    top = at[1] + 0.67;
  } else {
    const b = ctx.add(prepKit(probe), [...at], { rotY });
    showState(b, 'string');
    out.push(b);
    top = visibleBox(b).max.y;
  }
  out[0]!.userData.id = 'trace.ledger-customer-addresses.boxes';
  const book = kit(ctx, 'prop.address-book', [at[0] + 0.02, top, at[2] + 0.02], { rotY: rotY - 10 });
  showState(book, thick ? 'thick' : 'thin');
  book.userData.id = 'trace.ledger-customer-addresses.book';
  out.push(book);
  return out;
}

export default defineTraces({
  ids: ['trace.ledger-contract-stamp', 'trace.ledger-customer-addresses', 'trace.ledger-blank-price'],
  async apply(ctx, trace, info) {
    if (!ctx.farm) return;
    const animate = info.isNew && info.eventId !== trace.eventId;
    switch (trace.id) {
      case 'trace.ledger-contract-stamp': {
        ledgerMark(ctx, (g, w, h) => drawStamp(g, w * 0.7, h * 0.78, w * 0.12, 0.95));
        const slip = contractSlip(ctx);
        if (slip && animate) await ctx.settle(slip);
        return;
      }
      case 'trace.ledger-customer-addresses': {
        const items = boxStack(ctx, BOX_STACK_AT, !!info.ending);
        if (animate) await ctx.parallel(...items.map((o) => ctx.settle(o)));
        return;
      }
      case 'trace.ledger-blank-price': {
        // 연필 동그라미 친 빈칸(올해 값 줄)
        const mark = ledgerMark(ctx, (g, w, h) => {
          g.strokeStyle = 'rgba(70, 70, 80, 0.95)';
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(w * 0.62, h * 0.56, w * 0.24, h * 0.07, -0.08, 0, Math.PI * 2);
          g.stroke();
          g.beginPath();
          g.ellipse(w * 0.63, h * 0.565, w * 0.25, h * 0.075, -0.05, 0.3, Math.PI * 1.9);
          g.stroke();
        });
        if (mark && animate) await ctx.settle(mark, 0.25);
        return;
      }
    }
  },
});
