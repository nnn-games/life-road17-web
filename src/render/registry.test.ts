import { describe, expect, it } from 'vitest';
import { STORY02 } from '../data/story02.ts';
import { STORY02_TRACES } from '../data/story02-traces.ts';
import { EVENT_STAGE } from './api.ts';
import { buildRegistry, stageRegistry } from './registry.ts';

const ev = (id: string) => ({ kind: 'event', id, stage: 'main-farm', assets: [], setup: () => [], enter: async () => {}, preview: async () => {}, confirm: async () => {} });
const tr = (...ids: string[]) => ({ kind: 'trace', ids, apply: () => {} });

describe('buildRegistry', () => {
  it('기본 내보내기(하나 또는 배열)를 종류별로 모은다', () => {
    const r = buildRegistry(
      { './events/a.ts': { default: ev('a') }, './events/b.ts': { default: [ev('b'), tr('trace.b')] } },
      { './traces/x.ts': { default: tr('trace.x', 'trace.y') } },
      { './stages/s.ts': { default: { kind: 'stage', id: 'stage.s', assets: [], build: () => null } } },
    );
    expect([...r.events.keys()].sort()).toEqual(['a', 'b']);
    expect([...r.traces.keys()].sort()).toEqual(['trace.b', 'trace.x', 'trace.y']);
    expect(r.stages.has('stage.s')).toBe(true);
    expect(r.problems).toEqual([]);
  });

  it('중복은 경로 순서상 앞의 것을 쓰고 문제로 남긴다', () => {
    const r = buildRegistry({ './events/b.ts': { default: ev('dup') }, './events/a.ts': { default: ev('dup') } });
    expect(r.events.size).toBe(1);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain('./events/b.ts');
  });

  it('도우미 파일(기본 내보내기 없음)은 조용히 넘기고, 연출 모듈이 아닌 기본 내보내기는 문제로 남긴다', () => {
    const r = buildRegistry({ './events/helper.ts': { util: 1 }, './events/bad.ts': { default: { foo: 1 } } });
    expect(r.events.size).toBe(0);
    expect(r.problems).toEqual(['./events/bad.ts: 기본 내보내기가 연출 모듈이 아님']);
  });
});

describe('stageRegistry(저장소 자동 등록, Vitest에서도 import.meta.glob이 펼쳐진다)', () => {
  const reg = stageRegistry();

  it('문제 없이 등록된다', () => {
    expect(reg.problems).toEqual([]);
  });

  it('1번 사건 plant가 등록되어 있다', () => {
    const plant = reg.events.get('plant');
    expect(plant).toBeDefined();
    expect(plant?.stage).toBe('main-farm');
    for (const fn of ['setup', 'enter', 'preview', 'confirm'] as const) expect(typeof plant?.[fn]).toBe('function');
  });

  it('1번 사건의 흔적 규칙(data/story02-traces.ts)이 모두 그리는 모듈을 갖는다', () => {
    const ids = STORY02_TRACES.filter((t) => t.eventId === 'plant').map((t) => t.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(reg.traces.has(id), id).toBe(true);
  });

  it('등록된 사건은 모두 원고의 사건 ID이고 무대가 맞으며, 등록된 흔적은 모두 데이터의 흔적 ID다', () => {
    const eventIds = new Set(STORY02.events.map((e) => e.id));
    const traceIds = new Set(STORY02_TRACES.map((t) => t.id));
    for (const [id, m] of reg.events) {
      expect(eventIds.has(id), id).toBe(true);
      expect(m.stage, id).toBe(EVENT_STAGE[id]);
    }
    for (const id of reg.traces.keys()) expect(traceIds.has(id), id).toBe(true);
  });

  it('원고의 모든 사건이 무대 배정(EVENT_STAGE)을 갖는다(모듈이 없으면 기본 연출로 대체)', () => {
    for (const e of STORY02.events) expect(EVENT_STAGE[e.id], e.id).toBeDefined();
  });

  it('시험 파일(*.test.ts)은 등록 대상에서 빠진다', () => {
    // 이 파일 자체가 import되지 않았다는 간접 확인: 등록부 문제 목록에 test 경로가 없다
    expect(reg.problems.some((p) => p.includes('.test.ts'))).toBe(false);
  });
});
