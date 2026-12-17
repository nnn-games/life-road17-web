// manuscript.mjs의 타입 선언(Vitest·tsc용)
export interface ParseIssue {
  where: string;
  field: string;
  doc: unknown;
  html: unknown;
}

export interface DocOutcome {
  d: number[] | null;
  r: string;
}

export interface DocChoice {
  l: string;
  set?: string;
  rest?: true;
  bond?: true;
  d?: number[] | null;
  r?: string;
  risk?: { p: number; note: string; ok: DocOutcome; fail?: DocOutcome };
  alt?: { if: string; l: string; d: number[] | null; r: string };
}

export interface DocEvent {
  slot: number;
  id: string;
  title: string;
  tags: ('random' | 'crisis' | 'work')[];
  scene: string;
  fx: string;
  text: string;
  echo: { if: string; text: string }[];
  postman: string | null;
  enter: { if: string; d: number[] | null; note: string }[];
  choices: (DocChoice | undefined)[];
}

export interface StoryDoc {
  number: number;
  title: string | undefined;
  character: string | undefined;
  role: string | undefined;
  sdg: { goal: number; title: string | undefined };
  cine: string | undefined;
  intro: string | undefined;
  labels: string[];
  start: number[];
  limit: number;
  hope: { idx: number; min: number; floor: number };
  secretNeed: string[];
  work: { place: string | undefined; title: string | undefined; how: string | undefined; resource: string | undefined };
  rest: { title: string | undefined; how: string | undefined };
  order: string[];
  slots: (string | string[])[];
  events: DocEvent[];
  endings: Record<'hope' | 'survive' | 'broken' | 'secret', { title: string | undefined; text: string | undefined }>;
  reward: string | undefined;
  epilogue: { if: string; text: string }[];
  epilogueMax: number;
  letter: { if: string | undefined; item: string | undefined; to: number; toName: string | undefined; text: string | undefined };
  reality: { text: string | undefined; question: string | undefined };
}

export function parseDelta(text: string): number[] | null;
export function parseManuscript(source: string): { doc: StoryDoc; issues: ParseIssue[] };
