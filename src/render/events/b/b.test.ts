// render-events-b(6~10번 사건·일쉼 창·결말) 단위 시험.
// 흔적은 같은 입력에 같은 결과(멱등)이고 칸·결말에 따라 그릴지가 정해진다. 무대 자리 상수와 판 기록 도우미도 확인한다.
import { BoxGeometry, type InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { StageEventView } from '../../../app/contracts.ts';
import { STORY02_TRACES } from '../../../data/story02-traces.ts';
import type { TraceView } from '../../../game/traces.ts';
import type { StageContext, TraceInfo } from '../../api.ts';
import { EVENT_STAGE } from '../../api.ts';
import { stageRegistry } from '../../registry.ts';
import blightTraces, { BLIGHT_SACKS } from '../../traces/blight.ts';
import hailTraces from '../../traces/hail.ts';
import harvestTraces from '../../traces/harvest.ts';
import seedTraces from '../../traces/seed.ts';
import solarTraces from '../../traces/solar.ts';
import sortingTraces from '../../traces/sorting.ts';
import restWindow from '../../windows/rest.ts';
import workWindow from '../../windows/work.ts';
import { PLOW_PASSES, TIRE_Z } from '../harvest.ts';
import { didWork, EAST_HALF, endingLook, enteredWith, hasFlag, SPOT, traceSlot } from './spots.ts';

const MINE = ['hail', 'blight', 'sorting', 'harvest', 'solar', 'seed'] as const;

interface FarmLog {
  rows: Record<number, string>;
  soil: Record<number, string>;
  removed: string[];
  weeds: number | null;
}

/** 흔적 모듈이 쓰는 도구만 가진 가짜 주 무대. 놓은 물체와 밭 상태를 기록한다. */
function fakeStage(traceIds: readonly string[] = [], rows: Record<number, string> = {}) {
  const log: FarmLog = { rows: { ...rows }, soil: {}, removed: [], weeds: null };
  const traceLayer = new Object3D();
  const stageRoot = new Object3D();
  stageRoot.add(traceLayer);
  const animations: string[] = [];
  const farm = {
    onions: {
      row: (r: number) => log.rows[r] ?? 'grown',
      set: (s: Record<number, string>) => Object.assign(log.rows, s),
      removeRange: (r: number, a: number, b: number) => log.removed.push(`${r}:${a.toFixed(2)}:${b.toFixed(2)}`),
      setWeeds: (k: number) => void (log.weeds = k),
      setShape: () => {},
    },
    setSoil: (s: Record<number, string>) => Object.assign(log.soil, s),
    node: () => null,
  };
  // 같은 ID의 소품은 기하·재질을 함께 쓰는 메시 하나를 가진다(에셋 캐시 복제와 같다). 묶음 그리기 시험에 쓴다.
  const shared = new Map<string, Mesh>();
  const instance = (id: string) => {
    const o = new Object3D();
    o.name = id;
    o.userData.id = id;
    let tpl = shared.get(id);
    if (!tpl) {
      tpl = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial());
      tpl.name = `${id}:mesh`;
      shared.set(id, tpl);
    }
    o.add(tpl.clone());
    return o;
  };
  const ctx = {
    farm,
    traceLayer,
    layer: traceLayer,
    stageRoot,
    materials: { kit: new MeshStandardMaterial(), kitDouble: new MeshStandardMaterial() },
    instance,
    add(id: string | Object3D, at?: readonly [number, number, number], opts: { rotY?: number; scale?: number; parent?: Object3D } = {}) {
      const o = typeof id === 'string' ? instance(id) : id;
      if (at) o.position.set(at[0], at[1], at[2]);
      if (opts.rotY !== undefined) o.rotation.y = (opts.rotY * Math.PI) / 180;
      if (opts.scale !== undefined) o.scale.multiplyScalar(opts.scale);
      (opts.parent ?? traceLayer).add(o);
      return o;
    },
    own: <T,>(r: T) => r,
    popIn: async (o: Object3D) => void animations.push(`pop:${o.name}`),
    settle: async (o: Object3D) => void animations.push(`settle:${o.name}`),
    hasTrace: (id: string) => traceIds.includes(id),
    signal: () => {},
    wait: async () => {},
    tween: async (_s: number, apply: (k: number) => void) => apply(1),
    emit: () => {},
  } as unknown as StageContext;
  const snapshot = () => {
    const objects: string[] = [];
    traceLayer.traverse((o) => {
      if (o === traceLayer) return;
      // 묶어 그린 더미는 이름×개수로 적는다.
      if ((o as InstancedMesh).isInstancedMesh) objects.push(`${o.name}×${(o as InstancedMesh).count}`);
      else objects.push(`${o.name}@${o.position.toArray().map((v) => v.toFixed(3)).join(',')}`);
    });
    return { log: JSON.parse(JSON.stringify(log)) as FarmLog, objects };
  };
  const clear = () => {
    traceLayer.clear();
    animations.length = 0;
    log.removed.length = 0;
  };
  return { ctx, snapshot, clear, animations, traceLayer, log };
}

const T = (id: string, eventId: string, n: number): TraceView => ({ id, eventId, n, label: id });
const info = (slot: number, over: Partial<TraceInfo> = {}): TraceInfo => ({
  all: [],
  stageId: 'main-farm',
  slot,
  eventId: slot <= 10 ? 'x' : null,
  ending: null,
  isNew: false,
  ...over,
});

type TraceModule = typeof hailTraces;

async function drawTwice(mod: TraceModule, traces: readonly TraceView[], i: TraceInfo, has: readonly string[] = []) {
  const stage = fakeStage([...traces.map((t) => t.id), ...has]);
  const run = async () => {
    stage.clear();
    for (const t of traces) await mod.apply(stage.ctx, t, { ...i, all: traces });
    return stage.snapshot();
  };
  const a = await run();
  const b = await run();
  return { a, b, stage };
}

describe('spots: 판 기록 도우미', () => {
  const view = (over: Partial<StageEventView['run']> = {}, eventId = 'harvest') =>
    ({ eventId, run: { flags: [], recent: [], log: [], ...over } }) as unknown as StageEventView;

  it('enteredWith는 이번 사건의 진입 기록만 본다', () => {
    const v = view({ recent: [{ kind: 'enter', flag: 'contract', eventId: 'harvest' }] as never });
    expect(enteredWith(v, 'contract')).toBe(true);
    expect(enteredWith(view({ recent: [{ kind: 'enter', flag: 'contract', eventId: 'hands' }] as never }), 'contract')).toBe(false);
    expect(enteredWith(null, 'contract')).toBe(false);
  });

  it('hasFlag·didWork', () => {
    expect(hasFlag(view({ flags: ['pumasi'] }), 'pumasi')).toBe(true);
    expect(hasFlag(view(), 'pumasi')).toBe(false);
    expect(didWork(view({ log: [{ kind: 'work' }] as never }))).toBe(true);
    expect(didWork(view({ log: [{ kind: 'choice' }] as never }))).toBe(false);
  });

  it('멈춘 길은 마지막 흔적의 사건 칸을, 다른 결말은 결말 모습을 쓴다', () => {
    const all = [T('trace.a', 'hail', 6), T('trace.b', 'harvest', 8)];
    expect(traceSlot(info(11, { ending: 'broken', all }))).toBe(8);
    expect(traceSlot(info(11, { ending: 'hope', all }))).toBe(11);
    expect(traceSlot(info(8, { all }))).toBe(8);
    expect(endingLook(info(11, { ending: 'hope' }))).toBe(true);
    expect(endingLook(info(11, { ending: 'secret' }))).toBe(true);
    expect(endingLook(info(11, { ending: 'broken' }))).toBe(false);
    expect(endingLook(info(8))).toBe(false);
  });

  it('경계 말뚝 10개는 동쪽 절반 둘레에 있다', () => {
    expect(SPOT.stakes).toHaveLength(10);
    for (const [x] of SPOT.stakes) {
      expect(x).toBeGreaterThanOrEqual(EAST_HALF.x0 - 1e-6);
      expect(x).toBeLessThanOrEqual(EAST_HALF.x1);
    }
  });

  it('트랙터 두 번이 이랑 여덟을 모두 지나고 바퀴 골은 지나간 중심 양쪽에 있다', () => {
    expect([...PLOW_PASSES[0].rows, ...PLOW_PASSES[1].rows].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(TIRE_Z).toHaveLength(4);
    expect(TIRE_Z[0] + TIRE_Z[1]).toBeCloseTo(PLOW_PASSES[0].z * 2, 5);
    expect(TIRE_Z[2] + TIRE_Z[3]).toBeCloseTo(PLOW_PASSES[1].z * 2, 5);
  });
});

describe('등록: 6~10번 사건·흔적·창·결말', () => {
  const reg = stageRegistry();

  it('사건 모듈이 무대 배정과 맞는다', () => {
    for (const id of MINE) {
      const m = reg.events.get(id);
      expect(m, id).toBeDefined();
      expect(m?.stage, id).toBe(EVENT_STAGE[id]);
    }
  });

  it('6~10번 흔적 규칙이 모두 그리는 모듈을 갖는다', () => {
    const ids = STORY02_TRACES.filter((t) => (MINE as readonly string[]).includes(t.eventId)).map((t) => t.id);
    expect(ids.length).toBe(21);
    for (const id of ids) expect(reg.traces.has(id), id).toBe(true);
  });

  it('일·쉼 창과 결말 모듈, 소형 무대가 등록된다', () => {
    expect(reg.windows.has('work')).toBe(true);
    expect(reg.windows.has('rest')).toBe(true);
    expect(reg.ending).not.toBeNull();
    for (const s of ['stage.meeting', 'stage.counsel', 'stage.office', 'stage.sort', 'stage.processing']) expect(reg.stages.has(s), s).toBe(true);
    expect(reg.problems).toEqual([]);
  });
});

describe('흔적 멱등(같은 입력 → 같은 무대)', () => {
  it('6 우박: 8번 장면에서 잎 더미·서류·지도, 결말에는 잎 더미가 없다', async () => {
    const traces = [T('trace.trimmed-leaves', 'hail', 6), T('trace.claim-papers', 'hail', 6), T('trace.damage-map', 'hail', 6)];
    // 장화 자국은 3C 흔적이 있으면 hands 모듈이 그리므로 여기서는 그리지 않는다.
    const { a, b } = await drawTwice(hailTraces, traces, info(8), ['trace.pumasi-boot-prints']);
    expect(a).toEqual(b);
    expect(a.objects.filter((o) => o.startsWith('prop.leaf-pile@'))).toHaveLength(1);
    const end = await drawTwice(hailTraces, traces, info(11, { ending: 'hope' }), ['trace.pumasi-boot-prints']);
    expect(end.a).toEqual(end.b);
    expect(end.a.objects.some((o) => o.startsWith('prop.leaf-pile'))).toBe(false);
    expect(end.a.objects.some((o) => o.startsWith('prop.neighbor-map'))).toBe(true);
  });

  it('6 병해: 자루 일곱/셋, 결말 열에는 없다', async () => {
    for (const [id, n] of [['trace.blight-sacks-seven', 7], ['trace.blight-sacks-three', 3]] as const) {
      expect(BLIGHT_SACKS[id]?.count).toBe(n);
      const { a, b } = await drawTwice(blightTraces, [T(id, 'blight', 6)], info(8));
      expect(a).toEqual(b);
      expect(a.objects.filter((o) => o.startsWith('prop.collect-sack@'))).toHaveLength(n);
      const end = await drawTwice(blightTraces, [T(id, 'blight', 6)], info(11, { ending: 'survive' }));
      expect(end.a.objects).toEqual([]);
    }
  });

  it('7 회의: 마을 띠 자루는 결말까지, 개인 상자·명단은 8번 장면까지', async () => {
    const traces = [T('trace.coop-sorter', 'sorting', 7)];
    const s8 = await drawTwice(sortingTraces, traces, info(8));
    expect(s8.a).toEqual(s8.b);
    // 자루 셋·띠 셋은 각각 한 번에 그린다(InstancedMesh).
    expect(s8.a.objects).toContain('prop.coop-band:mesh×3');
    expect(s8.a.objects).toContain('prop.onion-sack:mesh×3');
    expect(s8.a.objects.some((o) => o.startsWith('prop.onion-sack@'))).toBe(false);
    const end = await drawTwice(sortingTraces, traces, info(11, { ending: 'hope' }));
    expect(end.a.objects).toContain('prop.onion-sack:mesh×3');
    const priv = await drawTwice(sortingTraces, [T('trace.private-crates', 'sorting', 7)], info(11, { ending: 'hope' }));
    expect(priv.a.objects).toEqual([]);
    const priv8 = await drawTwice(sortingTraces, [T('trace.private-crates', 'sorting', 7)], info(8));
    expect(priv8.a.objects).toContain('prop.onion-box:mesh×3');
  });

  it('8 갈아엎기: 이랑은 비고 묻힌 흙, 바퀴 골 넷(보리 이랑은 그대로)', async () => {
    const stage = fakeStage([], { 1: 'barley', 2: 'barley', 3: 'barley' });
    const t = T('trace.plowed-under-rows', 'harvest', 8);
    await harvestTraces.apply(stage.ctx, t, info(8, { all: [t] }));
    const first = stage.snapshot();
    stage.clear();
    await harvestTraces.apply(stage.ctx, t, info(8, { all: [t] }));
    expect(stage.snapshot()).toEqual(first);
    expect(first.log.rows[1]).toBe('barley');
    for (const r of [4, 5, 6, 7, 8]) {
      expect(first.log.rows[r]).toBe('none');
      expect(first.log.soil[r]).toBe('buried');
    }
    expect(first.log.soil[1]).toBeUndefined();
    expect(first.objects).toContain('fx.tire-strip×4');
  });

  it('8 가공: 솥·병 여섯, 직거래(2B) 판은 꾸러미 다섯', async () => {
    const t = T('trace.processing-pots', 'harvest', 8);
    const plain = await drawTwice(harvestTraces, [t], info(11, { ending: 'hope' }));
    expect(plain.a).toEqual(plain.b);
    expect(plain.a.objects).toContain('prop.jar:mesh×6');
    expect(plain.a.objects.some((o) => o.startsWith('prop.parcel-box'))).toBe(false);
    const box = await drawTwice(harvestTraces, [t], info(11, { ending: 'hope' }), ['trace.ledger-customer-addresses']);
    expect(box.a.objects).toContain('prop.parcel-box:mesh×5');
  });

  it('9 태양광: 소형 무대(9번)에는 그리지 않고, 결말에 말뚝 10개와 동쪽 절반 빈 흙', async () => {
    const traces = [T('trace.boundary-stakes', 'solar', 9), T('trace.returned-card', 'solar', 9)];
    const s9 = await drawTwice(solarTraces, traces, info(9));
    expect(s9.a.objects).toEqual([]);
    const end = await drawTwice(solarTraces, traces, info(11, { ending: 'broken', all: traces }));
    expect(end.a).toEqual(end.b);
    expect(end.a.objects).toContain('prop.boundary-stake:mesh×10');
    expect(end.a.log.removed).toHaveLength(8);
  });

  it('10 씨앗: 결말에 봉투·상자 넷·맡긴 세 이랑(모종과 끈)', async () => {
    const traces = [T('trace.seed-envelopes', 'seed', 10), T('trace.seed-company-boxes', 'seed', 10), T('trace.entrusted-rows', 'seed', 10)];
    const end = await drawTwice(seedTraces, traces, info(11, { ending: 'survive', all: traces }));
    expect(end.a).toEqual(end.b);
    expect(end.a.objects).toContain('prop.seed-company-box:mesh×4');
    expect(end.a.objects).toContain('prop.lend-string:mesh×3');
    for (const r of [4, 5, 6]) expect(end.a.log.rows[r]).toBe('seedling');
    const s10 = await drawTwice(seedTraces, traces, info(10));
    expect(s10.a.objects).toEqual([]);
  });

  it('같은 사건 확정 직후(isNew)는 나타나기, 나중 사건에서 처음 보이면 내려앉기', async () => {
    const t = T('trace.private-crates', 'sorting', 7);
    const later = fakeStage();
    await sortingTraces.apply(later.ctx, t, info(8, { isNew: true, eventId: 'harvest', all: [t] }));
    expect(later.animations.filter((a) => a.startsWith('settle:'))).toHaveLength(3);
    const resumed = fakeStage();
    await sortingTraces.apply(resumed.ctx, t, info(8, { isNew: false, eventId: 'harvest', all: [t] }));
    expect(resumed.animations).toEqual([]);
  });
});

describe('일·쉼 창: 열리지 않았으면 기준 위치가 없다(놀이는 고정 배치로 대체)', () => {
  it('anchors는 모두 null', () => {
    const ctx = {} as StageContext;
    expect(workWindow.anchors?.(ctx)).toEqual({ sack: null, crate: null, table: null, sky: null });
    expect(restWindow.anchors?.(ctx)).toEqual({ sack: null, crate: null, table: null, sky: null });
  });
});
