// 창고 벽의 양파 값 종이(sign.price-sheet). 해마다 칸이 있고 올해 칸은 비어 있다.
// 숫자 대신 연필 막대 길이로 값을 보여 준다(MS2: 소득을 숫자 없이). 글자는 굽지 않는다.
import { CanvasTexture, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Texture } from 'three';

export interface PriceSheetState {
  /** 올해 칸: 빈칸, 연필 동그라미, 숫자 획(버팀 결말) */
  readonly thisYear: 'empty' | 'circled' | 'scribble';
  /** 희망 결말의 내년 칸 세로선(0~1 그려진 정도) */
  readonly nextLine: number;
  /** 새 칸이 빛나는 정도(0~1) */
  readonly glow: number;
}

export const SHEET_W = 0.42;
export const SHEET_H = 0.6;
const PX_W = 336;
const PX_H = 480;
/** 지난 해 값(상대 막대 길이). 작년은 재작년의 절반 */
const PAST = [0.62, 0.74, 0.58, 0.86, 0.43];

export class PriceSheet {
  readonly mesh: Mesh;
  private readonly canvas: HTMLCanvasElement | null;
  private readonly texture: CanvasTexture | null;
  private readonly material: MeshStandardMaterial;
  private paper: Texture | null = null;
  private state: PriceSheetState = { thisYear: 'empty', nextLine: 0, glow: 0 };

  constructor() {
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas) {
      this.canvas.width = PX_W;
      this.canvas.height = PX_H;
    }
    this.texture = this.canvas ? new CanvasTexture(this.canvas) : null;
    if (this.texture) {
      this.texture.colorSpace = SRGBColorSpace;
      this.texture.anisotropy = 4;
    }
    this.material = new MeshStandardMaterial({ name: 'sign.price-sheet', map: this.texture, roughness: 0.95, metalness: 0, side: DoubleSide });
    this.mesh = new Mesh(new PlaneGeometry(SHEET_W, SHEET_H), this.material);
    this.mesh.name = 'sign.price-sheet';
    this.mesh.userData.id = 'sign.price-sheet';
    this.mesh.receiveShadow = true;
    this.draw();
  }

  get current(): PriceSheetState {
    return this.state;
  }

  setPaper(tex: Texture | null): void {
    this.paper = tex;
    this.draw();
  }

  set(patch: Partial<PriceSheetState>): void {
    this.state = { ...this.state, ...patch };
    this.draw();
  }

  private draw(): void {
    const c = this.canvas;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const img = this.paper?.image as CanvasImageSource | undefined;
    ctx.fillStyle = '#f3e3c4';
    ctx.fillRect(0, 0, PX_W, PX_H);
    if (img) ctx.drawImage(img, 0, 0, PX_W, PX_H);
    // 가장자리 얼룩과 압정
    ctx.strokeStyle = 'rgba(120, 90, 60, 0.35)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, PX_W - 6, PX_H - 6);
    ctx.fillStyle = '#945f47';
    for (const [x, y] of [[20, 18], [PX_W - 20, 18], [20, PX_H - 18], [PX_W - 20, PX_H - 18]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 머리: 양파 그림
    ctx.fillStyle = '#c87a3e';
    ctx.beginPath();
    ctx.ellipse(PX_W / 2, 62, 24, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6f8f3f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(PX_W / 2, 44);
    ctx.quadraticCurveTo(PX_W / 2 - 6, 24, PX_W / 2 - 16, 18);
    ctx.moveTo(PX_W / 2, 44);
    ctx.quadraticCurveTo(PX_W / 2 + 4, 22, PX_W / 2 + 14, 14);
    ctx.stroke();
    // 연도 칸(왼쪽 해 표시 점, 오른쪽 연필 막대)
    const top = 104;
    const rowH = 52;
    const left = 34;
    const barMax = PX_W - left - 70;
    ctx.lineCap = 'round';
    for (let i = 0; i <= PAST.length; i++) {
      const y = top + i * rowH;
      ctx.strokeStyle = 'rgba(80, 60, 45, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left - 10, y + rowH - 6);
      ctx.lineTo(PX_W - 24, y + rowH - 8 + ((i * 3) % 4));
      ctx.stroke();
      // 해 표시: 작은 동그라미 i+1개 대신 눈금
      ctx.fillStyle = 'rgba(70, 55, 45, 0.8)';
      ctx.fillRect(left - 6, y + 16, 6, 18);
      if (i < PAST.length) {
        const len = barMax * PAST[i]!;
        ctx.strokeStyle = '#4a3a30';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(left + 18, y + 26);
        // 손으로 그은 듯 살짝 흔들리게
        for (let k = 1; k <= 6; k++) ctx.lineTo(left + 18 + (len * k) / 6, y + 26 + Math.sin(i * 3 + k * 1.7) * 1.6);
        ctx.stroke();
      }
    }
    // 올해 칸
    const y = top + PAST.length * rowH;
    if (this.state.thisYear === 'empty' || this.state.thisYear === 'circled') {
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = 'rgba(74, 58, 48, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(left + 14, y + 10, barMax, 32);
      ctx.setLineDash([]);
    }
    if (this.state.thisYear === 'circled') {
      ctx.strokeStyle = 'rgba(60, 60, 70, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(left + 14 + barMax / 2, y + 26, barMax / 2 + 12, 26, -0.04, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.state.thisYear === 'scribble') {
      ctx.strokeStyle = '#2f3b55';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(left + 20, y + 30);
      for (let k = 1; k <= 10; k++) ctx.lineTo(left + 20 + k * 16, y + 18 + (k % 2) * 18);
      ctx.stroke();
    }
    // 내년 칸 세로선(희망)
    if (this.state.nextLine > 0) {
      const x = PX_W - 44;
      const y0 = top - 6;
      const y1 = top + (PAST.length + 1) * rowH;
      if (this.state.glow > 0) {
        ctx.fillStyle = `rgba(242, 193, 78, ${0.35 * this.state.glow})`;
        ctx.fillRect(x - 14, y0, 28, y1 - y0);
      }
      ctx.strokeStyle = '#2f3b55';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + (y1 - y0) * Math.min(1, this.state.nextLine));
      ctx.stroke();
    }
    if (this.texture) this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture?.dispose();
  }
}
