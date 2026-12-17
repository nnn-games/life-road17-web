// 이야기 데이터의 형태. 규칙(src/game)과 화면·장면이 함께 읽는다. 런타임 코드는 없다.

/** 네 자원의 위치. 순서는 인물별 자원 이름(labels)과 같다. */
export type ResourceIndex = 0 | 1 | 2 | 3;
/** 네 자원 값 또는 변화량. 순서는 labels와 같다. */
export type Quad = readonly [number, number, number, number];
/** 한 사건의 선택 칸 A·B·C */
export type ChoiceIndex = 0 | 1 | 2;
/** 원고의 연출 단서(fx). 3D 환경 설정값의 키로 쓴다. */
export type Fx = 'dusk' | 'cold' | 'dry' | 'rain' | 'warm' | 'bright';
/** 사건별 표정(시제품 EVMOOD) */
export type Mood = 'neutral' | 'worried' | 'sad' | 'determined' | 'hopeful';
/** 원고 제목 뒤의 구분: 돌발·고비·일 */
export type EventTag = 'random' | 'crisis' | 'work';
/** 결말 종류. secret은 희망 조건을 채운 판에서 숨은 결말 조건까지 채운 경우다. */
export type EndingKind = 'hope' | 'survive' | 'broken' | 'secret';

export interface OutcomeData {
  readonly d: Quad;
  readonly r: string;
}

/** 확률 선택. 0 이상 1 미만 난수 한 번이 p보다 작으면 ok, 아니면 fail이다. */
export interface RiskData {
  readonly p: number;
  /** 성공 여부가 달린 조건. 확률 숫자 대신 화면에 쓴다. */
  readonly note: string;
  readonly ok: OutcomeData;
  readonly fail: OutcomeData;
}

/** 조건부 대체. 이전 선택 표시(if)가 있으면 문구·변화량·결과만 덮어쓴다. */
export interface AltData {
  readonly if: string;
  readonly l: string;
  readonly d: Quad;
  readonly r: string;
}

interface ChoiceCommon {
  /** 행동 문구 */
  readonly l: string;
  /** 확정하면 이번 판에 남는 선택 표시 */
  readonly set?: string;
  /** 쉼 표시. 숨은 쉼표 조건에 센다. */
  readonly rest?: true;
  /** 우체부와의 인연 표시 */
  readonly bond?: true;
  readonly alt?: AltData;
}

export interface PlainChoiceData extends ChoiceCommon {
  readonly d: Quad;
  readonly r: string;
  readonly risk?: undefined;
}

export interface RiskChoiceData extends ChoiceCommon {
  readonly risk: RiskData;
  readonly d?: undefined;
  readonly r?: undefined;
}

export type ChoiceData = PlainChoiceData | RiskChoiceData;

/** 이전 선택 표시(if)가 있을 때만 보이는 문장. 회상과 후일담에 쓴다. */
export interface FlagLineData {
  readonly if: string;
  readonly text: string;
}

/** 다음 사건에 들어올 때 한 번 적용하는 효과 */
export interface EnterData {
  readonly if: string;
  readonly d: Quad;
  readonly note: string;
}

export interface EventData {
  /** 1부터 시작하는 사건 칸 번호 */
  readonly slot: number;
  readonly id: string;
  readonly title: string;
  readonly tags: readonly EventTag[];
  /** 시제품 장면 그림 키(img: 접두사 제외). 3D에서는 장소·시간대의 근거로만 쓴다. */
  readonly scene: string;
  readonly fx: Fx;
  readonly mood: Mood;
  readonly text: string;
  readonly echo: readonly FlagLineData[];
  /** 우체부의 수첩 문장 */
  readonly postman: string | null;
  readonly enter: readonly EnterData[];
  readonly choices: readonly [ChoiceData, ChoiceData, ChoiceData];
}

/** 문자열은 고정 사건, 배열은 그중 하나를 균등 추첨하는 돌발 묶음 */
export type SlotData = string | readonly string[];

export interface EndingText {
  readonly title: string;
  readonly text: string;
}

export interface LetterData {
  /** 발송 조건 표시 */
  readonly if: string;
  readonly item: string;
  /** 받는 인물 번호 */
  readonly to: number;
  readonly toName: string;
  readonly text: string;
}

/** 손으로 하는 일(시제품 WORK). 02는 양파 고르기다. */
export interface WorkData {
  readonly eventId: string;
  readonly kind: 'sort';
  /** 보상이 가는 자원 */
  readonly resourceIdx: ResourceIndex;
  readonly title: string;
  readonly how: string;
  readonly good: readonly string[];
  readonly bad: readonly string[];
  /** 왼쪽(좋은 것)·오른쪽(나쁜 것) 단추 문구 */
  readonly left: string;
  readonly right: string;
  /** 한 번에 고르는 항목 수 */
  readonly items: number;
  /** 항목당 제한 시간(초) */
  readonly secondsPerItem: { readonly normal: number; readonly easy: number };
  /** 좋은 항목이 나올 확률 */
  readonly goodChance: number;
}

/** 쉼표(시제품 REST). 02는 원두막의 밤(별 잇기)이다. */
export interface RestData {
  readonly kind: 'stars';
  readonly title: string;
  readonly how: string;
  /** 보상이 가는 자원. 공통 규칙상 두 번째 자원이다. */
  readonly resourceIdx: 1;
  readonly stars: number;
  /** 별 잇기 성취율 = max(minAccuracy, 1 − 틀린 횟수 × missPenalty) */
  readonly minAccuracy: number;
  readonly missPenalty: number;
}

export interface RealityData {
  /** 원고의 현실 속 이야기 */
  readonly text: string;
  /** 원고의 수업 질문 */
  readonly question: string;
  /** 검토용 HTML INTERVIEWS의 출처 표기 */
  readonly interviewSource: string;
  /** 검토용 HTML INTERVIEWS의 인터뷰. 공개 전 사용 범위 검수가 필요하다. */
  readonly interview: string;
  /** 창작 안내 문구 */
  readonly notice: string;
  /** K-SDGs 세부 목표 문구. 공개 전 지표 기준 연도 검수가 필요하다. */
  readonly ksdg: string;
}

export interface StoryData {
  /** 인물 번호. 저장 ID와 같다. */
  readonly id: number;
  readonly title: string;
  readonly character: string;
  readonly role: string;
  readonly sdg: { readonly goal: number; readonly title: string; readonly kGoal: string };
  readonly intro: {
    /** 도입 연출 문장(원고 인용) */
    readonly cine: string;
    /** 인물의 목소리 본문 */
    readonly text: string;
    /** 인물 카드의 한 줄 목소리(시제품 VOICES) */
    readonly voice: string;
    /** 인물 카드의 역할 문구(시제품 ROLES) */
    readonly roleCard: string;
  };
  readonly labels: readonly [string, string, string, string];
  readonly start: Quad;
  /** 하나라도 이 값 이하면 멈춘다. */
  readonly limit: number;
  readonly hope: { readonly idx: ResourceIndex; readonly min: number; readonly floor: number };
  /** 희망 조건과 함께 필요한 숨은 결말 표시 */
  readonly secretNeed: readonly string[];
  readonly slots: readonly SlotData[];
  /** 원고 순서의 사건 목록 */
  readonly events: readonly EventData[];
  readonly endings: Readonly<Record<EndingKind, EndingText>>;
  /** 별을 되찾을 때 문구 */
  readonly reward: string;
  /** 원고 순서의 후일담. 조건이 맞는 것을 위에서부터 epilogueMax개까지 보인다. */
  readonly epilogue: readonly FlagLineData[];
  readonly epilogueMax: number;
  readonly letter: LetterData | null;
  readonly work: WorkData;
  readonly rest: RestData;
  readonly reality: RealityData;
}
