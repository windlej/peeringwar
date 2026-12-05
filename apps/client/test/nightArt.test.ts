import { describe, expect, it } from 'vitest';
import { admits, lightness, pointAt, pulse, type Loop } from '../src/nightArt';

// The hero's loop, as Landing.tsx passes it.
const HERO: Loop = {
  period: 16,
  calm: [4.5, 10.5],
  nodes: [{ id: 22, on: 7.4, off: 13.6, flicker: true }, { id: 13, on: 7.9, off: 14.3 }, { id: 41, on: 8.1, off: 14.7 }, { id: 50, on: 8.1, off: 14.7 }],
};
const ids = HERO.nodes.map((n) => n.id);
const STEP = 0.005;
const samples = (id: number) => Array.from({ length: Math.round(HERO.period / STEP) }, (_, i) => lightness(HERO, id, i * STEP));

describe('lightness: the hero loop starts and ends on the still', () => {
  it('every loop node is dark at t = 0 and at t = L − 0.1, and fully lit at 9.5 s', () => {
    for (const id of ids) {
      expect(lightness(HERO, id, 0)).toBe(0);
      expect(lightness(HERO, id, HERO.period - 0.1)).toBe(0);
      expect(lightness(HERO, id, 9.5)).toBe(1);
    }
  });

  it('stays within 0..1, wraps every period, and is 0 for ids outside the loop', () => {
    for (const id of ids) for (const l of samples(id)) expect(l >= 0 && l <= 1).toBe(true);
    expect(lightness(HERO, 22, 9.5 + 3 * HERO.period)).toBe(1);
    expect(lightness(HERO, 22, -HERO.period)).toBe(0);
    expect(lightness(HERO, 1, 9.5)).toBe(0);
  });

  it('relights in order: the firewall first, then the router, then the hub and the vault', () => {
    const firstLit = (id: number) => samples(id).findIndex((l) => l > 0) * STEP;
    expect(firstLit(22)).toBeLessThan(firstLit(13));
    expect(firstLit(13)).toBeLessThan(firstLit(41));
    expect(firstLit(41)).toBeCloseTo(firstLit(50), 5);
  });

  it('flickers at most 3 times in any 1 s window (photosensitivity), and only the firewall flickers at all', () => {
    for (const id of ids) {
      const l = samples(id);
      // A dip starts wherever lightness turns from holding or rising to falling.
      const dips: number[] = [];
      let rising = true;
      for (let i = 1; i < l.length; i++) {
        if (l[i] < l[i - 1] && rising) dips.push(i * STEP);
        if (l[i] !== l[i - 1]) rising = l[i] > l[i - 1];
      }
      for (const t of dips) expect(dips.filter((u) => u >= t && u < t + 1).length).toBeLessThanOrEqual(3);
      if (id !== 22) expect(dips.length).toBe(1);
    }
  });
});

describe('admits: the border shuts during the calm', () => {
  it('is false throughout calm and true outside it, every loop', () => {
    for (let t = 0; t < 2 * HERO.period; t += 0.01) {
      const x = t % HERO.period;
      expect(admits(HERO, t)).toBe(!(x >= HERO.calm[0] && x < HERO.calm[1]));
    }
    expect(admits(HERO, 4.49)).toBe(true);
    expect(admits(HERO, 4.5)).toBe(false);
    expect(admits(HERO, 10.49)).toBe(false);
    expect(admits(HERO, 10.5)).toBe(true);
  });
});

describe('pointAt and pulse: hover juice is safe on any canvas', () => {
  it('does nothing on a canvas with no animated scene (a Map thumbnail, a still picture)', () => {
    const canvas = {} as HTMLCanvasElement;
    expect(() => {
      pointAt(canvas, 120, 80);
      pointAt(canvas, null, 0);
      pulse(canvas);
      pulse(canvas, 1);
    }).not.toThrow();
  });
});
