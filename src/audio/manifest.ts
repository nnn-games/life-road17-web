// 소리 목록(src/audio/manifest.json)의 형식과 검사. 목록은 제작 도구(음원 제작 담당의 export.py)가 만들고
// 이 모듈은 읽기만 한다. 형식: { version: 1, signals: { <id>: { file, hash, bytes, channels, duration, loop, regions, ... } } }

export interface ManifestRegion {
  readonly start: number;
  readonly end: number;
}

export interface ManifestEntry {
  readonly file: string;
  /** 내용 SHA-256 앞 8자(요청 URL의 ?v=) */
  readonly hash: string;
  readonly bytes: number;
  readonly channels: number;
  /** 원본 길이(s) */
  readonly duration: number;
  /** 반복 구간(파일 = 끝 0.25 s + L + 처음 0.25 s). 한 번 재생이면 null */
  readonly loop: ManifestRegion | null;
  /** `#이름` 구간. 없으면 빈 객체 */
  readonly regions: Readonly<Record<string, ManifestRegion>>;
}

export interface AudioManifest {
  readonly version: 1;
  readonly signals: Readonly<Record<string, ManifestEntry>>;
}

export const EMPTY_MANIFEST: AudioManifest = Object.freeze({ version: 1, signals: Object.freeze({}) });

const FILE_RE = /^[a-z0-9][a-z0-9.\-]*\.mp3$/;
const HASH_RE = /^[0-9a-f]{8}$/;
/** 구간·반복 경계가 파일 길이를 넘어도 되는 여유(s). MP3 프레임 반올림 */
const EDGE_SLACK = 0.05;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseRegion(raw: unknown, duration: number): ManifestRegion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!num(r.start) || !num(r.end)) return null;
  if (r.start < 0 || r.end <= r.start || r.end > duration + EDGE_SLACK) return null;
  return { start: r.start, end: r.end };
}

/**
 * 목록을 검사한다. 잘못된 신호만 빼고 그 이유를 돌려준다(진행을 막지 않는다).
 */
export function parseManifest(raw: unknown): { manifest: AudioManifest; problems: string[] } {
  const problems: string[] = [];
  if (!raw || typeof raw !== 'object') return { manifest: EMPTY_MANIFEST, problems: raw === undefined ? [] : ['manifest: 객체가 아님'] };
  const src = raw as Record<string, unknown>;
  if (src.version !== 1) {
    problems.push(`manifest: 알 수 없는 version ${String(src.version)}`);
    return { manifest: EMPTY_MANIFEST, problems };
  }
  const signalsRaw = src.signals && typeof src.signals === 'object' ? (src.signals as Record<string, unknown>) : null;
  if (!signalsRaw) {
    problems.push('manifest: signals 없음');
    return { manifest: EMPTY_MANIFEST, problems };
  }
  const signals: Record<string, ManifestEntry> = {};
  for (const [id, value] of Object.entries(signalsRaw)) {
    const e = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
    if (!e) {
      problems.push(`${id}: 항목이 객체가 아님`);
      continue;
    }
    if (typeof e.file !== 'string' || !FILE_RE.test(e.file)) {
      problems.push(`${id}: file`);
      continue;
    }
    if (typeof e.hash !== 'string' || !HASH_RE.test(e.hash)) {
      problems.push(`${id}: hash`);
      continue;
    }
    if (!num(e.duration) || e.duration <= 0 || !num(e.channels) || (e.channels !== 1 && e.channels !== 2)) {
      problems.push(`${id}: duration/channels`);
      continue;
    }
    let loop: ManifestRegion | null = null;
    if (e.loop !== null && e.loop !== undefined) {
      loop = parseRegion(e.loop, e.duration);
      if (!loop) {
        problems.push(`${id}: loop`);
        continue;
      }
    }
    const regions: Record<string, ManifestRegion> = {};
    if (e.regions && typeof e.regions === 'object') {
      for (const [name, rr] of Object.entries(e.regions as Record<string, unknown>)) {
        const reg = parseRegion(rr, e.duration);
        if (reg) regions[name] = reg;
        else problems.push(`${id}#${name}: 구간`);
      }
    }
    signals[id] = {
      file: e.file,
      hash: e.hash,
      bytes: num(e.bytes) ? e.bytes : 0,
      channels: e.channels,
      duration: e.duration,
      loop,
      regions,
    };
  }
  return { manifest: { version: 1, signals }, problems };
}

/** 요청 URL: assetBase + 'audio/' + 파일 + '?v=' + 해시 */
export function signalUrl(assetBase: string, entry: ManifestEntry): string {
  const base = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
  return `${base}audio/${entry.file}?v=${entry.hash}`;
}
