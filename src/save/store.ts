// 저장 쓰기의 단일 소유자. 02 웹 게임 전용 키만 읽고 쓴다. 시제품 키(lr17-*)와 다른 키는 건드리지 않는다.
//
// - 저장소를 쓸 수 없거나 쓰기가 예외(SecurityError, QuotaExceededError 등)를 내면 '임시 진행'으로 바꾸고
//   같은 세션의 메모리에 계속 기록한다. retry()가 성공하면 메모리 내용을 저장소로 옮긴다.
// - 손상된 값은 이유를 알리고 그대로 둔다. 같은 키를 새로 쓸 때만 원본을 `<키>.corrupt`에 한 부 남긴다.
import type { RunState } from '../game/types.ts';
import { CHAPTER_VERSION, EMPTY_CHAPTER, validateChapter, type ChapterRecord } from './chapter.ts';
import { EMPTY_RECORDS, RECORDS_VERSION, validateRecords, type Records } from './records.ts';
import { RUN_VERSION, validateSavedRun, type RunInvalidReason } from './run.ts';
import { DEFAULT_SETTINGS, SETTINGS_VERSION, sanitizeSettings, type Settings } from './settings.ts';
import { classifyStorageError, type StorageFailure, type StorageLike } from './storage.ts';

export const SAVE_KEYS = Object.freeze({
  run: 'lr17web.s02.run',
  records: 'lr17web.s02.records',
  settings: 'lr17web.settings',
  /** 어드벤처 1장 기록 */
  chapter1: 'lr17web.s02.chapter1',
});
export const CORRUPT_SUFFIX = '.corrupt';

export type StorageMode = 'persistent' | 'temporary';

export interface SaveStatus {
  readonly mode: StorageMode;
  /** 임시 진행으로 바뀐 이유. 영구 저장이면 null */
  readonly failure: StorageFailure | null;
}

export type WriteResult = { readonly ok: true } | { readonly ok: false; readonly mode: 'temporary'; readonly failure: StorageFailure };

export type RunLoad =
  | { readonly status: 'ok'; readonly run: RunState; readonly savedAt: number }
  | { readonly status: 'empty' }
  | { readonly status: 'corrupt'; readonly reason: RunInvalidReason | 'not-json'; readonly detail: string };

export interface RecordsLoad {
  readonly status: 'ok' | 'empty' | 'corrupt';
  /** 비었거나 손상이면 빈 기록 */
  readonly records: Records;
  readonly reason?: string;
}

export interface SettingsLoad {
  /** partial: 일부 항목만 기본값으로 되돌림 */
  readonly status: 'ok' | 'empty' | 'partial' | 'corrupt';
  readonly settings: Settings;
  readonly invalid: readonly string[];
}

export interface ChapterLoad {
  readonly status: 'ok' | 'empty' | 'corrupt';
  /** 비었거나 손상이면 빈 기록 */
  readonly record: ChapterRecord;
  readonly reason?: string;
}

export interface SaveStore {
  status(): SaveStatus;
  loadRun(): RunLoad;
  saveRun(run: RunState): WriteResult;
  clearRun(): WriteResult;
  loadRecords(): RecordsLoad;
  saveRecords(records: Records): WriteResult;
  loadSettings(): SettingsLoad;
  saveSettings(settings: Settings): WriteResult;
  loadChapter(): ChapterLoad;
  saveChapter(record: ChapterRecord): WriteResult;
  /** 임시 진행에서 저장소 쓰기를 다시 시도한다. 성공하면 true */
  retry(): boolean;
}

export interface SaveStoreOptions {
  /** null이면 처음부터 임시 진행 */
  readonly storage: StorageLike | null;
  /** storage가 null인 이유 */
  readonly failure?: StorageFailure | null;
  readonly now?: () => number;
  readonly storyId?: number;
}

type Read = { ok: true; raw: string | null } | { ok: false };

export function createSaveStore(opts: SaveStoreOptions): SaveStore {
  const storage = opts.storage;
  const now = opts.now ?? Date.now;
  const storyId = opts.storyId ?? 2;
  let failure: StorageFailure | null = storage ? null : (opts.failure ?? 'unavailable');
  /** 임시 진행 중의 값. null은 지운 키 */
  const memory = new Map<string, string | null>();
  const corrupt = new Set<string>();

  const toTemporary = (error: unknown): StorageFailure => {
    failure ??= classifyStorageError(error);
    return failure;
  };

  const read = (key: string): Read => {
    if (memory.has(key)) return { ok: true, raw: memory.get(key) ?? null };
    if (!storage) return { ok: true, raw: null };
    try {
      return { ok: true, raw: storage.getItem(key) };
    } catch (error) {
      toTemporary(error);
      return { ok: false };
    }
  };

  const write = (key: string, value: string | null): WriteResult => {
    if (failure || !storage) {
      memory.set(key, value);
      return { ok: false, mode: 'temporary', failure: failure ?? 'unavailable' };
    }
    try {
      if (value !== null && corrupt.has(key)) {
        const old = storage.getItem(key);
        if (old !== null) storage.setItem(key + CORRUPT_SUFFIX, old);
      }
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
      corrupt.delete(key);
      return { ok: true };
    } catch (error) {
      memory.set(key, value);
      return { ok: false, mode: 'temporary', failure: toTemporary(error) };
    }
  };

  const parse = (raw: string): { ok: true; value: unknown } | { ok: false } => {
    try {
      return { ok: true, value: JSON.parse(raw) };
    } catch {
      return { ok: false };
    }
  };

  const clearRun = (): WriteResult => {
    corrupt.delete(SAVE_KEYS.run);
    return write(SAVE_KEYS.run, null);
  };

  return {
    status: () => ({ mode: failure ? 'temporary' : 'persistent', failure }),

    loadRun() {
      const r = read(SAVE_KEYS.run);
      if (!r.ok || r.raw === null) return { status: 'empty' };
      const json = parse(r.raw);
      if (!json.ok) {
        corrupt.add(SAVE_KEYS.run);
        return { status: 'corrupt', reason: 'not-json', detail: 'JSON' };
      }
      const v = validateSavedRun(json.value, storyId);
      if (!v.ok) {
        corrupt.add(SAVE_KEYS.run);
        return { status: 'corrupt', reason: v.reason, detail: v.detail };
      }
      return { status: 'ok', run: v.saved.run, savedAt: v.saved.savedAt };
    },

    saveRun(run) {
      if (run.ending) return clearRun();
      return write(SAVE_KEYS.run, JSON.stringify({ v: RUN_VERSION, story: storyId, savedAt: now(), run }));
    },

    clearRun,

    loadRecords() {
      const r = read(SAVE_KEYS.records);
      if (!r.ok || r.raw === null) return { status: 'empty', records: EMPTY_RECORDS };
      const json = parse(r.raw);
      const body = json.ok && json.value && typeof json.value === 'object' ? (json.value as Record<string, unknown>) : null;
      if (!body || body.v !== RECORDS_VERSION) {
        corrupt.add(SAVE_KEYS.records);
        return { status: 'corrupt', records: EMPTY_RECORDS, reason: !body ? 'not-json' : 'version' };
      }
      const v = validateRecords(body);
      if (!v.ok) {
        corrupt.add(SAVE_KEYS.records);
        return { status: 'corrupt', records: EMPTY_RECORDS, reason: v.reason };
      }
      return { status: 'ok', records: v.records };
    },

    saveRecords(records) {
      return write(SAVE_KEYS.records, JSON.stringify({ v: RECORDS_VERSION, ...records }));
    },

    loadSettings() {
      const r = read(SAVE_KEYS.settings);
      if (!r.ok || r.raw === null) return { status: 'empty', settings: DEFAULT_SETTINGS, invalid: [] };
      const json = parse(r.raw);
      const body = json.ok && json.value && typeof json.value === 'object' ? (json.value as Record<string, unknown>) : null;
      if (!body || body.v !== SETTINGS_VERSION) {
        corrupt.add(SAVE_KEYS.settings);
        return { status: 'corrupt', settings: DEFAULT_SETTINGS, invalid: ['*'] };
      }
      const { settings, invalid } = sanitizeSettings(body);
      return { status: invalid.length ? 'partial' : 'ok', settings, invalid };
    },

    saveSettings(settings) {
      return write(SAVE_KEYS.settings, JSON.stringify({ v: SETTINGS_VERSION, ...settings }));
    },

    loadChapter() {
      const r = read(SAVE_KEYS.chapter1);
      if (!r.ok || r.raw === null) return { status: 'empty', record: EMPTY_CHAPTER };
      const json = parse(r.raw);
      const body = json.ok && json.value && typeof json.value === 'object' ? (json.value as Record<string, unknown>) : null;
      if (!body || body.v !== CHAPTER_VERSION) {
        corrupt.add(SAVE_KEYS.chapter1);
        return { status: 'corrupt', record: EMPTY_CHAPTER, reason: !body ? 'not-json' : 'version' };
      }
      const v = validateChapter(body);
      if (!v.ok) {
        corrupt.add(SAVE_KEYS.chapter1);
        return { status: 'corrupt', record: EMPTY_CHAPTER, reason: v.reason };
      }
      return { status: 'ok', record: v.record };
    },

    saveChapter(record) {
      return write(SAVE_KEYS.chapter1, JSON.stringify({ v: CHAPTER_VERSION, ...record }));
    },

    retry() {
      if (!failure) return true;
      if (!storage) return false;
      try {
        for (const [key, value] of memory) {
          if (value !== null && corrupt.has(key)) {
            const old = storage.getItem(key);
            if (old !== null) storage.setItem(key + CORRUPT_SUFFIX, old);
            corrupt.delete(key);
          }
          if (value === null) storage.removeItem(key);
          else storage.setItem(key, value);
        }
      } catch (error) {
        failure = classifyStorageError(error);
        return false;
      }
      memory.clear();
      failure = null;
      return true;
    },
  };
}
