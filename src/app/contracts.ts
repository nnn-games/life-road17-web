// 02 체험판 구현 단계의 모듈 간 계약. 타입만 두며 런타임 코드는 없다.
// 흐름: 입력(DOM·키보드·3D 선택) → Intent → 앱 상태 기계 → 규칙(src/game) → 저장(src/save) → GameView → UI·무대·소리 → 렌더링
// 설명과 전이표는 docs/web/02-architecture.md에 있다.
import type { ChoiceIndex, EndingKind, Fx, Mood, StoryData } from '../data/types.ts';
import type { MinigameResult } from '../game/windows.ts';
import type { HintMode } from '../game/hints.ts';
import type { TraceView } from '../game/traces.ts';
import type { ChoiceCardView, RunView } from '../game/view.ts';
import type { ConfirmOutcome, EndingResult, PendingWindow, RestLog, WorkLog } from '../game/types.ts';
import type { Records } from '../save/records.ts';
import type { AudioSettings, Settings, SettingsPatch } from '../save/settings.ts';
import type { SaveStatus } from '../save/store.ts';

// ───────── 화면 단계

/** 이어 하기 제안. 유효한 진행 기록이 있을 때만 있다. */
export interface ResumeOffer {
  /** 다음에 읽을 사건 번호(1~10) */
  readonly n: number;
  readonly eventTitle: string;
  readonly savedAt: number;
}

/** 진행 기록을 읽지 못한 이유(제목 화면 안내용) */
export interface SaveNotice {
  readonly kind: 'run-corrupt' | 'records-corrupt' | 'settings-reset' | 'temporary';
  readonly detail: string;
}

/**
 * 앱 단계. 한 번에 하나다. 메뉴·설정·지난 이야기는 단계 위에 겹치는 Overlay로 둔다.
 * event-read → preview → resolving → result 순으로 한 사건을 처리한다.
 */
export type AppPhase =
  | { readonly kind: 'boot' }
  | { readonly kind: 'title'; readonly resume: ResumeOffer | null; readonly notices: readonly SaveNotice[] }
  | { readonly kind: 'intro' }
  /** 사건 본문을 읽는 중. 후보는 보이지만 고른 것은 없다. */
  | { readonly kind: 'event-read'; readonly n: number }
  /** 후보 하나를 미리 보는 중. 난수·저장·자원을 건드리지 않는다. */
  | { readonly kind: 'preview'; readonly n: number; readonly index: ChoiceIndex; readonly targetId: string }
  /** 확정을 규칙에 반영하고 저장한 뒤 연출 중. 모든 선택 입력을 잠근다. */
  | { readonly kind: 'resolving'; readonly n: number; readonly index: ChoiceIndex; readonly targetId: string }
  /** 실제 변화와 원인, 다음 사건 진입 효과를 보여 준다. */
  | { readonly kind: 'result'; readonly outcome: ConfirmOutcome }
  /** 손으로 하는 일. result가 있으면 보상 확인 중이다. */
  | { readonly kind: 'work'; readonly eventId: string; readonly result: WorkLog | null }
  /** 쉼표. result가 있으면 보상 확인 중이다. */
  | { readonly kind: 'rest'; readonly result: RestLog | null }
  | { readonly kind: 'ending'; readonly ending: EndingResult; readonly record: EndingRecordView }
  | { readonly kind: 'reality' };

export type AppPhaseKind = AppPhase['kind'];

/** 결말 화면의 기록 반영 결과 */
export interface EndingRecordView {
  /** 이번에 처음 본 결말 */
  readonly newKinds: readonly EndingKind[];
  readonly firstHope: boolean;
  /** 소포가 처음 발송됐는지 */
  readonly firstParcel: boolean;
}

export type OverlayKind = 'menu' | 'settings' | 'log' | 'confirm-new-run' | 'confirm-reset-records' | 'save-warning';

export interface Overlay {
  readonly kind: OverlayKind;
  /** 닫을 때 초점을 돌려줄 요소 ID */
  readonly returnFocus: string | null;
}

// ───────── 입력 의도

/** 같은 의도를 낸 입력 수단. stage는 3D 소품 선택이다. */
export type InputSource = 'pointer' | 'touch' | 'keyboard' | 'gamepad' | 'stage';

/**
 * UI·키보드·3D 선택이 앱에 보내는 의도. 앱 상태 기계만 해석한다.
 * 현재 단계에서 받을 수 없는 의도는 무시한다(예: resolving 중 choice/*).
 */
export type Intent =
  | { readonly type: 'title/new' }
  | { readonly type: 'title/resume' }
  | { readonly type: 'dialog/accept' }
  | { readonly type: 'dialog/cancel' }
  | { readonly type: 'intro/begin' }
  /** 글 나타내기 연출을 끝까지 바로 보인다. */
  | { readonly type: 'text/complete' }
  /** 진입·확정·결말 연출을 끝 상태로 바로 넘긴다(Space·'연출 건너뛰기'). 연출 중이 아니면 무시 */
  | { readonly type: 'staging/skip' }
  | { readonly type: 'choice/preview'; readonly index: ChoiceIndex; readonly source: InputSource }
  /** 3D 소품 선택. targetId는 ChoiceCardView.targetId와 같다. */
  | { readonly type: 'choice/pick'; readonly targetId: string; readonly source: 'stage' }
  /** 방향키·십자키로 후보 이동 */
  | { readonly type: 'choice/step'; readonly delta: -1 | 1; readonly source: InputSource }
  /** 미리 보는 후보를 확정(‘이걸로 선택하기’, Enter) */
  | { readonly type: 'choice/confirm'; readonly source: InputSource }
  /** 후보 닫기(‘다른 행동 보기’, Esc) */
  | { readonly type: 'choice/cancel'; readonly source: InputSource }
  | { readonly type: 'result/continue' }
  | { readonly type: 'work/finish'; readonly result: MinigameResult }
  | { readonly type: 'rest/finish'; readonly result: MinigameResult }
  /** 일·쉼 보상 확인 뒤 계속 */
  | { readonly type: 'window/continue' }
  | { readonly type: 'ending/reality' }
  | { readonly type: 'reality/back' }
  | { readonly type: 'run/restart' }
  | { readonly type: 'nav/title' }
  | { readonly type: 'overlay/open'; readonly overlay: 'menu' | 'settings' | 'log' }
  /** 열린 창을 닫는다(Esc). 창이 없으면 무시 */
  | { readonly type: 'overlay/close' }
  | { readonly type: 'settings/change'; readonly patch: SettingsPatch }
  | { readonly type: 'save/retry' }
  | { readonly type: 'records/reset' };

/** 입력이 아닌 환경 변화. 앱이 같은 큐에서 처리한다. */
export type SystemEvent =
  | { readonly type: 'system/visibility'; readonly hidden: boolean }
  | { readonly type: 'system/reduced-motion'; readonly reduce: boolean }
  | { readonly type: 'system/first-gesture' };

// ───────── 읽기 전용 보기

/** 미리 보는 후보 */
export interface PreviewView {
  readonly card: ChoiceCardView;
  /** 확정 단추 문구에 쓸 수 있는 상태 */
  readonly canConfirm: boolean;
}

/** UI와 무대가 함께 읽는 앱 전체 보기. 상태를 바꾸려면 Intent만 보낸다. */
export interface GameView {
  readonly phase: AppPhase;
  readonly overlay: Overlay | null;
  /** 선택·확정·소품 선택을 받지 않는 중(resolving, 창 전환, 장면 로드) */
  readonly inputLocked: boolean;
  readonly story: StoryData;
  /** 진행 중인 판. 제목·소개 화면과 판이 없는 현실 이야기에서는 null */
  readonly run: RunView | null;
  readonly preview: PreviewView | null;
  /** 가장 최근 확정 결과. 결과 단계와 지난 이야기에서 쓴다. */
  readonly lastOutcome: ConfirmOutcome | null;
  readonly settings: Settings;
  /** 실제 적용할 움직임 줄이기(설정 + 운영체제) */
  readonly reducedMotion: boolean;
  readonly hintMode: HintMode;
  readonly save: SaveStatus;
  readonly records: Records;
}

/** 앱 진입점이 UI에 주는 손잡이 */
export interface AppController {
  dispatch(intent: Intent): void;
  getView(): GameView;
  /** 보기가 바뀔 때마다 호출. 해제 함수를 돌려준다. */
  subscribe(listener: (view: GameView) => void): () => void;
  dispose(): void;
}

// ───────── 3D 무대

/** 무대가 그릴 선택 대상 */
export interface StageTarget {
  readonly targetId: string;
  readonly index: ChoiceIndex;
  readonly label: string;
  /** 조건부 대체로 대상이 바뀌었는지(9번 C: 게시판 → 청년 수첩 등) */
  readonly changed: boolean;
}

/** 사건 진입 때 무대에 주는 값 */
export interface StageEventView {
  /** 판 전체 읽기 전용 보기(표시 flags, 최근 기록 recent의 진입 효과·확률 결과, 일·쉼 기록, 돌발 배정 등) */
  readonly run: RunView;
  /** 직전 무대 선택용. 처음 진입·복원이면 eventId null */
  readonly previous: { readonly eventId: string | null; readonly window: 'work' | 'rest' | null };
  /** 저장에서 복원해 들어왔는지(전환 없이 끝 상태와 흔적 전체로 바로 둔다) */
  readonly resumed: boolean;
  readonly eventId: string;
  readonly slot: number;
  readonly scene: string;
  readonly fx: Fx;
  readonly mood: Mood;
  readonly crisis: boolean;
  readonly random: boolean;
  readonly targets: readonly StageTarget[];
  /** 지금까지 남은 흔적 전체. 저장된 선택에서 다시 그린다. */
  readonly traces: readonly TraceView[];
}

/** 확정 연출에 주는 값 */
export interface ConfirmPresentation {
  readonly targetId: string;
  readonly outcome: ConfirmOutcome;
  /** 이번 확정으로 새로 생긴 흔적 */
  readonly tracesAdded: readonly TraceView[];
  readonly reducedMotion: boolean;
}

export interface StageMotionOptions {
  /** 카메라 이동·전환을 생략하고 최종 구도로 바로 둔다(복귀·움직임 줄이기) */
  readonly instant: boolean;
}

/**
 * src/render가 구현할 무대 연출자. 상태를 소유하지 않고 받은 보기만 그린다.
 * Promise를 돌려주는 메서드는 연출이 끝나거나 dispose되면 resolve한다(reject하지 않는다).
 */
export interface StageDirector {
  /** 필수 모델 로드. 실패해도 기본 도형으로 대체하고 resolve한다. */
  load(): Promise<void>;
  showTitle(): void;
  showIntro(): void;
  /** 사건 진입. 필수 대상이 준비되면 resolve하며, 앱은 그 뒤에 입력을 연다. */
  setEvent(view: StageEventView, opts: StageMotionOptions): Promise<void>;
  /** 미리보기 강조. null이면 강조를 지우고 원상 복귀한다. */
  previewChoice(targetId: string | null): void;
  /** 소품 선택 가능 여부. 잠금 중에는 pick을 내보내지 않는다. */
  setInteractive(enabled: boolean): void;
  /** 확정 연출(이동·행동·흔적·수치 원인). 끝나면 resolve */
  playConfirm(presentation: ConfirmPresentation): Promise<void>;
  /** 진행 중인 진입·확정·결말 연출을 끝 상태로 바로 넘긴다. 기다리던 Promise는 곧 resolve한다. 연출 중이 아니면 무시 */
  skipStaging(): void;
  /** 일·쉼 창이 열린 동안 무대를 정지·흐리게 둔다. null이면 복귀 */
  showWindow(window: PendingWindow | null): void;
  /** 도입과 같은 구도로 결말을 보여 준다. */
  showEnding(ending: EndingResult, traces: readonly TraceView[], opts: StageMotionOptions): Promise<void>;
  setReducedMotion(reduce: boolean): void;
  /** 소품 선택. 반환 함수로 해제한다. */
  onPick(listener: (targetId: string) => void): () => void;
  /** 가리키기. 강조만 하며 상태를 바꾸지 않는다. */
  onHover(listener: (targetId: string | null) => void): () => void;
  /** 프레임마다 앱 루프가 호출. dt는 초 단위로 이미 제한된 값 */
  update(dt: number): void;
  resize(width: number, height: number): void;
  /** 구독·타이머·로드·GPU 자원을 모두 해제한다. 이후 호출은 무시한다. */
  dispose(): void;
}

// ───────── 소리

/**
 * 단계 기본 환경·음악 묶음. 사건 fx와 화면 단계에 대응한다(소리 모듈이 02-audio 3절 표로 amb.*·mus.*에 잇는다).
 * 소형 무대·우박 같은 장면 전용 환경음은 무대가 StageSoundSink.sceneAmbience로 덮어쓴다.
 */
/** 'intro'는 인물 소개(amb.farm.dusk −6 dB, 음악 없음, 02-audio 3절). 1회차 통합에서 더했다. */
export type AmbienceId = Fx | 'title' | 'intro' | 'night' | 'ending-hope' | 'ending-survive' | 'ending-broken' | 'silence';

/**
 * 앱 단계가 내는 범용 신호. 선택을 평가하지 않는다(docs/assets/02-audio.md 1절): 자원 증감·확률 성공/실패에
 * 좋음·나쁨 소리를 붙이지 않으므로 'stat-change'·'risk-reveal'은 결과와 무관하게 같은 중립음이다.
 */
export type AudioCue =
  | 'focus'
  | 'preview'
  | 'confirm'
  | 'cancel'
  | 'stat-change'
  | 'enter-cost'
  | 'risk-reveal'
  | 'crisis'
  | 'postman'
  | 'rest-star'
  | 'reward'
  | 'ending'
  | 'secret'
  | 'parcel';

/**
 * 중요한 소리의 자막 키(docs/assets/02-audio.md 7절). 문구는 src/ui/text.ts가 소유한다.
 * 소리가 꺼지거나 재생에 실패해도 신호를 요청하면 자막은 낸다.
 */
export type CaptionKey =
  | 'hail-roof'
  | 'hail-muffle'
  | 'phone-ring'
  | 'phone-notify'
  | 'postman-horn'
  | 'window-shut'
  | 'drill-far'
  | 'frogs-stop'
  | 'store-door'
  | 'cooler-hum'
  | 'door-rattle'
  | 'crisis-music';

export interface SoundSignalOptions {
  /** 화면 x(−1~1). 소리 모듈이 0.6을 곱해 팬으로 쓴다. */
  readonly pan?: number;
  /** 신호 기본 이득에 더하는 dB */
  readonly gainDb?: number;
  /** 지금부터 몇 초 뒤에 낸다(장면이 바뀌면 취소) */
  readonly delay?: number;
}

/**
 * 연출 시간표(무대·놀이)가 소리를 요청하는 통로. src/render·src/minigames는 이것만 안다.
 * ID는 docs/assets/02-audio.md 4절의 신호 ID이고 구간은 `sfx.drill#far`처럼 쓴다.
 * 모르는 ID·없는 파일은 경고 한 번 뒤 무시한다(진행을 막지 않는다).
 */
export interface StageSoundSink {
  /** 원샷 신호 */
  signal(id: string, opts?: SoundSignalOptions): void;
  /** 장면 전용 환경음 바탕(`amb.hail` 등). null이면 단계 기본(setAmbience)으로 돌아간다. */
  sceneAmbience(id: string | null, opts?: { readonly fadeSeconds?: number }): void;
  /** 장면 전용 음악(`mus.crisis` 등). null이면 단계 기본 음악으로 돌아간다. */
  sceneMusic(id: string | null, opts?: { readonly fadeSeconds?: number }): void;
  /**
   * 이름 있는 연출 효과. 'hail-muffle'(우박 뒤 먹먹함), 'frogs-off'·'frogs-on'(개구리 층),
   * 'cooler-bed'(저장고 냉각기 −12 dB 바탕), 'confirm-duck'·'confirm-duck-end'(확정 연출 덕킹)
   */
  sceneEffect(id: string): void;
  /** 장면이 바뀔 때 남은 원샷을 0.15 s에 끄고 예약을 지운다. 장면 음악·환경 덮어쓰기도 해제한다. */
  clearScene(): void;
}

/**
 * src/audio가 구현할 소리 연출자. 첫 사용자 입력 전에는 소리를 내지 않는다.
 * 소리를 꺼도 의미가 전달되도록 모든 cue는 화면 문구와 함께 쓴다.
 * 단계 기본 환경·음악은 앱이 setAmbience로, 장면 전용 신호는 무대·놀이가 StageSoundSink로 보낸다.
 */
export interface AudioDirector extends StageSoundSink {
  /** 첫 사용자 입력에서 호출. AudioContext를 만들거나 재개한다. 실패하면 false */
  unlock(): Promise<boolean>;
  setAmbience(id: AmbienceId, opts?: { readonly fadeSeconds?: number }): void;
  cue(id: AudioCue): void;
  apply(settings: AudioSettings): void;
  /** 탭이 숨겨지면 멈추고, 돌아오면 설정대로 재개한다. */
  setHidden(hidden: boolean): void;
  /** 메뉴·지난 이야기가 열린 동안 music·amb·sfx를 멈추고 위치를 기억한다(ui는 유지). */
  setPaused(paused: boolean): void;
  /** 자막 키 구독. 해제 함수를 돌려준다. */
  onCaption(listener: (key: CaptionKey) => void): () => void;
  dispose(): void;
}

// ───────── 일·쉼 놀이

/**
 * 놀이가 무대에 알리는 진행. 무대는 3D 반응(자루가 차오름, 박경작이 기울거나 일어나 앉음)만 그리고
 * 판정·보상은 놀이와 규칙 모듈이 소유한다. 앱 진입점이 MinigameHost.feedback을 무대의 windowFeedback에 잇는다.
 */
export type WindowFeedback =
  | { readonly kind: 'sort-start'; readonly total: number }
  | { readonly kind: 'sort-item'; readonly item: string; readonly side: 'sack' | 'crate' | 'timeout'; readonly correct: boolean }
  | { readonly kind: 'sort-end'; readonly correct: number; readonly total: number; readonly skipped: boolean }
  | { readonly kind: 'stars-start' }
  | { readonly kind: 'star-link'; readonly index: number; readonly correct: boolean }
  | { readonly kind: 'stars-end'; readonly skipped: boolean };

/** 뷰포트 CSS px(clientX·clientY와 같은 좌표) */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 놀이 DOM이 3D 무대와 맞춰 그릴 기준 위치. 무대가 없거나 준비 전이면 null이고 놀이는 고정 배치로 대체한다. */
export interface WindowAnchors {
  /** 양파 고르기: 입 벌린 자루(좋은 것) */
  readonly sack: ScreenPoint | null;
  /** 양파 고르기: 골라낸 상자(나쁜 것) */
  readonly crate: ScreenPoint | null;
  /** 양파 고르기: 항목이 나타나는 선별대 위 내려놓는 점 */
  readonly table: ScreenPoint | null;
  /** 원두막의 밤: 별을 놓을 하늘 안전 영역 */
  readonly sky: ScreenRect | null;
}

export interface MinigameOptions {
  readonly easy: boolean;
  readonly reducedMotion: boolean;
}

/** src/minigames가 구현할 놀이 한 판. 결과는 성취율(0~1) 또는 건너뛰기다. */
export interface MinigameSession {
  /** 끝나면 한 번만 호출한다. 앱은 이 값을 work/finish·rest/finish 의도로 바꾼다. */
  onFinish(listener: (result: MinigameResult) => void): () => void;
  /** ‘건너뛴다’·‘그냥 쉰다’ */
  skip(): void;
  dispose(): void;
}

export interface MinigameFactory {
  /** 양파 고르기(sort) */
  startWork(host: HTMLElement, story: StoryData, opts: MinigameOptions): MinigameSession;
  /** 원두막의 밤(stars) */
  startRest(host: HTMLElement, story: StoryData, opts: MinigameOptions): MinigameSession;
}
