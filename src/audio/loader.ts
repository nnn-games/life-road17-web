// 소리 파일 받기·디코딩·해제(02-audio 6절 7·8). 압축 바이트는 한 번 받아 두고, 디코딩한 PCM은 묶음 단위로 놓는다.
// 404·디코딩 실패는 신호마다 경고 한 번을 남기고 이후 그 신호는 무음으로 둔다.
import { signalUrl, type AudioManifest, type ManifestEntry } from './manifest.ts';

export type Fetcher = (url: string) => Promise<Response>;
export type WarnOnce = (key: string, message: string, detail?: unknown) => void;

export interface LoaderStats {
  readonly requests: number;
  readonly fetchedBytes: number;
  readonly decoded: number;
  readonly pcmBytes: number;
  readonly failed: readonly string[];
  readonly pendingFetches: number;
}

interface FetchJob {
  readonly id: string;
  readonly resolve: (bytes: ArrayBuffer | null) => void;
}

/** 동시에 받는 파일 수 */
const MAX_FETCH = 3;

export class SoundLoader {
  private readonly manifest: AudioManifest;
  private readonly assetBase: string;
  private readonly fetcher: Fetcher;
  private readonly warn: WarnOnce;
  private readonly bytes = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly raw = new Map<string, ArrayBuffer>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly decoding = new Map<string, Promise<AudioBuffer | null>>();
  private readonly failed = new Set<string>();
  private readonly lastUse = new Map<string, number>();
  private queue: FetchJob[] = [];
  private active = 0;
  private requests = 0;
  private fetchedBytes = 0;
  private disposed = false;

  constructor(manifest: AudioManifest, assetBase: string, fetcher: Fetcher, warn: WarnOnce) {
    this.manifest = manifest;
    this.assetBase = assetBase;
    this.fetcher = fetcher;
    this.warn = warn;
  }

  get empty(): boolean {
    return Object.keys(this.manifest.signals).length === 0;
  }

  entry(id: string): ManifestEntry | undefined {
    return this.manifest.signals[id];
  }

  /** 디코딩된 버퍼(없으면 null) */
  buffer(id: string): AudioBuffer | null {
    const b = this.buffers.get(id) ?? null;
    if (b) this.lastUse.set(id, performance.now());
    return b;
  }

  isFailed(id: string): boolean {
    return this.failed.has(id);
  }

  hasBytes(id: string): boolean {
    return this.raw.has(id);
  }

  /** 압축 바이트를 받는다. urgent면 대기열 앞에 넣는다. 목록에 없거나 실패하면 null */
  fetchBytes(id: string, urgent = false): Promise<ArrayBuffer | null> {
    const known = this.bytes.get(id);
    if (known) {
      if (urgent) this.promote(id);
      return known;
    }
    const entry = this.manifest.signals[id];
    // 목록에 없는 신호는 요청한 쪽(director)이 경고한다. 미리 받기에서는 조용히 건너뛴다.
    if (!entry || this.disposed) return Promise.resolve(null);
    const p = new Promise<ArrayBuffer | null>((resolve) => {
      const job: FetchJob = { id, resolve };
      if (urgent) this.queue.unshift(job);
      else this.queue.push(job);
    });
    this.bytes.set(id, p);
    this.pump();
    return p;
  }

  /** 받고 디코딩한다. 실패하면 null */
  load(ctx: BaseAudioContext, id: string, urgent = true): Promise<AudioBuffer | null> {
    const ready = this.buffers.get(id);
    if (ready) return Promise.resolve(ready);
    const running = this.decoding.get(id);
    if (running) {
      if (urgent) this.promote(id);
      return running;
    }
    if (this.failed.has(id)) return Promise.resolve(null);
    const p = this.fetchBytes(id, urgent).then(async (bytes) => {
      if (!bytes || this.disposed) return null;
      try {
        // decodeAudioData는 입력을 떼어 가므로 사본을 넘기고 압축 바이트는 다시 디코딩할 때를 위해 남긴다.
        const buf = await ctx.decodeAudioData(bytes.slice(0));
        if (this.disposed) return null;
        this.buffers.set(id, buf);
        this.lastUse.set(id, performance.now());
        return buf;
      } catch (error) {
        this.failed.add(id);
        this.warn(`decode:${id}`, `[LifeRoad17] 소리 파일을 해석하지 못해 무음으로 둡니다: ${id}`, error);
        return null;
      } finally {
        this.decoding.delete(id);
      }
    });
    this.decoding.set(id, p);
    return p;
  }

  /** 디코딩한 PCM을 놓는다(압축 바이트는 남긴다). */
  release(id: string): void {
    this.buffers.delete(id);
  }

  decodedIds(): string[] {
    return [...this.buffers.keys()];
  }

  /** 오래 쓰지 않은 순서 */
  decodedByAge(): string[] {
    return [...this.buffers.keys()].sort((a, b) => (this.lastUse.get(a) ?? 0) - (this.lastUse.get(b) ?? 0));
  }

  pcmBytes(): number {
    let total = 0;
    for (const b of this.buffers.values()) total += b.length * b.numberOfChannels * 4;
    return total;
  }

  stats(): LoaderStats {
    return {
      requests: this.requests,
      fetchedBytes: this.fetchedBytes,
      decoded: this.buffers.size,
      pcmBytes: this.pcmBytes(),
      failed: [...this.failed],
      pendingFetches: this.queue.length + this.active,
    };
  }

  dispose(): void {
    this.disposed = true;
    for (const job of this.queue.splice(0)) job.resolve(null);
    this.buffers.clear();
    this.raw.clear();
  }

  private promote(id: string): void {
    const i = this.queue.findIndex((j) => j.id === id);
    if (i > 0) {
      const [job] = this.queue.splice(i, 1);
      if (job) this.queue.unshift(job);
    }
  }

  private pump(): void {
    while (this.active < MAX_FETCH && this.queue.length && !this.disposed) {
      const job = this.queue.shift() as FetchJob;
      this.active++;
      void this.run(job).finally(() => {
        this.active--;
        this.pump();
      });
    }
  }

  private async run(job: FetchJob): Promise<void> {
    const entry = this.manifest.signals[job.id];
    if (!entry) {
      job.resolve(null);
      return;
    }
    const url = signalUrl(this.assetBase, entry);
    this.requests++;
    try {
      const res = await this.fetcher(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      if (this.disposed) {
        job.resolve(null);
        return;
      }
      this.fetchedBytes += buf.byteLength;
      this.raw.set(job.id, buf);
      job.resolve(buf);
    } catch (error) {
      this.failed.add(job.id);
      this.warn(`fetch:${job.id}`, `[LifeRoad17] 소리 파일을 받지 못해 무음으로 둡니다: ${job.id}`, error instanceof Error ? error.message : error);
      job.resolve(null);
    }
  }
}
