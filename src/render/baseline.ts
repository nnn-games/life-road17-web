// 주 무대의 사건별 기본 상태(계절·포기·흙·풀). 사건 모듈 setup보다 먼저 적용되며, 모듈은 필요한 것만 덮어쓴다.
// 근거: docs/scenes/02-staging.md 2절 각 사건 머리. 결말은 그 사건의 계절을 유지한다(4절).
import type { Season, SoilState } from './farm.ts';
import type { PlantState } from './onions.ts';

export interface FarmBaseline {
  readonly season: Season;
  /** 모든 이랑의 포기 */
  readonly onions: PlantState;
  /** 이랑별 덮어쓰기(1~8) */
  readonly rows?: Readonly<Partial<Record<number, PlantState>>>;
  /** 고랑 풀(0~1, 1이면 0.32 m) */
  readonly weeds: number;
  readonly envSoil: 'normal' | 'wet' | 'cracked';
  readonly soil?: Readonly<Partial<Record<number, SoilState>>>;
  /** 둑의 모종 상자 */
  readonly trays: 'full' | 'empty' | 'hidden';
}

const AUTUMN_EMPTY: FarmBaseline = { season: 'autumn', onions: 'none', weeds: 0, envSoil: 'normal', trays: 'full' };

export const FARM_BASELINE: Readonly<Record<string, FarmBaseline>> = {
  plant: AUTUMN_EMPTY,
  hands: { season: 'winter', onions: 'young', weeds: 1, envSoil: 'normal', trays: 'hidden' },
  frost: { season: 'spring', onions: 'young', weeds: 0.3, envSoil: 'normal', trays: 'hidden' },
  drought: { season: 'spring', onions: 'dry-yellow', weeds: 0.2, envSoil: 'cracked', trays: 'hidden' },
  hail: { season: 'summer', onions: 'grown', weeds: 0.2, envSoil: 'normal', trays: 'hidden' },
  blight: { season: 'summer', onions: 'grown', rows: { 5: 'blight', 6: 'blight' }, weeds: 0.3, envSoil: 'wet', trays: 'hidden' },
  harvest: { season: 'summer', onions: 'ripe', weeds: 0.1, envSoil: 'normal', trays: 'hidden' },
  seed: { season: 'autumn', onions: 'none', weeds: 0, envSoil: 'normal', trays: 'empty' },
};

/** 사건 ID의 기본 상태. 모르는 사건은 1번 전 가을 */
export function farmBaseline(eventId: string | null): FarmBaseline {
  return (eventId && FARM_BASELINE[eventId]) || AUTUMN_EMPTY;
}

/** 칸 번호(1~10, 결말 11)의 계절. 흔적이 계절별 모습을 고를 때 쓴다. */
export function seasonOfSlot(slot: number): Season {
  if (slot <= 2) return 'autumn';
  if (slot === 3) return 'winter';
  if (slot <= 5) return 'spring';
  if (slot <= 9) return 'summer';
  return 'autumn';
}

/**
 * 1C 보리 덮개의 칸별 모습(5절 흔적 표: 0.15 → 0.25 → 이삭 → 누런 짚 덮개).
 * 확정 직후부터 0.15 m 초록 덮개로 보여 1번 사건 뒤에도 흔적이 읽히게 한다.
 */
export function barleyStageOfSlot(slot: number): 'short' | 'tall' | 'ears' | 'straw' {
  if (slot <= 3) return 'short';
  if (slot <= 5) return 'tall';
  if (slot <= 7) return 'ears';
  return 'straw';
}

/** 1B 퇴비 더미의 칸별 크기(3번 0.85 → 8번 0.6). 1번 확정 직후는 1.0 */
export function compostScaleOfSlot(slot: number): number {
  if (slot <= 2) return 1.0;
  if (slot >= 8) return 0.6;
  // 3 → 0.85, 8 → 0.6 사이 직선
  return 0.85 - ((slot - 3) / 5) * 0.25;
}

/** 1B 닫힌 옆집 창: 3C(품앗이) 확정에서 열리고 6번부터 늘 열림 */
export function neighborWindowClosed(slot: number, hasPumasi: boolean): boolean {
  return slot < 6 && !hasPumasi;
}
