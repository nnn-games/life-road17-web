// 소품 위 A·B·C 표식. 무대가 준 대상 화면 위치를 받아 UI가 덮지 않는 영역 안에 겹치지 않게 놓는다.
// 표식은 마우스·터치용 보조 입력이다. 키보드·화면 읽기는 하단 선택 카드가 맡으므로 표식은 Tab 순서와 접근성 트리에서 뺀다.
import type { ChoiceIndex } from '../data/types.ts';
import type { TargetScreenPosition } from '../render/index.ts';

export interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface MarkerPlacement {
  readonly targetId: string;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/** 표식 크기(터치 대상 44 px)와 사이 간격 */
export const MARKER_SIZE = 44;
const GAP = 4;

/**
 * 표식 위치를 정한다. 보이는 대상만 안전 영역 안으로 끌어들이고, 서로 겹치면 가로로 밀어낸다.
 * 안전 영역이 표식보다 작거나 대상이 화면 밖이면 visible=false다.
 */
export function layoutMarkers(
  positions: readonly TargetScreenPosition[],
  bounds: Bounds,
  size: number = MARKER_SIZE,
): MarkerPlacement[] {
  const half = size / 2;
  const minX = bounds.left + half;
  const maxX = bounds.right - half;
  const minY = bounds.top + half;
  const maxY = bounds.bottom - half;
  const usable = maxX >= minX && maxY >= minY;
  const out = positions.map((p) => {
    const finite = Number.isFinite(p.x) && Number.isFinite(p.y);
    // 대상이 안전 영역 밖으로 표식 하나 이상 벗어나면(패널 아래 등) 숨기지 않고 가장자리에 붙인다.
    const visible = usable && finite && p.visible;
    return {
      targetId: p.targetId,
      x: visible ? clamp(p.x, minX, maxX) : p.x,
      y: visible ? clamp(p.y, minY, maxY) : p.y,
      visible,
    };
  });
  // 겹침 풀기: 가까운 쌍을 가로로 벌린다. 대상이 셋뿐이라 몇 번 반복으로 충분하다.
  const minDist = size + GAP;
  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        if (!a || !b || !a.visible || !b.visible) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) >= minDist || Math.abs(dy) >= minDist) continue;
        const push = (minDist - Math.abs(dx)) / 2;
        const dir = dx === 0 ? (i < j ? 1 : -1) : Math.sign(dx);
        a.x = clamp(a.x - dir * push, minX, maxX);
        b.x = clamp(b.x + dir * push, minX, maxX);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export interface MarkerTarget {
  readonly targetId: string;
  readonly index: ChoiceIndex;
  readonly letter: string;
  readonly label: string;
}

/** 표식 층(DOM). 매 프레임 update로 위치만 바꾼다. */
export class MarkerLayer {
  readonly element: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private targets: readonly MarkerTarget[] = [];
  private selected: string | null = null;
  private enabled = false;
  private shown = false;
  private readonly onPick: (index: ChoiceIndex, source: 'pointer' | 'touch') => void;

  constructor(onPick: (index: ChoiceIndex, source: 'pointer' | 'touch') => void) {
    this.onPick = onPick;
    this.element = document.createElement('div');
    this.element.className = 'lr-markers';
    this.element.setAttribute('aria-hidden', 'true');
  }

  /** 사건의 대상이 바뀌면 표식을 다시 만든다. */
  setTargets(targets: readonly MarkerTarget[]): void {
    const same =
      targets.length === this.targets.length &&
      targets.every((t, i) => t.targetId === this.targets[i]?.targetId && t.label === this.targets[i]?.label);
    if (same) return;
    this.targets = targets;
    this.buttons.clear();
    this.element.replaceChildren();
    for (const t of targets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lr-marker';
      b.tabIndex = -1;
      b.dataset.choice = t.targetId;
      b.title = t.label;
      const face = document.createElement('span');
      face.className = 'lr-marker__face';
      face.textContent = t.letter;
      b.append(face);
      // 마우스로 눌러도 초점을 옮기지 않는다(키보드 초점은 카드에 둔다).
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => {
        if (!this.enabled) return;
        const pe = e as PointerEvent;
        this.onPick(t.index, pe.pointerType === 'touch' ? 'touch' : 'pointer');
      });
      this.buttons.set(t.targetId, b);
      this.element.append(b);
    }
  }

  setState(opts: { shown: boolean; enabled: boolean; selected: string | null }): void {
    this.shown = opts.shown;
    this.enabled = opts.enabled;
    this.selected = opts.selected;
    this.element.hidden = !opts.shown;
    this.element.classList.toggle('is-locked', !opts.enabled);
    for (const [id, b] of this.buttons) {
      b.classList.toggle('is-selected', id === this.selected);
      b.disabled = false;
      b.setAttribute('aria-disabled', String(!opts.enabled));
    }
  }

  /** 매 프레임 위치 갱신. offset은 무대 요소의 뷰포트 위치다. */
  place(positions: readonly TargetScreenPosition[], bounds: Bounds, offset: { x: number; y: number }): void {
    if (!this.shown || !this.buttons.size) return;
    const shifted = positions.map((p) => ({ ...p, x: p.x + offset.x, y: p.y + offset.y }));
    const placed = layoutMarkers(shifted, bounds);
    const seen = new Set<string>();
    for (const p of placed) {
      const b = this.buttons.get(p.targetId);
      if (!b) continue;
      seen.add(p.targetId);
      b.hidden = !p.visible;
      if (p.visible) b.style.transform = `translate(${Math.round(p.x - MARKER_SIZE / 2)}px, ${Math.round(p.y - MARKER_SIZE / 2)}px)`;
    }
    for (const [id, b] of this.buttons) if (!seen.has(id)) b.hidden = true;
  }
}
