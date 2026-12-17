// story-data.mjs의 타입 선언(Vitest·tsc용)
import type { StoryDoc } from './manuscript.mjs';

export function projectStory(story: unknown): StoryDoc;
export function canonical(value: unknown): string;
export function diffPaths(a: unknown, b: unknown): { path: string; a: unknown; b: unknown }[];
export function compareStoryToPrototype(story: unknown, proto: unknown): { where: string; field: string; doc: unknown; html: unknown }[];
