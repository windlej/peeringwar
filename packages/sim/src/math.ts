// Integer-only math helpers. Everything in the sim is an integer (see M0 spec §4).
export const INF = 0x3fffffff;

/** Truncating integer division. Exact for |a| < 2^53. */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Integer square root (floor) via Newton's method — avoids engine-dependent float sqrt. */
export function isqrt(n: number): number {
  if (n < 2) return n;
  let x = n;
  let y = Math.trunc((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.trunc((x + Math.trunc(n / x)) / 2);
  }
  return x;
}

export function pct(v: number, p: number): number {
  return idiv(v * p, 100);
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Stat at level L given a per-level percent increase. */
export function scaleByLevel(base: number, level: number, perLevelPct: number): number {
  return idiv(base * (100 + (level - 1) * perLevelPct), 100);
}
