// 02 누적 기록. 마지막 결말, 본 결말 집합, 희망·숨은 결말 달성, 소포 발송을 구분한다.
import type { EndingKind } from '../data/types.ts';
import type { EndingResult } from '../game/types.ts';

export const RECORDS_VERSION = 1;
const KINDS: readonly EndingKind[] = ['hope', 'survive', 'broken', 'secret'];

export interface Records {
  /** 본 적 있는 결말. 숨은 결말은 희망도 함께 기록한다. */
  readonly endingsSeen: readonly EndingKind[];
  /** 희망의 별. 나중에 멈춘 길을 봐도 꺼지지 않는다. */
  readonly hope: boolean;
  readonly secret: boolean;
  readonly lastEnding: EndingKind | null;
  /** 양파 한 자루 발송 기록. 같은 쌍은 한 번만 기록한다. */
  readonly parcelSent: boolean;
  readonly completedRuns: number;
}

export const EMPTY_RECORDS: Records = Object.freeze({
  endingsSeen: Object.freeze([]) as readonly EndingKind[],
  hope: false,
  secret: false,
  lastEnding: null,
  parcelSent: false,
  completedRuns: 0,
});

const isKind = (v: unknown): v is EndingKind => KINDS.includes(v as EndingKind);

/** 저장된 기록 본문을 검사한다. 하나라도 어긋나면 이유를 돌려준다. */
export function validateRecords(raw: unknown): { ok: true; records: Records } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not-object' };
  const r = raw as Record<string, unknown>;
  const seen = r.endingsSeen;
  if (!Array.isArray(seen) || !seen.every(isKind) || new Set(seen).size !== seen.length) return { ok: false, reason: 'endings-seen' };
  if (typeof r.hope !== 'boolean' || typeof r.secret !== 'boolean' || typeof r.parcelSent !== 'boolean') return { ok: false, reason: 'flags' };
  if (r.lastEnding !== null && !isKind(r.lastEnding)) return { ok: false, reason: 'last-ending' };
  if (typeof r.completedRuns !== 'number' || !Number.isInteger(r.completedRuns) || r.completedRuns < 0) return { ok: false, reason: 'completed-runs' };
  if (r.secret && !(r.hope && seen.includes('secret'))) return { ok: false, reason: 'secret-without-hope' };
  return {
    ok: true,
    records: {
      endingsSeen: [...seen],
      hope: r.hope,
      secret: r.secret,
      lastEnding: r.lastEnding as EndingKind | null,
      parcelSent: r.parcelSent,
      completedRuns: r.completedRuns,
    },
  };
}

export interface EndingRecordResult {
  readonly records: Records;
  /** 이번에 처음 본 결말 */
  readonly newKinds: readonly EndingKind[];
  readonly firstHope: boolean;
  /** 이번에 처음 소포를 보냈는지(별자리에 선이 새로 생김) */
  readonly firstParcel: boolean;
}

/** 결말을 기록에 반영한다. 결말 화면을 다시 열어도 같은 결과가 되도록 한 판에 한 번만 부른다. */
export function applyEnding(records: Records, ending: EndingResult): EndingRecordResult {
  const add: EndingKind[] = ending.kind === 'secret' ? ['secret', 'hope'] : [ending.kind];
  const newKinds = add.filter((k) => !records.endingsSeen.includes(k));
  const hope = records.hope || ending.base === 'hope';
  const firstParcel = ending.parcel !== null && !records.parcelSent;
  return {
    records: {
      endingsSeen: [...records.endingsSeen, ...newKinds],
      hope,
      secret: records.secret || ending.kind === 'secret',
      lastEnding: ending.kind,
      parcelSent: records.parcelSent || ending.parcel !== null,
      completedRuns: records.completedRuns + 1,
    },
    newKinds,
    firstHope: hope && !records.hope,
    firstParcel,
  };
}
