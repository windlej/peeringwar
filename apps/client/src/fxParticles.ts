/**
 * Pure helpers for the raid effects (no Pixi, no DOM): a fixed-size particle pool, seeded jitter,
 * the BFS cascade used when a cable is cut, the house-light wave timing, screen shake and a per-key
 * rate gate. Kept free of renderer state so apps/client/test/fxParticles.test.ts can pin them down.
 */

/** Hard caps on live particles (GAME_FEEL_PLAN "Renderer cost"). */
export const PARTICLE_CAP = 600;
export const PARTICLE_CAP_REDUCED = 150;

// ------------------------------------------------------------ seeded randomness

/** 32-bit integer mix of a few integers (unit id, tick, salt …). Stable across runs. */
export function hash32(a: number, b = 0, c = 0): number {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return h >>> 0;
}

/** A number in [0, 1) from a seed tuple: the same inputs always give the same value. */
export const rand01 = (a: number, b = 0, c = 0) => hash32(a, b, c) / 4294967296;

/** Signed jitter in [-amp, amp] from a seed tuple. */
export const jitter = (amp: number, a: number, b = 0, c = 0) => (rand01(a, b, c) * 2 - 1) * amp;

/** Small deterministic PRNG for one burst of particles (seeded from unit id + tick). */
export function seeded(a: number, b = 0, c = 0): () => number {
  let s = hash32(a, b, c) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------ particle pool

export interface ParticleSpec {
  x: number;
  y: number;
  vx?: number; // px per second
  vy?: number;
  life: number; // ms
  size?: number;
  color: number;
  alpha?: number;
  /** Velocity kept per second (0..1): 1 = no drag. */
  drag?: number;
}

/**
 * Struct-of-arrays pool. Spawning past the cap is refused (the effect simply gets fewer particles);
 * dead particles are swap-removed so live ones stay packed in [0, count).
 */
export class ParticlePool {
  readonly max: number;
  cap: number;
  count = 0;
  /** Spawns refused because the pool was full (since the last reset). */
  refused = 0;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  age: Float32Array;
  life: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  drag: Float32Array;
  color: Uint32Array;

  constructor(max = PARTICLE_CAP) {
    this.max = max;
    this.cap = max;
    this.x = new Float32Array(max);
    this.y = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.color = new Uint32Array(max);
  }

  /** Lower (reduced motion) or restore the live cap. Particles over a lowered cap are dropped. */
  setCap(cap: number) {
    this.cap = Math.max(0, Math.min(this.max, cap));
    if (this.count > this.cap) this.count = this.cap;
  }

  /** Room left under the cap. */
  get free() {
    return this.cap - this.count;
  }

  spawn(p: ParticleSpec): boolean {
    if (this.count >= this.cap) {
      this.refused++;
      return false;
    }
    const i = this.count++;
    this.x[i] = p.x;
    this.y[i] = p.y;
    this.vx[i] = p.vx ?? 0;
    this.vy[i] = p.vy ?? 0;
    this.age[i] = 0;
    this.life[i] = Math.max(1, p.life);
    this.size[i] = p.size ?? 1.5;
    this.alpha[i] = p.alpha ?? 1;
    this.drag[i] = p.drag ?? 1;
    this.color[i] = p.color;
    return true;
  }

  /** Advance by `dtMs`, removing particles past their life. */
  update(dtMs: number) {
    const dt = dtMs / 1000;
    let i = 0;
    while (i < this.count) {
      this.age[i] += dtMs;
      if (this.age[i] >= this.life[i]) {
        this.kill(i);
        continue;
      }
      const d = this.drag[i];
      if (d < 1) {
        const k = Math.pow(d, dt);
        this.vx[i] *= k;
        this.vy[i] *= k;
      }
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  /** 0..1 of life left. */
  fade(i: number) {
    return 1 - this.age[i] / this.life[i];
  }

  private kill(i: number) {
    const j = --this.count;
    if (i === j) return;
    this.x[i] = this.x[j];
    this.y[i] = this.y[j];
    this.vx[i] = this.vx[j];
    this.vy[i] = this.vy[j];
    this.age[i] = this.age[j];
    this.life[i] = this.life[j];
    this.size[i] = this.size[j];
    this.alpha[i] = this.alpha[j];
    this.drag[i] = this.drag[j];
    this.color[i] = this.color[j];
  }

  clear() {
    this.count = 0;
    this.refused = 0;
  }
}

/** Alpha buckets for batched drawing: one fill per (colour, bucket). */
export const ALPHA_BUCKETS = 4;
export const alphaBucket = (a: number) => Math.max(0, Math.min(ALPHA_BUCKETS - 1, Math.floor(a * ALPHA_BUCKETS)));

// ------------------------------------------------------------ graph cascades

/**
 * Breadth-first hop counts over an adjacency list (`adj[i]` = neighbours `{ o, l }`), starting at
 * `sources` (hop 0), only entering nodes for which `inside(i)` holds and links for which
 * `linkOk(l)` holds. Returns a map node → hop, in BFS order (ties by adjacency order).
 */
export function bfsHops(
  adj: readonly (readonly { o: number; l: number }[])[],
  sources: readonly number[],
  inside: (i: number) => boolean,
  linkOk: (l: number) => boolean = () => true,
): Map<number, number> {
  const hop = new Map<number, number>();
  const queue: number[] = [];
  for (const s of sources) {
    if (hop.has(s)) continue;
    hop.set(s, 0);
    queue.push(s);
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    const h = hop.get(v)!;
    for (const e of adj[v] ?? []) {
      if (hop.has(e.o) || !linkOk(e.l) || !inside(e.o)) continue;
      hop.set(e.o, h + 1);
      queue.push(e.o);
    }
  }
  return hop;
}

/** Per-hop delay of the "cut off" cascade (ms). */
export const CASCADE_HOP_MS = 120;

/**
 * When each newly cut-off building starts showing as cut, after a cable is cut: BFS from the cut's
 * endpoints through the cut-off set, `hopMs` per hop (the first building past the cut at 1 hop).
 * Cut buildings the BFS can't reach (cut for another reason) start at once.
 */
export function cascadeDelays(
  adj: readonly (readonly { o: number; l: number }[])[],
  sources: readonly number[],
  cut: ReadonlySet<number>,
  hopMs = CASCADE_HOP_MS,
): Map<number, number> {
  // Sources that stay lit (the live end of the cable, a fallen building) are hop 0; a source end
  // that is itself cut off is the first building past the cut: hop 1. Level-by-level BFS.
  const hop = new Map<number, number>();
  let frontier = sources.filter((s) => !cut.has(s));
  const late = sources.filter((s) => cut.has(s));
  for (const s of frontier) hop.set(s, 0);
  for (let level = 0; frontier.length || late.length; level++) {
    if (level === 1) {
      for (const s of late) if (!hop.has(s)) {
        hop.set(s, 1);
        frontier.push(s);
      }
      late.length = 0;
    }
    const next: number[] = [];
    for (const v of frontier) {
      const h = hop.get(v)!;
      if (h !== level) continue;
      for (const e of adj[v] ?? []) {
        if (hop.has(e.o) || !cut.has(e.o)) continue;
        hop.set(e.o, h + 1);
        next.push(e.o);
      }
    }
    // Nodes carried over (late sources) stay in the frontier for their own level.
    frontier = [...frontier.filter((v) => hop.get(v)! > level), ...next];
    if (level > adj.length + 2) break;
  }
  const out = new Map<number, number>();
  for (const c of cut) {
    const h = hop.get(c);
    out.set(c, h === undefined ? 0 : h * hopMs);
  }
  return out;
}

// ------------------------------------------------------------ house lights

/** The house-light blink-out wave: lights go out outward from the building over `spanMs`. */
export const HOUSE_WAVE_MS = 400;
export function houseWaveDelay(dist: number, maxDist: number, spanMs = HOUSE_WAVE_MS): number {
  if (maxDist <= 0) return 0;
  return spanMs * Math.max(0, Math.min(1, dist / maxDist));
}
/** Is one house-light still on at fx time `t`, given its building went dark at `darkAt`? */
export function houseLightOn(t: number, darkAt: number | undefined, delay: number): boolean {
  return darkAt !== undefined && t < darkAt + delay;
}

// ------------------------------------------------------------ camera

export const SHAKE_MAX_PX = 6;
export const SHAKE_MAX_MS = 250;

/** Screen-shake offset at time `t` for a shake that started at `at` (decaying, seeded, capped). */
export function shakeOffset(t: number, at: number, amp: number, dur: number, seed = 1): { x: number; y: number } {
  const a = Math.min(SHAKE_MAX_PX, amp);
  const d = Math.min(SHAKE_MAX_MS, dur);
  const e = t - at;
  if (e < 0 || e >= d) return { x: 0, y: 0 };
  const k = a * (1 - e / d) ** 2;
  const step = Math.floor(e / 16);
  return { x: jitter(k, seed, step, 1), y: jitter(k, seed, step, 2) };
}

/** Deploy nudge: a small push toward `dir` that eases out and back (`dur` ms, `px` peak). */
export function nudgeOffset(t: number, at: number, dx: number, dy: number, px = 4, dur = 220): { x: number; y: number } {
  const e = t - at;
  if (e < 0 || e >= dur) return { x: 0, y: 0 };
  const len = Math.hypot(dx, dy) || 1;
  const k = Math.sin((e / dur) * Math.PI) * px;
  return { x: (dx / len) * k, y: (dy / len) * k };
}

// ------------------------------------------------------------ rate gate

/** Per-key minimum gap (sound throttling: ping ticks at most ~12 a second). */
export class RateGate {
  private last = new Map<string, number>();
  allow(key: string, now: number, minGapMs: number): boolean {
    const prev = this.last.get(key);
    if (prev !== undefined && now - prev < minGapMs) return false;
    this.last.set(key, now);
    return true;
  }
  clear() {
    this.last.clear();
  }
}

// ------------------------------------------------------------ easing

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
export const easeInOut = (v: number) => {
  const x = clamp01(v);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
