// 이야기 데이터 등록과 조회 도우미. 데이터는 바꾸지 않는다.
import { STORY02 } from './story02.ts';
import type { ChoiceIndex, EventData, StoryData } from './types.ts';

export type * from './types.ts';
export { STORY02 } from './story02.ts';

/** MVP는 02 한 편만 등록한다. */
export const STORIES: Readonly<Record<number, StoryData>> = { [STORY02.id]: STORY02 };

export function getStory(id: number): StoryData {
  const story = STORIES[id];
  if (!story) throw new Error(`등록되지 않은 이야기입니다: ${id}`);
  return story;
}

const eventMaps = new WeakMap<StoryData, ReadonlyMap<string, EventData>>();

/** 사건 ID로 사건을 찾는다. 없으면 undefined. */
export function findEvent(story: StoryData, id: string): EventData | undefined {
  let map = eventMaps.get(story);
  if (!map) {
    map = new Map(story.events.map((e) => [e.id, e]));
    eventMaps.set(story, map);
  }
  return map.get(id);
}

/** 사건 ID로 사건을 찾는다. 없으면 예외. */
export function getEvent(story: StoryData, id: string): EventData {
  const ev = findEvent(story, id);
  if (!ev) throw new Error(`${story.id}번 이야기에 없는 사건입니다: ${id}`);
  return ev;
}

/** 한 판의 선택 횟수(사건 칸 수) */
export function slotCount(story: StoryData): number {
  return story.slots.length;
}

/** 칸 번호(0부터)의 후보 사건 ID. 고정 사건이면 하나, 돌발 묶음이면 여럿이다. */
export function slotCandidates(story: StoryData, slotIndex: number): readonly string[] {
  const s = story.slots[slotIndex];
  if (s === undefined) return [];
  return typeof s === 'string' ? [s] : s;
}

/** 돌발 묶음의 칸 번호(0부터) 목록 */
export function randomSlotIndices(story: StoryData): number[] {
  return story.slots.flatMap((s, i) => (typeof s === 'string' ? [] : [i]));
}

/** 이 이야기의 선택이 남길 수 있는 표시 전체 */
export function knownFlags(story: StoryData): ReadonlySet<string> {
  return new Set(story.events.flatMap((e) => e.choices.flatMap((c) => (c.set ? [c.set] : []))));
}

/**
 * DOM 단추와 3D 소품이 함께 쓰는 선택 대상 ID. 칸 번호와 선택 칸으로 정한다(예: e01.a, e04.c).
 * 같은 칸의 돌발 후보(서리·가뭄)는 같은 ID를 쓰며, 실제 소품은 현재 사건 ID로 고른다.
 */
export function choiceTargetId(slot: number, index: ChoiceIndex): string {
  return `e${String(slot).padStart(2, '0')}.${'abc'[index]}`;
}

/** choiceTargetId의 역변환. 형식이 맞지 않으면 null. */
export function parseChoiceTargetId(id: string): { slot: number; index: ChoiceIndex } | null {
  const m = /^e(\d\d)\.([abc])$/.exec(id);
  if (!m) return null;
  return { slot: Number(m[1]), index: 'abc'.indexOf(m[2] as string) as ChoiceIndex };
}
