import { describe, expect, it } from 'vitest';
import { actions, can, type ChapterAction, type ChapterState, COMPOST_SPOTS_PER_LOAD, committed, goals, INITIAL, parseState, PLANT_ROWS, reduce, TEND_ROWS, WAYS, type Way } from './progress.ts';

/** 순서와 무관한 목록은 정렬해 같은 상태로 본다. */
const key = (s: ChapterState) =>
  JSON.stringify({ ...s, seen: [...s.seen].sort(), shown: [...s.shown].sort(), tended: [...s.tended].sort(), planted: [...s.planted].sort() });
/** 펼칠 행동. 단서는 서로 독립이라 하나만, 대화는 한 번만 펼쳐 상태 수를 줄인다. */
const branch = (s: ChapterState) => actions(s).filter((a) => (a.type !== 'inspect' || a.clue === 'sheet') && (a.type !== 'talk-neighbor' || s.talks < 1));

/** 처음 상태에서 갈 수 있는 모든 상태(행동 순서를 전부 펼친다) */
function explore(): Map<string, ChapterState> {
  const seen = new Map<string, ChapterState>([[key(INITIAL), INITIAL]]);
  const queue = [INITIAL];
  while (queue.length) {
    const s = queue.shift()!;
    for (const a of branch(s)) {
      const n = reduce(s, a)!;
      const k = key(n);
      if (!seen.has(k)) {
        seen.set(k, n);
        queue.push(n);
      }
    }
  }
  return seen;
}

const play = (steps: readonly ChapterAction[], from: ChapterState = INITIAL) =>
  steps.reduce<ChapterState>((s, a) => {
    const n = reduce(s, a);
    if (!n) throw new Error(`할 수 없는 행동: ${JSON.stringify(a)} @ ${key(s)}`);
    return n;
  }, from);

function route(way: Way): ChapterAction[] {
  const tend = TEND_ROWS[way].flatMap((_, spot): ChapterAction[] =>
    way === 'compost' && spot % COMPOST_SPOTS_PER_LOAD === 0 ? [{ type: 'pick', way }, { type: 'tend', spot }] : [{ type: 'tend', spot }],
  );
  const start: ChapterAction[] = way === 'compost' ? [{ type: 'pick', way }, { type: 'mix' }] : [{ type: 'pick', way }];
  return [
    { type: 'touch-soil' },
    ...start,
    ...tend,
    ...PLANT_ROWS[way].flatMap((_, spot): ChapterAction[] => [{ type: 'take-tray' }, { type: 'plant', spot }]),
    { type: 'take-letter' },
    { type: 'write-ledger' },
  ];
}

describe('1장 진행', () => {
  it('세 길 모두 끝까지 간다', () => {
    for (const way of WAYS) {
      const end = play(route(way));
      expect(end.phase).toBe('done');
      expect(end.way).toBe(way);
      expect(end.windowShut).toBe(way === 'compost');
    }
  });

  it('어느 상태에서도 끝으로 가는 길이 있다(막힘 없음)', () => {
    const all = explore();
    expect(all.size).toBeGreaterThan(100);
    // 끝 상태에서 거꾸로 닿을 수 있는 상태를 모은다.
    const edges = new Map<string, string[]>();
    for (const [k, s] of all) for (const a of branch(s)) {
      const n = reduce(s, a)!;
      const nk = key(n);
      if (!edges.has(nk)) edges.set(nk, []);
      edges.get(nk)!.push(k);
    }
    const good = new Set([...all].filter(([, s]) => s.phase === 'done').map(([k]) => k));
    const queue = [...good];
    while (queue.length) for (const p of edges.get(queue.shift()!) ?? []) if (!good.has(p)) (good.add(p), queue.push(p));
    const stuck = [...all.keys()].filter((k) => !good.has(k));
    expect(stuck).toEqual([]);
    // 끝나지 않은 상태에는 늘 진행 표식이 하나 이상 있다.
    for (const s of all.values()) if (s.phase !== 'done') expect(goals(s).length, key(s)).toBeGreaterThan(0);
  });

  it('끝난 판의 길은 셋 중 하나이고, 끝까지 간 판은 확정돼 있다', () => {
    for (const s of explore().values()) if (s.phase === 'done') {
      expect(WAYS).toContain(s.way);
      expect(committed(s)).toBe(true);
    }
  });

  it('첫 밭일 전에는 내려놓고 다른 길을 고를 수 있고, 그 뒤에는 바꿀 수 없다', () => {
    const holding = play([{ type: 'touch-soil' }, { type: 'pick', way: 'fertilizer' }]);
    const back = play([{ type: 'put-back' }, { type: 'pick', way: 'barley' }], holding);
    expect(back.way).toBe('barley');
    const worked = play([{ type: 'tend', spot: 0 }], holding);
    expect(can(worked, { type: 'put-back' })).toBe(false);
    expect(can(worked, { type: 'pick', way: 'barley' })).toBe(false);
    expect(can(worked, { type: 'mix' })).toBe(false);
  });

  it('퇴비는 쇠스랑을 들어 보고(미리보기) 섞어야 확정되며, 한 짐에 두 자리씩 나른다', () => {
    const fork = play([{ type: 'touch-soil' }, { type: 'pick', way: 'compost' }]);
    expect(committed(fork)).toBe(false);
    expect(can(fork, { type: 'tend', spot: 0 })).toBe(false);
    expect(play([{ type: 'put-back' }], fork).way).toBeNull();
    const mixed = play([{ type: 'mix' }], fork);
    expect(mixed.carrying).toBeNull();
    expect(committed(mixed)).toBe(true);
    const half = play([{ type: 'pick', way: 'compost' }, { type: 'tend', spot: 2 }], mixed);
    expect(half.carrying).toBe('compost');
    const one = play([{ type: 'tend', spot: 1 }], half);
    expect(one.carrying).toBeNull();
    expect(can(one, { type: 'tend', spot: 0 })).toBe(false);
    expect(can(one, { type: 'pick', way: 'compost' })).toBe(true);
    // 이어 하기로 짐을 내려놓은 채 시작해도 다시 지고 남은 자리를 덮을 수 있다.
    const resumed = parseState(JSON.parse(JSON.stringify(half)));
    expect(resumed?.carrying).toBeNull();
    expect(can(resumed!, { type: 'pick', way: 'compost' })).toBe(true);
    expect(can(one, { type: 'pick', way: 'fertilizer' })).toBe(false);
  });

  it('창문은 퇴비 세 자리째에 닫히고, 그 뒤에는 이웃과 말할 수 없다', () => {
    let s = play([{ type: 'touch-soil' }, { type: 'pick', way: 'compost' }, { type: 'mix' }]);
    for (let spot = 0; spot < 3; spot++) {
      expect(s.windowShut).toBe(false);
      s = play([...(s.carrying ? [] : [{ type: 'pick', way: 'compost' } as const]), { type: 'tend', spot }], s);
    }
    expect(s.windowShut).toBe(true);
    expect(can(s, { type: 'talk-neighbor' })).toBe(false);
  });

  it('이웃에게 보여 준 짐을 기억한다', () => {
    const s = play([{ type: 'touch-soil' }, { type: 'pick', way: 'barley' }, { type: 'talk-neighbor' }, { type: 'talk-neighbor' }]);
    expect(s.shown).toEqual(['barley']);
    expect(s.talks).toBe(2);
  });

  it('둘러보기는 한 번씩, 짐을 든 채로는 하지 않는다', () => {
    const s = play([{ type: 'inspect', clue: 'sheet' }]);
    expect(can(s, { type: 'inspect', clue: 'sheet' })).toBe(false);
    const holding = play([{ type: 'touch-soil' }, { type: 'pick', way: 'fertilizer' }], s);
    expect(can(holding, { type: 'inspect', clue: 'cold' })).toBe(false);
  });
});

describe('저장한 진행 읽기', () => {
  it('확정 뒤 모든 상태를 저장했다가 그대로 읽는다(짐은 내려놓는다)', () => {
    let n = 0;
    for (const s of explore().values()) {
      if (!committed(s)) {
        expect(parseState(JSON.parse(JSON.stringify(s)))).toBeNull();
        continue;
      }
      const back = parseState(JSON.parse(JSON.stringify(s)));
      expect(back, key(s)).not.toBeNull();
      expect(key(back!)).toBe(key({ ...s, carrying: null }));
      n++;
    }
    expect(n).toBeGreaterThan(20);
  });

  it('앞뒤가 맞지 않는 값은 받지 않는다', () => {
    const done = play(route('barley'));
    expect(parseState({ ...done, tended: [0, 1] })).toBeNull();
    expect(parseState({ ...done, way: 'rice' })).toBeNull();
    expect(parseState({ ...done, windowShut: true })).toBeNull();
    expect(parseState({ ...done, planted: [0, 0] })).toBeNull();
    expect(parseState({ ...done, letter: false })).toBeNull();
    expect(parseState(null)).toBeNull();
    expect(parseState(done)).not.toBeNull();
  });
});
