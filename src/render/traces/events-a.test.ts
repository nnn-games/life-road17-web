// render-events-a 흔적(3번 손·4번 서리·4번 가뭄·5번 청년) 복원 규칙.
// 같은 입력이면 같은 무대(멱등), 칸에 따라 정해진 모습(같은 칸은 확정 끝 모습, 나중 칸은 남은 물건),
// 이어하기·같은 사건 확정 직후에는 내려앉기 연출을 하지 않는다. 키트가 없으면 코드 형상으로 그린다.
import { InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { StageContext, TraceInfo, V3 } from '../api.ts';
import { rowZ } from '../onions.ts';
import droughtTraces, { PUMP_AT, REEL_REST, ROSTER_WALL } from './drought.ts';
import frostTraces, { FLEECE_STACK_AT } from './frost.ts';
import { BOOT_PRINT_PATHS, bootPrintLayers, bootPrintSpots } from './hands.ts';
import youngTraces, { NAMETAG_AT, TIMESHEET_BELOW_ROSTER, TIMESHEET_WALL, YOUTH_WAGE_AT } from './young.ts';

interface FarmLog {
  rows: Record<number, string>;
  soil: Record<number, string>;
  envSoil: string | null;
  shapes: string[];
}

function fakeStage(opts: { traces?: readonly string[]; farm?: boolean } = {}) {
  const layer = new Object3D();
  const log: FarmLog = { rows: {}, soil: {}, envSoil: null, shapes: [] };
  const animations: string[] = [];
  const farm =
    opts.farm === false
      ? null
      : {
          onions: {
            set: (r: Record<number, string>) => Object.assign(log.rows, r),
            setShape: (k: string) => void log.shapes.push(k),
            row: (i: number) => log.rows[i] ?? 'young',
            setWeeds: () => {},
          },
          setSoil: (r: Record<number, string>) => Object.assign(log.soil, r),
          setEnvSoil: (s: string) => void (log.envSoil = s),
        };
  const instance = (id: string) => {
    const o = new Object3D();
    o.name = id;
    o.userData = { id, fallback: true };
    return o;
  };
  const ctx = {
    farm,
    layer,
    traceLayer: layer,
    instant: true,
    materials: { kit: new MeshStandardMaterial() },
    own: <T>(x: T) => x,
    instance,
    add(idOrObj: string | Object3D, at?: V3, o: { rotY?: number; scale?: number; parent?: Object3D } = {}) {
      const obj = typeof idOrObj === 'string' ? instance(idOrObj) : idOrObj;
      if (at) obj.position.set(at[0], at[1], at[2]);
      if (o.rotY !== undefined) obj.rotation.y = (o.rotY * Math.PI) / 180;
      if (o.scale !== undefined) obj.scale.multiplyScalar(o.scale);
      (o.parent ?? layer).add(obj);
      return obj;
    },
    settle: async (o: Object3D) => void animations.push(`settle:${String(o.userData.id ?? o.name)}`),
    popIn: async (o: Object3D) => void animations.push(`pop:${String(o.userData.id ?? o.name)}`),
    parallel: async (...ps: unknown[]) => void (await Promise.all(ps.filter(Boolean))),
    tween: async (_s: number, apply: (k: number) => void) => apply(1),
    hasTrace: (id: string) => (opts.traces ?? []).includes(id),
  } as unknown as StageContext;
  const clear = () => {
    layer.clear();
    animations.length = 0;
    log.rows = {};
    log.soil = {};
    log.envSoil = null;
    log.shapes = [];
  };
  const objects = () => {
    const out: { id: string; pos: number[]; count?: number }[] = [];
    for (const o of layer.children) {
      out.push({
        id: String(o.userData.id ?? o.name),
        pos: o.position.toArray().map((v) => +v.toFixed(3)),
        ...((o as InstancedMesh).isInstancedMesh ? { count: (o as InstancedMesh).count } : {}),
      });
    }
    return out;
  };
  const snapshot = () => ({ log: JSON.parse(JSON.stringify(log)) as FarmLog, objects: objects() });
  return { ctx, clear, snapshot, objects, log, animations };
}

const T = (id: string, eventId: string, n: number) => ({ id, eventId, n, label: id });
const info = (slot: number, over: Partial<TraceInfo> = {}): TraceInfo => ({
  all: [],
  stageId: 'main-farm',
  slot,
  eventId: 'x',
  ending: null,
  isNew: false,
  ...over,
});

const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 1e-3);

describe('traces/drought', () => {
  it('A 같은 칸(4)은 젖은 흙과 되살아난 포기까지, 나중 칸(6)은 펌프와 관만', async () => {
    const s = fakeStage();
    await droughtTraces.apply(s.ctx, T('trace.well-pump', 'drought', 4), info(4, { eventId: 'drought' }));
    expect(s.log.envSoil).toBe('normal');
    expect(Object.values(s.log.rows)).toEqual(Array(8).fill('young'));
    expect(Object.values(s.log.soil)).toEqual(Array(8).fill('wet'));
    const ids = s.objects().map((o) => o.id);
    expect(ids).toContain('trace.well-pump');
    expect(ids).toContain('fx.pump-pipe');
    expect(ids).toContain('fx.drip-header');
    expect(near(s.objects().find((o) => o.id === 'trace.well-pump')!.pos, PUMP_AT)).toBe(true);
    s.clear();
    await droughtTraces.apply(s.ctx, T('trace.well-pump', 'drought', 4), info(6, { eventId: 'hail' }));
    expect(s.log.envSoil).toBeNull();
    expect(s.log.rows).toEqual({});
    expect(s.objects().map((o) => o.id)).toContain('trace.well-pump');
  });

  it('B 점적 호스: 8줄 / 퇴비면 5~8번 4줄, 감개는 둑 서쪽 끝', async () => {
    const s = fakeStage();
    await droughtTraces.apply(s.ctx, T('trace.drip-hose-full', 'drought', 4), info(8, { eventId: 'harvest' }));
    expect(s.objects().find((o) => o.id === 'fx.drip-line')?.count).toBe(8);
    expect(near(s.objects().find((o) => o.id === 'trace.drip-hose-full')!.pos, REEL_REST)).toBe(true);
    s.clear();
    await droughtTraces.apply(s.ctx, T('trace.drip-hose-half', 'drought', 4), info(4, { eventId: 'drought' }));
    expect(s.objects().find((o) => o.id === 'fx.drip-line')?.count).toBe(4);
    expect(Object.values(s.log.rows)).toEqual(Array(8).fill('young'));
  });

  it('C 물 순서: 같은 칸은 고랑 물과 1·2번 누런 포기, 나중 칸·결말은 창고 벽 순서표만', async () => {
    const s = fakeStage();
    await droughtTraces.apply(s.ctx, T('trace.water-schedule', 'drought', 4), info(4, { eventId: 'drought' }));
    expect(s.log.rows[1]).toBe('dry-yellow');
    expect(s.log.rows[2]).toBe('dry-yellow');
    expect(s.log.rows[3]).toBe('young');
    expect(s.log.soil[1]).toBe('cracked');
    expect(s.log.soil[8]).toBe('wet');
    expect(s.objects().find((o) => o.id === 'fx.furrow-water')?.count).toBe(7);
    s.clear();
    await droughtTraces.apply(s.ctx, T('trace.water-schedule', 'drought', 4), info(11, { ending: 'hope', eventId: null }));
    const ids = s.objects().map((o) => o.id);
    expect(ids).not.toContain('fx.furrow-water');
    expect(near(s.objects().find((o) => o.id === 'prop.water-roster')!.pos, ROSTER_WALL)).toBe(true);
  });

  it('같은 입력이면 같은 무대(멱등)이고, 주 무대가 아니면 그리지 않는다', async () => {
    const s = fakeStage();
    const traces = ['trace.well-pump', 'trace.drip-hose-full', 'trace.water-schedule'].map((id) => T(id, 'drought', 4));
    const draw = async () => {
      s.clear();
      for (const t of traces) await droughtTraces.apply(s.ctx, t, info(6, { all: traces }));
      return s.snapshot();
    };
    expect(await draw()).toEqual(await draw());
    const off = fakeStage({ farm: false });
    await droughtTraces.apply(off.ctx, traces[0]!, info(5, { stageId: 'stage.nursery' }));
    expect(off.objects()).toEqual([]);
  });

  it('새 흔적 내려앉기는 다른 사건에서 처음 보일 때만', async () => {
    const s = fakeStage();
    await droughtTraces.apply(s.ctx, T('trace.well-pump', 'drought', 4), info(4, { eventId: 'drought', isNew: true }));
    expect(s.animations).toEqual([]);
    s.clear();
    await droughtTraces.apply(s.ctx, T('trace.well-pump', 'drought', 4), info(6, { eventId: 'hail', isNew: true }));
    expect(s.animations).toEqual(['settle:trace.well-pump']);
  });
});

describe('traces/young', () => {
  it('5A 이름표 둘과 청년은 row.7·row.8 서쪽 끝에 있고 결말에도 남는다', async () => {
    const s = fakeStage();
    await youngTraces.apply(s.ctx, T('trace.youth-nametags', 'young', 5), info(11, { ending: 'hope', eventId: null }));
    const stakes = s.objects().filter((o) => o.id === 'prop.name-stake');
    expect(stakes.map((o) => o.pos)).toEqual(NAMETAG_AT.map((p) => [...p]));
    expect(stakes.map((o) => o.pos[2])).toEqual([rowZ(7), rowZ(8)]);
    expect(s.objects().some((o) => o.id === 'ch.youth')).toBe(true);
  });

  it('5C 시간표는 물 순서표가 있으면 그 아래, 결말에는 없음', async () => {
    const plain = fakeStage();
    await youngTraces.apply(plain.ctx, T('trace.wage-envelope', 'young', 5), info(6));
    expect(near(plain.objects().find((o) => o.id === 'prop.timesheet')!.pos, TIMESHEET_WALL)).toBe(true);
    expect(near(plain.objects().find((o) => o.id === 'ch.youth')!.pos, YOUTH_WAGE_AT)).toBe(true);
    const both = fakeStage({ traces: ['trace.water-schedule'] });
    await youngTraces.apply(both.ctx, T('trace.wage-envelope', 'young', 5), info(8));
    expect(near(both.objects().find((o) => o.id === 'prop.timesheet')!.pos, TIMESHEET_BELOW_ROSTER)).toBe(true);
    const end = fakeStage();
    await youngTraces.apply(end.ctx, T('trace.wage-envelope', 'young', 5), info(11, { ending: 'survive', eventId: null }));
    expect(end.objects()).toEqual([]);
  });
});

describe('traces/frost', () => {
  it('A 같은 밤(4)은 이랑 덮개 8줄, 6·8번은 접은 부직포, 9번 이후·결말은 없음', async () => {
    const s = fakeStage();
    await frostTraces.apply(s.ctx, T('trace.fleece-own-field', 'frost', 4), info(4, { eventId: 'frost' }));
    expect(s.objects().filter((o) => o.id === 'fx.fleece-cover')).toHaveLength(8);
    s.clear();
    await frostTraces.apply(s.ctx, T('trace.fleece-own-field', 'frost', 4), info(6));
    const folded = s.objects().find((o) => o.id === 'trace.fleece-own-field');
    expect(folded && near(folded.pos, FLEECE_STACK_AT)).toBe(true);
    for (const late of [info(9), info(11, { ending: 'hope', eventId: null })]) {
      s.clear();
      await frostTraces.apply(s.ctx, T('trace.fleece-own-field', 'frost', 4), late);
      expect(s.objects()).toEqual([]);
    }
  });

  it('B 같은 밤은 5~7번 언 잎끝, 나중 칸은 그 칸 포기 모양의 흉터', async () => {
    const s = fakeStage();
    await frostTraces.apply(s.ctx, T('trace.frost-bitten-tips', 'frost', 4), info(4, { eventId: 'frost' }));
    expect(s.log.rows).toEqual({ 5: 'frost-tip', 6: 'frost-tip', 7: 'frost-tip' });
    s.clear();
    await frostTraces.apply(s.ctx, T('trace.frost-bitten-tips', 'frost', 4), info(6));
    expect(s.log.shapes).toEqual(['tip-scar']);
    expect(s.log.rows).toEqual({ 5: 'tip-scar', 6: 'tip-scar', 7: 'tip-scar' });
  });

  it('C 품앗이가 있으면 장화 자국은 3C 모듈이 그린다(같은 밤 확정 직후만 1겹 더함)', async () => {
    const withPumasi = fakeStage({ traces: ['trace.pumasi-boot-prints', 'trace.fleece-four-fields'] });
    await frostTraces.apply(withPumasi.ctx, T('trace.fleece-four-fields', 'frost', 4), info(6));
    expect(withPumasi.objects().some((o) => o.id === 'trace.pumasi-boot-prints')).toBe(false);
    const alone = fakeStage({ traces: ['trace.fleece-four-fields'] });
    await frostTraces.apply(alone.ctx, T('trace.fleece-four-fields', 'frost', 4), info(6));
    expect(alone.objects().some((o) => o.id === 'trace.pumasi-boot-prints')).toBe(true);
  });
});

describe('traces/hands 장화 자국', () => {
  it('겹 수는 3C·4C·6C 흔적 수', () => {
    expect(bootPrintLayers(() => false)).toBe(0);
    expect(bootPrintLayers((id) => id === 'trace.pumasi-boot-prints')).toBe(1);
    expect(bootPrintLayers(() => true)).toBe(3);
  });

  it('자국 자리는 같은 겹이면 늘 같고(이어하기 멱등), 겹마다 어긋난다', () => {
    const a = bootPrintSpots(0);
    expect(bootPrintSpots(0)).toEqual(a);
    expect(a.length).toBeGreaterThan(10);
    const b = bootPrintSpots(1);
    expect(b[0]).not.toEqual(a[0]);
    // 모든 자국은 길 범위 안(밭 판 안)
    for (const s of [...a, ...b, ...bootPrintSpots(2)]) {
      expect(Math.abs(s.x)).toBeLessThan(8);
      expect(Math.abs(s.z)).toBeLessThan(5);
    }
    expect(BOOT_PRINT_PATHS.length).toBe(3);
  });
});
