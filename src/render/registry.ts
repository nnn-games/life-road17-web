// 연출 모듈 자동 등록. events/·traces/·stages/·windows/ 폴더의 *.ts 기본 내보내기(모듈 하나 또는 배열)를 모은다.
// 새 사건·흔적은 파일만 더하면 된다(공용 파일 수정 없음). Vite와 Vitest 모두 import.meta.glob을 빌드 때 펼친다.
import type {
  StageEndingModule,
  StageEventModule,
  StageModule,
  StageSetModule,
  StageShowModule,
  StageTraceModule,
  StageWindowModule,
} from './api.ts';

export interface Registry {
  readonly events: ReadonlyMap<string, StageEventModule>;
  /** 흔적 ID → 모듈 */
  readonly traces: ReadonlyMap<string, StageTraceModule>;
  readonly stages: ReadonlyMap<string, StageSetModule>;
  readonly windows: ReadonlyMap<string, StageWindowModule>;
  readonly ending: StageEndingModule | null;
  readonly title: StageShowModule | null;
  readonly intro: StageShowModule | null;
  /** 등록 중 무시한 항목(경로와 이유) */
  readonly problems: readonly string[];
}

function isModule(v: unknown): v is StageModule {
  return !!v && typeof v === 'object' && typeof (v as { kind?: unknown }).kind === 'string';
}

/** glob 결과(경로 → 모듈 네임스페이스)를 등록부로. 순수 함수라 시험한다. */
export function buildRegistry(...sources: readonly Record<string, unknown>[]): Registry {
  const events = new Map<string, StageEventModule>();
  const traces = new Map<string, StageTraceModule>();
  const stages = new Map<string, StageSetModule>();
  const windows = new Map<string, StageWindowModule>();
  let ending: StageEndingModule | null = null;
  let title: StageShowModule | null = null;
  let intro: StageShowModule | null = null;
  const problems: string[] = [];
  const paths = sources.flatMap((s) => Object.keys(s).sort().map((p) => [p, s[p]] as const));
  for (const [path, ns] of paths) {
    const value = (ns as { default?: unknown } | undefined)?.default;
    const list = Array.isArray(value) ? value : [value];
    let any = false;
    for (const m of list) {
      if (!isModule(m)) continue;
      any = true;
      switch (m.kind) {
        case 'event':
          if (events.has(m.id)) problems.push(`${path}: 사건 ${m.id} 중복(앞의 것을 씀)`);
          else events.set(m.id, m);
          break;
        case 'trace':
          for (const id of m.ids) {
            if (traces.has(id)) problems.push(`${path}: 흔적 ${id} 중복(앞의 것을 씀)`);
            else traces.set(id, m);
          }
          break;
        case 'stage':
          if (stages.has(m.id)) problems.push(`${path}: 무대 ${m.id} 중복`);
          else stages.set(m.id, m);
          break;
        case 'window':
          if (windows.has(m.window)) problems.push(`${path}: 창 ${m.window} 중복`);
          else windows.set(m.window, m);
          break;
        case 'ending':
          if (ending) problems.push(`${path}: 결말 모듈 중복`);
          else ending = m;
          break;
        case 'title':
          title ??= m;
          break;
        case 'intro':
          intro ??= m;
          break;
      }
    }
    // 도우미 파일(기본 내보내기 없음)은 조용히 넘어간다.
    if (!any && value !== undefined) problems.push(`${path}: 기본 내보내기가 연출 모듈이 아님`);
  }
  return { events, traces, stages, windows, ending, title, intro, problems };
}

let cached: Registry | null = null;

/** 저장소의 연출 모듈 전체 */
export function stageRegistry(): Registry {
  if (cached) return cached;
  cached = buildRegistry(
    import.meta.glob(['./events/*.ts', '!./events/*.test.ts'], { eager: true }),
    import.meta.glob(['./traces/*.ts', '!./traces/*.test.ts'], { eager: true }),
    import.meta.glob(['./stages/*.ts', '!./stages/*.test.ts'], { eager: true }),
    import.meta.glob(['./windows/*.ts', '!./windows/*.test.ts'], { eager: true }),
  );
  for (const p of cached.problems) console.warn(`[stage] ${p}`);
  return cached;
}
