// 머리 위 말풍선 기호(fx.bubble.*). 글자 없이 코드로 그린 기호만 쓴다(docs/scenes/02-staging.md 1절 '표식과 강조').
// 기호마다 캔버스 질감 하나를 처음 쓸 때 만들고 모든 말풍선이 함께 쓴다.
import { CanvasTexture, type Object3D, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { BubbleKind } from './api.ts';
import { ease, type Run } from './timeline.ts';

const SIZE = 128;
const INK = '#4a3428';
const PAPER = '#fbf3e2';
const ACCENT = '#c2553a';

function drawBubble(g: CanvasRenderingContext2D): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.fillStyle = PAPER;
  g.strokeStyle = INK;
  g.lineWidth = 5;
  const r = 22;
  const x = 10;
  const y = 8;
  const w = SIZE - 20;
  const h = SIZE - 34;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  // 꼬리
  g.lineTo(SIZE / 2 + 12, y + h);
  g.lineTo(SIZE / 2 - 2, SIZE - 8);
  g.lineTo(SIZE / 2 - 8, y + h);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fill();
  g.stroke();
}

function drawIcon(g: CanvasRenderingContext2D, kind: BubbleKind): void {
  const cx = SIZE / 2;
  const cy = 54;
  g.strokeStyle = INK;
  g.fillStyle = INK;
  g.lineWidth = 6;
  switch (kind) {
    case 'phone': {
      // 수화기와 울림 호
      g.save();
      g.translate(cx - 6, cy + 4);
      g.rotate(-0.6);
      g.beginPath();
      g.roundRect(-24, -7, 48, 14, 7);
      g.fill();
      g.beginPath();
      g.roundRect(-28, -6, 14, 22, 5);
      g.roundRect(14, -6, 14, 22, 5);
      g.fill();
      g.restore();
      g.lineWidth = 4;
      for (const rr of [10, 18]) {
        g.beginPath();
        g.arc(cx + 18, cy - 14, rr, -1.2, 0.2);
        g.stroke();
      }
      break;
    }
    case 'question': {
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, cy - 10, 14, Math.PI * 1.05, Math.PI * 2.35);
      g.quadraticCurveTo(cx, cy + 2, cx, cy + 10);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy + 24, 5, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'sigh': {
      // 한숨: 흘러가는 김 세 줄기
      g.lineWidth = 5;
      g.strokeStyle = '#7a6a5e';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        const y0 = cy - 18 + i * 16;
        g.moveTo(cx - 28, y0);
        g.bezierCurveTo(cx - 12, y0 - 10, cx + 4, y0 + 10, cx + 26, y0 - 2);
        g.stroke();
      }
      break;
    }
    case 'photo': {
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(cx - 30, cy - 22, 60, 44, 4);
      g.stroke();
      g.fillStyle = '#6f8f3f';
      g.beginPath();
      g.moveTo(cx - 26, cy + 18);
      g.lineTo(cx - 8, cy - 4);
      g.lineTo(cx + 4, cy + 8);
      g.lineTo(cx + 14, cy - 2);
      g.lineTo(cx + 26, cy + 18);
      g.closePath();
      g.fill();
      g.fillStyle = '#e0a33a';
      g.beginPath();
      g.arc(cx + 14, cy - 12, 6, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'pain': {
      // 아픔: 붉은 번쩍 별
      g.fillStyle = ACCENT;
      g.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 === 0 ? 30 : 13;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      break;
    }
    case 'note': {
      g.lineWidth = 4;
      g.fillStyle = '#f3e3c4';
      g.beginPath();
      g.moveTo(cx - 22, cy - 26);
      g.lineTo(cx + 12, cy - 26);
      g.lineTo(cx + 24, cy - 14);
      g.lineTo(cx + 24, cy + 26);
      g.lineTo(cx - 22, cy + 26);
      g.closePath();
      g.fill();
      g.stroke();
      g.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(cx - 14, cy - 12 + i * 10);
        g.lineTo(cx + 16 - (i === 3 ? 12 : 0), cy - 12 + i * 10);
        g.stroke();
      }
      break;
    }
  }
}

export class BubbleSet {
  private readonly materials = new Map<BubbleKind, SpriteMaterial>();
  private readonly live = new Set<Sprite>();
  private readonly parent: Object3D;

  constructor(parent: Object3D) {
    this.parent = parent;
  }

  private material(kind: BubbleKind): SpriteMaterial {
    let m = this.materials.get(kind);
    if (m) return m;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const g = canvas.getContext('2d');
    if (g) {
      drawBubble(g);
      drawIcon(g, kind);
    }
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.name = `fx.bubble.${kind}`;
    m = new SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false });
    m.name = `fx.bubble.${kind}`;
    this.materials.set(kind, m);
    return m;
  }

  /**
   * 말풍선 하나. at은 월드 좌표 함수(인물이 움직여도 따라간다). size는 m.
   * run이 건너뛰는 중이면 바로 끝난다(끝 상태에는 말풍선이 없다).
   */
  async show(kind: BubbleKind, at: () => Vector3, seconds: number, size: number, run: Run): Promise<void> {
    if (run.skipping) return;
    const sprite = new Sprite(this.material(kind));
    sprite.name = `fx.bubble.${kind}`;
    sprite.renderOrder = 5000;
    sprite.center.set(0.5, 0);
    const place = (): void => {
      sprite.position.copy(at());
    };
    place();
    sprite.scale.setScalar(0.001);
    this.parent.add(sprite);
    this.live.add(sprite);
    sprite.onBeforeRender = place;
    const remove = (): void => {
      sprite.onBeforeRender = () => {};
      sprite.removeFromParent();
      this.live.delete(sprite);
    };
    const off = run.onSkip(remove);
    try {
      await run.tween(0.15, (k) => sprite.scale.setScalar(Math.max(0.001, size * k)), ease.outBack);
      await run.wait(Math.max(0, seconds - 0.3));
      await run.tween(0.15, (k) => sprite.scale.setScalar(Math.max(0.001, size * (1 - k))), ease.in);
    } finally {
      off();
      remove();
    }
  }

  clear(): void {
    for (const s of [...this.live]) {
      s.removeFromParent();
      this.live.delete(s);
    }
  }

  dispose(): void {
    this.clear();
    for (const m of this.materials.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.materials.clear();
  }
}

/** 물체 머리 위 점(경계 상자 위 + 여유) */
export function aboveOf(obj: Object3D, lift: number, out = new Vector3()): Vector3 {
  obj.updateWorldMatrix(true, true);
  let top = -Infinity;
  const v = new Vector3();
  obj.traverseVisible((o) => {
    const mesh = o as { isMesh?: boolean; geometry?: { boundingBox: { max: Vector3; min: Vector3 } | null; computeBoundingBox(): void } };
    if (!mesh.isMesh || !mesh.geometry) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (!bb) return;
    v.set((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2).applyMatrix4(o.matrixWorld);
    top = Math.max(top, v.y);
  });
  obj.getWorldPosition(out);
  out.y = (Number.isFinite(top) ? top : out.y + 1) + lift;
  return out;
}
