// 1장 「모종 심는 가을」 대본.
// - 원고 문장(STORY02: 도입·사건 본문·선택 칸·결과)은 문장 단위로 잘라서만 쓴다. script.test.ts가 다시 이어 붙여
//   원문과 한 글자도 다르지 않은지 확인한다.
// - DRAFT의 대사는 원고 밖 초안이다(원고 docs/features/stories/02.md 반영과 검수 전). 이야기 문장에는 숫자를 쓰지 않고,
//   어느 길도 옳다·그르다 말하지 않는다. 퇴비 흙이 부드러워지는 보상은 뒤 사건과 결말 몫이라 여기서 말하지 않는다.
// - RULES·UI 문구는 규칙 데이터(STORY02.limit·hope·labels)에서 만든다.
import { STORY02 } from '../data/story02.ts';
import type { Quad } from '../data/types.ts';
import { josa } from '../ui/text.ts';
import type { Clue, Way } from './progress.ts';

/** 문장 단위로 자른다. 이어 붙이면(공백 하나) 원문이 된다. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.?!…])\s+/u);
}

const PLANT = STORY02.events.find((e) => e.id === 'plant')!;
const NEXT = STORY02.events.find((e) => e.slot === PLANT.slot + 1)!;

export const STORY = {
  title: STORY02.title,
  character: STORY02.character,
  role: STORY02.role,
  roleCard: STORY02.intro.roleCard,
  sdg: STORY02.sdg,
  /** 하늘에 별이 떠오를 때의 두 문장 */
  cine: STORY02.intro.cine,
  /** 도입 다섯 문장 */
  intro: sentences(STORY02.intro.text),
  chapter: { no: PLANT.slot, of: STORY02.slots.length, title: PLANT.title },
  /** 사건 본문 다섯 문장: [0~1] 들어설 때, [2~3] 흙을 쥘 때, [4] 일어서며 */
  event: sentences(PLANT.text),
  next: { no: NEXT.slot, title: NEXT.title },
  reality: STORY02.reality,
} as const;

/** 일기장 끝의 다음 이야기 안내. 이 체험은 1장 단독(출시 단위 ‘가’)이라 다음 장이 없음을 밝힌다. */
export const NEXT_NOTE = `다음 이야기는 ${NEXT.slot} / ${STORY02.slots.length} 「${NEXT.title}」${josa(NEXT.title, '이다', '다')}. 이 체험에는 첫째 이야기까지 들어 있다.`;

/** 원고 선택 칸(A·B·C). label·result는 원문 그대로다. */
export const CHOICE: Readonly<Record<Way, { readonly mark: string; readonly label: string; readonly result: string; readonly d: Quad }>> = {
  fertilizer: { mark: 'A', label: PLANT.choices[0]!.l, result: PLANT.choices[0]!.r!, d: PLANT.choices[0]!.d! },
  compost: { mark: 'B', label: PLANT.choices[1]!.l, result: PLANT.choices[1]!.r!, d: PLANT.choices[1]!.d! },
  barley: { mark: 'C', label: PLANT.choices[2]!.l, result: PLANT.choices[2]!.r!, d: PLANT.choices[2]!.d! },
};

export const LABELS = STORY02.labels;
export const START = STORY02.start;

const hopeLabel = STORY02.labels[STORY02.hope.idx]!;
/** 한 해의 규칙(장부 첫 장). 규칙 데이터에서 만든다. */
export const RULES = {
  heading: '올해 지킬 네 가지',
  lines: [
    `한 해 동안 고비가 ${STORY02.slots.length}번 찾아온다. 고를 때마다 네 가지가 오르내린다.`,
    `어느 하나라도 ${STORY02.limit} 아래로 떨어지면 한 해를 버티지 못한다.`,
    `‘${hopeLabel}’${josa(hopeLabel, '을', '를')} ${STORY02.hope.min} 이상, 넷 모두를 ${STORY02.hope.floor} 이상으로 지키면 희망이 보인다.`,
  ],
  hopeIdx: STORY02.hope.idx,
  hopeMin: STORY02.hope.min,
  floor: STORY02.hope.floor,
  limit: STORY02.limit,
} as const;

/** 희망 자원 한 줄(일기·글로 하기) */
export function hopeLine(stats: readonly number[]): string {
  const v = stats[RULES.hopeIdx]!;
  const name = `‘${hopeLabel}’${josa(hopeLabel, '은', '는')} ${v}`;
  if (v >= RULES.hopeMin) return `${name}. 희망 조건(${RULES.hopeMin})을 넘었다.`;
  const floor = v <= RULES.floor ? ` 최소선 ${RULES.floor}에 닿아, 더 내려가면 희망이 멀어진다.` : '';
  return `${name}. 희망 조건(${RULES.hopeMin})까지 ${RULES.hopeMin - v} 남았다.${floor}`;
}

/** 원고 밖 초안 대사. 말한 사람: null은 박경작의 속생각 */
export const DRAFT = {
  /** 도입 뒤 첫 혼잣말 */
  arrive: ['해가 지기 전에 모종을 심어야 한다.'],
  /** 흙을 쥐고 일어선 뒤 세 가지를 둘러보는 장면의 혼잣말 */
  tour: '비료, 퇴비… 아니면 한쪽을 쉬게 하거나.',
  tourWhere: { fertilizer: '창고 앞 비료 포대', compost: '퇴비 더미와 쇠스랑', barley: '원두막 옆 보리 씨 바구니' } as Readonly<Record<Way, string>>,
  /** 들어 볼 때의 생각. 얻는 것과 치를 것을 함께 말한다. */
  pick: {
    fertilizer: '이거면 하루면 끝난다. 몸도 편하고. 포대 값은 또 올랐고, 딱딱한 흙은 그대로겠지.',
    compost: '볏짚과 깻묵을 섞어 띄워 흙에 먹인다. 품이 들고, 냄새가 옆집까지 갈 거다.',
    barley: '창고 쪽 세 이랑은 올해 양파 대신 보리로 덮어 쉬게 하자. 그만큼 거둘 것은 줄겠지만.',
  } as Readonly<Record<Way, string>>,
  putBack: '내려놓고, 조금 더 생각해 보자.',
  /** 확정 물음과 단추 */
  confirmAsk: (label: string) => `올해는 ‘${label}’${josa(label, '으로', '로')} 정할까?`,
  confirmYes: '그렇게 한다',
  confirmNo: '조금 더 생각한다',
  decided: '그래, 올해는 이렇게 하자.',
  /** 퇴비 섞기 */
  mixed: '볏짚 한 켜, 깻묵 한 켜. 뒤집어 쌓았다. 이제 밭으로 져 나른다.',
  compostHalf: '허리가 뻐근하다. 아직 절반.',
  neighborSmell: '아이고, 냄새야…',
  windowThought: '창을 닫는구나. 미안하게 됐다.',
  tended: {
    fertilizer: '벌써 끝났다. 흰 알갱이가 흙 위에 남아 있다.',
    compost: '다 냈다. 허리를 펴기가 힘들다.',
    barley: '세 이랑은 이제 보리 몫이다.',
  } as Readonly<Record<Way, string>>,
  planted: '올해도 심었다. 이제 이 밭이 겨울을 난다.',
  postmanCall: '박 어르신, 편지요!',
  thanks: '고맙네, 조심히 가게.',
  letter: ['도매시장에서 온 출하 안내다.', '내일은 시장에 한번 나가 봐야겠다.'],
  /** 장부를 덮으며 남기는 한 줄 */
  diary: {
    fertilizer: '몸은 덜 고됐다. 포대 값만큼 장부가 무거워졌다.',
    compost: '허리는 아프고 옆집 창은 닫혔다. 흙이 어떻게 답할지는 봄이 되어야 안다.',
    barley: '세 이랑을 쉬게 했다. 그 몫만큼 올겨울은 덜 벌고 나야 한다.',
  } as Readonly<Record<Way, string>>,
  clue: {
    sheet: ['해마다의 양파 값을 적어 둔 종이다. 해마다 숫자가 들쭉날쭉하다.', '올해 칸은 아직 비어 있다.'],
    ledger: ['작년 칸에는 비료값, 품값, 그리고 남은 돈. 얼마 안 된다.'],
    cold: ['값이 나쁠 때 양파를 넣어 두는 저온 창고다. 넣어 두는 동안에도 전기는 먹는다.'],
    hut: ['예전엔 여름이면 여기 다 같이 누워 별을 봤다.'],
  } as Readonly<Record<Clue, readonly string[]>>,
} as const;

export type Line = readonly [speaker: 'park' | 'think' | 'neighbor', text: string];

/** 옆집 농부와의 대화. 무엇을 들고 갔느냐, 이미 일을 시작했느냐에 따라 다르다. */
export function neighborTalk(carrying: Way | null, talks: number, started: Way | null = null): readonly Line[] {
  if (started) {
    return {
      fertilizer: [['neighbor', '벌써 뿌리는구먼. 해 지기 전에 끝나겠네.']] as Line[],
      compost: [['neighbor', '정말 그걸 다 져 나를 셈이야? 허리 조심해.']] as Line[],
      barley: [['neighbor', '보리 뿌렸네. 봄에 파랗게 올라오겠어.']] as Line[],
    }[started];
  }
  switch (carrying) {
    case 'fertilizer':
      return [
        ['neighbor', '우리도 그걸로 했어. 하루면 끝나니 좋지.'],
        ['neighbor', '값이 또 올랐더라. 그래도 일손 생각하면 별수 있나.'],
      ];
    case 'compost':
      return [
        ['neighbor', '어이구, 그거 우리 집 앞으로 지나가려고?'],
        ['park', '바람이 저쪽으로 불면 좋겠는데.'],
        ['neighbor', '냄새 심하면 창문 좀 닫을게. 서운해 말고.'],
      ];
    case 'barley':
      return [
        ['neighbor', '세 이랑을 놀린다고? 그럼 올해 양파는 그만큼 덜 나오겠네.'],
        ['park', '흙도 숨 좀 쉬어야지. 장부가 걱정이지만.'],
      ];
    case null:
      return talks === 0
        ? [
            ['neighbor', '벌써 모종 심을 때네. 허리는 좀 어때?'],
            ['park', '작년만 못하지. 흙도 나도.'],
            ['neighbor', '우리 밭도 딱딱해. 비료값은 또 올랐고.'],
          ]
        : [['neighbor', '해 넘어가기 전에 끝내야지. 뭘 먹일지는 정했어?']];
  }
}

export const NAMES = { park: STORY02.character, neighbor: '옆집 농부', postman: '우체부' } as const;

/** 화면 안내(목표·행동 이름). 이야기 문장이 아니라 조작 안내다. */
export const UI = {
  goal: {
    soil: '밭의 흙을 만져 본다',
    choose: '밭에 무엇을 먹일지 골라 들어 본다',
    carry: {
      fertilizer: '비료를 이랑에 뿌린다',
      compost: '퇴비 더미에 볏짚과 깻묵을 섞는다',
      barley: '창고 쪽 이랑에 보리를 뿌린다',
    } as Readonly<Record<Way, string>>,
    compostLoad: '퇴비를 한 짐 지고 밭으로 간다',
    compostSpread: '퇴비를 이랑에 낸다',
    more: { fertilizer: '남은 이랑에도 뿌린다', compost: '남은 이랑에도 낸다', barley: '보리를 마저 뿌린다' } as Readonly<Record<Way, string>>,
    again: { fertilizer: '비료 포대를 다시 멘다', compost: '퇴비를 한 짐 지고 밭으로 간다', barley: '보리 씨 바구니를 다시 든다' } as Readonly<Record<Way, string>>,
    tray: '둑의 모종 상자를 가져온다',
    plant: '고랑에 모종을 심는다',
    trayMore: '모종 한 상자를 더 가져온다',
    postman: '우체부에게 편지를 받는다',
    ledger: '창고 앞 장부에 오늘을 적는다',
  },
  act: {
    soil: '흙을 쥐어 본다',
    sheet: '벽의 값 종이를 본다',
    ledgerPeek: '장부를 들춰 본다',
    ledgerWrite: '장부에 오늘을 적는다',
    cold: '저온 창고를 살핀다',
    hut: '원두막을 본다',
    neighbor: '옆집 농부에게 말을 건다',
    neighborShow: '들고 있는 것을 보여 준다',
    pick: { fertilizer: '비료 포대를 멘다', compost: '쇠스랑을 든다', barley: '보리 씨 바구니를 든다' } as Readonly<Record<Way, string>>,
    putBack: '도로 내려놓는다',
    mix: '볏짚과 깻묵을 섞는다',
    load: '퇴비를 한 짐 진다',
    tend: { fertilizer: '비료를 뿌린다', compost: '퇴비를 낸다', barley: '보리를 뿌린다' } as Readonly<Record<Way, string>>,
    tray: '모종 상자를 든다',
    plant: '모종을 심는다',
    letter: '편지를 받는다',
  },
  item: { fertilizer: '비료 포대', compost: '퇴비 한 짐', fork: '쇠스랑', barley: '보리 씨 바구니', tray: '모종 상자' },
  commitNote: '처음 밭에 손을 대면 올해 방법이 정해진다. 그 전에는 내려놓고 다시 고를 수 있다.',
} as const;
