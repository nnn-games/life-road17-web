// 개발 빌드 전용 시험 손잡이. start.ts가 import.meta.env.DEV 블록 안에서만 동적으로 가져오므로 프로덕션 번들에는 없다(K9).
// 평가 지침 E3~E9의 고정 경로 재현·상태 해시·성능 측정에 쓴다. 게임 상태는 의도(dispatch)와 새 판 시작으로만 바꾼다.
import type { SettingsPatch } from '../save/settings.ts';
import type { RunState } from '../game/types.ts';
import type { StartRunOptions } from './app.ts';
import type { GameView, Intent } from './contracts.ts';
import type { DevContext, DevHooks, FrameProbe } from './start.ts';

/** 확률 판정값 표기. ok·+는 성공(0), fail·-·−는 실패(0.999999), 숫자는 그대로 */
export type DrawSpec = number | 'ok' | 'fail' | '+' | '-' | '−';

export interface DevNewRunInput {
  readonly seed?: number;
  readonly events?: readonly string[];
  readonly draws?: readonly DrawSpec[];
}

export function toDraw(spec: DrawSpec): number | null {
  if (typeof spec === 'number') return Number.isFinite(spec) && spec >= 0 && spec < 1 ? spec : null;
  if (spec === 'ok' || spec === '+') return 0;
  if (spec === 'fail' || spec === '-' || spec === '−') return 0.999999;
  return null;
}

export function normalizeRunInput(input: DevNewRunInput = {}): StartRunOptions {
  const seed = input.seed !== undefined && Number.isInteger(input.seed) ? input.seed >>> 0 : undefined;
  const draws = (input.draws ?? []).map(toDraw).filter((d): d is number => d !== null);
  return { seed, events: input.events && input.events.length ? [...input.events] : undefined, draws };
}

/** URL ?seed=&events=frost,hail&draws=fail. 값이 하나도 없으면 null */
export function parseRunParams(search: string): StartRunOptions | null {
  const p = new URLSearchParams(search);
  if (!p.has('seed') && !p.has('events') && !p.has('draws')) return null;
  const seedRaw = p.get('seed');
  const seed = seedRaw !== null && /^\d+$/.test(seedRaw) ? Number(seedRaw) : undefined;
  const events = (p.get('events') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const draws = (p.get('draws') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/^\d*\.?\d+$/.test(s) ? Number(s) : (s as DrawSpec)));
  return normalizeRunInput({ seed, events, draws });
}

/** 자원·이력·난수 호출 수·표시·대기 창의 해시(FNV-1a 32비트). 입력 방식별 상태 비교(E4)에 쓴다. */
export function stateHash(run: RunState | null): string {
  if (!run) return 'none';
  const body = JSON.stringify({
    seed: run.seed,
    rngCalls: run.rngCalls,
    events: run.events,
    step: run.step,
    stats: run.stats,
    flags: run.flags,
    log: run.log,
    rest: run.rest,
    work: run.work,
    pending: run.pending,
    ending: run.ending?.kind ?? null,
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) {
    h ^= body.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

interface PerfSample {
  readonly t: number;
  readonly update: number;
  readonly render: number;
}

const quantile = (values: readonly number[], q: number): number => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] ?? 0;
};

export function installDevHooks(ctx: DevContext): DevHooks {
  const urlOptions = parseRunParams(window.location.search);
  let samples: PerfSample[] = [];
  let recording = false;

  const probe: FrameProbe = {
    frame(t, update, render) {
      if (recording) samples.push({ t, update, render });
    },
  };

  const storageDump = (): Record<string, string | null> => {
    const out: Record<string, string | null> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k !== null && k.startsWith('lr17')) out[k] = localStorage.getItem(k);
      }
    } catch {
      // 저장소 접근이 막힌 환경
    }
    return out;
  };

  const api = {
    /** 현재 GameView */
    view: (): GameView => ctx.app.getView(),
    /** 앱 내부 진단(판 상태 전체, 단계, 창, 무대 대기, 최근 소리 신호) */
    state: () => ctx.app.inspect(),
    hash: (): string => stateHash(ctx.app.inspect().run),
    dispatch: (intent: Intent): void => ctx.app.dispatch(intent),
    /** 고정 시드·돌발·확률로 새 판. 일반 새 판처럼 저장하고 인물 소개(intro)로 간다. */
    newRun: (input: DevNewRunInput = {}): void => ctx.app.startRun(normalizeRunInput(input)),
    settings: (patch: SettingsPatch): void => ctx.app.dispatch({ type: 'settings/change', patch }),
    /** n프레임 뒤 resolve(큐 처리를 기다릴 때) */
    frames: (n = 2): Promise<void> =>
      new Promise((resolve) => {
        let left = Math.max(1, n);
        const step = () => (--left <= 0 ? resolve() : requestAnimationFrame(step));
        requestAnimationFrame(step);
      }),
    storage: storageDump,
    stage: {
      debug: () => ctx.stage?.getDebugState() ?? null,
      targets: () => ctx.stage?.getTargetScreenPositions() ?? [],
      anchors: () => ctx.stage?.getWindowAnchors() ?? null,
      info: () => {
        const r = ctx.renderer;
        if (!r) return null;
        const { calls, triangles, points, lines, frame } = r.info.render;
        const { geometries, textures } = r.info.memory;
        return { render: { calls, triangles, points, lines, frame }, memory: { geometries, textures }, programs: r.info.programs?.length ?? 0 };
      },
    },
    perf: {
      start(): void {
        samples = [];
        recording = true;
        ctx.setProbe(probe);
      },
      stop() {
        recording = false;
        ctx.setProbe(null);
        const intervals = samples.slice(1).map((s, i) => s.t - (samples[i] as PerfSample).t);
        const update = samples.map((s) => s.update);
        const render = samples.map((s) => s.render);
        const cpu = samples.map((s) => s.update + s.render);
        return {
          frames: samples.length,
          intervals,
          update,
          render,
          summary: {
            intervalP50: quantile(intervals, 0.5),
            intervalP95: quantile(intervals, 0.95),
            intervalMax: intervals.length ? Math.max(...intervals) : 0,
            over50ms: intervals.filter((x) => x > 50).length,
            cpuP95: quantile(cpu, 0.95),
            updateP95: quantile(update, 0.95),
            renderP95: quantile(render, 0.95),
          },
        };
      },
    },
    audio: {
      state: () => {
        const impl = ctx.audio as unknown as { getDebugState?: () => unknown };
        return { app: ctx.app.inspect().audio, impl: typeof impl.getDebugState === 'function' ? impl.getDebugState() : null };
      },
    },
  };

  (window as unknown as Record<string, unknown>).__lr17 = api;
  if (urlOptions) console.info('[LifeRoad17] 개발 빌드: 새 판 옵션', urlOptions);

  return {
    newRunOptions: () => urlOptions,
    dispose() {
      recording = false;
      ctx.setProbe(null);
      delete (window as unknown as Record<string, unknown>).__lr17;
    },
  };
}
