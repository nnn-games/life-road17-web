// 카메라·환경 프리셋 데이터(docs/scenes/02-staging.md 1절). 순수 데이터라 three 없이 시험한다.
import type { Fx } from '../data/types.ts';

export type Vec3Tuple = readonly [number, number, number];

export type CameraPresetId =
  | 'cam.title'
  | 'cam.farm.intro'
  | 'cam.farm.field'
  | 'cam.farm.night'
  | 'cam.farm.close'
  | 'cam.farm.shed'
  | 'cam.hut.sky'
  | 'cam.stage.round'
  | 'cam.stage.sort';

export interface CameraPreset {
  readonly id: CameraPresetId;
  /** 대상점(m). follow가 'park'면 박경작 위치에 더하는 값 */
  readonly target: Vec3Tuple;
  readonly follow?: 'park';
  /** 대상점에서 +z로부터 +x 쪽으로 돈 각(도) */
  readonly azimuth: number;
  /** 고도(도) */
  readonly elevation: number;
  /** 안전 영역에 맞출 범위(m, 화면 가로 × 세로) */
  readonly width: number;
  readonly height: number;
}

/**
 * 모든 프리셋은 직교 카메라다. 카메라는 대상점에서 CAMERA_DISTANCE만큼 떨어져 있다(안개 거리 기준).
 * 직교라 거리는 화면 크기를 바꾸지 않고 안개만 바꾼다. 14면 cam.farm.field에서 판 앞끝 약 9 m · 뒤끝 약 19 m라
 * 02-staging 안개 범위(10~34 m)가 뒤쪽 건물부터 옅게 덮고 밭 대상은 흐려지지 않는다(16에서는 env.rain·env.frost-night의 밭이 묻혔다).
 */
export const CAMERA_DISTANCE = 14;

export const CAMERA_PRESETS: Readonly<Record<CameraPresetId, CameraPreset>> = {
  // 타이틀은 도입 구도를 조금 더 넓고 낮게 잡는다(제목 글자 아래로 무대가 보이게).
  'cam.title': { id: 'cam.title', target: [0, 0, -0.4], azimuth: 25, elevation: 28, width: 13.6, height: 8.6 },
  'cam.farm.intro': { id: 'cam.farm.intro', target: [0, 0, 0], azimuth: 25, elevation: 32, width: 13.0, height: 8.6 },
  'cam.farm.field': { id: 'cam.farm.field', target: [0, 0, -0.2], azimuth: 25, elevation: 35, width: 10.6, height: 6.4 },
  'cam.farm.night': { id: 'cam.farm.night', target: [0.4, 0, -0.4], azimuth: 25, elevation: 45, width: 11.0, height: 6.8 },
  'cam.farm.close': { id: 'cam.farm.close', target: [0, 0.8, 0], follow: 'park', azimuth: 25, elevation: 30, width: 4.2, height: 2.6 },
  'cam.farm.shed': { id: 'cam.farm.shed', target: [-3.5, 1.3, -1.8], azimuth: 15, elevation: 18, width: 3.4, height: 2.2 },
  'cam.hut.sky': { id: 'cam.hut.sky', target: [4.8, 2.4, 0.1], azimuth: 25, elevation: 8, width: 7.0, height: 4.4 },
  'cam.stage.round': { id: 'cam.stage.round', target: [0, 0.7, 0], azimuth: 25, elevation: 30, width: 6.0, height: 3.8 },
  'cam.stage.sort': { id: 'cam.stage.sort', target: [0, 0.9, 0.2], azimuth: 0, elevation: 50, width: 3.8, height: 2.4 },
};

export type EnvPresetId =
  | 'env.dusk'
  | 'env.dusk-deep'
  | 'env.cold'
  | 'env.frost-night'
  | 'env.dry'
  | 'env.rain'
  | 'env.warm'
  | 'env.bright'
  | 'env.interior-warm'
  | 'env.interior-dusk'
  | 'env.hut-night';

export type AmbientParticleKind = 'dust' | 'spore' | 'dry-dust' | 'firefly' | 'frost-glint' | 'none';

export interface EnvPreset {
  readonly id: EnvPresetId;
  /** 판 뒤 하늘 그림 ID(images/sky/<id>.webp). null이면 단색 배경(실내 벽) */
  readonly sky: string | null;
  /** 하늘 그림이 없을 때와 그림 아래 여백의 색 */
  readonly backdrop: string;
  /** 주광. 방위는 카메라 프리셋과 같은 기준(0°=+z, +x 쪽으로 증가). 그림의 해·달 쪽과 맞춘다. */
  readonly sun: { readonly color: string; readonly intensity: number; readonly azimuth: number; readonly elevation: number };
  readonly hemi: { readonly sky: string; readonly ground: string; readonly intensity: number };
  /** 안개. null이면 끈다(셰이더를 바꾸지 않도록 거리만 멀리 둔다). */
  readonly fog: { readonly color: string; readonly near: number; readonly far: number } | null;
  readonly exposure: number;
  readonly particles: AmbientParticleKind;
  /** 흙 재질 상태 */
  readonly soil: 'normal' | 'wet' | 'cracked';
  /** 창고·창 불빛 세기(0~1) */
  readonly lamps: number;
}

export const ENV_PRESETS: Readonly<Record<EnvPresetId, EnvPreset>> = {
  'env.dusk': {
    id: 'env.dusk', sky: 'sky.dusk', backdrop: '#8a6a78',
    sun: { color: '#ffb46b', intensity: 2.4, azimuth: 128, elevation: 14 },
    hemi: { sky: '#f3c58f', ground: '#3a2a1c', intensity: 0.9 },
    fog: null, exposure: 1.0, particles: 'dust', soil: 'normal', lamps: 0.15,
  },
  // 1번 A 확정 끝의 '저녁빛이 진해짐'. 같은 하늘에 해를 더 낮고 붉게 둔다.
  'env.dusk-deep': {
    id: 'env.dusk-deep', sky: 'sky.dusk', backdrop: '#7a5468',
    sun: { color: '#ff9550', intensity: 2.0, azimuth: 132, elevation: 9 },
    hemi: { sky: '#e6a77c', ground: '#2e2018', intensity: 0.8 },
    fog: null, exposure: 0.98, particles: 'dust', soil: 'normal', lamps: 0.35,
  },
  'env.cold': {
    id: 'env.cold', sky: 'sky.cold-morning', backdrop: '#a9b7d6',
    sun: { color: '#cfe0ff', intensity: 1.6, azimuth: 140, elevation: 18 },
    hemi: { sky: '#a8c4e6', ground: '#3d3a36', intensity: 1.0 },
    fog: { color: '#c9d6e2', near: 14, far: 30 }, exposure: 1.02, particles: 'none', soil: 'wet', lamps: 0,
  },
  'env.frost-night': {
    id: 'env.frost-night', sky: 'sky.frost-night', backdrop: '#141c33',
    sun: { color: '#7f95d6', intensity: 0.5, azimuth: 135, elevation: 40 },
    hemi: { sky: '#1a2440', ground: '#0b0d14', intensity: 0.35 },
    fog: { color: '#141c33', near: 10, far: 26 }, exposure: 1.25, particles: 'frost-glint', soil: 'normal', lamps: 1,
  },
  'env.dry': {
    id: 'env.dry', sky: 'sky.dry', backdrop: '#cdb38d',
    sun: { color: '#fff0c2', intensity: 2.8, azimuth: 60, elevation: 50 },
    hemi: { sky: '#e8d9a8', ground: '#8a6a3c', intensity: 1.1 },
    fog: { color: '#e7d4a0', near: 16, far: 34 }, exposure: 0.95, particles: 'dry-dust', soil: 'cracked', lamps: 0,
  },
  'env.rain': {
    id: 'env.rain', sky: 'sky.hail-cloud', backdrop: '#697286',
    sun: { color: '#9aa3ad', intensity: 1.0, azimuth: -140, elevation: 60 },
    hemi: { sky: '#6b7480', ground: '#2a2c2e', intensity: 0.8 },
    fog: { color: '#8d96a0', near: 10, far: 24 }, exposure: 1.1, particles: 'none', soil: 'wet', lamps: 0.2,
  },
  'env.warm': {
    id: 'env.warm', sky: 'sky.humid', backdrop: '#7e8375',
    sun: { color: '#e6dca0', intensity: 1.6, azimuth: 100, elevation: 45 },
    hemi: { sky: '#b7c29a', ground: '#4b4a32', intensity: 1.0 },
    fog: { color: '#b9bf98', near: 12, far: 28 }, exposure: 1.05, particles: 'spore', soil: 'normal', lamps: 0,
  },
  'env.bright': {
    id: 'env.bright', sky: 'sky.noon', backdrop: '#61aad5',
    sun: { color: '#fffaf0', intensity: 3.0, azimuth: 40, elevation: 65 },
    hemi: { sky: '#dbeeff', ground: '#6a5a3a', intensity: 1.2 },
    fog: null, exposure: 0.95, particles: 'none', soil: 'normal', lamps: 0,
  },
  'env.interior-warm': {
    id: 'env.interior-warm', sky: null, backdrop: '#3b2d22',
    sun: { color: '#ffd9a8', intensity: 1.8, azimuth: -90, elevation: 25 },
    hemi: { sky: '#f2dcc0', ground: '#3b2d22', intensity: 0.7 },
    fog: null, exposure: 1.05, particles: 'dust', soil: 'normal', lamps: 0.6,
  },
  'env.interior-dusk': {
    id: 'env.interior-dusk', sky: null, backdrop: '#2e2420',
    sun: { color: '#ff9f5a', intensity: 1.4, azimuth: -90, elevation: 10 },
    hemi: { sky: '#e7c3a0', ground: '#2e2420', intensity: 0.6 },
    fog: null, exposure: 1.1, particles: 'none', soil: 'normal', lamps: 0.8,
  },
  'env.hut-night': {
    id: 'env.hut-night', sky: 'sky.hut-night', backdrop: '#121a30',
    sun: { color: '#9fb0e8', intensity: 0.4, azimuth: 150, elevation: 50 },
    hemi: { sky: '#1c2747', ground: '#0d0f18', intensity: 0.3 },
    fog: { color: '#121a30', near: 14, far: 30 }, exposure: 1.3, particles: 'firefly', soil: 'normal', lamps: 1,
  },
};

/** 원고 fx → 바깥 장면의 기본 환경 프리셋 */
export const FX_ENV: Readonly<Record<Fx, EnvPresetId>> = {
  dusk: 'env.dusk',
  cold: 'env.cold',
  dry: 'env.dry',
  rain: 'env.rain',
  warm: 'env.warm',
  bright: 'env.bright',
};

/** 아트 시트(E11)의 환경 썸네일 7종 */
export const ENV_SHEET: readonly EnvPresetId[] = ['env.dusk', 'env.cold', 'env.frost-night', 'env.dry', 'env.rain', 'env.warm', 'env.bright'];

/** 방위·고도(도)를 단위 방향 벡터(빛이 오는 쪽)로 바꾼다. */
export function directionFrom(azimuthDeg: number, elevationDeg: number): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

export function isCameraPreset(id: string): id is CameraPresetId {
  return Object.hasOwn(CAMERA_PRESETS, id);
}

export function isEnvPreset(id: string): id is EnvPresetId {
  return Object.hasOwn(ENV_PRESETS, id);
}
