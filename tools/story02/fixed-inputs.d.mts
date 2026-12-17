// fixed-inputs.mjs의 타입 선언(Vitest·tsc용)
export interface FixedInput {
  readonly id: string;
  readonly events: readonly [string, string];
  readonly route: string;
  readonly ending: '희망의 길' | '버텨낸 길' | '멈춘 길' | '숨은 결말';
  readonly stats: readonly [number, number, number, number];
}
export const FIXED_INPUTS: readonly FixedInput[];
export const ENDING_NAMES: Readonly<Record<'hope' | 'survive' | 'broken' | 'secret', FixedInput['ending']>>;
