import { describe, expect, it } from 'vitest';
import {
  CASCADE_HOP_MS, HOUSE_WAVE_MS, PARTICLE_CAP, PARTICLE_CAP_REDUCED, ParticlePool, RateGate, SHAKE_MAX_MS, SHAKE_MAX_PX,
  alphaBucket, bfsHops, cascadeDelays, hash32, houseLightOn, houseWaveDelay, jitter, nudgeOffset, rand01, seeded, shakeOffset,
} from '../src/fxParticles';

/** Undirected adjacency in the World's `{ o, l }` shape from an edge list. */
function adjOf(n: number, edges: [number, number][]) {
  const adj: { o: number; l: number }[][] = Array.from({ length: n }, () => []);
  edges.forEach(([a, b], l) => {
    adj[a].push({ o: b, l });
    adj[b].push({ o: a, l });
  });
  return adj;
}

describe('seeded jitter', () => {
  it('is deterministic per (unit id, tick, salt) and varies across inputs', () => {
    expect(hash32(7, 120, 3)).toBe(hash32(7, 120, 3));
    expect(rand01(7, 120)).toBe(rand01(7, 120));
    expect(rand01(7, 120)).not.toBe(rand01(8, 120));
    expect(rand01(7, 120)).not.toBe(rand01(7, 121));
    const a = seeded(42, 9);
    const b = seeded(42, 9);
    const sa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(sa);
  });
  it('stays in range', () => {
    for (let i = 0; i < 500; i++) {
      const r = rand01(i, i * 3, 1);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(Math.abs(jitter(4, i, 2))).toBeLessThanOrEqual(4);
    }
  });
});

describe('ParticlePool', () => {
  it('never holds more than its cap and counts refusals', () => {
    const p = new ParticlePool();
    expect(p.cap).toBe(PARTICLE_CAP);
    for (let i = 0; i < 700; i++) p.spawn({ x: i, y: 0, life: 100, color: 0xffffff });
    expect(p.count).toBe(600);
    expect(p.refused).toBe(100);
    expect(p.free).toBe(0);
  });
  it('reuses slots once particles die', () => {
    const p = new ParticlePool(10);
    for (let i = 0; i < 10; i++) p.spawn({ x: i, y: 0, life: i < 5 ? 50 : 500, color: 1 });
    p.update(60);
    expect(p.count).toBe(5);
    // Survivors stay packed at the front with their own data.
    const xs = Array.from(p.x.slice(0, p.count)).sort((a, b) => a - b);
    expect(xs).toEqual([5, 6, 7, 8, 9]);
    for (let i = 0; i < 5; i++) expect(p.spawn({ x: 100 + i, y: 0, life: 50, color: 2 })).toBe(true);
    expect(p.count).toBe(10);
    expect(p.spawn({ x: 0, y: 0, life: 50, color: 2 })).toBe(false);
  });
  it('drops to the reduced-motion cap', () => {
    const p = new ParticlePool();
    for (let i = 0; i < 400; i++) p.spawn({ x: 0, y: 0, life: 1000, color: 1 });
    p.setCap(PARTICLE_CAP_REDUCED);
    expect(p.count).toBe(150);
    expect(p.spawn({ x: 0, y: 0, life: 1, color: 1 })).toBe(false);
    p.setCap(PARTICLE_CAP);
    expect(p.spawn({ x: 0, y: 0, life: 1, color: 1 })).toBe(true);
  });
  it('moves particles by velocity and fades them', () => {
    const p = new ParticlePool(4);
    p.spawn({ x: 0, y: 0, vx: 100, vy: -50, life: 1000, color: 1 });
    p.update(500);
    expect(p.x[0]).toBeCloseTo(50);
    expect(p.y[0]).toBeCloseTo(-25);
    expect(p.fade(0)).toBeCloseTo(0.5);
  });
  it('buckets alpha for batched fills', () => {
    expect(alphaBucket(0)).toBe(0);
    expect(alphaBucket(0.3)).toBe(1);
    expect(alphaBucket(1)).toBe(3);
    expect(alphaBucket(5)).toBe(3);
  });
});

describe('cut-off cascade', () => {
  // 0 — 1 ═ 2 — 3 — 4   (the cable 1–2 is cut), and 2 — 5 as a branch.
  const adj = adjOf(6, [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]]);
  it('BFS hops go outward in order', () => {
    const hops = bfsHops(adj, [2], () => true);
    expect([...hops.entries()]).toEqual([[2, 0], [1, 1], [3, 1], [5, 1], [0, 2], [4, 2]]);
  });
  it('starts at the cut and steps 120 ms a hop through the cut-off buildings', () => {
    const d = cascadeDelays(adj, [1, 2], new Set([2, 3, 4, 5]));
    expect(d.get(2)).toBe(CASCADE_HOP_MS);
    expect(d.get(3)).toBe(2 * CASCADE_HOP_MS);
    expect(d.get(5)).toBe(2 * CASCADE_HOP_MS);
    expect(d.get(4)).toBe(3 * CASCADE_HOP_MS);
    expect(d.has(1)).toBe(false); // the live end isn't cut
  });
  it('does not cascade through buildings that stayed lit', () => {
    // Only 4 is cut (3 stayed lit): it can't be reached through the cut set, so it shows at once.
    const d = cascadeDelays(adj, [1, 2], new Set([4]));
    expect(d.get(4)).toBe(0);
  });
  it('a destroyed building cascades from itself', () => {
    const d = cascadeDelays(adj, [3], new Set([4]));
    expect(d.get(4)).toBe(CASCADE_HOP_MS);
  });
});

describe('house-light wave', () => {
  it('staggers by distance over ~400 ms', () => {
    expect(houseWaveDelay(0, 5)).toBe(0);
    expect(houseWaveDelay(5, 5)).toBe(HOUSE_WAVE_MS);
    expect(houseWaveDelay(2.5, 5)).toBe(HOUSE_WAVE_MS / 2);
    expect(houseWaveDelay(10, 5)).toBe(HOUSE_WAVE_MS);
    for (let d = 0; d < 5; d += 0.5) expect(houseWaveDelay(d + 0.5, 5)).toBeGreaterThan(houseWaveDelay(d, 5));
  });
  it('a light stays on until the wave reaches it; no wave means dark', () => {
    const delay = houseWaveDelay(4, 5);
    expect(houseLightOn(1000 + delay - 1, 1000, delay)).toBe(true);
    expect(houseLightOn(1000 + delay, 1000, delay)).toBe(false);
    expect(houseLightOn(1000, undefined, delay)).toBe(false);
  });
});

describe('camera', () => {
  it('shake is capped at 6 px and 250 ms', () => {
    let max = 0;
    for (let t = 0; t < 400; t += 4) {
      const o = shakeOffset(t, 0, 20, 1000, 3);
      max = Math.max(max, Math.abs(o.x), Math.abs(o.y));
      if (t >= SHAKE_MAX_MS) expect(o).toEqual({ x: 0, y: 0 });
    }
    expect(max).toBeLessThanOrEqual(SHAKE_MAX_PX);
    expect(max).toBeGreaterThan(0);
    expect(shakeOffset(30, 0, 6, 200, 9)).toEqual(shakeOffset(30, 0, 6, 200, 9));
  });
  it('the deploy nudge points at the border and settles', () => {
    const o = nudgeOffset(110, 0, 10, 0, 4, 220);
    expect(o.x).toBeCloseTo(4);
    expect(o.y).toBeCloseTo(0);
    expect(nudgeOffset(220, 0, 10, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('RateGate', () => {
  it('lets at most ~12 ping ticks through a second', () => {
    const g = new RateGate();
    let n = 0;
    for (let t = 0; t < 1000; t += 5) if (g.allow('ping', t, 83)) n++;
    expect(n).toBeLessThanOrEqual(13);
    expect(n).toBeGreaterThanOrEqual(11);
    expect(g.allow('syn', 0, 83)).toBe(true); // per key
  });
});
