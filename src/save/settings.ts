// 사용자 설정. 진행·기록과 분리해 저장한다. 잘못된 항목만 기본값으로 되돌린다.
import type { HintMode } from '../game/hints.ts';

export type TextSize = 'm' | 'l' | 'xl';
export type TextSpeed = 'now' | 'fast' | 'slow';
/** system: 운영체제의 움직임 줄이기 설정을 따름 */
export type MotionPreference = 'system' | 'reduce' | 'full';
/** off면 일·쉼 창과 보상을 모두 생략한다. */
export type MinigameMode = 'normal' | 'easy' | 'off';

export interface AudioSettings {
  readonly enabled: boolean;
  /** 0~1 */
  readonly master: number;
  readonly music: number;
  readonly ambience: number;
  readonly effects: number;
}

export interface Settings {
  readonly textSize: TextSize;
  readonly textSpeed: TextSpeed;
  readonly audio: AudioSettings;
  readonly motion: MotionPreference;
  readonly minigames: MinigameMode;
  readonly hints: HintMode;
}

export const SETTINGS_VERSION = 1;

/** 시제품 기본값: 글자 보통, 빠르게, 예감 방향, 미니게임 켬·보통, 소리 켬(음악 .38, 환경 .46, 효과 .52) */
export const DEFAULT_SETTINGS: Settings = Object.freeze({
  textSize: 'm',
  textSpeed: 'fast',
  audio: Object.freeze({ enabled: true, master: 1, music: 0.38, ambience: 0.46, effects: 0.52 }),
  motion: 'system',
  minigames: 'normal',
  hints: 'dir',
});

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;
const unit = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : undefined;

/**
 * 저장된 설정을 검사한다. 항목별로 잘못된 값만 기본값으로 바꾸고 그 이름을 돌려준다.
 */
export function sanitizeSettings(raw: unknown): { settings: Settings; invalid: string[] } {
  const invalid: string[] = [];
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!src) return { settings: DEFAULT_SETTINGS, invalid: ['*'] };
  const field = <T>(name: string, value: T | undefined, fallback: T): T => {
    if (value !== undefined) return value;
    if (name in src) invalid.push(name);
    return fallback;
  };
  const a = src.audio && typeof src.audio === 'object' ? (src.audio as Record<string, unknown>) : {};
  if ('audio' in src && (!src.audio || typeof src.audio !== 'object')) invalid.push('audio');
  const audioField = (k: keyof AudioSettings, value: number | boolean | undefined) => {
    if (value !== undefined) return value;
    if (k in a) invalid.push(`audio.${k}`);
    return DEFAULT_SETTINGS.audio[k];
  };
  const settings: Settings = {
    textSize: field('textSize', pick(src.textSize, ['m', 'l', 'xl'] as const), DEFAULT_SETTINGS.textSize),
    textSpeed: field('textSpeed', pick(src.textSpeed, ['now', 'fast', 'slow'] as const), DEFAULT_SETTINGS.textSpeed),
    audio: {
      enabled: audioField('enabled', typeof a.enabled === 'boolean' ? a.enabled : undefined) as boolean,
      master: audioField('master', unit(a.master)) as number,
      music: audioField('music', unit(a.music)) as number,
      ambience: audioField('ambience', unit(a.ambience)) as number,
      effects: audioField('effects', unit(a.effects)) as number,
    },
    motion: field('motion', pick(src.motion, ['system', 'reduce', 'full'] as const), DEFAULT_SETTINGS.motion),
    minigames: field('minigames', pick(src.minigames, ['normal', 'easy', 'off'] as const), DEFAULT_SETTINGS.minigames),
    hints: field('hints', pick(src.hints, ['dir', 'icon', 'num'] as const), DEFAULT_SETTINGS.hints),
  };
  return { settings, invalid };
}

/** 설정 일부를 바꾼 새 설정. 잘못된 값은 무시한다. */
export function updateSettings(current: Settings, patch: SettingsPatch): Settings {
  const merged = { ...current, ...patch, audio: { ...current.audio, ...(patch.audio ?? {}) } };
  const { settings } = sanitizeSettings(merged);
  return settings;
}

export type SettingsPatch = Partial<Omit<Settings, 'audio'>> & { readonly audio?: Partial<AudioSettings> };
