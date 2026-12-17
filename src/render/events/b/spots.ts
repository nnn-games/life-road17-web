// 6~10번 사건·흔적·결말이 함께 쓰는 주 무대 자리(무대 좌표 m). 근거: docs/scenes/02-staging.md 2절·5절.
// 명세 좌표가 다른 물체와 겹치는 곳은 옮겼고 이유를 적었다.
import type { StageEventView } from '../../../app/contracts.ts';
import type { TraceInfo, V3 } from '../../api.ts';
import { rowZ } from '../../onions.ts';

export const SPOT = {
  /** 6 우박 A: row.6의 찢긴 포기 무리 */
  hailPatch: [-1.6, 0, rowZ(6)] as V3,
  /** 6 우박 A 흔적: 잘라 낸 잎 더미(이랑 끝) */
  leafPile: [-3.65, 0, 1.0] as V3,
  /** spot.bank 둑 가운데(둑 높이 0.18) */
  bank: [0.6, 0.18, 2.85] as V3,
  /** 원두막 앞 왼쪽 기둥 앞면의 게시물 중심(지도·달력) */
  postBoard: [4.05, 1.2, 0.97] as V3,
  /**
   * 6 병해 A·흔적: 분무기. 명세 (−3.0, −1.5)는 창고 의자(x −3.87~−2.73, z −1.78~−1.42)와 겹쳐 의자 왼쪽 앞으로 옮겼다.
   * 8번 트랙터(z −0.73~0.73)와도 겹치지 않게 z −1.0에 둔다.
   */
  sprayer: [-3.9, 0, -1.0] as V3,
  /** 6 병해 B: 찬 자루가 놓이는 길가 */
  sackPath: { x0: 3.6, x1: 5.4, z: 3.55 },
  /** 6 우박 B 흔적: 창고 앞벽의 서류 사본(값 종이 오른쪽) */
  claimCopy: [-3.0, 1.35, -1.93] as V3,
  /** 8번 상인 트럭(왼쪽 길) */
  truck: [-4.0, 0, 3.6] as V3,
  /**
   * 8 A 트랙터(왼쪽 마당, 방위 90°, 길이 2.6 m). 명세 (−4.6, 0.3)은 세로 화면(768×1024)에서 뒷바퀴가 화면 밖으로 잘려(가림 0.24)
   * 오른쪽 뒤로 옮겼다. 앞코가 이랑 끝(x −3.2)에 닿을 듯 서서 갈아엎기 직전으로 보인다.
   */
  tractor: [-4.3, 0, 0.0] as V3,
  /** 8 C 솥 두 개(오른쪽 마당) */
  cauldron: [4.6, 0, 1.8] as V3,
  /** 8 C 병 탁자(솥 오른쪽, 긴 쪽이 z) */
  jarTable: [5.55, 0, 1.6] as V3,
  /**
   * 양파 고르기의 묶은 자루. 명세 (−2.9, −1.5)는 창고 의자와, 근처 (−2.6, −1.6)은 4번 서리 A 부직포 흔적과 겹쳐
   * 창고와 저온 저장고 사이 앞(저장고 문 왼쪽)으로 옮겼다.
   */
  workSack: [-2.35, 0, -2.05] as V3,
  /** 7 A 흔적: 마을 띠를 두른 자루·상자(퇴비 자리와 감나무 사이 앞) */
  coopGoods: [2.25, 0, -1.9] as V3,
  /** 7 B 흔적: 혼자 담은 상자(창고 왼쪽 앞) */
  privateCrates: [-5.35, 0, -1.72] as V3,
  /** 7 C 흔적: 열두 집 명단 칠판 종이(창고 의자 왼쪽 끝에 세워 기댐) */
  meetingBoard: [-3.74, 0.47, -1.74] as V3,
  /** 9 C 흔적: 게시판 쪽지 사본(창고 앞벽, 의자 위) */
  wallNote: [-2.95, 1.0, -1.94] as V3,
  /** 9 C+청년 흔적: 의자 위 수첩 */
  benchNotebook: [-3.74, 0.47, -1.48] as V3,
  /** 10 A 흔적: 창고 문간에 매단 씨앗 봉투 */
  seedHang: [-4.2, 1.62, -1.9] as V3,
  /** 10 B 흔적: 씨앗 회사 상자(창고 왼쪽 앞, 개인 상자 앞) */
  seedBoxes: [-5.4, 0, -0.98] as V3,
  /** 10 C 흔적: 진료 예약표(창고 앞벽, 의자 위) */
  clinicCard: [-3.22, 0.95, -1.94] as V3,
  /** 9 A 흔적: 경계 말뚝 10개(동쪽 절반 x −0.2~3.3 둘레) */
  stakes: [
    [-0.2, -1.55], [-0.2, -0.5], [-0.2, 0.55], [-0.2, 1.6], [-0.2, 2.45],
    [0.9, -1.55], [2.1, -1.55], [3.3, -1.55], [3.3, 0.45], [3.3, 2.45],
  ] as readonly (readonly [number, number])[],
} as const;

/** 동쪽 절반(태양광으로 빌려준 땅) x 범위 */
export const EAST_HALF = { x0: -0.2, x1: 3.35 } as const;

/** 이번 사건 진입에 붙은 효과(contract 등)가 있었는지 */
export function enteredWith(view: StageEventView | null, flag: string): boolean {
  if (!view) return false;
  return view.run.recent.some((l) => l.kind === 'enter' && l.flag === flag && l.eventId === view.eventId);
}

/** 판 표시(flags)에 있는지 */
export function hasFlag(view: StageEventView | null, flag: string): boolean {
  return !!view && view.run.flags.includes(flag);
}

/** 양파 고르기를 했는지(일 기록) */
export function didWork(view: StageEventView | null): boolean {
  return !!view && view.run.log.some((l) => l.kind === 'work');
}

/**
 * 흔적이 따를 장면 칸. 멈춘 길(broken)은 그때까지 생긴 흔적을 그 사건 장면의 모습 그대로 보이므로
 * 마지막 흔적의 사건 번호를 쓴다(결말 모습이 아니다).
 */
export function traceSlot(info: TraceInfo): number {
  if (info.ending !== 'broken') return info.slot;
  return Math.max(1, ...info.all.map((t) => t.n));
}

/** 희망·버팀·숨은 결말의 결말 모습으로 그릴지 */
export function endingLook(info: TraceInfo): boolean {
  return !!info.ending && info.ending !== 'broken';
}
