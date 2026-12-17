// 조연 인물(옆집 농부) 제어. Tripo 리깅 모델(npc.neighbor.glb)의 클립을 섞어 재생하고, 모델이 없으면 키트 인형으로 대신한다.
// 정면은 +Z다. 위치·방향은 root에 준다.
import { type AnimationAction, AnimationMixer, AnimationUtils, Group, LoopOnce, LoopRepeat, type Mesh, type Object3D, Vector3 } from 'three';
import type { AssetLoader } from '../render/loader.ts';
import { ease, type Run } from '../render/timeline.ts';

export type NpcClip = 'idle' | 'talk' | 'wave';

/** 런타임 클립 이름(asset-pipeline/neighbor.mjs가 붙인 이름) */
const CLIPS: Readonly<Record<NpcClip, string>> = {
  idle: 'anim.neighbor.idle',
  talk: 'anim.neighbor.talk',
  wave: 'anim.neighbor.wave',
};
/** 서 있기 클립에서 발을 옮기지 않는 구간(초). 5~14 s에 옆걸음이 있다(neighbor-analyze.json). */
const IDLE_CALM: readonly [number, number] = [0, 4.5];

export class NpcActor {
  readonly root = new Group();
  private mixer: AnimationMixer | null = null;
  private readonly actions = new Map<NpcClip, AnimationAction>();
  private current: AnimationAction | null = null;
  private back: (() => void) | null = null;
  /** Tripo 모델을 쓰는지(대체 인형이면 false) */
  readonly real: boolean;

  constructor(loader: AssetLoader, id: string, fallback: () => Object3D) {
    this.root.name = id;
    this.root.userData.id = id;
    const model = loader.getModel(id);
    const body = model ? loader.instantiate(id) : null;
    this.real = !!(model && body);
    if (!model || !body) {
      this.root.add(fallback());
      return;
    }
    body.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.frustumCulled = false;
      }
    });
    this.root.add(body);
    const mixer = new AnimationMixer(body);
    this.mixer = mixer;
    for (const key of Object.keys(CLIPS) as NpcClip[]) {
      let clip = model.animations.find((c) => c.name === CLIPS[key]);
      if (!clip) continue;
      if (key === 'idle') clip = AnimationUtils.subclip(clip, `${clip.name}.calm`, IDLE_CALM[0] * 30, IDLE_CALM[1] * 30, 30);
      this.actions.set(key, mixer.clipAction(clip));
    }
    mixer.addEventListener('finished', () => {
      const next = this.back;
      this.back = null;
      next?.();
    });
    this.play('idle', 0);
  }

  get position(): Vector3 {
    return this.root.position;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }

  /** 클립 재생. 한 번 재생 클립(talk·wave)은 끝나면 서 있기로 돌아간다. */
  play(clip: NpcClip, fade = 0.3): void {
    const next = this.actions.get(clip);
    if (!next || !this.mixer) return;
    const once = clip !== 'idle';
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    if (this.current && this.current !== next && fade > 0) next.crossFadeFrom(this.current, fade, false);
    next.play();
    this.current = next;
    this.back = once ? () => this.play('idle', 0.4) : null;
  }

  /** 대상을 바라본다(수평 방향만). */
  async face(target: Vector3, run: Run, sec = 0.4): Promise<void> {
    const from = this.root.rotation.y;
    const want = Math.atan2(target.x - this.root.position.x, target.z - this.root.position.z);
    const delta = Math.atan2(Math.sin(want - from), Math.cos(want - from));
    if (sec <= 0) {
      this.root.rotation.y = from + delta;
      return;
    }
    await run.tween(sec, (k) => (this.root.rotation.y = from + delta * k), ease.inOut);
  }

  update(dt: number): void {
    this.mixer?.update(dt);
  }
}
