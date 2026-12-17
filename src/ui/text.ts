// 화면 고정 문구는 이 파일 한 곳에서 관리한다. MVP는 한국어만 제공한다.
// - 원고 문구(사건 본문·선택·결과·결말·후일담·소포·현실 이야기)는 GameView의 이야기 데이터에서 그대로 쓴다. 여기서 고쳐 쓰지 않는다.
// - 평가성 단어(정답·오답·점수·등급·승리·패배 등)와 선택을 ‘잘못’으로 규정하는 말을 쓰지 않는다(평가 지침 K8).
//   원고의 8번 B 확률 표기(성공·실패)만 예외로 그대로 쓴다.
// - 예외: 앱이 시작되기 전에 보이는 문구(<title>, 시작 안내, <noscript>)는 index.html에 있다.
import type { CaptionKey } from '../app/contracts.ts';
import type { EndingKind, Mood } from '../data/types.ts';
import type { SaveNotice } from '../app/contracts.ts';
import type { StorageFailure } from '../save/storage.ts';

export const TEXT = {
  brand: 'LifeRoad17',
  storyTitle: '양파밭의 한 해',
  storyRole: '박경작 · 양파 농부',
  contextLost: {
    waiting: '3D 화면을 다시 준비하고 있습니다. 아래 단추로는 계속 진행할 수 있습니다.',
    stalled: '3D 화면이 돌아오지 않습니다. 글과 단추로 계속하거나 페이지를 다시 열어 주세요.',
    retry: '다시 열기',
  },
  /** 필수 모형을 받지 못해 기본 도형으로 대신 그릴 때 */
  assetFallback: {
    title: '일부 3D 모형을 간단한 모양으로 보여 줍니다',
    body: '모형 파일을 받지 못했습니다. 선택 표식과 이야기, 결과는 그대로입니다. 다시 시도하면 페이지를 다시 열고, 첫 화면의 이어 하기로 마지막 저장 지점부터 계속합니다.',
    retry: '다시 시도',
    close: '닫기',
    code: (n: number) => `대체한 모형 ${n}개`,
  },
  /** WebGL 없이 글과 단추로 진행할 때 */
  textMode: {
    title: '3D 무대 없이 글과 단추로 진행합니다',
    body: '이 브라우저에서 3D 화면을 열지 못했습니다. 이야기와 선택, 결말은 모두 같습니다.',
    badge: '글로 진행 중',
    retry: '3D 다시 시도',
    code: (code: string) => `문제 코드 · ${code}`,
  },

  common: {
    close: '닫기',
    back: '돌아가기',
    next: '다음',
    continue: '계속',
    loading: '불러오는 중',
  },

  hud: {
    label: '진행과 삶의 균형',
    progress: (n: number, total: number) => `${n} / ${total}`,
    progressLabel: (n: number, total: number) => `${total}개 사건 중 ${n}번째`,
    balance: '삶의 균형',
    menu: '메뉴',
    log: '지난 이야기',
    logKey: 'L',
    temporary: '임시 진행 · 저장되지 않음',
  },

  stats: {
    /** 화면 읽기용 한 줄 요약 */
    limit: (v: number) => `한계 ${v}`,
    floor: (v: number) => `희망 하한 ${v}`,
    target: (v: number) => `목표 ${v}`,
    atLimit: '한계에 닿음',
    danger: '위험',
    belowFloor: (floor: number) => `희망 하한 ${floor} 미만`,
    meetsTarget: (v: number) => `목표 ${v} 이상`,
    belowTarget: (v: number, gap: number) => `목표 ${v}까지 ${gap} 남음`,
    change: (d: string) => `직전 변화 ${d}`,
    noChange: '변화 없음',
    legend: (limit: number, floor: number, target: number, targetLabel: string) =>
      `막대의 붉은 선은 한계 ${limit}, 점선은 희망 하한 ${floor}, ${targetLabel}의 금빛 표시는 목표 ${target}입니다.`,
  },

  title: {
    newStory: '새 이야기',
    resume: '이어 하기',
    resumeDetail: (n: number, eventTitle: string) => `${n}번 사건 · ${eventTitle}부터`,
    savedAt: (when: string) => `저장 ${when}`,
    settings: '설정',
    recordsHeading: '지난 기록',
    recordsNone: '아직 본 결말이 없습니다.',
    endingsSeen: (n: number, total: number) => `본 결말 ${n} / ${total}`,
    hopeStar: '희망의 별이 켜져 있습니다',
    parcelSent: '양파 한 자루를 보낸 기록이 있습니다',
    noticesHeading: '저장 안내',
    notice: {
      'run-corrupt': '진행 기록을 읽지 못했습니다. 새 이야기로 시작할 수 있습니다. 결말 기록과 설정은 그대로입니다.',
      'records-corrupt': '결말 기록을 읽지 못해 빈 기록으로 시작합니다. 진행 중인 이야기와 설정은 그대로입니다.',
      'settings-reset': '일부 설정을 읽지 못해 기본값으로 되돌렸습니다.',
      temporary: '이 브라우저에서는 저장할 수 없어 임시로 진행합니다. 창을 닫으면 진행이 사라집니다.',
    } satisfies Record<SaveNotice['kind'], string>,
    noticeDetail: (detail: string) => `자세한 이유 · ${detail}`,
    keysHint: '키보드: Tab으로 이동, Enter로 누르기',
  },

  intro: {
    heading: '인물 소개',
    portraitAlt: '밀짚모자를 쓴 박경작',
    balanceHeading: '삶의 균형',
    balanceBody: (limit: number) => `네 자원 가운데 하나라도 ${limit} 이하로 내려가면 그 자리에서 한 해가 멈춥니다.`,
    hopeBody: (floor: number, target: number, targetLabel: string) =>
      `열 번째 선택을 마칠 때 모든 자원이 ${floor} 이상이고 ${targetLabel}${josa(targetLabel, '이', '가')} ${target} 이상이면 다음 가을을 희망으로 맞습니다.`,
    start: (v: number) => `시작 ${v}`,
    howHeading: '하는 법',
    how: [
      '무대의 소품이나 A·B·C 단추를 누르면 그 행동을 미리 봅니다. 미리 보기만으로는 아무것도 바뀌지 않습니다.',
      '‘이걸로 선택하기’를 눌러야 행동이 정해집니다. 정한 행동은 되돌릴 수 없습니다.',
      '키보드: A·B·C 또는 1·2·3으로 미리 보기, 방향키로 바꾸기, Enter로 정하기, Esc로 닫기·메뉴, L로 지난 이야기.',
    ],
    begin: '첫 사건으로',
  },

  event: {
    progress: (n: number, total: number) => `사건 ${n} / ${total}`,
    tag: { random: '돌발', crisis: '고비', work: '일' } as const,
    tagHelp: {
      random: '돌발 사건은 판마다 추첨됩니다.',
      crisis: '고비: 이 한 해에서 무게가 큰 선택입니다.',
      work: '이 사건 앞에 손으로 하는 일이 있습니다.',
    } as const,
    entered: '들어서며',
    echo: '회상',
    postman: '우체부의 수첩',
    showAll: '글 모두 보기',
    collapse: '본문 접기',
    expand: '본문 펼치기',
    choicesHeading: '할 수 있는 일',
    choicesHint: '소품이나 단추를 눌러 행동을 미리 봅니다.',
    changedTag: '앞선 선택으로 바뀜',
    changedBecause: (label: string) => `앞서 고른 ‘${label}’ 때문에 달라진 행동입니다.`,
    restTag: '쉼',
    restHelp: '쉼 표시: 쉬어 가는 선택입니다.',
    bondTag: '우체부와 함께',
    riskTag: '확률',
    previewing: '미리 보는 중',
    hintsLabel: '예감',
    hintsNone: '크게 달라질 자원은 보이지 않는다.',
    hintsIconNote: '방향은 감춰 두었습니다.',
    riskNote: (note: string) => `${note}. 결과는 정할 때 갈립니다.`,
    confirm: '이걸로 선택하기',
    cancel: '다른 행동 보기',
    resolving: '정한 행동이 무대에 펼쳐지는 중입니다.',
    entering: '무대를 준비하는 중입니다.',
    skipStaging: '연출 건너뛰기',
    choiceAria: (letter: string, label: string) => `${letter}. ${label}`,
    previewAnnounce: (letter: string, label: string, hints: string) => `${letter} 미리 보기. ${label}. 예감: ${hints}`,
    eventAnnounce: (n: number, total: number, title: string) => `사건 ${n} / ${total}. ${title}`,
    portraitAlt: (mood: string) => `박경작, ${mood} 얼굴`,
  },

  mood: {
    neutral: '담담한',
    worried: '걱정스러운',
    sad: '낙담한',
    determined: '결심한',
    hopeful: '희망찬',
  } satisfies Record<Mood, string>,

  hint: {
    up: '▲',
    down: '▼',
    unknown: '?',
    icon: '◆',
    srUp: '오름',
    srDown: '내림',
    srUnknown: '어느 쪽일지 모름',
    srIcon: '크게 흔들림',
  },

  result: {
    heading: '결과',
    chosen: (letter: string) => `${letter} 선택`,
    risk: (note: string, success: boolean) => `${note} · ${success ? '성공' : '실패'}`,
    changesHeading: '실제 변화',
    changesNote: '예감에 없던 변화도 모두 적었습니다.',
    clamped: '0~100 안으로 맞춤',
    beforeAfter: (before: number, after: number) => `${before} → ${after}`,
    enterHeading: '다음 사건에 들어서며',
    enterNote: '직전 선택과 따로, 이전에 남긴 선택 때문에 생긴 일입니다.',
    nextWork: (title: string) => `다음: ${title}`,
    nextRest: (title: string) => `다음: ${title}`,
    nextEnding: '다음: 결말',
    nextEvent: '다음 사건으로',
    continue: '다음',
    toEnding: '결말 보기',
    announce: (letter: string, label: string) => `${letter} 선택 결과. ${label}`,
  },

  window: {
    start: '시작',
    workSkip: '건너뛰기',
    restSkip: '그냥 쉰다',
    workControls: '키보드 ← → 또는 A·D, 마우스로 자루·상자나 아래 단추, 터치로 단추나 화면 왼쪽·오른쪽',
    restControls: '별을 번호 차례대로 누르거나 끌어 잇기. 키보드는 방향키·Tab으로 별을 옮기고 Enter·Space로 잇기, N은 다음 별',
    skipNote: '건너뛰어도 이야기와 선택은 그대로 이어집니다.',
    playSkip: '놀이 건너뛰기',
    playing: '놀이 중',
    hostLabel: (title: string) => `${title} 놀이 영역`,
    rewardHeading: (title: string) => `${title} · 마침`,
    workDone: (correct: number, total: number) => `${total}개 가운데 ${correct}개를 제자리에 골랐다.`,
    workReason: (label: string) => `고른 자루가 송장에 올라 ${label}에 보탬이 되었다.`,
    workSkipped: '고르기를 건너뛰었다. 이번 일로 바뀐 자원은 없다.',
    restDone: (pct: number) => `별을 차례대로 이었다. 숨 고르기 ${pct}%.`,
    restSkipped: '별을 잇지 않고 그냥 쉬었다.',
    restBonus: (label: string) => `일곱 별을 막힘없이 이어 가장 낮던 ${label}도 조금 회복했다.`,
    reward: (label: string, d: string) => `${label} ${d}`,
    continue: '계속',
  },

  ending: {
    kind: { hope: '희망의 길', survive: '버텨낸 길', broken: '멈춘 길', secret: '숨은 결말' } satisfies Record<EndingKind, string>,
    heading: '결말',
    finalHeading: '마지막 삶의 균형',
    limitHit: (labels: string) => `한계에 닿은 자원 · ${labels}`,
    limitHitAt: (step: number) => `${step}번째 선택 뒤 한 해가 멈췄다.`,
    belowFloor: (labels: string, floor: number) => `희망 하한 ${floor}보다 낮았던 자원 · ${labels}`,
    hopeGap: (label: string, gap: number, target: number) => `${label} 목표 ${target}까지 ${gap} 남음`,
    reached: (label: string, value: number, target: number) => `${label} ${value} · 목표 ${target}에 닿음`,
    rewardHeading: '별을 되찾을 때',
    epilogueHeading: '후일담',
    parcelHeading: '소포',
    parcelSent: (item: string, to: string) => `${item}${josa(item, '을', '를')} ${to}에게 보낸 기록이 남았습니다.`,
    parcelFirst: '처음 보낸 소포입니다.',
    pathHeading: '지나온 길',
    pathNote: '돌발 사건은 판마다 추첨됩니다. 다음 판에서는 다른 사건을 만날 수 있습니다.',
    recordsHeading: '기록',
    newKind: (name: string) => `처음 본 결말 · ${name}`,
    firstHope: '희망의 별이 켜졌습니다.',
    seen: (names: string) => `지금까지 본 결말 · ${names}`,
    toReality: '현실 속 이야기로',
    restart: '다시 하기',
    restartNote: '다시 하면 돌발 사건이 달라질 수 있습니다.',
    toTitle: '처음으로',
    announce: (kind: string, title: string) => `결말. ${kind}. ${title}`,
    staging: '결말 장면을 펼치는 중입니다.',
  },

  reality: {
    heading: '현실 속 이야기',
    recap: (kind: string, title: string) => `방금 본 결말 · ${kind} 「${title}」`,
    interviewHeading: '인터뷰',
    noticeHeading: '창작 안내',
    sdgHeading: (goal: number, title: string) => `지속가능발전목표 ${goal} · ${title}`,
    kGoal: (k: string) => `K-SDGs · ${k}`,
    storyHeading: '현실에서는',
    questionHeading: '함께 생각할 질문',
    pathHeading: '지나온 길 다시 보기',
    back: '결말로 돌아가기',
    restart: '다시 하기',
    toTitle: '처음으로',
  },

  log: {
    heading: '지난 이야기',
    empty: '아직 정한 행동이 없습니다.',
    randomHeading: '이번 판에서 만난 돌발 사건',
    choice: (n: number, title: string) => `${n}번 · ${title}`,
    picked: (letter: string, label: string) => `${letter} · ${label}`,
    enter: (n: number, title: string) => `${n}번 · ${title}에 들어서며`,
    work: (title: string) => `일 · ${title}`,
    rest: (title: string) => `쉼 · ${title}`,
    changes: '변화',
  },

  menu: {
    heading: '메뉴',
    resume: '이어서 하기',
    settings: '설정',
    log: '지난 이야기',
    toTitle: '처음으로',
    toTitleNote: '진행은 마지막으로 정한 행동까지 저장되어 있습니다.',
  },

  settings: {
    heading: '설정',
    textSize: '글자 크기',
    textSizes: { m: '보통', l: '크게', xl: '아주 크게' },
    textSpeed: '글 나타나는 속도',
    textSpeeds: { slow: '천천히', fast: '빠르게', now: '바로 모두' },
    sound: '소리',
    soundOn: '소리 켜기',
    master: '전체',
    music: '음악',
    ambience: '환경음',
    effects: '효과음',
    soundNote: '소리를 꺼도 중요한 소리는 화면 아래 자막으로 알려 줍니다.',
    motion: '움직임',
    motions: { system: '기기 설정 따르기', reduce: '줄이기', full: '모두 보기' },
    minigames: '일과 쉼 놀이',
    minigameModes: { normal: '보통', easy: '쉽게', off: '끄기' },
    minigameNote: '끄면 일·쉼 창과 그 보상이 모두 생략됩니다. 선택과 결말 조건은 같습니다.',
    hints: '예감 표시',
    hintModes: { dir: '방향 ▲▼', icon: '기호만', num: '숫자까지' },
    hintNote: '확률이 걸린 행동은 숫자로 보이지 않습니다.',
    recordsHeading: '기록',
    resetRecords: '결말 기록 지우기',
    percent: (v: number) => `${Math.round(v * 100)}%`,
  },

  dialog: {
    newRunTitle: '진행 중인 이야기가 있습니다',
    newRunBody: '새로 시작하면 지금 진행이 지워집니다. 본 결말 기록과 설정은 그대로 남습니다.',
    newRunAccept: '새로 시작하기',
    newRunCancel: '돌아가기',
    resetTitle: '결말 기록을 지울까요?',
    resetBody: '본 결말과 희망의 별, 소포 기록을 지웁니다. 진행 중인 이야기와 설정은 그대로입니다.',
    resetAccept: '지우기',
    resetCancel: '취소',
  },

  save: {
    title: '저장하지 못했습니다',
    failure: {
      unavailable: '이 브라우저에는 저장 공간이 없습니다.',
      security: '브라우저 설정이 저장을 막고 있습니다(사생활 보호 모드나 쿠키 차단).',
      quota: '저장 공간이 가득 찼습니다.',
      unknown: '알 수 없는 이유로 저장하지 못했습니다.',
    } satisfies Record<StorageFailure, string>,
    body: '이번 진행은 창을 닫기 전까지 임시로 이어집니다. 끝까지 진행할 수 있습니다.',
    retry: '다시 저장해 보기',
    continue: '임시로 계속하기',
  },

  captions: {
    heading: '소리 자막',
    lines: {
      'hail-roof': '[함석지붕을 두드리는 우박 소리]',
      'hail-muffle': '[소리가 멎고 귀가 먹먹하다]',
      'phone-ring': '[전화벨]',
      'phone-notify': '[휴대전화 알림]',
      'postman-horn': '[빨간 이륜차 경적]',
      'window-shut': '[옆집 덧창이 닫힌다]',
      'drill-far': '[멀리서 쿵 울리는 소리]',
      'frogs-stop': '[개구리 소리가 멎는다]',
      'store-door': '[저장고 문이 열린다]',
      'cooler-hum': '[저장고 냉각기만 웅웅거린다]',
      'door-rattle': '[창고 문이 바람에 덜컹거린다]',
      'crisis-music': '[음악이 낮게 가라앉는다]',
    } satisfies Record<CaptionKey, string>,
  },
} as const;

/** 화면에 쓰는 증감 표기. 음수는 수학 빼기 기호(U+2212)를 쓴다. */
export const MINUS = '−';

/** 마지막 글자의 받침에 따라 조사를 고른다(한글이 아니면 받침 없음으로 본다). */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return withoutFinal;
  return code % 28 !== 0 ? withFinal : withoutFinal;
}
