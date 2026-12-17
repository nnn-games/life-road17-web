import { describe, expect, it, vi } from 'vitest';
import { tryCreate } from './renderer.ts';

describe('tryCreate', () => {
  it('WebGL 2를 쓸 수 있고 생성에 성공하면 렌더러를 돌려준다', () => {
    const renderer = { id: 'fake-renderer' };
    expect(tryCreate(true, () => renderer)).toEqual({ ok: true, value: renderer });
  });

  it('WebGL 2가 없으면 생성을 시도하지 않고 이유를 돌려준다', () => {
    const create = vi.fn();
    const result = tryCreate(false, create);
    expect(create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false, reason: 'webgl2-unsupported' });
  });

  it('컨텍스트 생성 오류를 잡아 화면에 쓸 이유로 바꾼다', () => {
    const result = tryCreate(true, () => {
      throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
    });
    expect(result).toEqual({
      ok: false,
      reason: 'context-creation-failed',
      detail: 'THREE.WebGLRenderer: Error creating WebGL context.',
    });
  });

  it('Error가 아닌 값을 던져도 문자열로 남긴다', () => {
    const result = tryCreate(true, () => {
      throw 'blocked';
    });
    expect(result).toEqual({ ok: false, reason: 'context-creation-failed', detail: 'blocked' });
  });
});
