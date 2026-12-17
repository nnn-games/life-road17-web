// 화면(단계별 본문) 공통 형태.
import type { GameView, InputSource, Intent } from '../app/contracts.ts';
import type { Mood, StoryData } from '../data/types.ts';
import { assetUrl, el } from './dom.ts';
import { TEXT } from './text.ts';

export interface ScreenContext {
  dispatch(intent: Intent): void;
  /** 화면 읽기 상태 영역에 짧게 알린다. */
  announce(message: string): void;
  readonly webgl: boolean;
}

/**
 * 화면이 차지하는 자리. 무대 여백(insets) 계산에 쓴다.
 * bottom: 하단 패널, side: 넓은 화면에서 옆 카드·좁은 화면에서 하단, page: 무대를 덮는 전체 쪽, none: 무대만
 */
export type Placement = 'bottom' | 'side' | 'page' | 'none';

export interface Screen {
  readonly key: string;
  readonly element: HTMLElement;
  readonly placement: Placement;
  update(view: GameView): void;
  /** 화면이 새로 열릴 때 초점을 둘 요소 */
  initialFocus(): HTMLElement | null;
  tick?(dt: number): void;
  dispose?(): void;
}

/** 클릭 사건에서 입력 수단을 고른다(키보드로 누른 단추는 detail 0). */
export function sourceOf(e: MouseEvent): InputSource {
  if (e.detail === 0) return 'keyboard';
  const pt = (e as PointerEvent).pointerType;
  return pt === 'touch' || pt === 'pen' ? 'touch' : 'pointer';
}

export function portraitUrl(mood: Mood): string {
  return assetUrl(`images/portraits/face.park.${mood}.webp`);
}

/** 표정 그림. 같은 요소에서 표정만 바꾼다. */
export function portrait(mood: Mood, className = 'lr-portrait'): { root: HTMLElement; set(mood: Mood): void } {
  const img = el('img', 'lr-portrait__img');
  img.width = 512;
  img.height = 512;
  img.decoding = 'async';
  const root = el('figure', className, img);
  const set = (m: Mood) => {
    const src = portraitUrl(m);
    if (img.getAttribute('src') !== src) img.src = src;
    img.alt = TEXT.event.portraitAlt(TEXT.mood[m]);
    root.dataset.mood = m;
  };
  set(mood);
  // 그림을 못 불러와도 자리와 대체 글은 남긴다.
  img.addEventListener('error', () => root.classList.add('is-missing'), { once: true });
  return { root, set };
}

/** 표정 그림 다섯 장을 미리 받아 둔다(표정이 바뀔 때 깜박이지 않게). */
export function preloadPortraits(): void {
  for (const m of ['neutral', 'worried', 'sad', 'determined', 'hopeful'] as const) {
    const img = new Image();
    img.decoding = 'async';
    img.src = portraitUrl(m);
  }
}

/** 표시(flag)를 남긴 원고 선택 문구. 조건부 대체의 이유를 원고 문장으로 보인다. */
export function flagSourceLabel(story: StoryData, flag: string): string | null {
  for (const ev of story.events) {
    for (const c of ev.choices) if (c.set === flag) return c.l;
  }
  return null;
}
