// 직교 카메라 장치. 프리셋(대상점·방위·고도·맞출 범위)을 보간하고 UI 인셋을 뺀 안전 영역에 맞춘다.
// 미리보기·가리키기로는 움직이지 않는다. 진입·확정·전환에서만 0.6~1.0 s ease-in-out으로 옮긴다.
import { OrthographicCamera, Vector3 } from 'three';
import { frameOrtho, type FrameResult, type Insets, NO_INSETS } from './framing.ts';
import { CAMERA_DISTANCE, CAMERA_PRESETS, type CameraPresetId } from './presets.ts';
import { ease, lerp, type Run } from './timeline.ts';

export interface CameraPose {
  readonly target: Vector3;
  azimuth: number;
  elevation: number;
  width: number;
  height: number;
}

function poseOf(id: CameraPresetId, follow: Vector3 | null): CameraPose {
  const p = CAMERA_PRESETS[id];
  const target = new Vector3(...p.target);
  if (p.follow === 'park' && follow) target.add(follow);
  return { target, azimuth: p.azimuth, elevation: p.elevation, width: p.width, height: p.height };
}

function clonePose(p: CameraPose): CameraPose {
  return { target: p.target.clone(), azimuth: p.azimuth, elevation: p.elevation, width: p.width, height: p.height };
}

export class CameraRig {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  private viewW = 1280;
  private viewH = 720;
  private insetsValue: Insets = NO_INSETS;
  private pose: CameraPose;
  private presetId: CameraPresetId = 'cam.farm.intro';
  private frameValue: FrameResult;
  private token = 0;
  private shakeTime = 0;
  private shakeAmount = 0;
  /** 타이틀의 느린 흔들림(도) */
  drift = 0;
  private driftTime = 0;
  private followPark: (() => Vector3) | null = null;
  private readonly tmp = new Vector3();

  constructor() {
    this.pose = poseOf('cam.farm.intro', null);
    this.frameValue = frameOrtho(this.viewW, this.viewH, this.insetsValue, this.pose.width, this.pose.height);
    this.camera.name = 'stage.camera';
    this.write();
  }

  get preset(): CameraPresetId {
    return this.presetId;
  }

  get frame(): FrameResult {
    return this.frameValue;
  }

  get insets(): Insets {
    return this.insetsValue;
  }

  get viewport(): { width: number; height: number } {
    return { width: this.viewW, height: this.viewH };
  }

  get currentPose(): Readonly<CameraPose> {
    return this.pose;
  }

  /** 박경작 위치 함수(cam.farm.close의 추적용) */
  setFollow(fn: (() => Vector3) | null): void {
    this.followPark = fn;
  }

  setViewport(width: number, height: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.write();
  }

  setInsets(insets: Insets): void {
    this.insetsValue = { ...insets };
    this.write();
  }

  /** 즉시 프리셋으로 */
  set(id: CameraPresetId): void {
    this.token++;
    this.presetId = id;
    this.pose = poseOf(id, this.followPark?.() ?? null);
    this.write();
  }

  /** 보간 이동. run이 없거나 건너뛰는 중이면 즉시 */
  async to(id: CameraPresetId, run: Run | null, seconds = 0.8, overrides: Partial<Omit<CameraPose, 'target'>> & { target?: Vector3 } = {}): Promise<void> {
    const end = poseOf(id, this.followPark?.() ?? null);
    if (overrides.target) end.target.copy(overrides.target);
    if (overrides.azimuth !== undefined) end.azimuth = overrides.azimuth;
    if (overrides.elevation !== undefined) end.elevation = overrides.elevation;
    if (overrides.width !== undefined) end.width = overrides.width;
    if (overrides.height !== undefined) end.height = overrides.height;
    this.presetId = id;
    const token = ++this.token;
    if (!run || run.skipping || seconds <= 0) {
      this.pose = end;
      this.write();
      return;
    }
    const start = clonePose(this.pose);
    await run.tween(
      seconds,
      (k) => {
        if (token !== this.token) return;
        this.pose.target.lerpVectors(start.target, end.target, k);
        this.pose.azimuth = lerp(start.azimuth, end.azimuth, k);
        this.pose.elevation = lerp(start.elevation, end.elevation, k);
        this.pose.width = lerp(start.width, end.width, k);
        this.pose.height = lerp(start.height, end.height, k);
        this.write();
      },
      ease.inOut,
    );
  }

  /** 짧은 흔들림(우박 첫 0.4 s, 0.03 m). 움직임 줄이기에서는 부르지 않는다. */
  shake(amount: number, seconds: number): void {
    this.shakeAmount = amount;
    this.shakeTime = seconds;
  }

  update(dt: number): void {
    let dirty = false;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      dirty = true;
    }
    if (this.drift > 0) {
      this.driftTime += dt;
      dirty = true;
    }
    const p = CAMERA_PRESETS[this.presetId];
    if (p.follow === 'park' && this.followPark) {
      const target = this.followPark().clone().add(this.tmp.set(...p.target));
      if (target.distanceToSquared(this.pose.target) > 1e-6) {
        this.pose.target.lerp(target, Math.min(1, dt * 6));
        dirty = true;
      }
    }
    if (dirty) this.write();
  }

  /** 카메라 화면 오른쪽 방향(수평) */
  right(out = new Vector3()): Vector3 {
    const az = ((this.pose.azimuth + this.driftOffset()) * Math.PI) / 180;
    return out.set(Math.cos(az), 0, -Math.sin(az));
  }

  /** 월드 점 → CSS px(캔버스 왼쪽 위 기준) */
  project(world: Vector3, out = { x: 0, y: 0, z: 0 }): { x: number; y: number; z: number } {
    this.tmp.copy(world).project(this.camera);
    out.x = ((this.tmp.x + 1) / 2) * this.viewW;
    out.y = ((1 - this.tmp.y) / 2) * this.viewH;
    out.z = this.tmp.z;
    return out;
  }

  private driftOffset(): number {
    return this.drift > 0 ? Math.sin(this.driftTime * 0.12) * this.drift : 0;
  }

  private write(): void {
    const pose = this.pose;
    const az = ((pose.azimuth + this.driftOffset()) * Math.PI) / 180;
    const el = (pose.elevation * Math.PI) / 180;
    const dir = this.tmp.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const cam = this.camera;
    cam.position.copy(pose.target).addScaledVector(dir, CAMERA_DISTANCE);
    if (this.shakeTime > 0) {
      const s = this.shakeAmount * (this.shakeTime > 0 ? 1 : 0);
      cam.position.x += (Math.random() - 0.5) * 2 * s;
      cam.position.y += (Math.random() - 0.5) * 2 * s;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(pose.target);
    const f = frameOrtho(this.viewW, this.viewH, this.insetsValue, pose.width, pose.height);
    this.frameValue = f;
    cam.left = f.left;
    cam.right = f.right;
    cam.top = f.top;
    cam.bottom = f.bottom;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
