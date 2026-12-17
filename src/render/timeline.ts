// 연출 시간표. 앱 루프의 update(dt)로만 시간이 흐르므로 메뉴·탭 숨김 때 앱이 dt를 멈추면 연출도 멈춘다.
// 한 연출(진입·확정·도입)은 Run 하나다. 건너뛰기·움직임 줄이기·dispose는 Run을 skip해
// 남은 대기와 보간을 끝 상태로 즉시 적용하고 Promise를 resolve한다(reject하지 않는다).
// three·DOM 없이 시험한다.

export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t * t,
  /** 살짝 넘쳤다 돌아오는 내려앉기 */
  outBack: (t: number) => {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  /** 0→1→0 한 번 오가기(들썩임·반짝임) */
  pulse: (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t))),
} as const satisfies Record<string, Ease>;

interface Track {
  readonly run: Run;
  readonly start: number;
  readonly duration: number;
  readonly apply: ((k: number) => void) | null;
  readonly ease: Ease;
  readonly resolve: () => void;
  done: boolean;
}

export class Timeline {
  private now = 0;
  private readonly tracks = new Set<Track>();
  private readonly runs = new Set<Run>();

  get time(): number {
    return this.now;
  }

  /** 진행 중인 보간·대기 수(시험·디버그용) */
  get pending(): number {
    return this.tracks.size;
  }

  /** 아직 끝나지 않은 Run 수 */
  get activeRuns(): number {
    return this.runs.size;
  }

  update(dt: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.now += dt;
    for (const track of [...this.tracks]) {
      if (track.done) continue;
      const raw = track.duration <= 0 ? 1 : (this.now - track.start) / track.duration;
      const t = Math.min(1, Math.max(0, raw));
      track.apply?.(track.ease(t));
      if (t >= 1) this.complete(track, false);
    }
  }

  /** 새 연출 단위 */
  begin(label = 'run'): Run {
    const run = new Run(this, label);
    this.runs.add(run);
    return run;
  }

  /** 모든 Run을 끝 상태로 넘긴다(dispose·장면 강제 전환). */
  skipAll(): void {
    for (const run of [...this.runs]) run.finish();
  }

  /** @internal Run이 쓴다. */
  addTrack(run: Run, duration: number, apply: ((k: number) => void) | null, easing: Ease): Promise<void> {
    return new Promise<void>((resolve) => {
      const track: Track = { run, start: this.now, duration: Math.max(0, duration), apply, ease: easing, resolve, done: false };
      if (run.skipping) {
        this.complete(track, true);
        return;
      }
      this.tracks.add(track);
    });
  }

  /** @internal */
  completeRun(run: Run): void {
    for (const track of [...this.tracks]) if (track.run === run) this.complete(track, true);
  }

  /** @internal */
  dropRun(run: Run): void {
    this.runs.delete(run);
  }

  private complete(track: Track, applyEnd: boolean): void {
    if (track.done) return;
    track.done = true;
    if (applyEnd) track.apply?.(track.ease(1));
    this.tracks.delete(track);
    track.resolve();
  }
}

/**
 * 연출 하나의 시간 손잡이. 연출 코드는 run.wait·run.tween만 기다리면 건너뛰기와 움직임 줄이기가 저절로 된다.
 * skipping 중에는 새 대기·보간도 즉시 끝 상태로 끝나고 소리 신호(live 검사)는 내지 않는다.
 */
export class Run {
  private readonly timeline: Timeline;
  readonly label: string;
  private skipped = false;
  private ended = false;
  private readonly skipListeners = new Set<() => void>();

  constructor(timeline: Timeline, label: string) {
    this.timeline = timeline;
    this.label = label;
  }

  /** 건너뛰는 중이거나 끝났다. 소리·입자처럼 끝 상태에 필요 없는 일은 이때 생략한다. */
  get skipping(): boolean {
    return this.skipped || this.ended;
  }

  /** 소리·입자를 내도 되는지 */
  get live(): boolean {
    return !this.skipping;
  }

  get finished(): boolean {
    return this.ended;
  }

  wait(seconds: number): Promise<void> {
    return this.timeline.addTrack(this, seconds, null, ease.linear);
  }

  /** apply(k)는 0~1(이징 적용 값)을 받는다. 건너뛰면 apply(1)을 한 번 부른다. */
  tween(seconds: number, apply: (k: number) => void, easing: Ease = ease.inOut): Promise<void> {
    return this.timeline.addTrack(this, seconds, apply, easing);
  }

  /** seconds 뒤 fn을 부른다. 건너뛰면 끝 상태에 필요한 일(always)만 바로 부른다. */
  at(seconds: number, fn: () => void, always = false): void {
    void this.wait(seconds).then(() => {
      if (always || this.live) fn();
    });
  }

  /** 건너뛰기 순간 한 번 부른다(이미 건너뛰는 중이면 바로). 반환 함수로 해제 */
  onSkip(fn: () => void): () => void {
    if (this.skipping) {
      fn();
      return () => {};
    }
    this.skipListeners.add(fn);
    return () => this.skipListeners.delete(fn);
  }

  /** 남은 대기·보간을 끝 상태로 넘긴다. 연출 코드는 이어서 끝까지 즉시 진행된다. */
  skip(): void {
    if (this.skipped) return;
    this.skipped = true;
    for (const fn of [...this.skipListeners]) fn();
    this.skipListeners.clear();
    this.timeline.completeRun(this);
  }

  /** skip 후 시간표에서 뺀다. 연출이 끝났을 때 부른다. */
  finish(): void {
    this.skip();
    this.ended = true;
    this.timeline.dropRun(this);
  }
}

/** 여러 Promise를 함께 기다린다(병렬). 값은 버린다. */
export async function parallel(...items: readonly (Promise<unknown> | undefined | null | false)[]): Promise<void> {
  await Promise.all(items.filter((p): p is Promise<unknown> => !!p));
}

/** 수치 보간 */
export function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
