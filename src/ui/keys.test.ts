import { describe, expect, it } from 'vitest';
import { mapKey, type KeyContext, type KeyInput } from './keys.ts';

const key = (k: string, code: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  code,
  repeat: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  onButton: false,
  onField: false,
  defaultPrevented: false,
  ...extra,
});

const ctx = (extra: Partial<KeyContext> = {}): KeyContext => ({
  phase: 'event-read',
  overlay: null,
  inputLocked: false,
  minigameActive: false,
  textAnimating: false,
  windowReward: false,
  ...extra,
});

const intentOf = (k: KeyInput, c: KeyContext) => {
  const a = mapKey(k, c);
  return a && a.kind === 'intent' ? a.intent : a;
};

describe('키 → 의도', () => {
  it('A·B·C와 1·2·3, 숫자판은 같은 선택 미리 보기다', () => {
    expect(intentOf(key('a', 'KeyA'), ctx())).toEqual({ type: 'choice/preview', index: 0, source: 'keyboard' });
    expect(intentOf(key('2', 'Digit2'), ctx())).toEqual({ type: 'choice/preview', index: 1, source: 'keyboard' });
    expect(intentOf(key('3', 'Numpad3'), ctx({ phase: 'preview' }))).toEqual({ type: 'choice/preview', index: 2, source: 'keyboard' });
  });

  it('한글 자판(ㅠ)에서도 물리 키 B로 본다', () => {
    expect(intentOf(key('ㅠ', 'KeyB'), ctx())).toEqual({ type: 'choice/preview', index: 1, source: 'keyboard' });
  });

  it('화살표는 이전·다음 행동으로 옮긴다', () => {
    expect(intentOf(key('ArrowLeft', 'ArrowLeft'), ctx())).toEqual({ type: 'choice/step', delta: -1, source: 'keyboard' });
    expect(intentOf(key('ArrowDown', 'ArrowDown'), ctx({ phase: 'preview' }))).toEqual({ type: 'choice/step', delta: 1, source: 'keyboard' });
  });

  it('키 반복과 다른 처리기가 막은 키, 수정키 조합은 버린다', () => {
    expect(mapKey(key('a', 'KeyA', { repeat: true }), ctx())).toBeNull();
    expect(mapKey(key('Enter', 'Enter', { repeat: true }), ctx({ phase: 'result' }))).toBeNull();
    expect(mapKey(key('a', 'KeyA', { defaultPrevented: true }), ctx())).toBeNull();
    expect(mapKey(key('a', 'KeyA', { ctrlKey: true }), ctx())).toBeNull();
  });

  it('잠긴 동안에는 선택 키를 받지 않고 Enter·Space는 연출 건너뛰기다', () => {
    const locked = ctx({ inputLocked: true });
    expect(mapKey(key('a', 'KeyA'), locked)).toBeNull();
    expect(intentOf(key('Enter', 'Enter'), locked)).toEqual({ type: 'staging/skip' });
    expect(intentOf(key(' ', 'Space'), ctx({ phase: 'ending', inputLocked: true }))).toEqual({ type: 'staging/skip' });
  });

  it('확정 연출 중에는 건너뛰기만 받고 Esc·L·선택은 무시한다', () => {
    const c = ctx({ phase: 'resolving', inputLocked: true });
    expect(intentOf(key('Enter', 'Enter'), c)).toEqual({ type: 'staging/skip' });
    expect(mapKey(key('Escape', 'Escape'), c)).toBeNull();
    expect(mapKey(key('l', 'KeyL'), c)).toBeNull();
    expect(mapKey(key('b', 'KeyB'), c)).toBeNull();
  });

  it('미리 보기에서 Enter는 확정, Esc는 다른 행동 보기다', () => {
    const c = ctx({ phase: 'preview' });
    expect(intentOf(key('Enter', 'Enter'), c)).toEqual({ type: 'choice/confirm', source: 'keyboard' });
    expect(intentOf(key('Escape', 'Escape'), c)).toEqual({ type: 'choice/cancel', source: 'keyboard' });
    // Space만으로는 확정하지 않는다(실수 방지).
    expect(mapKey(key(' ', 'Space'), c)).toBeNull();
  });

  it('단추·입력 칸에 초점이 있으면 Enter·Space는 그 요소에 맡긴다', () => {
    expect(mapKey(key('Enter', 'Enter', { onButton: true }), ctx({ phase: 'preview' }))).toBeNull();
    expect(mapKey(key(' ', 'Space', { onField: true }), ctx({ phase: 'result' }))).toBeNull();
    expect(mapKey(key('a', 'KeyA', { onField: true }), ctx())).toBeNull();
  });

  it('글이 나타나는 중에는 Enter·Space가 글을 모두 보인다', () => {
    expect(mapKey(key(' ', 'Space'), ctx({ textAnimating: true }))).toEqual({ kind: 'complete-text' });
    expect(mapKey(key('Enter', 'Enter'), ctx({ phase: 'preview', textAnimating: true }))).toEqual({ kind: 'complete-text' });
  });

  it('결과와 일·쉼 보상 확인에서 Enter는 다음으로 간다', () => {
    expect(intentOf(key('Enter', 'Enter'), ctx({ phase: 'result' }))).toEqual({ type: 'result/continue' });
    expect(intentOf(key('Enter', 'Enter'), ctx({ phase: 'work', windowReward: true }))).toEqual({ type: 'window/continue' });
    expect(mapKey(key('Enter', 'Enter'), ctx({ phase: 'work' }))).toBeNull();
  });

  it('L은 판이 있는 단계에서 지난 이야기를 열고, 열린 지난 이야기에서는 닫는다', () => {
    expect(intentOf(key('l', 'KeyL'), ctx())).toEqual({ type: 'overlay/open', overlay: 'log' });
    expect(intentOf(key('ㅣ', 'KeyL'), ctx({ phase: 'ending' }))).toEqual({ type: 'overlay/open', overlay: 'log' });
    expect(mapKey(key('l', 'KeyL'), ctx({ phase: 'title' }))).toBeNull();
    expect(intentOf(key('l', 'KeyL'), ctx({ overlay: 'log' }))).toEqual({ type: 'overlay/close' });
  });

  it('Esc는 메뉴를 열고, 겹친 창에서는 닫거나 확인 창을 취소한다', () => {
    expect(intentOf(key('Escape', 'Escape'), ctx())).toEqual({ type: 'overlay/open', overlay: 'menu' });
    expect(intentOf(key('Escape', 'Escape'), ctx({ phase: 'reality' }))).toEqual({ type: 'overlay/open', overlay: 'menu' });
    expect(mapKey(key('Escape', 'Escape'), ctx({ phase: 'title' }))).toBeNull();
    expect(intentOf(key('Escape', 'Escape'), ctx({ overlay: 'settings' }))).toEqual({ type: 'overlay/close' });
    expect(intentOf(key('Escape', 'Escape'), ctx({ overlay: 'confirm-new-run' }))).toEqual({ type: 'dialog/cancel' });
    expect(intentOf(key('Escape', 'Escape'), ctx({ overlay: 'confirm-reset-records' }))).toEqual({ type: 'dialog/cancel' });
  });

  it('겹친 창이 열려 있으면 선택·확정 키를 받지 않는다', () => {
    expect(mapKey(key('a', 'KeyA'), ctx({ overlay: 'menu' }))).toBeNull();
    expect(mapKey(key('Enter', 'Enter'), ctx({ phase: 'preview', overlay: 'log' }))).toBeNull();
  });

  it('놀이가 도는 동안에는 놀이에 맡기고 Esc만 메뉴로 보낸다', () => {
    const c = ctx({ phase: 'work', minigameActive: true });
    expect(mapKey(key('a', 'KeyA'), c)).toBeNull();
    expect(mapKey(key('Enter', 'Enter'), c)).toBeNull();
    expect(intentOf(key('Escape', 'Escape'), c)).toEqual({ type: 'overlay/open', overlay: 'menu' });
  });
});
