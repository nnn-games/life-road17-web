// 연출 모듈 작성용 공개 API. 사건(events/*.ts)·흔적(traces/*.ts)·소형 무대(stages/*.ts)·일쉼 무대(windows/*.ts)는
// 이 파일의 define* 함수로 기본 내보내기(default export)를 만들면 자동 등록된다(공용 파일을 고치지 않는다).
// 작성법은 docs/web/02-render.md에 있다.
import type { Object3D, OrthographicCamera, Scene, Vector3 } from 'three';
import type { ConfirmPresentation, SoundSignalOptions, StageEventView, StageSoundSink, WindowAnchors, WindowFeedback } from '../app/contracts.ts';
import type { ChoiceIndex, EndingKind } from '../data/types.ts';
import type { TraceView } from '../game/traces.ts';
import type { EndingResult, PendingWindow } from '../game/types.ts';
import type { FarmStage } from './farm.ts';
import type { SharedMaterials } from './materials.ts';
import type { ParkController } from './park.ts';
import type { ParticleInit, ParticlePool } from './particles.ts';
import type { CameraPresetId, EnvPresetId } from './presets.ts';
import type { TargetSpec } from './targets.ts';
import type { Ease, Run } from './timeline.ts';

export type { TargetSpec } from './targets.ts';
export type V3 = readonly [number, number, number];

/** 무대 ID. 주 무대는 'main-farm', 소형 무대는 'stage.market' 등 */
export type StageId = string;
export const MAIN_FARM = 'main-farm';

/** 직전에 보인 것(진입 연출이 이어 붙일 때 본다) */
export type StageFrom = 'title' | 'intro' | `event:${string}` | 'window:work' | 'window:rest' | 'ending' | null;

export type BubbleKind = 'phone' | 'question' | 'sigh' | 'photo' | 'pain' | 'note';

/** 연출 모듈이 받는 도구 모음. 한 번의 진입·미리보기·확정·흔적 배치마다 새로 만든다. */
export interface StageContext {
  // ── 시간(건너뛰기·움직임 줄이기·dispose 때 끝 상태로 즉시 진행)
  readonly run: Run;
  /** 건너뛰는 중(또는 움직임 줄이기). 소리·입자는 내지 않는다. */
  readonly instant: boolean;
  readonly reducedMotion: boolean;
  wait(seconds: number): Promise<void>;
  tween(seconds: number, apply: (k: number) => void, easing?: Ease): Promise<void>;
  parallel(...items: readonly (Promise<unknown> | undefined | null | false)[]): Promise<void>;

  // ── 소리(docs/assets/02-audio.md 신호 ID). 건너뛰는 중에는 무시된다.
  signal(id: string, opts?: SoundSignalOptions): void;
  /** 원래 통로(장면 환경음·음악·효과). 건너뛸 때도 끝 상태 소리 설정에 쓴다. */
  readonly sound: StageSoundSink;
  /** 월드 점의 화면 x(−1~1). 소리 팬에 쓴다. */
  panOf(point: Vector3 | V3): number;

  // ── 장면
  readonly scene: Scene;
  readonly camera3: OrthographicCamera;
  readonly stageId: StageId;
  /** 현재 무대 뿌리(전환 때 미끄러진다) */
  readonly stageRoot: Object3D;
  /**
   * 물체를 넣는 층. 사건 진입·확정에서는 사건 층(다음 사건으로 넘어가면 비우고 해제),
   * 미리보기에서는 미리보기 층(다음 미리보기·확정 때 비움), 흔적 배치에서는 흔적 층이다.
   */
  readonly layer: Object3D;
  /** 흔적 층. 흔적을 다시 그릴 때 비운다. */
  readonly traceLayer: Object3D;
  /** 주 무대(현재 무대가 주 무대일 때만) */
  readonly farm: FarmStage | null;
  readonly park: ParkController;
  readonly view: StageEventView | null;
  readonly from: StageFrom;
  /** 지금까지의 흔적 전체(확정 순서) */
  readonly traces: readonly TraceView[];
  hasTrace(id: string): boolean;

  // ── 에셋
  /** 공용 재질(kit: 꼭짓점 색 × 붓결). PartsBuilder로 만든 형상에 쓴다. */
  readonly materials: SharedMaterials;
  /** 에셋 ID의 물체(단일 GLB → 키트 노드 → 기본 도형). 배치는 호출 쪽이 한다. */
  instance(id: string, opts?: { readonly required?: boolean }): Object3D;
  /** instance + 층에 넣고 배치. rotY는 도, at은 무대 좌표 */
  add(id: string | Object3D, at?: V3, opts?: { readonly rotY?: number; readonly scale?: number; readonly parent?: Object3D }): Object3D;
  /** 현재 무대에서 ID로 찾기(무대·사건 층·흔적 층·박경작) */
  node(id: string): Object3D | null;
  /** 선택 대상(e01.a 등)의 명세. setup이 돌려준 것 */
  target(targetId: string): TargetSpec | null;
  /** 대상의 바라볼 점(무대 좌표, y 0) */
  focusOf(targetId: string): Vector3 | null;
  /** '<ID>.<상태>' 변형 보이기 */
  setVariant(target: Object3D | string, state: string): void;
  /** 사건이 끝날 때 해제할 자원 등록 */
  own<T extends { dispose(): void }>(resource: T): T;

  // ── 카메라·환경
  cameraTo(id: CameraPresetId, seconds?: number, overrides?: { readonly target?: V3; readonly width?: number; readonly height?: number; readonly azimuth?: number; readonly elevation?: number }): Promise<void>;
  envTo(id: EnvPresetId, seconds?: number): Promise<void>;
  /** 하늘 그림만 바꾸기(하늘 순환 등). 다음 envTo에서 돌아간다. */
  skyTo(skyId: string | null, color: string, seconds?: number): Promise<void>;
  /** 주광 세기 배율(1이 기본) */
  sunScale(k: number, seconds?: number): Promise<void>;
  /** 흔들림(움직임 줄이기에서는 무시) */
  shake(amount: number, seconds: number): void;

  // ── 움직임 도우미(무대 좌표)
  moveTo(obj: Object3D, to: V3, seconds: number, easing?: Ease): Promise<void>;
  scaleTo(obj: Object3D, scale: number | V3, seconds: number, easing?: Ease): Promise<void>;
  rotateTo(obj: Object3D, rotYDeg: number, seconds: number, easing?: Ease): Promise<void>;
  /** 0.3 s 위에서 내려앉으며 나타나기(흔적 놓기). 건너뛰면 즉시 */
  settle(obj: Object3D, seconds?: number): Promise<void>;
  /** 크기 0→원래로 나타나기 */
  popIn(obj: Object3D, seconds?: number): Promise<void>;
  /** 원래→0으로 사라지고 숨기기 */
  popOut(obj: Object3D, seconds?: number): Promise<void>;
  /** 0→1→0 들썩임(위로 height m) */
  bob(obj: Object3D, height: number, seconds: number): Promise<void>;

  // ── 효과
  readonly particles: ParticlePool;
  /** 입자 n개(건너뛰는 중이면 무시). init은 무대 좌표로 채운다. */
  emit(n: number, init: (i: number, p: ParticleInit) => void): void;
  /** 머리 위 말풍선 기호(글자 없음). anchor 물체 위 또는 무대 좌표 */
  bubble(kind: BubbleKind, anchor: Object3D | V3, seconds: number): Promise<void>;
}

/** 사건 모듈(events/<사건 ID>.ts) */
export interface StageEventModule {
  readonly kind: 'event';
  /** 원고 사건 ID(plant, price, frost …) */
  readonly id: string;
  /** 사건이 열리는 무대 */
  readonly stage: StageId;
  /** 선택 구도(기본: 주 무대 cam.farm.field, 소형 무대 cam.stage.round) */
  readonly camera?: CameraPresetId;
  /** 환경(기본: 원고 fx의 FX_ENV) */
  readonly env?: EnvPresetId | ((view: StageEventView) => EnvPresetId);
  /** 진입 전에 받을 에셋(없으면 기본 도형) */
  readonly assets?: readonly string[];
  /**
   * 무대 상태와 소품을 즉시 놓고 A·B·C 대상을 돌려준다(index 순서). 흔적 배치보다 먼저 불린다.
   * 주 무대는 이 전에 farm.reset()으로 기본 상태가 된다.
   */
  setup(ctx: StageContext, view: StageEventView): readonly (TargetSpec | null)[] | Promise<readonly (TargetSpec | null)[]>;
  /** 진입 연출(전환 뒤). 전환을 뺀 8.5 s 이내 */
  enter?(ctx: StageContext, view: StageEventView): Promise<void>;
  /** 미리보기 시작(대상 ID와 칸). null이면 해제. 0.6 s 이내 동작. 직전 미리보기는 0.15 s에 되돌린 뒤 불린다. */
  preview?(ctx: StageContext, targetId: string | null, index: ChoiceIndex | null): Promise<void> | void;
  /** 확정 연출(4.6 s 이내). 끝나면 새 흔적이 자동으로 놓인다(흔적 모듈과 같은 끝 상태가 되게 정리한다). */
  confirm?(ctx: StageContext, presentation: ConfirmPresentation, index: ChoiceIndex): Promise<void>;
  /** 다음 사건으로 넘어갈 때(층은 자동으로 비운다) */
  exit?(ctx: StageContext): void;
}

export interface TraceInfo {
  /** 지금까지의 흔적 전체 */
  readonly all: readonly TraceView[];
  readonly stageId: StageId;
  /** 지금 사건 칸(1~10). 결말이면 11 */
  readonly slot: number;
  readonly eventId: string | null;
  readonly ending: EndingKind | null;
  /** 이번 진입·확정에서 새로 생긴 흔적(0.3 s 내려앉기) */
  readonly isNew: boolean;
}

/** 흔적 모듈(traces/<출처>.ts). ids의 흔적을 무대에 그린다. 같은 입력에 같은 결과(멱등)여야 한다. */
export interface StageTraceModule {
  readonly kind: 'trace';
  readonly ids: readonly string[];
  apply(ctx: StageContext, trace: TraceView, info: TraceInfo): void | Promise<void>;
}

/** 소형 무대(stages/<무대>.ts) */
export interface StageSetModule {
  readonly kind: 'stage';
  readonly id: StageId;
  /** 무대에 들어가기 전에 받을 에셋 */
  readonly assets: readonly string[];
  /** 무대 뒤 가장자리 z(하늘 지평선 맞춤). 기본 −2.6 */
  readonly backEdge?: number;
  /** 무대를 떠나 해제할 에셋(키트) */
  readonly release?: readonly string[];
  /** 전등 점광원 위치(원판 중심 기준). 세기는 환경 프리셋 lamps를 따른다. 없으면 전등을 끈다. */
  readonly lamp?: readonly [number, number, number];
  /** 무대 물체를 만든다(원판 중심이 원점). 반환한 물체는 떠날 때 해제한다. */
  build(ctx: StageContext): Object3D;
}

/** 일·쉼 무대(windows/<창>.ts). 판정은 놀이 모듈이 하고 무대는 그리기만 한다. */
export interface StageWindowModule {
  readonly kind: 'window';
  readonly window: PendingWindow['kind'];
  open(ctx: StageContext, window: PendingWindow): Promise<void>;
  feedback?(ctx: StageContext, feedback: WindowFeedback): void;
  anchors?(ctx: StageContext): WindowAnchors;
  close(ctx: StageContext): Promise<void>;
}

/** 결말 연출(events/ending.ts). 없으면 무대가 기본 구도와 흔적만 보인다. */
export interface StageEndingModule {
  readonly kind: 'ending';
  play(ctx: StageContext, ending: EndingResult, traces: readonly TraceView[]): Promise<void>;
}

/** 타이틀·소개(도입) 구도 모듈. 없으면 기본 구도 */
export interface StageShowModule {
  readonly kind: 'title' | 'intro';
  show(ctx: StageContext): Promise<void>;
}

export type StageModule = StageEventModule | StageTraceModule | StageSetModule | StageWindowModule | StageEndingModule | StageShowModule;

export const defineEvent = (m: Omit<StageEventModule, 'kind'>): StageEventModule => ({ kind: 'event', ...m });
export const defineTraces = (m: Omit<StageTraceModule, 'kind'>): StageTraceModule => ({ kind: 'trace', ...m });
export const defineStage = (m: Omit<StageSetModule, 'kind'>): StageSetModule => ({ kind: 'stage', ...m });
export const defineWindow = (m: Omit<StageWindowModule, 'kind'>): StageWindowModule => ({ kind: 'window', ...m });
export const defineEnding = (m: Omit<StageEndingModule, 'kind'>): StageEndingModule => ({ kind: 'ending', ...m });
export const defineShow = (kind: 'title' | 'intro', show: StageShowModule['show']): StageShowModule => ({ kind, show });

/** 사건 ID → 무대(연출 명세 2절). 사건 모듈이 없을 때의 기본 무대에도 쓴다. */
export const EVENT_STAGE: Readonly<Record<string, StageId>> = {
  plant: MAIN_FARM,
  price: 'stage.market',
  hands: MAIN_FARM,
  frost: MAIN_FARM,
  drought: MAIN_FARM,
  young: 'stage.nursery',
  hail: MAIN_FARM,
  blight: MAIN_FARM,
  sorting: 'stage.meeting',
  harvest: MAIN_FARM,
  solar: 'stage.counsel',
  seed: 'stage.office',
};
