// 박경작 인물 제어. ch.park(스킨 + 클립)을 쓰고, 없으면 같은 키·복장 색의 기본 피규어로 대체한다.
// 걷기는 제자리 걸음 클립 + 코드 이동, 방향 전환·자세·연결점(socket.hand.r 등)을 제공한다.
// 정면은 +Z(방위 0°). 연출 명세 '움직임 줄이기': 이동은 즉시 목적지, 돌아보기는 즉시.
import {
  AnimationAction,
  type AnimationClip,
  AnimationMixer,
  AnimationUtils,
  Box3,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  type Object3D,
  type Material,
  Quaternion,
  Vector3,
  type Bone,
} from 'three';
import type { StageSoundSink } from '../app/contracts.ts';
import { PartsBuilder } from './geom.ts';
import type { AssetLoader } from './loader.ts';
import type { SharedMaterials } from './materials.ts';
import { ease, type Run } from './timeline.ts';

/** 박경작 키(모자 포함, m) */
export const PARK_HEIGHT = 1.68;
/** 걷는 속도(m/s). 예순 후반 농부의 차분한 걸음 */
export const PARK_WALK_SPEED = 1.15;

export type ParkClip = 'idle' | 'walk' | 'work' | 'lift' | 'call' | 'sit' | 'bow';
export type ParkPose = 'stand' | 'crouch' | 'sit' | 'lie' | 'carry';
export type ParkSocket = 'hand.r' | 'hand.l' | 'head' | 'back';

/** 클립 이름 후보(런타임 이름 → Tripo 원 이름). 앞쪽이 우선 */
const CLIP_NAMES: Readonly<Record<ParkClip, readonly string[]>> = {
  idle: ['anim.park.idle', 'idle'],
  walk: ['anim.park.walk', 'walk'],
  work: ['anim.park.work', 'dig', 'shovel'],
  lift: ['anim.park.lift', 'lift_heavy', 'lift'],
  call: ['anim.park.call', 'make_a_call_01', 'call'],
  sit: ['anim.park.sit', 'sit'],
  bow: ['anim.park.bow', 'bow'],
};

/** 자세 → (클립, 정지 시각 비율). ch.park.poses의 pose.* 클립이 있으면 그것을 먼저 쓴다. */
const POSE_FALLBACK: Readonly<Record<Exclude<ParkPose, 'stand'>, { clip: ParkClip; at: number }>> = {
  crouch: { clip: 'lift', at: 0.32 },
  sit: { clip: 'sit', at: 0.98 },
  lie: { clip: 'sit', at: 0.98 },
  carry: { clip: 'lift', at: 0.75 },
};

/** 뼈 이름 후보(연결점). src/render/assets/park-rig.ts가 있으면 그 값을 먼저 쓴다. */
const SOCKET_BONES: Readonly<Record<ParkSocket, readonly string[]>> = {
  'hand.r': ['RightHand', 'mixamorigRightHand', 'Hand_R', 'hand_r', 'R_Hand', 'Right_Hand', 'righthand'],
  'hand.l': ['LeftHand', 'mixamorigLeftHand', 'Hand_L', 'hand_l', 'L_Hand', 'Left_Hand', 'lefthand'],
  head: ['Head', 'mixamorigHead', 'head'],
  back: ['Spine2', 'Spine1', 'Chest', 'mixamorigSpine2', 'spine_02', 'Spine'],
};
/** 허리 펴기 몸짓을 더할 등뼈 후보(아래쪽부터) */
const WAIST_BONES = ['Spine01', 'Spine', 'Spine1', 'mixamorigSpine', 'spine_01', 'Spine02', 'Spine2', 'Chest'];
const leanAxis = new Vector3();
const leanParent = new Quaternion();
const leanDelta = new Quaternion();

interface RigSocket {
  readonly bone: string;
  readonly offset?: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
}

interface RigData {
  readonly sockets?: Partial<Record<string, RigSocket>>;
  readonly clips?: Partial<Record<string, string>>;
  /** 자세 → (클립 키, 정지 시각 비율) */
  readonly poses?: Partial<Record<string, { readonly clip: string; readonly at: number }>>;
}

/** park-rig.ts의 보조 값(있으면): 걸음 접촉 속도, 클립 구간 */
interface RigExtras {
  readonly walkSpeed: number | null;
  readonly idleCalm: readonly [number, number] | null;
}

// assets-integrate 담당의 선택 파일(없으면 빈 객체).
const rigModules = import.meta.glob<Record<string, unknown>>('./assets/park-rig.ts', { eager: true });

function rigData(): RigData {
  for (const mod of Object.values(rigModules)) {
    const candidate = (mod.PARK_RIG ?? mod.default ?? mod.parkRig) as RigData | undefined;
    if (candidate && typeof candidate === 'object') return candidate;
  }
  return {};
}

function rigExtras(): RigExtras {
  for (const mod of Object.values(rigModules)) {
    const speed = typeof mod.PARK_WALK_SPEED_MPS === 'number' ? mod.PARK_WALK_SPEED_MPS : null;
    const clips = mod.PARK_CLIPS as Record<string, { segments?: Record<string, readonly [number, number]> }> | undefined;
    const calm = clips?.['anim.park.idle']?.segments?.calm ?? null;
    return { walkSpeed: speed, idleCalm: calm };
  }
  return { walkSpeed: null, idleCalm: null };
}

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findClip(clips: readonly AnimationClip[], names: readonly string[]): AnimationClip | null {
  for (const n of names) {
    const exact = clips.find((c) => c.name === n);
    if (exact) return exact;
  }
  for (const n of names) {
    const key = normalizeName(n);
    const loose = clips.find((c) => normalizeName(c.name).endsWith(key));
    if (loose) return loose;
  }
  return null;
}

export interface ParkDeps {
  readonly loader: AssetLoader;
  readonly materials: SharedMaterials;
  readonly sound: StageSoundSink;
}

export class ParkController {
  /** 위치·방향을 가진 뿌리(무대 좌표). 무대가 바뀌면 그 무대 뿌리로 옮긴다. */
  readonly root = new Group();
  private body: Object3D | null = null;
  private mixer: AnimationMixer | null = null;
  private readonly actions = new Map<ParkClip, AnimationAction>();
  private readonly poseClips = new Map<string, AnimationClip>();
  private current: AnimationAction | null = null;
  private real = false;
  private readonly deps: ParkDeps;
  private readonly sockets = new Map<ParkSocket, Object3D>();
  private fallbackParts: { legL: Object3D; legR: Object3D; armL: Object3D; armR: Object3D; torso: Object3D } | null = null;
  private fallbackState: { walk: number; work: number; crouch: number } = { walk: 0, work: 0, crouch: 0 };
  private time = 0;
  private walking = false;
  private stepTimer = 0;
  private ownedMaterials: Material[] = [];
  /** 진행 중인 이동 토큰(새 이동이 오면 앞 이동을 멈춘다) */
  private moveToken = 0;
  /** 제자리 걸음 클립의 발 접촉 속도(m/s, timeScale 1) */
  private walkContact = PARK_WALK_SPEED;
  private rigPoses: NonNullable<RigData['poses']> = {};
  private readonly ownedClips: AnimationClip[] = [];
  /** 허리 펴기(뒤로 젖힘, 라디안). 클립 위에 더한다. */
  private lean = 0;
  private waist: Bone | null = null;
  posture: ParkPose = 'stand';

  constructor(deps: ParkDeps) {
    this.deps = deps;
    this.root.name = 'ch.park';
    this.root.userData.id = 'ch.park';
  }

  get isReal(): boolean {
    return this.real;
  }

  /** 확인용: 지금 더하는 허리 젖힘(라디안)과 그 뼈 이름 */
  get leaning(): { readonly angle: number; readonly bone: string | null } {
    return { angle: this.lean, bone: this.waist?.name ?? null };
  }

  get isWalking(): boolean {
    return this.walking;
  }

  get position(): Vector3 {
    return this.root.position;
  }

  /** 모델을 붙인다. ch.park가 없으면 기본 피규어 */
  build(): void {
    this.clearBody();
    const model = this.deps.loader.getModel('ch.park');
    const inst = model ? this.deps.loader.instantiate('ch.park') : null;
    if (model && inst) {
      this.real = true;
      this.body = inst;
      normalizeHeight(inst, PARK_HEIGHT);
      inst.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          m.frustumCulled = false;
        }
      });
      this.root.add(inst);
      this.mixer = new AnimationMixer(inst);
      const rig = rigData();
      const extras = rigExtras();
      for (const key of Object.keys(CLIP_NAMES) as ParkClip[]) {
        const names = [...(rig.clips?.[key] ? [rig.clips[key]!] : []), ...CLIP_NAMES[key]];
        let clip = findClip(model.animations, names);
        // 서 있기는 발을 옮기지 않는 calm 구간만 반복한다(park-rig.ts PARK_CLIPS 주석).
        if (clip && key === 'idle' && extras.idleCalm) {
          const [a, b] = extras.idleCalm;
          clip = AnimationUtils.subclip(clip, `${clip.name}.calm`, Math.round(a * 30), Math.round(b * 30), 30);
          this.ownedClips.push(clip);
        }
        if (clip) this.actions.set(key, this.mixer.clipAction(clip));
      }
      if (extras.walkSpeed) this.walkContact = extras.walkSpeed;
      this.rigPoses = rig.poses ?? {};
      const poses = this.deps.loader.getModel('ch.park.poses');
      for (const c of poses?.animations ?? []) this.poseClips.set(normalizeName(c.name), c);
      this.bindSockets(inst, rig);
      this.play('idle', 0);
    } else {
      this.real = false;
      this.body = this.buildFallback();
      this.root.add(this.body);
    }
  }

  /** 소켓(손·머리·등). 없으면 근사 위치의 빈 노드 */
  socket(name: ParkSocket): Object3D {
    let s = this.sockets.get(name);
    if (!s) {
      s = new Group();
      s.name = `socket.${name}`;
      const y = name === 'head' ? 1.62 : name === 'back' ? 1.25 : 0.85;
      const x = name === 'hand.r' ? -0.28 : name === 'hand.l' ? 0.28 : 0;
      s.position.set(x, y, name === 'back' ? -0.15 : 0.08);
      this.root.add(s);
      this.sockets.set(name, s);
    }
    return s;
  }

  /** 클립 재생(교차 0.25 s). 없는 클립은 무시하고 서 있기 */
  play(clip: ParkClip, fade = 0.25, opts: { loop?: boolean; timeScale?: number } = {}): void {
    if (!this.real) {
      this.fallbackState.walk = clip === 'walk' ? 1 : 0;
      this.fallbackState.work = clip === 'work' ? 1 : 0;
      return;
    }
    const action = this.actions.get(clip) ?? this.actions.get('idle');
    if (!action) return;
    action.enabled = true;
    action.setLoop(opts.loop === false ? LoopOnce : LoopRepeat, Infinity);
    action.clampWhenFinished = opts.loop === false;
    action.timeScale = opts.timeScale ?? 1;
    action.paused = false;
    if (this.current === action) return;
    action.reset();
    if (this.current && fade > 0) {
      action.play();
      this.current.crossFadeTo(action, fade, false);
    } else {
      this.current?.stop();
      action.play();
    }
    this.current = action;
  }

  /** 한 프레임 자세(crouch·sit·lie·carry). stand는 서 있기 클립으로 돌아간다. */
  async pose(p: ParkPose, run: Run | null, seconds = 0.35): Promise<void> {
    this.posture = p;
    if (!this.real) {
      const target = p === 'crouch' ? 1 : p === 'sit' ? 0.8 : p === 'lie' ? 1 : p === 'carry' ? 0.2 : 0;
      const from = this.fallbackState.crouch;
      if (!run || run.skipping) this.fallbackState.crouch = target;
      else await run.tween(seconds, (k) => (this.fallbackState.crouch = from + (target - from) * k));
      return;
    }
    if (p === 'stand') {
      this.play('idle', seconds);
      if (run && !run.skipping) await run.wait(seconds);
      return;
    }
    const explicit = this.poseClips.get(normalizeName(`pose.${p}`)) ?? this.poseClips.get(normalizeName(p));
    const fromRig = this.rigPoses[p];
    const fb = fromRig && fromRig.clip in CLIP_NAMES ? { clip: fromRig.clip as ParkClip, at: fromRig.at } : POSE_FALLBACK[p];
    const clip = explicit ?? this.actions.get(fb.clip)?.getClip() ?? null;
    if (!clip || !this.mixer) return;
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.time = explicit ? 0 : clip.duration * fb.at;
    action.paused = true;
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.play();
    if (this.current && this.current !== action) this.current.crossFadeTo(action, run && !run.skipping ? seconds : 0, false);
    this.current = action;
    if (run && !run.skipping) await run.wait(seconds);
  }

  /** 즉시 배치 */
  place(x: number, z: number, facingDeg?: number): void {
    this.moveToken++;
    this.walking = false;
    this.lean = 0;
    this.root.position.set(x, 0, z);
    if (facingDeg !== undefined) this.root.rotation.y = (facingDeg * Math.PI) / 180;
    if (this.posture !== 'stand') {
      this.posture = 'stand';
      this.fallbackState.crouch = 0;
    }
    this.play('idle', 0);
  }

  /** 방위(도) 또는 바라볼 점으로 돌아선다. */
  async face(target: Vector3 | number, run: Run | null, seconds = 0.3): Promise<void> {
    const to = typeof target === 'number' ? (target * Math.PI) / 180 : Math.atan2(target.x - this.root.position.x, target.z - this.root.position.z);
    const from = this.root.rotation.y;
    let delta = to - from;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (!run || run.skipping || seconds <= 0 || Math.abs(delta) < 0.01) {
      this.root.rotation.y = from + delta;
      return;
    }
    await run.tween(seconds, (k) => (this.root.rotation.y = from + delta * k), ease.inOut);
  }

  /** 경로를 따라 걷는다. 마지막 점에서 facing(도)이 있으면 그쪽으로 돈다. */
  async walk(path: readonly Vector3[], run: Run | null, opts: { speed?: number; duration?: number; facing?: number; sound?: string } = {}): Promise<void> {
    const token = ++this.moveToken;
    const points = path.filter((p, i) => i === 0 || p.distanceTo(path[i - 1]!) > 0.01);
    if (points.length === 0) return;
    if (this.posture !== 'stand') await this.pose('stand', run, 0.25);
    const last = points[points.length - 1]!;
    if (!run || run.skipping) {
      this.root.position.set(last.x, 0, last.z);
      const prev = points.length > 1 ? points[points.length - 2]! : this.root.position;
      if (opts.facing !== undefined) this.root.rotation.y = (opts.facing * Math.PI) / 180;
      else if (prev.distanceTo(last) > 0.01) this.root.rotation.y = Math.atan2(last.x - prev.x, last.z - prev.z);
      this.play('idle', 0);
      return;
    }
    let total = 0;
    let at = this.root.position.clone();
    for (const p of points) {
      total += at.distanceTo(p);
      at = p;
    }
    const speed = opts.duration ? total / Math.max(0.1, opts.duration) : (opts.speed ?? PARK_WALK_SPEED);
    // 발이 미끄러지지 않도록 걸음 속도에 맞춰 클립을 빠르게 돌린다(바쁜 걸음까지).
    this.play('walk', 0.2, { timeScale: Math.max(0.6, Math.min(2.6, speed / this.walkContact)) });
    this.walking = true;
    this.stepTimer = this.time - 0.4;
    const stepSound = opts.sound ?? 'sfx.step.soil';
    for (const p of points) {
      if (token !== this.moveToken) return;
      const start = this.root.position.clone();
      const dist = start.distanceTo(p);
      if (dist < 0.01) continue;
      const heading = Math.atan2(p.x - start.x, p.z - start.z);
      void this.face(heading * (180 / Math.PI), run, Math.min(0.25, dist / speed / 2));
      await run.tween(
        dist / speed,
        (k) => {
          if (token !== this.moveToken) return;
          this.root.position.lerpVectors(start, p, k);
          this.root.position.y = 0;
          if (run.live && this.time - this.stepTimer >= 0.5) {
            this.stepTimer = this.time;
            this.deps.sound.signal(stepSound, { gainDb: -4 });
          }
        },
        ease.linear,
      );
    }
    if (token !== this.moveToken) return;
    this.walking = false;
    this.play('idle', 0.3);
    if (opts.facing !== undefined) await this.face(opts.facing, run, 0.3);
  }

  /** 한 걸음 다가서기(미리보기). 대상 쪽으로 distance만큼 */
  async stepToward(target: Vector3, distance: number, run: Run | null, seconds = 0.45): Promise<void> {
    const from = this.root.position.clone();
    const dir = target.clone().sub(from).setY(0);
    const len = dir.length();
    await this.face(target, run, 0.2);
    if (len < 0.05 || distance <= 0) return;
    const to = from.clone().addScaledVector(dir.normalize(), Math.min(distance, Math.max(0, len - 0.5)));
    if (!run || run.skipping) {
      this.root.position.copy(to);
      return;
    }
    this.play('walk', 0.15, { timeScale: Math.max(0.6, Math.min(2.6, from.distanceTo(to) / Math.max(0.1, seconds) / this.walkContact)) });
    await run.tween(seconds, (k) => this.root.position.lerpVectors(from, to, k), ease.inOut);
    this.play('idle', 0.25);
  }

  /** 손 동작 같은 짧은 클립 한 번(끝나면 서 있기로) */
  async gesture(clip: ParkClip, run: Run | null, seconds: number): Promise<void> {
    this.play(clip, 0.25);
    if (run && !run.skipping) await run.wait(seconds);
    this.play('idle', 0.3);
  }

  setVisible(v: boolean): void {
    this.root.visible = v;
  }

  update(dt: number): void {
    this.time += dt;
    if (this.mixer) this.mixer.update(dt);
    if (this.fallbackParts) this.animateFallback(dt);
    const waist = this.waist;
    if (waist?.parent && this.lean !== 0) {
      // 인물의 좌우 축(뿌리 +X)을 등뼈 부모 공간으로 옮겨 그 축으로 젖힌다(뼈 축 방향과 무관).
      this.root.updateMatrixWorld();
      leanAxis.set(1, 0, 0).transformDirection(this.root.matrixWorld);
      waist.parent.getWorldQuaternion(leanParent).invert();
      leanAxis.applyQuaternion(leanParent).normalize();
      waist.quaternion.premultiply(leanDelta.setFromAxisAngle(leanAxis, -this.lean));
    }
  }

  /**
   * 허리를 펴는 몸짓: 손을 멈추고 상체를 잠깐 뒤로 젖혔다가 돌아온다. 일의 무게를 자세로 보이되 굽은 등을 강조하지 않는다.
   * run이 없거나 건너뛰는 중이면 하지 않는다(움직임 줄이기에서도 생략).
   */
  async stretch(run: Run | null, angle = 0.3): Promise<void> {
    if (!run || run.skipping || !this.real) return;
    this.play('idle', 0.25);
    await run.tween(0.55, (k) => (this.lean = angle * k), ease.inOut);
    await run.wait(0.6);
    await run.tween(0.5, (k) => (this.lean = angle * (1 - k)), ease.inOut);
    this.lean = 0;
  }

  /** 디버그: 현재 클립 이름 */
  get clipName(): string {
    if (!this.real) return this.fallbackState.walk ? 'walk' : this.fallbackState.work ? 'work' : 'idle';
    return this.current?.getClip().name ?? 'none';
  }

  get availableClips(): string[] {
    return [...this.actions.keys()];
  }

  private bindSockets(inst: Object3D, rig: RigData): void {
    this.sockets.clear();
    const bones = new Map<string, Bone>();
    inst.traverse((o) => {
      if ((o as Bone).isBone) bones.set(normalizeName(o.name), o as Bone);
    });
    this.waist = null;
    for (const c of WAIST_BONES) {
      const b = bones.get(normalizeName(c));
      if (b) {
        this.waist = b;
        break;
      }
    }
    for (const name of Object.keys(SOCKET_BONES) as ParkSocket[]) {
      const fromRig = rig.sockets?.[`socket.${name}`] ?? rig.sockets?.[name];
      const candidates = fromRig ? [fromRig.bone, ...SOCKET_BONES[name]] : SOCKET_BONES[name];
      let bone: Bone | undefined;
      for (const c of candidates) {
        bone = bones.get(normalizeName(c));
        if (bone) break;
      }
      if (!bone) continue;
      const s = new Group();
      s.name = `socket.${name}`;
      if (fromRig?.offset) s.position.set(...fromRig.offset);
      if (fromRig?.rotation) s.rotation.set(...fromRig.rotation);
      bone.add(s);
      this.sockets.set(name, s);
    }
  }

  private buildFallback(): Object3D {
    const kit = this.deps.materials.kit;
    const g = new Group();
    g.name = 'ch.park:fallback';
    g.userData.fallback = true;
    const mk = (b: PartsBuilder, name: string): Mesh => {
      const m = new Mesh(b.build(), kit);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    // 다리(초록 작업 바지 + 장화). 엉덩이 높이 0.86에서 회전
    const leg = (x: number) => {
      const b = new PartsBuilder()
        .box([0.16, 0.5, 0.18], [0, -0.3, 0], '#4f6a3a', { round: 0.05 })
        .box([0.15, 0.36, 0.2], [0, -0.66, 0.01], '#2f3a2c', { round: 0.05 })
        .box([0.16, 0.08, 0.28], [0, -0.82, 0.05], '#262c24', { round: 0.03 });
      const m = mk(b, `leg.${x < 0 ? 'r' : 'l'}`);
      const pivot = new Group();
      pivot.position.set(x, 0.86, 0);
      pivot.add(m);
      return pivot;
    };
    const legR = leg(-0.1);
    const legL = leg(0.1);
    // 몸통(크림색 체크 셔츠)·머리·밀짚모자
    const torso = new Group();
    torso.position.set(0, 0.86, 0);
    const tb = new PartsBuilder()
      .box([0.44, 0.22, 0.26], [0, 0.06, 0], '#4f6a3a', { round: 0.07 })
      .box([0.46, 0.5, 0.28], [0, 0.38, 0], '#e9dcc0', { round: 0.09 })
      .box([0.47, 0.04, 0.29], [0, 0.3, 0], '#c9b48e', { round: 0.01 })
      .box([0.47, 0.04, 0.29], [0, 0.46, 0], '#c9b48e', { round: 0.01 })
      .cyl(0.07, 0.08, 0.08, [0, 0.66, 0], '#c99a78')
      .sphere(0.115, [0, 0.79, 0.01], '#d1a585', { scale: [1, 1.08, 1] })
      .cyl(0.3, 0.3, 0.025, [0, 0.86, 0], '#d8b073', { seg: 18 })
      .cyl(0.12, 0.13, 0.11, [0, 0.92, 0], '#d8b073', { seg: 14 })
      .cyl(0.131, 0.131, 0.025, [0, 0.885, 0], '#8e6a5b', { seg: 14 });
    torso.add(mk(tb, 'torso'));
    const arm = (x: number) => {
      const b = new PartsBuilder()
        .box([0.12, 0.34, 0.13], [0, -0.17, 0], '#e9dcc0', { round: 0.05 })
        .box([0.1, 0.26, 0.11], [0, -0.45, 0.02], '#e9dcc0', { round: 0.04 })
        .sphere(0.055, [0, -0.6, 0.03], '#c99a78');
      const pivot = new Group();
      pivot.position.set(x, 0.58, 0);
      pivot.add(mk(b, `arm.${x < 0 ? 'r' : 'l'}`));
      return pivot;
    };
    const armR = arm(-0.29);
    const armL = arm(0.29);
    torso.add(armR, armL);
    g.add(legR, legL, torso);
    this.fallbackParts = { legL, legR, armL, armR, torso };
    return g;
  }

  private animateFallback(dt: number): void {
    const p = this.fallbackParts!;
    const s = this.fallbackState;
    const swing = s.walk ? Math.sin(this.time * 7.5) * 0.45 : 0;
    p.legR.rotation.x = swing * (1 - s.crouch);
    p.legL.rotation.x = -swing * (1 - s.crouch);
    p.armR.rotation.x = -swing * 0.7 + (s.work ? -0.9 + Math.sin(this.time * 4) * 0.5 : 0);
    p.armL.rotation.x = swing * 0.7 + (s.work ? -0.9 + Math.sin(this.time * 4) * 0.5 : 0);
    // 쪼그리기: 몸을 낮추고 무릎을 앞으로
    const c = s.crouch;
    p.torso.position.y = 0.86 - c * 0.38 + (s.walk ? Math.abs(Math.sin(this.time * 7.5)) * 0.025 : 0) + Math.sin(this.time * 1.4) * 0.004;
    p.torso.rotation.x = c * 0.35 + (s.work ? 0.25 : 0);
    p.legR.position.y = 0.86 - c * 0.38;
    p.legL.position.y = 0.86 - c * 0.38;
    p.legR.rotation.x += -c * 1.2;
    p.legL.rotation.x += -c * 1.2;
    void dt;
  }

  private clearBody(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.body) this.mixer.uncacheRoot(this.body);
    }
    this.mixer = null;
    this.actions.clear();
    this.current = null;
    for (const s of this.sockets.values()) s.removeFromParent();
    this.sockets.clear();
    if (this.body) {
      this.body.removeFromParent();
      if (!this.real) {
        this.body.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) m.geometry.dispose();
        });
      }
    }
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials = [];
    this.body = null;
    this.fallbackParts = null;
  }

  dispose(): void {
    this.moveToken++;
    this.clearBody();
    this.root.removeFromParent();
  }
}

/** 모델 키를 목표 높이로 맞춘다(±3% 안이면 그대로). 발바닥을 y 0에 둔다. */
export function normalizeHeight(obj: Object3D, height: number): void {
  obj.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(obj, true);
  const h = box.max.y - box.min.y;
  if (!(h > 0.1)) return;
  const k = height / h;
  if (Math.abs(1 - k) > 0.03) obj.scale.multiplyScalar(k);
  obj.updateWorldMatrix(true, true);
  const box2 = new Box3().setFromObject(obj, true);
  if (Math.abs(box2.min.y) > 0.01) obj.position.y -= box2.min.y;
}
