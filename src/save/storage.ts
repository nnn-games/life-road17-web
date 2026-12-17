// 저장소 어댑터. 브라우저 localStorage와 시험용 메모리 저장소를 같은 모양으로 쓴다.

/** localStorage에서 이 모듈이 쓰는 부분만 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * 저장소를 쓸 수 없는 이유.
 * unavailable: 저장소 자체가 없음, security: 브라우저 정책(쿠키 차단 등)으로 접근 거부,
 * quota: 용량 초과, unknown: 그 밖의 예외
 */
export type StorageFailure = 'unavailable' | 'security' | 'quota' | 'unknown';

/** 저장소 예외를 이유로 바꾼다. 브라우저마다 이름·코드가 다르다. */
export function classifyStorageError(error: unknown): StorageFailure {
  const e = error as { name?: unknown; code?: unknown } | null;
  const name = typeof e?.name === 'string' ? e.name : '';
  const code = typeof e?.code === 'number' ? e.code : -1;
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014) return 'quota';
  if (name === 'SecurityError' || code === 18) return 'security';
  return 'unknown';
}

/**
 * 브라우저 저장소를 찾는다. 접근 자체가 막히면(SecurityError) storage 없이 이유를 돌려준다.
 * 쓰기 실패는 실제로 저장할 때 판정한다.
 */
export function browserStorage(): { storage: StorageLike | null; failure: StorageFailure | null } {
  try {
    const s = (globalThis as { localStorage?: StorageLike }).localStorage;
    return s ? { storage: s, failure: null } : { storage: null, failure: 'unavailable' };
  } catch (error) {
    return { storage: null, failure: classifyStorageError(error) };
  }
}

/** 메모리 저장소. 시험과 임시 진행에 쓴다. */
export function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, String(value));
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}
