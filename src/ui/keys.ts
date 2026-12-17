// 키보드 입력을 의도로 바꾸는 규칙(순수 함수). 마우스·터치와 같은 의도를 낸다.
// - 키 반복(repeat)은 모두 버린다.
// - 단추·입력 칸에 초점이 있을 때 Enter·Space는 그 요소의 기본 동작(누르기)에 맡긴다.
// - 한글 자판에서도 같은 키가 되도록 물리 키(code)를 먼저 본다.
import type { AppPhaseKind, Intent, OverlayKind } from '../app/contracts.ts';
import type { ChoiceIndex } from '../data/types.ts';

export interface KeyInput {
  readonly key: string;
  readonly code: string;
  readonly repeat: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** 초점이 단추·링크에 있다 */
  readonly onButton: boolean;
  /** 초점이 입력 칸·슬라이더·선택 상자에 있다 */
  readonly onField: boolean;
  /** 다른 처리기(놀이 등)가 이미 처리했다 */
  readonly defaultPrevented: boolean;
}

export interface KeyContext {
  readonly phase: AppPhaseKind;
  readonly overlay: OverlayKind | null;
  readonly inputLocked: boolean;
  /** 일·쉼 놀이가 열려 키를 쓰는 중 */
  readonly minigameActive: boolean;
  /** 본문 글이 아직 나타나는 중 */
  readonly textAnimating: boolean;
  /** 일·쉼 보상 확인 화면 */
  readonly windowReward: boolean;
}

export type KeyAction =
  | { readonly kind: 'intent'; readonly intent: Intent }
  /** 글 나타내기를 화면에서 바로 끝낸다(앱에도 text/complete를 보낸다) */
  | { readonly kind: 'complete-text' };

const CHOICE_CODES: Readonly<Record<string, ChoiceIndex>> = {
  KeyA: 0,
  KeyB: 1,
  KeyC: 2,
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
};
const CHOICE_KEYS: Readonly<Record<string, ChoiceIndex>> = { a: 0, b: 1, c: 2, '1': 0, '2': 1, '3': 2 };

function choiceIndexOf(e: KeyInput): ChoiceIndex | null {
  const byCode = CHOICE_CODES[e.code];
  if (byCode !== undefined) return byCode;
  const byKey = CHOICE_KEYS[e.key.toLowerCase()];
  return byKey ?? null;
}

const isL = (e: KeyInput) => e.code === 'KeyL' || e.key === 'l' || e.key === 'L';
const intent = (i: Intent): KeyAction => ({ kind: 'intent', intent: i });

/** 단계에 판(run)이 있어 지난 이야기를 열 수 있는지 */
const LOG_PHASES: readonly AppPhaseKind[] = ['event-read', 'preview', 'result', 'work', 'rest', 'ending'];
const MENU_PHASES: readonly AppPhaseKind[] = ['intro', 'event-read', 'result', 'work', 'rest', 'ending', 'reality'];

/** 키 하나를 의도로 바꾼다. 처리하지 않을 키면 null */
export function mapKey(e: KeyInput, ctx: KeyContext): KeyAction | null {
  if (e.repeat || e.defaultPrevented) return null;
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const key = e.key;

  // 겹친 창이 열려 있으면 Esc·L만 처리한다(초점 이동은 창 안에서만).
  if (ctx.overlay) {
    if (key === 'Escape') {
      if (ctx.overlay === 'confirm-new-run' || ctx.overlay === 'confirm-reset-records') return intent({ type: 'dialog/cancel' });
      return intent({ type: 'overlay/close' });
    }
    if (ctx.overlay === 'log' && isL(e) && !e.onField) return intent({ type: 'overlay/close' });
    return null;
  }

  // 확정 연출 중에는 Esc·메뉴·지난 이야기를 받지 않는다. 연출 건너뛰기만 받는다.
  if (ctx.phase === 'resolving') {
    if ((key === 'Enter' || key === ' ') && !e.onButton && !e.onField) return intent({ type: 'staging/skip' });
    return null;
  }

  // 놀이가 키를 쓰는 동안에는 놀이에 맡긴다(Esc는 놀이가 처리하지 않았을 때만 메뉴).
  if (ctx.minigameActive) {
    if (key === 'Escape') return intent({ type: 'overlay/open', overlay: 'menu' });
    return null;
  }

  if (key === 'Escape') {
    if (ctx.phase === 'preview') return intent({ type: 'choice/cancel', source: 'keyboard' });
    if (MENU_PHASES.includes(ctx.phase)) return intent({ type: 'overlay/open', overlay: 'menu' });
    return null;
  }

  if (isL(e) && !e.onField) {
    if (LOG_PHASES.includes(ctx.phase)) return intent({ type: 'overlay/open', overlay: 'log' });
    return null;
  }

  const choosing = ctx.phase === 'event-read' || ctx.phase === 'preview';

  if (key === 'Enter' || key === ' ') {
    if (e.onButton || e.onField) return null;
    if (choosing && ctx.textAnimating) return { kind: 'complete-text' };
    // 사건 진입 연출·결말 연출 중에는 Enter·Space가 연출 건너뛰기다.
    if ((choosing || ctx.phase === 'ending') && ctx.inputLocked) return intent({ type: 'staging/skip' });
    if (key === ' ') return null;
    if (ctx.phase === 'preview' && !ctx.inputLocked) return intent({ type: 'choice/confirm', source: 'keyboard' });
    if (ctx.phase === 'result') return intent({ type: 'result/continue' });
    if (ctx.windowReward) return intent({ type: 'window/continue' });
    return null;
  }

  if (!choosing || ctx.inputLocked || e.onField) return null;

  const index = choiceIndexOf(e);
  if (index !== null) return intent({ type: 'choice/preview', index, source: 'keyboard' });
  if (key === 'ArrowLeft' || key === 'ArrowUp') return intent({ type: 'choice/step', delta: -1, source: 'keyboard' });
  if (key === 'ArrowRight' || key === 'ArrowDown') return intent({ type: 'choice/step', delta: 1, source: 'keyboard' });
  return null;
}
