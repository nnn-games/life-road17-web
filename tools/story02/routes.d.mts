// routes.mjs의 타입 선언(Vitest·tsc용)
export const ROUTE_PATTERN: RegExp;
export interface RoutePick {
  index: 0 | 1 | 2;
  letter: 'A' | 'B' | 'C';
  mark: string;
  outcome: 'ok' | 'fail' | null;
}
export function splitRoute(route: string): RoutePick[];
export function randomGroups(slots: readonly (string | readonly string[])[]): { slot: number; ids: readonly string[] }[];
export function checkAssignment(slots: readonly (string | readonly string[])[], events: readonly string[]): string | null;
export function assignSlots(slots: readonly (string | readonly string[])[], events: readonly string[]): string[];
export function parseRouteRows(source: string, number: string): { ending: string; events: [string, string]; route: string; stats: number[] }[];
