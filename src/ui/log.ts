// 지난 이야기·지나온 길 목록. 확정·진입 효과·확률 결과·일·쉼을 시간순으로 보인다.
// 고르지 않은 행동은 보이지 않는다(정답지처럼 공개하지 않는다).
import type { EventData, StoryData } from '../data/types.ts';
import type { LogEntry } from '../game/types.ts';
import type { RandomAssignmentView } from '../game/view.ts';
import { el } from './dom.ts';
import { formatChanges, LETTERS } from './format.ts';
import { TEXT } from './text.ts';

function findEvent(story: StoryData, id: string): EventData | undefined {
  return story.events.find((e) => e.id === id);
}

function tagLine(ev: EventData | undefined): HTMLElement | null {
  if (!ev) return null;
  const tags = ev.tags.filter((t) => t === 'random' || t === 'crisis');
  if (!tags.length) return null;
  return el('span', 'lr-log__tags', ...tags.map((t) => el('span', `lr-tag lr-tag--${t}`, TEXT.event.tag[t])));
}

export function logEntryNode(story: StoryData, entry: LogEntry): HTMLLIElement {
  const labels = story.labels;
  switch (entry.kind) {
    case 'choice': {
      const ev = findEvent(story, entry.eventId);
      const li = el(
        'li',
        'lr-log__item lr-log__item--choice',
        el('p', 'lr-log__head', el('span', null, TEXT.log.choice(entry.n, ev?.title ?? entry.eventId)), tagLine(ev)),
        el('p', 'lr-log__picked', TEXT.log.picked(LETTERS[entry.index], entry.label)),
        el('p', 'lr-log__result', entry.result),
      );
      if (entry.risk && ev) {
        const c = ev.choices[entry.index];
        const note = c?.risk?.note ?? '';
        li.append(el('p', 'lr-log__risk', TEXT.result.risk(note, entry.risk === 'ok')));
      }
      li.append(el('p', 'lr-log__changes', `${TEXT.log.changes} · ${formatChanges(labels, entry.applied)}`));
      return li;
    }
    case 'enter': {
      const ev = findEvent(story, entry.eventId);
      return el(
        'li',
        'lr-log__item lr-log__item--enter',
        el('p', 'lr-log__head', TEXT.log.enter(entry.n, ev?.title ?? entry.eventId)),
        el('p', 'lr-log__result', entry.note),
        el('p', 'lr-log__changes', `${TEXT.log.changes} · ${formatChanges(labels, entry.applied)}`),
      );
    }
    case 'work': {
      const correct = Math.round(entry.accuracy * story.work.items);
      return el(
        'li',
        'lr-log__item lr-log__item--window',
        el('p', 'lr-log__head', TEXT.log.work(entry.title)),
        el('p', 'lr-log__result', entry.skipped ? TEXT.window.workSkipped : TEXT.window.workDone(correct, story.work.items)),
        el('p', 'lr-log__changes', `${TEXT.log.changes} · ${formatChanges(labels, entry.applied)}`),
      );
    }
    case 'rest': {
      return el(
        'li',
        'lr-log__item lr-log__item--window',
        el('p', 'lr-log__head', TEXT.log.rest(entry.title)),
        el('p', 'lr-log__result', entry.skipped ? TEXT.window.restSkipped : TEXT.window.restDone(Math.round(entry.accuracy * 100))),
        el('p', 'lr-log__changes', `${TEXT.log.changes} · ${formatChanges(labels, entry.applied)}`),
      );
    }
  }
}

/** 시간순 목록. 비었으면 안내 문장 */
export function logList(story: StoryData, log: readonly LogEntry[]): HTMLElement {
  if (!log.length) return el('p', 'lr-log__empty', TEXT.log.empty);
  const ol = el('ol', 'lr-log');
  for (const e of log) ol.append(logEntryNode(story, e));
  return ol;
}

/** 이번 판에서 이미 만난 돌발 사건(아직 만나지 않은 배정은 보이지 않는다) */
export function randomList(randoms: readonly RandomAssignmentView[]): HTMLElement | null {
  const met = randoms.filter((r) => r.met);
  if (!met.length) return null;
  return el(
    'div',
    'lr-log__random',
    el('p', 'lr-log__random-head', TEXT.log.randomHeading),
    el('ul', 'lr-log__random-list', ...met.map((r) => el('li', null, `${r.slot}번 · ${r.title}`))),
  );
}
