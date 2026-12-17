// 한 판의 상태와 판정 결과의 형태. 모든 값은 읽기 전용이며 규칙 함수는 새 상태를 돌려준다.
import type { ChoiceIndex, EndingKind, LetterData, Quad, RiskData } from '../data/types.ts';

/** 네 자원 값(0~100 정수) */
export type Stats = Quad;

/** 일·쉼 창. 한 번에 하나만 띄우고, 결과를 확정해야 다음 선택을 받는다. */
export type PendingWindow = { readonly kind: 'work'; readonly eventId: string } | { readonly kind: 'rest' };

/** 확정한 선택 */
export interface ChoiceLog {
  readonly kind: 'choice';
  /** 사건 번호(1~10) */
  readonly n: number;
  readonly eventId: string;
  readonly index: ChoiceIndex;
  /** 실제로 쓴 문구(조건부 대체 반영) */
  readonly label: string;
  /** 조건부 대체가 적용됐는지 */
  readonly changed: boolean;
  /** 확률 선택의 결과. 확률 선택이 아니면 null */
  readonly risk: 'ok' | 'fail' | null;
  readonly result: string;
  /** 원고의 변화량 */
  readonly raw: Quad;
  /** 0~100 제한 뒤 실제 변화량 */
  readonly applied: Quad;
  readonly after: Stats;
  /** 원래 선택의 set. 대체 여부와 관계없이 기록한다. */
  readonly flag: string | null;
  readonly rest: boolean;
  readonly bond: boolean;
}

/** 다음 사건에 들어오며 적용된 효과 */
export interface EnterLog {
  readonly kind: 'enter';
  /** 들어온 사건 번호 */
  readonly n: number;
  readonly eventId: string;
  readonly flag: string;
  readonly note: string;
  readonly raw: Quad;
  readonly applied: Quad;
  readonly after: Stats;
}

/** 일(손으로 하는 일) 결과 */
export interface WorkLog {
  readonly kind: 'work';
  /** 일이 열린 사건 번호 */
  readonly n: number;
  readonly eventId: string;
  readonly title: string;
  /** 0~1로 제한한 성취율. 건너뛰면 0 */
  readonly accuracy: number;
  readonly skipped: boolean;
  readonly reward: number;
  readonly applied: Quad;
  readonly after: Stats;
}

/** 쉼표 결과 */
export interface RestLog {
  readonly kind: 'rest';
  /** 쉼표가 열릴 때 화면에 있던 사건 번호 */
  readonly n: number;
  readonly title: string;
  /** 0~1로 제한한 성취율. 건너뛰면 0.4 */
  readonly accuracy: number;
  readonly skipped: boolean;
  /** 두 번째 자원에 더한 값 */
  readonly reward: number;
  /** 만점일 때 +2를 받은 가장 낮은 자원. 없으면 null */
  readonly bonusIdx: number | null;
  readonly applied: Quad;
  readonly after: Stats;
}

export type LogEntry = ChoiceLog | EnterLog | WorkLog | RestLog;

export interface WorkRecord {
  readonly accuracy: number;
  readonly skipped: boolean;
  readonly reward: number;
}

export interface RestTrack {
  /** 쉼 표시가 있는 선택을 확정한 횟수 */
  readonly count: number;
  /** 쉼표를 이미 띄웠는지(시제품 restDone) */
  readonly offered: boolean;
}

export interface EndingResult {
  readonly kind: EndingKind;
  /** 숨은 결말의 바탕 결말은 hope */
  readonly base: 'hope' | 'survive' | 'broken';
  /** 확정한 선택 수 */
  readonly step: number;
  readonly stats: Stats;
  /** 한계(이하)에 닿은 자원 */
  readonly limitHit: readonly number[];
  /** 희망 하한보다 낮은 자원 */
  readonly belowFloor: readonly number[];
  /** 핵심 목표까지 남은 값. 목표에 닿았으면 0 */
  readonly hopeGap: number;
  /** 조건이 맞는 후일담(원고 순서, 최대 epilogueMax개) */
  readonly epilogue: readonly string[];
  /** 소포 발송 조건을 채웠으면 그 내용 */
  readonly parcel: LetterData | null;
}

export interface RunState {
  readonly storyId: number;
  /** 0 이상 2^32 미만 정수 */
  readonly seed: number;
  /** 지금까지 쓴 난수 호출 수(돌발 배정 + 확률 선택) */
  readonly rngCalls: number;
  /** 이번 판의 사건 ID 열 개 */
  readonly events: readonly string[];
  /** 확정한 선택 수(0~10). 현재 사건은 events[step] */
  readonly step: number;
  readonly stats: Stats;
  /** 이번 판의 선택 표시(남긴 순서) */
  readonly flags: readonly string[];
  readonly log: readonly LogEntry[];
  readonly rest: RestTrack;
  /** 사건 ID별 일 결과 */
  readonly work: Readonly<Record<string, WorkRecord>>;
  readonly pending: readonly PendingWindow[];
  readonly ending: EndingResult | null;
}

/** 확률 판정 기록 */
export interface RiskOutcome {
  readonly p: number;
  readonly note: string;
  /** 사용한 0 이상 1 미만 값 */
  readonly roll: number;
  readonly success: boolean;
}

/** 확정에 쓴 선택 보기. 미리보기와 같은 값이다. */
export interface ChoiceView {
  readonly index: ChoiceIndex;
  readonly label: string;
  /** 조건부 대체가 적용됐는지 */
  readonly changed: boolean;
  /** 대체를 일으킨 이전 선택 표시 */
  readonly altIf: string | null;
  /** 확률 선택이 아니면 변화량, 확률 선택이면 null */
  readonly d: Quad | null;
  readonly r: string | null;
  readonly risk: RiskData | null;
  readonly set: string | null;
  readonly rest: boolean;
  readonly bond: boolean;
}

export interface ConfirmOutcome {
  /** 확정한 사건 번호(1~10) */
  readonly n: number;
  readonly eventId: string;
  readonly crisis: boolean;
  readonly view: ChoiceView;
  readonly risk: RiskOutcome | null;
  readonly result: string;
  readonly before: Stats;
  /** 원고 변화량 */
  readonly raw: Quad;
  /** 0~100 제한 뒤 실제 변화량 */
  readonly applied: Quad;
  /** 선택 직후 값(진입 효과 전) */
  readonly afterChoice: Stats;
  /** 새로 남긴 선택 표시. 이미 있었거나 없으면 null */
  readonly flagSet: string | null;
  /** 다음 사건 진입 효과 */
  readonly enter: readonly EnterLog[];
  /** 다음 사건 ID. 끝났으면 null */
  readonly nextEventId: string | null;
  /** 다음 사건에서 보일 회상 */
  readonly echoes: readonly string[];
  /** 다음 사건의 우체부 문장 */
  readonly postman: string | null;
  /** 모든 효과를 적용한 뒤 값 */
  readonly after: Stats;
  readonly ending: EndingResult | null;
  /** 이번 확정으로 새로 대기한 일·쉼 창 */
  readonly windows: readonly PendingWindow[];
  /** 쉼표 조건을 채웠지만 일 창과 겹쳐 다음 확정으로 미룬 경우 */
  readonly restDeferred: boolean;
}

export type RuleRejection = 'ended' | 'pending-window' | 'bad-index' | 'no-window' | 'wrong-window';

export type RuleResult<T> =
  | { readonly ok: true; readonly state: RunState; readonly outcome: T }
  | { readonly ok: false; readonly reason: RuleRejection };
