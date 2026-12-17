// 흔적 복원: 저장된 선택에서 다시 그릴 때 같은 입력이면 같은 무대 상태(멱등)이고,
// 칸(사건 번호)에 따라 정해진 모습이 되며, 이어하기에서는 새 흔적 연출을 하지 않는다.
import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { StageContext, TraceInfo } from './api.ts';
import { barleyStageOfSlot, compostScaleOfSlot, farmBaseline, neighborWindowClosed, seasonOfSlot } from './baseline.ts';
import { barleyShape } from './onions.ts';
import { mergeTraces, newTraceKeys, traceKey } from './trace-keys.ts';
import plantTraces from './traces/plant.ts';

interface FakeFarm {
  rows: Record<number, string>;
  soil: Record<number, string>;
  barley: unknown;
  windowClosed: boolean | null;
}

/** 흔적 모듈이 쓰는 도구만 가진 가짜 무대. 그린 물체와 농장 상태를 기록한다. */
function fakeStage(traceIds: readonly string[] = []) {
  const state: FakeFarm = { rows: {}, soil: {}, barley: null, windowClosed: null };
  const layer = new Object3D();
  const animations: string[] = [];
  const farm = {
    onions: {
      setShape: (_kind: string, shape: unknown) => void (state.barley = shape),
      set: (rows: Record<number, string>) => Object.assign(state.rows, rows),
    },
    setSoil: (rows: Record<number, string>) => Object.assign(state.soil, rows),
    setWindowClosed: async (closed: boolean) => void (state.windowClosed = closed),
  };
  const ctx = {
    farm,
    add(id: string, pos: readonly [number, number, number], opts: { rotY?: number; scale?: number } = {}) {
      const o = new Object3D();
      o.name = id;
      o.position.set(pos[0], pos[1], pos[2]);
      o.scale.setScalar(opts.scale ?? 1);
      layer.add(o);
      return o;
    },
    popIn: async (o: Object3D) => void animations.push(`pop:${o.name}`),
    settle: async (o: Object3D) => void animations.push(`settle:${o.name}`),
    hasTrace: (id: string) => traceIds.includes(id),
  } as unknown as StageContext;
  /** 흔적 층 비우기(무대가 다시 그리기 전에 하는 일) */
  const clear = () => {
    layer.clear();
    animations.length = 0;
  };
  const snapshot = () => ({
    farm: JSON.parse(JSON.stringify(state)) as FakeFarm,
    objects: layer.children.map((o) => ({ name: o.name, pos: o.position.toArray(), scale: +o.scale.x.toFixed(3) })),
  });
  return { ctx, clear, snapshot, animations };
}

const T = (id: string, n = 1) => ({ id, eventId: 'plant', n, label: id });
const info = (slot: number, over: Partial<TraceInfo> = {}): TraceInfo => ({
  all: [],
  stageId: 'main-farm',
  slot,
  eventId: slot <= 10 ? 'x' : null,
  ending: null,
  isNew: false,
  ...over,
});

async function draw(stage: ReturnType<typeof fakeStage>, traces: readonly ReturnType<typeof T>[], i: TraceInfo) {
  stage.clear();
  for (const t of traces) await plantTraces.apply(stage.ctx, t, { ...i, all: traces });
}

describe('trace-keys', () => {
  it('키는 흔적 ID와 사건 번호로 만든다', () => {
    expect(traceKey(T('trace.a', 3))).toBe('trace.a@3');
  });

  it('처음 그리면 모두 새 흔적, 같은 무대에 다시 그리면 새 흔적 없음, 이어하기면 새 흔적 없음', () => {
    const traces = [T('trace.a'), T('trace.b', 2)];
    const first = newTraceKeys(traces, new Set(), false);
    expect([...first]).toEqual(['trace.a@1', 'trace.b@2']);
    expect(newTraceKeys(traces, first, false).size).toBe(0);
    expect(newTraceKeys(traces, new Set(), true).size).toBe(0);
    expect([...newTraceKeys([...traces, T('trace.c', 4)], first, false)]).toEqual(['trace.c@4']);
  });

  it('확정 흔적 합치기는 중복 없이 순서를 지킨다', () => {
    const merged = mergeTraces([T('trace.a'), T('trace.b')], [T('trace.b'), T('trace.c')]);
    expect(merged.map(traceKey)).toEqual(['trace.a@1', 'trace.b@1', 'trace.c@1']);
  });
});

describe('traces/plant 복원', () => {
  const ALL = [T('trace.fertilizer-empty-sacks'), T('trace.compost-heap'), T('trace.neighbor-window-closed'), T('trace.barley-rows')];

  it('같은 흔적·칸으로 두 번 그려도 무대 상태가 같다(멱등)', async () => {
    for (const slot of [2, 3, 5, 8, 10, 11]) {
      const stage = fakeStage();
      const i = info(slot, slot === 11 ? { ending: 'hope', eventId: null } : {});
      await draw(stage, ALL, i);
      const a = stage.snapshot();
      await draw(stage, ALL, i);
      expect(stage.snapshot(), `slot ${slot}`).toEqual(a);
    }
  });

  it('흔적마다 정해진 물체를 하나씩 둔다(두 번 그려도 쌓이지 않는다)', async () => {
    const stage = fakeStage();
    await draw(stage, ALL, info(4));
    await draw(stage, ALL, info(4));
    expect(stage.snapshot().objects.map((o) => o.name)).toEqual(['trace.fertilizer-empty-sacks', 'prop.compost']);
  });

  it('퇴비 더미는 칸에 따라 줄고, 퇴비 흙은 결말 전까지 남는다', async () => {
    const stage = fakeStage();
    await draw(stage, [T('trace.compost-heap')], info(3));
    expect(stage.snapshot().objects[0]?.scale).toBeCloseTo(0.85);
    expect(stage.snapshot().farm.soil[1]).toBe('rich');
    await draw(stage, [T('trace.compost-heap')], info(8));
    expect(stage.snapshot().objects[0]?.scale).toBeCloseTo(0.6);
  });

  it('닫힌 옆집 창: 5번까지 닫힘, 품앗이 흔적이 있으면 열림, 6번부터·결말에는 열림', async () => {
    const closedAt = async (slot: number, traceIds: string[] = [], ending = false) => {
      const stage = fakeStage(traceIds);
      await draw(stage, [T('trace.neighbor-window-closed')], info(slot, ending ? { ending: 'survive', eventId: null } : {}));
      return stage.snapshot().farm.windowClosed;
    };
    expect(await closedAt(2)).toBe(true);
    expect(await closedAt(5)).toBe(true);
    expect(await closedAt(4, ['trace.pumasi-boot-prints'])).toBe(false);
    expect(await closedAt(6)).toBe(false);
    expect(await closedAt(11, [], true)).toBe(false);
  });

  it('보리 이랑: 1~3번 이랑이 보리이고 칸별 모습(0.15 → 0.25 → 이삭 → 짚)을 따른다', async () => {
    for (const [slot, stageName] of [[2, 'short'], [4, 'tall'], [7, 'ears'], [9, 'straw']] as const) {
      const stage = fakeStage();
      await draw(stage, [T('trace.barley-rows')], info(slot));
      const snap = stage.snapshot();
      expect(snap.farm.rows).toEqual({ 1: 'barley', 2: 'barley', 3: 'barley' });
      expect(snap.farm.barley, `slot ${slot}`).toEqual(barleyShape(stageName));
    }
  });

  it('결말에서 보리 이랑은 갈아엎은 검은 흙이 된다', async () => {
    const stage = fakeStage();
    await draw(stage, [T('trace.barley-rows')], info(11, { ending: 'hope', eventId: null }));
    expect(stage.snapshot().farm.soil).toEqual({ 1: 'rich', 2: 'rich', 3: 'rich' });
    expect(stage.snapshot().farm.rows).toEqual({});
  });

  it('확정 연출이 직접 보여 준 흔적은 다시 움직이지 않고, 나중에 처음 보이는 흔적만 내려앉는다', async () => {
    const atConfirm = fakeStage();
    await plantTraces.apply(atConfirm.ctx, T('trace.fertilizer-empty-sacks'), info(1, { eventId: 'plant', isNew: true }));
    expect(atConfirm.animations).toEqual(['pop:trace.fertilizer-empty-sacks']);
    const later = fakeStage();
    await plantTraces.apply(later.ctx, T('trace.fertilizer-empty-sacks'), info(2, { eventId: 'price', isNew: true }));
    expect(later.animations).toEqual(['settle:trace.fertilizer-empty-sacks']);
    const restored = fakeStage();
    await plantTraces.apply(restored.ctx, T('trace.fertilizer-empty-sacks'), info(2, { eventId: 'price', isNew: false }));
    expect(restored.animations).toEqual([]);
  });
});

describe('baseline(사건별 주 무대 기본 상태)', () => {
  it('칸별 계절', () => {
    expect([1, 2, 3, 4, 5, 6, 9, 10].map(seasonOfSlot)).toEqual(['autumn', 'autumn', 'winter', 'spring', 'spring', 'summer', 'summer', 'autumn']);
  });

  it('보리·퇴비·창 규칙', () => {
    expect(barleyStageOfSlot(1)).toBe('short');
    expect(compostScaleOfSlot(1)).toBe(1);
    expect(compostScaleOfSlot(3)).toBeCloseTo(0.85);
    expect(compostScaleOfSlot(8)).toBeCloseTo(0.6);
    expect(neighborWindowClosed(5, false)).toBe(true);
    expect(neighborWindowClosed(5, true)).toBe(false);
    expect(neighborWindowClosed(6, false)).toBe(false);
  });

  it('주 무대 사건은 모두 기본 상태를 가지며, 1번은 빈 가을 밭과 가득 찬 모종 상자다', () => {
    for (const id of ['plant', 'hands', 'frost', 'drought', 'hail', 'blight', 'harvest']) expect(farmBaseline(id), id).toBeDefined();
    expect(farmBaseline('plant')).toMatchObject({ season: 'autumn', onions: 'none', trays: 'full' });
    expect(farmBaseline('blight').rows).toMatchObject({ 5: 'blight', 6: 'blight' });
  });
});
