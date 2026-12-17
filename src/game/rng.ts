// 시제품 lrRng와 같은 난수. 시드와 호출 횟수만 저장하면 같은 위치에서 다시 이어 뽑을 수 있다.

/** 시제품 v13의 lrRng 원문과 같은 계산(mulberry32 계열). 0 이상 1 미만을 돌려준다. */
export function lrRng(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 저장 가능한 시드인지 확인한다. 0 이상 2^32 미만의 정수만 쓴다. */
export function isSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

/** 시드를 0 이상 2^32 미만의 정수로 맞춘다. 정수가 아니면 예외. */
export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed) || !Number.isInteger(seed)) throw new Error(`시드는 정수여야 합니다: ${seed}`);
  return seed >>> 0;
}

/** 시드의 calls번째(0부터) 난수. 이미 쓴 호출 수만큼 건너뛰고 다음 값을 돌려준다. */
export function drawAt(seed: number, calls: number): number {
  const next = lrRng(seed);
  for (let i = 0; i < calls; i++) next();
  return next();
}

/** 호출 횟수를 세는 난수. 시제품 countedRng(seed, skip)과 같다. */
export function countedRng(seed: number, skip = 0): { next(): number; readonly calls: number } {
  const next = lrRng(seed);
  let calls = 0;
  const api = {
    next() {
      calls++;
      return next();
    },
    get calls() {
      return calls;
    },
  };
  for (let i = 0; i < skip; i++) api.next();
  return api;
}

/** 새 판의 시드. 시제품처럼 0 이상 1 미만 난수를 2^32배 해 정수로 자른다. 시험에서는 source를 주입한다. */
export function randomSeed(source: () => number = Math.random): number {
  return (source() * 4294967296) >>> 0;
}
