import { describe, expect, it, vi } from 'vitest';
import { confirmChoice, drawAt, newRun, resolveWork, type RunState } from '../game/index.ts';
import {
  CORRUPT_SUFFIX,
  DEFAULT_SETTINGS,
  EMPTY_CHAPTER,
  EMPTY_RECORDS,
  SAVE_KEYS,
  applyEnding,
  classifyStorageError,
  createMemoryStorage,
  createSaveStore,
  finishChapter,
  withCurrent,
  sanitizeSettings,
  updateSettings,
  validateChapter,
  validateRecords,
  validateSavedRun,
  type StorageLike,
} from './index.ts';

const PROTOTYPE_KEYS = {
  'lr17-run': '{"v":14,"SID":2,"step":3}',
  'lr17-settings': '{"text":"l"}',
  'lr17-ending-2': 'Hopeful Road',
  'lr17-audio-v10': '{"on":false}',
  'other-app': 'keep',
};

function playTo(picks: number[], events: readonly string[] = ['frost', 'hail'], seed = 77): RunState {
  let s = newRun(seed, { events });
  for (const i of picks) {
    const r = confirmChoice(s, i);
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
    while (s.pending.length) {
      const w = resolveWork(s, { accuracy: 0.75 });
      if (!w.ok) throw new Error(w.reason);
      s = w.state;
    }
  }
  return s;
}

function domError(name: string, code = 0): Error {
  const e = new Error(name);
  e.name = name;
  Object.defineProperty(e, 'code', { value: code });
  return e;
}

describe('진행 중인 판 저장', () => {
  it('저장하고 다시 읽은 판은 같은 상태이고 다음 확률 판정도 같다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage, now: () => 1234 });
    // 7번까지 확정해 8번 고비(확률 선택) 직전. 7번 앞에서 양파 고르기를 성취율 0.75로 마쳤다.
    const run = playTo([1, 0, 0, 0, 0, 0, 2]);
    expect(run.events[run.step]).toBe('harvest');
    expect(run.work).toEqual({ sorting: { accuracy: 0.75, skipped: false, reward: 3 } });
    expect(store.saveRun(run)).toEqual({ ok: true });

    const loaded = createSaveStore({ storage }).loadRun();
    expect(loaded.status).toBe('ok');
    if (loaded.status !== 'ok') return;
    expect(loaded.run).toEqual(run);
    expect(loaded.savedAt).toBe(1234);

    const a = confirmChoice(run, 1);
    const b = confirmChoice(loaded.run, 1);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(b.outcome.risk).toEqual(a.outcome.risk);
    expect(b.outcome.risk?.roll).toBe(drawAt(run.seed, run.rngCalls));
    expect(b.state).toEqual(a.state);
  });

  it('대기 중인 일 창도 함께 복원한다', () => {
    let s = newRun(77, { events: ['frost', 'hail'] });
    for (const i of [1, 0, 0, 0, 0, 0]) {
      const r = confirmChoice(s, i);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
    }
    expect(s.pending).toEqual([{ kind: 'work', eventId: 'sorting' }]);
    const storage = createMemoryStorage();
    createSaveStore({ storage }).saveRun(s);
    const loaded = createSaveStore({ storage }).loadRun();
    expect(loaded.status === 'ok' && loaded.run.pending).toEqual([{ kind: 'work', eventId: 'sorting' }]);
  });

  it('결말에 닿은 판은 저장하지 않고 진행 중 표시를 지운다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    store.saveRun(playTo([0, 0]));
    expect(storage.data.has(SAVE_KEYS.run)).toBe(true);
    const ended = playTo([0, 0, 2, 2, 0, 0, 0, 0, 2, 0]);
    expect(ended.ending?.kind).toBe('secret');
    expect(store.saveRun(ended)).toEqual({ ok: true });
    expect(storage.data.has(SAVE_KEYS.run)).toBe(false);
    expect(store.loadRun()).toEqual({ status: 'empty' });
  });

  it('시제품 키와 다른 키는 읽거나 쓰지 않는다', () => {
    const storage = createMemoryStorage(PROTOTYPE_KEYS);
    const spy = { set: vi.spyOn(storage, 'setItem'), remove: vi.spyOn(storage, 'removeItem'), get: vi.spyOn(storage, 'getItem') };
    const store = createSaveStore({ storage });
    store.loadRun();
    store.loadRecords();
    store.loadSettings();
    store.saveRun(playTo([0]));
    store.saveRecords(EMPTY_RECORDS);
    store.saveSettings(DEFAULT_SETTINGS);
    store.clearRun();
    const touched = [...spy.set.mock.calls, ...spy.remove.mock.calls, ...spy.get.mock.calls].map((c) => c[0]);
    expect(touched.every((k) => k.startsWith('lr17web.'))).toBe(true);
    for (const [k, v] of Object.entries(PROTOTYPE_KEYS)) expect(storage.data.get(k)).toBe(v);
  });
});

describe('손상된 저장', () => {
  const save = (run: RunState) => ({ v: 1, story: 2, savedAt: 1, run: JSON.parse(JSON.stringify(run)) });

  it('JSON이 아니면 손상으로 알리고 원본과 다른 키를 지우지 않는다', () => {
    const storage = createMemoryStorage({ ...PROTOTYPE_KEYS, [SAVE_KEYS.run]: '{not json', [SAVE_KEYS.records]: '{"v":1}' });
    const store = createSaveStore({ storage });
    expect(store.loadRun()).toMatchObject({ status: 'corrupt', reason: 'not-json' });
    expect(store.loadRecords()).toMatchObject({ status: 'corrupt', records: EMPTY_RECORDS });
    expect(storage.data.get(SAVE_KEYS.run)).toBe('{not json');
    for (const [k, v] of Object.entries(PROTOTYPE_KEYS)) expect(storage.data.get(k)).toBe(v);
    // 새 판으로 덮어쓸 때만 원본을 한 부 남긴다.
    store.saveRun(newRun(1));
    expect(storage.data.get(SAVE_KEYS.run + CORRUPT_SUFFIX)).toBe('{not json');
    expect(store.loadRun().status).toBe('ok');
  });

  it.each([
    ['버전', (r: ReturnType<typeof save>) => ({ ...r, v: 14 }), 'version'],
    ['인물', (r: ReturnType<typeof save>) => ({ ...r, story: 6 }), 'story'],
    ['사건 ID', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, events: r.run.events.map((e: string) => (e === 'frost' ? 'flood' : e)) } }), 'events'],
    ['돌발 칸 순서', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, events: [...r.run.events].reverse() } }), 'events'],
    ['자원 범위', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, stats: [47, 54, 47, 140] } }), 'stats'],
    ['자원 합계', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, stats: [99, 54, 47, 40] } }), 'consistency'],
    ['선택 표시', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, flags: ['compost', 'young'] } }), 'consistency'],
    ['모르는 표시', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, flags: ['gold'] } }), 'flags'],
    ['난수 호출 수', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, rngCalls: 9 } }), 'consistency'],
    ['선택 번호', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, step: 12 } }), 'step'],
    ['끝난 판', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, step: 10 } }), 'ended'],
    ['시드', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, seed: -1 } }), 'seed'],
    ['대기 창', (r: ReturnType<typeof save>) => ({ ...r, run: { ...r.run, pending: [{ kind: 'work', eventId: 'plant' }] } }), 'pending'],
  ])('%s 항목이 어긋나면 이유와 함께 거절한다', (_, mutate, reason) => {
    const base = save(playTo([1]));
    expect(validateSavedRun(base).ok).toBe(true);
    const r = validateSavedRun(mutate(base));
    expect(r).toMatchObject({ ok: false, reason });
  });

  it('기록의 선택이 이야기 데이터와 맞지 않으면 거절한다', () => {
    const base = save(playTo([1, 1]));
    base.run.log[0].flag = 'box';
    expect(validateSavedRun(base)).toMatchObject({ ok: false, reason: 'log' });
  });
});

describe('저장소 예외와 임시 진행', () => {
  function flaky(name: string, code: number): StorageLike & { broken: boolean; data: Map<string, string> } {
    const mem = createMemoryStorage();
    const s = {
      broken: true,
      data: mem.data,
      getItem: (k: string) => mem.getItem(k),
      setItem: (k: string, v: string) => {
        if (s.broken) throw domError(name, code);
        mem.setItem(k, v);
      },
      removeItem: (k: string) => mem.removeItem(k),
    };
    return s;
  }

  it('용량 초과면 임시 진행으로 바꾸고 같은 세션에서는 계속 읽는다. 다시 시도가 성공하면 저장소로 옮긴다', () => {
    const storage = flaky('QuotaExceededError', 22);
    const store = createSaveStore({ storage });
    const run = playTo([1, 2]);
    expect(store.saveRun(run)).toEqual({ ok: false, mode: 'temporary', failure: 'quota' });
    expect(store.status()).toEqual({ mode: 'temporary', failure: 'quota' });
    expect(store.loadRun()).toMatchObject({ status: 'ok', run });
    expect(storage.data.has(SAVE_KEYS.run)).toBe(false);
    expect(store.retry()).toBe(false);
    storage.broken = false;
    expect(store.retry()).toBe(true);
    expect(store.status()).toEqual({ mode: 'persistent', failure: null });
    expect(createSaveStore({ storage }).loadRun()).toMatchObject({ status: 'ok', run });
  });

  it('읽기마저 막히면(SecurityError) 임시 진행으로 시작한다', () => {
    const storage: StorageLike = {
      getItem: () => {
        throw domError('SecurityError', 18);
      },
      setItem: () => {
        throw domError('SecurityError', 18);
      },
      removeItem: () => {
        throw domError('SecurityError', 18);
      },
    };
    const store = createSaveStore({ storage });
    expect(store.loadRun()).toEqual({ status: 'empty' });
    expect(store.status()).toEqual({ mode: 'temporary', failure: 'security' });
    const run = playTo([0]);
    expect(store.saveRun(run)).toMatchObject({ ok: false, failure: 'security' });
    expect(store.loadRun()).toMatchObject({ status: 'ok', run });
    expect(store.loadSettings().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('저장소가 없으면 처음부터 임시 진행이다', () => {
    const store = createSaveStore({ storage: null, failure: 'security' });
    expect(store.status()).toEqual({ mode: 'temporary', failure: 'security' });
    expect(store.saveSettings(DEFAULT_SETTINGS)).toMatchObject({ ok: false, mode: 'temporary' });
    expect(store.retry()).toBe(false);
  });

  it('브라우저마다 다른 예외 이름·코드를 분류한다', () => {
    expect(classifyStorageError(domError('QuotaExceededError', 22))).toBe('quota');
    expect(classifyStorageError(domError('NS_ERROR_DOM_QUOTA_REACHED', 1014))).toBe('quota');
    expect(classifyStorageError(domError('SecurityError', 18))).toBe('security');
    expect(classifyStorageError(new TypeError('x'))).toBe('unknown');
    expect(classifyStorageError(null)).toBe('unknown');
  });
});

describe('누적 기록', () => {
  const ending = (kind: 'hope' | 'survive' | 'broken' | 'secret', parcel: boolean) =>
    ({
      kind,
      base: kind === 'secret' ? 'hope' : kind,
      step: 10,
      stats: [30, 30, 30, 50],
      limitHit: [],
      belowFloor: [],
      hopeGap: 0,
      epilogue: [],
      parcel: parcel ? { if: 'pumasi', item: '양파 한 자루', to: 6, toName: '한목음', text: '' } : null,
    }) as const;

  it('숨은 결말은 희망도 기록하고, 뒤에 멈춘 길을 봐도 별은 꺼지지 않는다', () => {
    const a = applyEnding(EMPTY_RECORDS, ending('secret', true));
    expect(a.records).toMatchObject({ endingsSeen: ['secret', 'hope'], hope: true, secret: true, lastEnding: 'secret', parcelSent: true });
    expect(a).toMatchObject({ newKinds: ['secret', 'hope'], firstHope: true, firstParcel: true });
    const b = applyEnding(a.records, ending('broken', true));
    expect(b.records).toMatchObject({ endingsSeen: ['secret', 'hope', 'broken'], hope: true, lastEnding: 'broken', completedRuns: 2 });
    expect(b).toMatchObject({ firstHope: false, firstParcel: false });
  });

  it('기록을 저장하고 다시 읽는다. 형식이 어긋나면 손상으로 본다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    const r = applyEnding(EMPTY_RECORDS, ending('hope', false)).records;
    store.saveRecords(r);
    expect(store.loadRecords()).toEqual({ status: 'ok', records: r });
    expect(validateRecords({ ...r, endingsSeen: ['hope', 'hope'] })).toMatchObject({ ok: false });
    expect(validateRecords({ ...r, lastEnding: 'Hopeful Road' })).toMatchObject({ ok: false });
    expect(validateRecords({ ...r, secret: true })).toMatchObject({ ok: false, reason: 'secret-without-hope' });
  });
});

describe('설정', () => {
  it('저장하고 다시 읽는다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    const s = updateSettings(DEFAULT_SETTINGS, { textSize: 'xl', hints: 'num', minigames: 'off', audio: { music: 0 } });
    store.saveSettings(s);
    expect(store.loadSettings()).toEqual({ status: 'ok', settings: s, invalid: [] });
    expect(s.audio).toMatchObject({ music: 0, ambience: DEFAULT_SETTINGS.audio.ambience });
  });

  it('잘못된 항목만 기본값으로 되돌린다', () => {
    const { settings, invalid } = sanitizeSettings({ v: 1, textSize: 'huge', hints: 'num', audio: { music: 3, effects: 0.2 } });
    expect(settings).toMatchObject({ textSize: 'm', hints: 'num', audio: { music: 0.38, effects: 0.2 } });
    expect(invalid).toEqual(['textSize', 'audio.music']);
    const storage = createMemoryStorage({ [SAVE_KEYS.settings]: '{"v":1,"motion":"spin"}' });
    expect(createSaveStore({ storage }).loadSettings()).toMatchObject({ status: 'partial', invalid: ['motion'] });
    const broken = createMemoryStorage({ [SAVE_KEYS.settings]: 'nope' });
    expect(createSaveStore({ storage: broken }).loadSettings()).toMatchObject({ status: 'corrupt', settings: DEFAULT_SETTINGS });
  });
});

describe('어드벤처 1장 기록', () => {
  it('끝낸 길을 남기고 다시 읽는다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    expect(store.loadChapter()).toEqual({ status: 'empty', record: EMPTY_CHAPTER });
    const one = finishChapter(EMPTY_CHAPTER, 'compost', [47, 54, 47, 40], 1000);
    const two = finishChapter(one, 'barley', [41, 63, 48, 37], 2000);
    expect(store.saveChapter(two)).toEqual({ ok: true });
    const loaded = store.loadChapter();
    expect(loaded.status).toBe('ok');
    expect(loaded.record.last).toBe('barley');
    expect(Object.keys(loaded.record.ways).sort()).toEqual(['barley', 'compost']);
    expect(loaded.record.ways.compost?.stats).toEqual([47, 54, 47, 40]);
  });

  it('손상된 기록은 빈 기록으로 읽고 원본은 덮어쓸 때 한 부 남긴다', () => {
    const storage = createMemoryStorage({ [SAVE_KEYS.chapter1]: '{"v":1,"ways":{"fertilizer":{"at":1,"stats":[1,2,3,999]}},"last":"fertilizer"}' });
    const store = createSaveStore({ storage });
    const loaded = store.loadChapter();
    expect(loaded.status).toBe('corrupt');
    expect(loaded.record).toEqual(EMPTY_CHAPTER);
    store.saveChapter(finishChapter(EMPTY_CHAPTER, 'fertilizer', [47, 65, 50, 25], 3));
    expect(storage.data.get(SAVE_KEYS.chapter1 + CORRUPT_SUFFIX)).toContain('999');
  });

  it('없는 길·잘못된 last는 받지 않는다', () => {
    expect(validateChapter({ ways: { rice: { at: 1, stats: [1, 1, 1, 1] } }, last: null }).ok).toBe(false);
    expect(validateChapter({ ways: {}, last: 'compost' }).ok).toBe(false);
    expect(validateChapter({ ways: {}, last: null }).ok).toBe(true);
    expect(validateChapter({ ways: {}, last: null, current: { seed: 1.5, at: 1, progress: {} } }).ok).toBe(false);
  });

  it('진행 중인 저녁을 남기고 지운다', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    const progress = { phase: 'plant', way: 'compost' };
    store.saveChapter(withCurrent(EMPTY_CHAPTER, { seed: 42, progress, at: 5 }));
    expect(store.loadChapter().record.current).toEqual({ seed: 42, progress, at: 5 });
    const done = withCurrent(finishChapter(store.loadChapter().record, 'compost', [47, 54, 47, 40], 6), null);
    store.saveChapter(done);
    expect(store.loadChapter().record).toEqual({ ways: { compost: { at: 6, stats: [47, 54, 47, 40] } }, last: 'compost', current: null });
  });
});
