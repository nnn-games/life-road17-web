// 사람이 쓰는 소리 신호표(docs/assets/02-audio.md 2·3·4·6·7절).
// 파일 길이·구간 위치·측정 음량은 제작 도구가 만든 manifest.json이 소유하고, 이 표는 런타임 규칙만 정한다:
// 채널, 이득 보정, 덕킹, 동시 재생 수, 변형, 이중 위상, 자막 키, 불러오기 묶음, 장면 기본 환경·음악 조합.
import type { AmbienceId, AudioCue, CaptionKey } from '../app/contracts.ts';

export type Channel = 'music' | 'amb' | 'sfx' | 'ui';
export const CHANNELS: readonly Channel[] = ['music', 'amb', 'sfx', 'ui'];

/** 채널별 동시 재생 상한(02-audio 2절 표). 장면 계획이 소유한 바탕·층·음악은 빼앗기지 않는다. */
export const CHANNEL_VOICES: Readonly<Record<Channel, number>> = { music: 2, amb: 8, sfx: 12, ui: 4 };
/** 신호별 동시 재생 기본값(6절 9). 걸음 2, 말뚝 4는 표에서 덮어쓴다. */
export const DEFAULT_CUE_VOICES = 3;
/** 같은 신호를 다시 내지 않는 간격(s) */
export const MIN_REPEAT_SECONDS = 0.05;
/** 신호 시각보다 이만큼 넘게 늦게 준비되면 원샷을 건너뛴다(s) */
export const LATE_LIMIT_SECONDS = 0.15;
/** 장면이 바뀔 때 남은 원샷을 끄는 시간(s) */
export const SCENE_CLEAR_FADE = 0.15;
/** 연출 건너뛰기·장면 정리 뒤 환경음을 끝 상태로 교차하는 기본 시간(s). 같은 묶음에서 명시한 값이 있으면 그것을 쓴다. */
export const SCENE_REVERT_FADE = 0.3;
/** 메뉴를 닫은 뒤 멈춘 위치에서 다시 들어오는 시간(s) */
export const RESUME_FADE = 0.2;
/** 설정 변경 반영 시간 상수(s) */
export const SETTINGS_TIME_CONSTANT = 0.05;
/** 반복음이 늦게 준비됐을 때 들어오는 시간(s) */
export const LATE_LOOP_FADE = 1.0;
/** 위치 팬 배율(02-audio 2절): 팬 = 화면 x × 0.6 */
export const PAN_SCALE = 0.6;
/** 이중 위상 바탕 반복의 좌우 팬과 각 이득(dB) */
export const DUAL_PAN = 0.7;
export const DUAL_GAIN_DB = -3;
/** 반복 피로 방지(6절 9): 재생 속도 ±3%, 음량 ±1.5 dB */
export const VARY_RATE = 0.03;
export const VARY_GAIN_DB = 1.5;

/** 덕킹 한 계기. 값은 dB(0 이하), 시간은 s */
export interface DuckSpec {
  readonly music: number;
  readonly amb: number;
  readonly attack: number;
  readonly release: number;
}

/** 신호음(전화·우체부·별) 덕킹: 음악 −6, 환경 −3, 공격 0.08 s, 복귀 0.6 s */
export const DUCK_SIGNAL: DuckSpec = { music: -6, amb: -3, attack: 0.08, release: 0.6 };
/** 확정 연출 덕킹: 음악 −3 */
export const DUCK_CONFIRM: DuckSpec = { music: -3, amb: 0, attack: 0.3, release: 0.6 };

/** 산발음 하나: 구간 신호와 간격(s) */
export interface SpotSpec {
  readonly id: string;
  readonly min: number;
  readonly max: number;
}

export interface BedSpec {
  /** 같은 버퍼를 반 주기 어긋나게 둘 재생해 넓힌다(모노 바탕 반복). false면 **단일** */
  readonly dual: boolean;
  readonly spots?: readonly SpotSpec[];
  /** 이 바탕이 깔린 동안의 덕킹(서리 밤·실내 프리셋) */
  readonly duck?: DuckSpec;
}

export interface MusicSpec {
  /** 멈춘 상태에서 시작할 때 페이드인(s). 반복음은 반복 시작점부터 */
  readonly fadeIn: number;
  /** 이 음악으로 바꿀 때 앞 음악의 페이드아웃(s) */
  readonly prevFadeOut?: number;
  /** 앞 음악이 다 줄어든 뒤 시작한다(고비·결말). false면 교차 */
  readonly afterPrev?: boolean;
  /** 이 음악이 나오는 동안의 덕킹(고비·결말 환경 −6 dB) */
  readonly duck?: DuckSpec;
}

/** 반복 파일을 원샷 신호로 부를 때(문짝 덜컹, 냉각기) */
export interface SignalLoopSpec {
  /** 반복 유지 시간(s). null이면 장면이 바뀔 때까지 */
  readonly hold: number | null;
  readonly fadeOut: number;
  /** 반복 파일의 앞부분만 짧게 내는 가상 구간(`sfx.cooler.hum#preview`) */
  readonly virtual?: Readonly<Record<string, { readonly duration: number; readonly fadeOut: number }>>;
}

export type LoadGroup = 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5';
/** 묶음 순서. 앞 묶음을 받는 동안 다음 묶음을 미리 받는다(6절 8). */
export const GROUP_ORDER: readonly LoadGroup[] = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'];

export interface CueDef {
  readonly channel: Channel;
  /** loop 반복 파일, once 한 번 재생, pack 구간 묶음(#이름) */
  readonly kind: 'loop' | 'once' | 'pack';
  readonly group: LoadGroup;
  /** 공용 묶음: 놓지 않고 묶음 진행을 바꾸지 않는다. */
  readonly shared?: boolean;
  /** 재생하지 않는 파일(지연 보정) */
  readonly playable?: false;
  /** 신호 기본 이득 보정(dB) */
  readonly gainDb?: number;
  /** 신호별 동시 재생 상한(기본 3) */
  readonly maxVoices?: number;
  /** 변형 무작위·재생 속도·음량 흔들림 */
  readonly vary?: boolean;
  /** 재생 동안의 덕킹(신호음) */
  readonly duck?: DuckSpec;
  /** 자막: 구간 이름(`main`은 구간 없이 부름, `*`는 모든 구간) → 자막 키 */
  readonly captions?: Readonly<Record<string, CaptionKey>>;
  /** 제작 명세의 구간 이름(검사·실험실용). 실제 위치는 manifest가 준다. */
  readonly regions?: readonly string[];
  /** 팬 자동화(화면 x 경로, 구간 이름 → 점들). 호출이 pan을 주면 쓰지 않는다. */
  readonly sweep?: Readonly<Record<string, readonly number[]>>;
  /** 압축 상태로만 받고 요청될 때 디코딩한다(음악·큰 반복음). */
  readonly decode?: 'on-demand';
  readonly music?: MusicSpec;
  readonly bed?: BedSpec;
  readonly signalLoop?: SignalLoopSpec;
  /** 이 신호가 나는 동안 새 음악 시작을 미룬다(도입 별 뒤 furrow 2.0 s 페이드인) */
  readonly holdMusic?: boolean;
}

const vars = (prefix: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${prefix}.${i + 1}`);

const loopMusic = (group: LoadGroup, music: MusicSpec, extra: Partial<CueDef> = {}): CueDef => ({
  channel: 'music',
  kind: 'loop',
  group,
  decode: 'on-demand',
  music,
  ...extra,
});
const endingMusic = (): CueDef => ({
  channel: 'music',
  kind: 'once',
  group: 'G5',
  decode: 'on-demand',
  music: { fadeIn: 0.05, prevFadeOut: 2.0, afterPrev: true, duck: { music: 0, amb: -6, attack: 2.0, release: 2.0 } },
});
const bed = (group: LoadGroup, spec: BedSpec, extra: Partial<CueDef> = {}): CueDef => ({
  channel: 'amb',
  kind: 'loop',
  group,
  decode: 'on-demand',
  bed: spec,
  ...extra,
});
const sfx = (group: LoadGroup, kind: CueDef['kind'], extra: Partial<CueDef> = {}): CueDef => ({ channel: 'sfx', kind, group, ...extra });

const PRESET_DUCK = (music: number): DuckSpec => ({ music, amb: 0, attack: 1.0, release: 1.0 });

/**
 * 신호표. 키는 02-audio 4절 ID(`#이름` 없이). 묶음: G0 타이틀 뒤(보정·UI·도입·1번·공용), G1 2·3번과 쉼, G2 4·5번,
 * G3 6·7번과 양파 고르기, G4 8번, G5 9·10번과 결말.
 */
export const CUES: Readonly<Record<string, CueDef>> = {
  // ── 보정
  'sys.calibrate': { channel: 'ui', kind: 'once', group: 'G0', shared: true, playable: false },

  // ── 음악
  'mus.furrow': loopMusic('G0', { fadeIn: 2.0 }, { shared: true }),
  'mus.crisis': loopMusic(
    'G4',
    { fadeIn: 0.6, prevFadeOut: 1.5, afterPrev: true, duck: { music: 0, amb: -6, attack: 1.5, release: 1.5 } },
    { captions: { '*': 'crisis-music' } },
  ),
  'mus.rest': loopMusic('G1', { fadeIn: 2.0, prevFadeOut: 1.0 }),
  'mus.ending.hope': endingMusic(),
  'mus.ending.survive': endingMusic(),
  'mus.ending.broken': endingMusic(),
  'mus.ending.secret': endingMusic(),

  // ── 환경 바탕·층
  'amb.farm.dusk': bed('G0', {
    dual: true,
    spots: [
      { id: 'amb.spot.birds#dusk', min: 2.5, max: 7 },
      { id: 'amb.spot.dog', min: 25, max: 50 },
    ],
  }),
  'amb.farm.cold': bed('G1', { dual: true, spots: [{ id: 'amb.spot.birds#morning', min: 6, max: 14 }] }),
  'amb.frost-night': bed('G2', { dual: false, spots: [{ id: 'amb.spot.dog', min: 40, max: 80 }], duck: PRESET_DUCK(-6) }),
  'amb.dry': bed('G2', { dual: true, spots: [{ id: 'amb.spot.birds#morning', min: 10, max: 20 }] }),
  // 우박 진입 6.5 s는 화면과 맞아야 하므로 미리 디코딩한다.
  'amb.hail': { channel: 'amb', kind: 'once', group: 'G3', bed: { dual: false } },
  'amb.after-hail': bed('G3', { dual: true }),
  'amb.warm': bed('G3', { dual: true }),
  'amb.frogs': bed('G3', { dual: true }),
  'amb.bright': bed('G3', { dual: true, spots: [{ id: 'amb.spot.birds#lark', min: 3, max: 8 }] }),
  'amb.market': bed('G1', { dual: true }),
  'amb.nursery': bed('G2', { dual: true }),
  'amb.meeting': bed('G3', { dual: true, duck: PRESET_DUCK(-3) }),
  'amb.sort-shed': bed('G3', { dual: false, duck: PRESET_DUCK(-6) }),
  'amb.office': bed('G5', { dual: false, duck: PRESET_DUCK(-3) }),
  'amb.hut-night': bed('G1', { dual: true }),
  'amb.wind-gust': bed('G5', { dual: true }),
  'amb.spot.birds': { channel: 'amb', kind: 'pack', group: 'G0', shared: true, regions: [...vars('dusk', 6), ...vars('morning', 4), ...vars('lark', 4)] },
  'amb.spot.dog': { channel: 'amb', kind: 'pack', group: 'G0', shared: true, regions: vars('main', 2) },

  // ── UI(효과 음량을 따른다)
  'sfx.ui.preview': { channel: 'ui', kind: 'once', group: 'G0', shared: true },
  'sfx.ui.confirm': { channel: 'ui', kind: 'once', group: 'G0', shared: true },
  // 상대 음량 차(02-audio 제작 기록 4): 파일에 반영하고 남은 몫만 이득으로 보정한다.
  'sfx.ui.cancel': { channel: 'ui', kind: 'once', group: 'G0', shared: true, gainDb: -2 },

  // ── 공통·1번
  'sfx.step.soil': sfx('G0', 'pack', { shared: true, maxVoices: 2, vary: true, regions: vars('main', 6) }),
  'sfx.step.wood': sfx('G0', 'pack', { shared: true, maxVoices: 2, vary: true, regions: vars('main', 6) }),
  'sfx.sack.drop': sfx('G0', 'pack', { vary: true, regions: vars('main', 3) }),
  'sfx.granule': sfx('G0', 'once', { sweep: { main: [-0.8, 0.8] } }),
  'sfx.fork': sfx('G0', 'pack', { vary: true, regions: vars('main', 3) }),
  'sfx.window.shut': sfx('G0', 'once', { captions: { '*': 'window-shut' } }),
  'sfx.seed.sow': sfx('G0', 'pack', { regions: ['sow', 'plant'] }),
  'sfx.star.rise': sfx('G0', 'once', { shared: true, duck: DUCK_SIGNAL, holdMusic: true }),

  // ── 2·10번
  'sfx.paper.flutter': sfx('G1', 'pack', { vary: true, regions: vars('main', 3) }),
  'sfx.stamp': sfx('G1', 'once'),
  'sfx.box.fold': sfx('G1', 'pack', { regions: ['fold', 'string', 'stack'] }),
  'sfx.pen': sfx('G1', 'pack', { regions: ['short', 'long'] }),

  // ── 3번·전화 공통
  'sfx.phone.ring': sfx('G1', 'pack', {
    shared: true,
    duck: DUCK_SIGNAL,
    regions: ['main', 'notify'],
    captions: { main: 'phone-ring', notify: 'phone-notify' },
  }),
  'sfx.postman.motif': sfx('G1', 'once', { shared: true, duck: DUCK_SIGNAL, captions: { '*': 'postman-horn' } }),
  'sfx.bike': sfx('G1', 'pack', { regions: ['arrive', 'depart'], sweep: { arrive: [1, 0.35], depart: [0.35, 1] } }),
  'sfx.van.door': sfx('G1', 'pack', { regions: ['nudge', 'open'] }),
  'sfx.hoe': sfx('G1', 'pack', { vary: true, regions: vars('main', 4) }),
  'sfx.weed.pull': sfx('G1', 'pack', { vary: true, regions: vars('main', 3) }),

  // ── 4번
  'sfx.fleece.unroll': sfx('G2', 'pack', { vary: true, regions: ['short', 'cover'] }),
  'sfx.flashlight.click': sfx('G2', 'once'),
  'sfx.drill': sfx('G2', 'pack', { regions: ['far', 'run'], captions: { far: 'drill-far' } }),
  'sfx.water.flow': sfx('G2', 'once'),
  'sfx.drip': sfx('G2', 'pack', { vary: true, regions: vars('main', 5) }),

  // ── 6번
  'sfx.hail.roof': sfx('G3', 'once', { captions: { '*': 'hail-roof' } }),
  'sfx.shutter': sfx('G3', 'once'),
  'sfx.shears': sfx('G3', 'pack', { vary: true, regions: vars('main', 3) }),
  'sfx.sprayer': sfx('G3', 'pack', { regions: ['puff', 'run'] }),
  'sfx.sack.fill': sfx('G3', 'pack', { vary: true, regions: vars('main', 3) }),
  'sfx.calendar.flip': sfx('G3', 'once'),

  // ── 7번
  'sfx.chalk': sfx('G3', 'pack', { vary: true, regions: ['word', ...vars('stroke', 3)] }),
  'sfx.coin': sfx('G2', 'once', { vary: true }),
  'sfx.sorter.start': sfx('G3', 'pack', { regions: ['nudge', 'start'] }),
  'sfx.chair': sfx('G3', 'pack', { vary: true, regions: vars('main', 2) }),

  // ── 8번
  'sfx.truck': sfx('G4', 'pack', { regions: ['arrive', 'depart'], sweep: { arrive: [1, 0.2], depart: [0.2, 1] } }),
  'sfx.tractor': sfx('G4', 'pack', { regions: ['puff', 'run'], sweep: { run: [-0.8, 0.8, -0.8] } }),
  'sfx.store.door': sfx('G4', 'once', { captions: { '*': 'store-door' } }),
  'sfx.cooler.hum': sfx('G4', 'loop', {
    captions: { main: 'cooler-hum' },
    signalLoop: { hold: 6, fadeOut: 1.0, virtual: { preview: { duration: 0.6, fadeOut: 0.15 } } },
  }),
  'sfx.fire.light': sfx('G4', 'once'),
  'sfx.lid.rattle': sfx('G4', 'once'),
  'sfx.label': sfx('G4', 'pack', { vary: true, regions: vars('main', 2) }),

  // ── 9·10번
  'sfx.stake.hit': sfx('G2', 'pack', { maxVoices: 4, vary: true, regions: [...vars('main', 3), 'soft'] }),
  'sfx.card.slide': sfx('G2', 'pack', { regions: ['main', 'long'] }),
  'sfx.pin': sfx('G5', 'once', { vary: true }),
  'sfx.seed.rattle': sfx('G5', 'once'),

  // ── 양파 고르기
  'sfx.sort.roll': sfx('G3', 'once', { vary: true }),
  'sfx.sort.ok': sfx('G3', 'once', { vary: true }),
  'sfx.sort.miss': sfx('G3', 'once', { vary: true, gainDb: -1.5 }),
  'sfx.sort.heavy': sfx('G3', 'once', { vary: true, gainDb: 1.5 }),
  'sfx.sack.tie': sfx('G3', 'once'),

  // ── 원두막의 밤(쉼은 2번 뒤부터 열릴 수 있어 G1)
  'sfx.star.link': sfx('G1', 'pack', { regions: ['1', '2', '3', '4', '5', '6', '7'] }),
  'sfx.star.wrong': sfx('G1', 'once'),
  'sfx.star.complete': sfx('G1', 'once'),

  // ── 결말·소포
  'sfx.door.rattle': sfx('G5', 'loop', { captions: { '*': 'door-rattle' }, signalLoop: { hold: null, fadeOut: 1.0 } }),
  'sfx.parcel.load': sfx('G5', 'once'),
};

export const SIGNAL_IDS: readonly string[] = Object.keys(CUES);

// ───────── 단계 기본 환경·음악(02-audio 3절)

export interface AmbienceLayer {
  readonly id: string;
  readonly gainDb: number;
  /** 장면 효과로 끄고 켜는 층 */
  readonly tag?: 'frogs';
}

export interface AmbienceDef {
  readonly bed: string | null;
  readonly layers?: readonly AmbienceLayer[];
  readonly music: string | null;
  /** 이 단계로 바꿀 때 교차 시간(s). 기본 1.0 */
  readonly fade?: number;
  /** 모든 장면 덮어쓰기·층을 무시하고 ui만 남긴다(타이틀·현실 속 이야기) */
  readonly silent?: boolean;
}

/**
 * AmbienceId → 단계 기본 조합. 사건 fx는 밭의 기본값이고, 소형 무대(시장·육묘장·회관·선별장·사무실)와 우박 순서는
 * 무대가 sceneAmbience·sceneMusic으로 덮어쓴다. 기본값은 연출을 건너뛰었을 때의 끝 상태다(우박은 바로 amb.after-hail).
 */
export const AMBIENCE: Readonly<Record<AmbienceId, AmbienceDef>> = {
  title: { bed: null, music: null, silent: true },
  silence: { bed: null, music: null, silent: true, fade: 2.0 },
  // 인물 소개: 저녁 밭 바탕을 −6 dB 층으로만 깔고 음악은 없다(02-audio 3절). 도입·1번에서 dusk로 바뀌며 furrow가 들어온다.
  intro: { bed: null, layers: [{ id: 'amb.farm.dusk', gainDb: -6 }], music: null },
  dusk: { bed: 'amb.farm.dusk', music: 'mus.furrow' },
  cold: { bed: 'amb.farm.cold', music: 'mus.furrow' },
  dry: { bed: 'amb.dry', music: 'mus.furrow' },
  rain: { bed: 'amb.after-hail', music: null },
  warm: { bed: 'amb.warm', layers: [{ id: 'amb.frogs', gainDb: 0, tag: 'frogs' }], music: 'mus.furrow' },
  bright: { bed: 'amb.bright', layers: [{ id: 'amb.frogs', gainDb: -8, tag: 'frogs' }], music: 'mus.furrow' },
  night: { bed: 'amb.hut-night', music: 'mus.rest' },
  'ending-hope': { bed: 'amb.farm.dusk', music: 'mus.ending.hope', fade: 2.0 },
  'ending-survive': { bed: 'amb.farm.dusk', music: 'mus.ending.survive', fade: 2.0 },
  'ending-broken': { bed: 'amb.wind-gust', music: 'mus.ending.broken', fade: 2.0 },
};

/** 저장고 냉각기 바탕(`cooler-bed`, 결말 흔적 trace.storage-power-bills): 환경 채널 −12 dB */
export const COOLER_BED: AmbienceLayer = { id: 'sfx.cooler.hum', gainDb: -12 };

// ───────── 앱 범용 신호(AudioCue)

export interface CueAction {
  /** 즉시 내는 신호 */
  readonly signal?: string;
  /** 차례로 내는 신호(신호, 지연 s). 무대가 없을 때 앱이 보내는 우체부·소포 */
  readonly sequence?: readonly (readonly [string, number])[];
  /** 단계 음악 덮어쓰기(다음 단계 기본값이 바뀌거나 sceneMusic(null)이면 풀린다) */
  readonly music?: string;
}

/**
 * AudioCue → 소리. 선택을 평가하지 않는다(1절): 자원 증감·확률 결과·보상에는 소리를 붙이지 않고 화면 문구와 막대가 알린다.
 * 가리키기(focus)는 소리가 없다(4절 sfx.ui.preview).
 */
export const AUDIO_CUE_ACTIONS: Readonly<Record<AudioCue, CueAction | null>> = {
  focus: null,
  preview: { signal: 'sfx.ui.preview' },
  confirm: { signal: 'sfx.ui.confirm' },
  cancel: { signal: 'sfx.ui.cancel' },
  'stat-change': null,
  'enter-cost': null,
  'risk-reveal': null,
  crisis: { music: 'mus.crisis' },
  postman: {
    sequence: [
      ['sfx.bike#arrive', 0],
      ['sfx.postman.motif', 1.6],
    ],
  },
  'rest-star': null,
  reward: null,
  ending: null,
  secret: { music: 'mus.ending.secret' },
  parcel: {
    sequence: [
      ['sfx.bike#arrive', 0],
      ['sfx.postman.motif', 1.6],
      ['sfx.parcel.load', 3.4],
      ['sfx.bike#depart', 4.4],
    ],
  },
};

// ───────── 장면 효과(StageSoundSink.sceneEffect)

export type SceneEffectId = 'hail-muffle' | 'frogs-off' | 'frogs-on' | 'frogs-absent' | 'cooler-bed' | 'confirm-duck' | 'confirm-duck-end';
export const SCENE_EFFECTS: readonly SceneEffectId[] = [
  'hail-muffle',
  'frogs-off',
  'frogs-on',
  'frogs-absent',
  'cooler-bed',
  'confirm-duck',
  'confirm-duck-end',
];
/** 장면 효과가 내는 자막. frogs-absent는 trace.sprayer가 있는 판의 8번 진입용이라 자막이 없다. */
export const EFFECT_CAPTIONS: Readonly<Partial<Record<SceneEffectId, CaptionKey>>> = {
  'hail-muffle': 'hail-muffle',
  'frogs-off': 'frogs-stop',
};

/** 우박 뒤 먹먹함(2절): 40 ms에 끊고 1.5 s 동안 환경 −40 dB, 이어 3.0 s에 걸쳐 저역 통과 800 Hz → 20 kHz */
export const MUFFLE = {
  cut: 0.04,
  hold: 1.5,
  holdDb: -40,
  open: 3.0,
  fromHz: 800,
  toHz: 20000,
  /** 함께 끊는 신호 */
  cutIds: ['amb.hail', 'sfx.hail.roof'],
  /** 이어 들어오는 바탕 */
  after: 'amb.after-hail',
} as const;

/** 개구리 층을 끊는 시간(s, 6번 병해 A 확정) */
export const FROGS_OFF_FADE = 1.0;

/** 음악·환경 바탕을 명시적으로 비우는 장면 덮어쓰기 ID(null은 단계 기본으로 돌아감) */
export const NONE_ID = 'none';

// ───────── 자막(7절)

/** 모든 자막 키. 시험에서 신호표·효과가 하나도 빠짐없이 내는지 확인한다. */
export const CAPTION_KEYS: Readonly<Record<CaptionKey, true>> = {
  'hail-roof': true,
  'hail-muffle': true,
  'phone-ring': true,
  'phone-notify': true,
  'postman-horn': true,
  'window-shut': true,
  'drill-far': true,
  'frogs-stop': true,
  'store-door': true,
  'cooler-hum': true,
  'door-rattle': true,
  'crisis-music': true,
};

/** `id#구간`의 자막 키. 구간 없이 부르면 `main`으로 찾고 `*`는 모든 구간에 맞는다. */
export function captionFor(id: string): CaptionKey | null {
  const hash = id.indexOf('#');
  const base = hash < 0 ? id : id.slice(0, hash);
  const region = hash < 0 ? 'main' : id.slice(hash + 1);
  const caps = CUES[base]?.captions;
  if (!caps) return null;
  return caps[region] ?? caps['*'] ?? null;
}

/** 묶음 순번(0~) */
export function groupIndex(group: LoadGroup): number {
  return GROUP_ORDER.indexOf(group);
}

/** 신호별 동시 재생 상한 */
export function maxVoicesFor(id: string): number {
  return CUES[id]?.maxVoices ?? DEFAULT_CUE_VOICES;
}
