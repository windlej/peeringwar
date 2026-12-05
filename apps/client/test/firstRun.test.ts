import { beforeAll, describe, expect, it, vi } from 'vitest';

type P = typeof import('../src/progress');
type F = typeof import('../src/firstRun');
let pr: P;
let fr: F;

beforeAll(async () => {
  // progress.ts reads location.search at module scope.
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  pr = await import('../src/progress');
  fr = await import('../src/firstRun');
});

describe('nextAction', () => {
  it('sends a brand-new player to the first Map network, by name', () => {
    const a = fr.nextAction(pr.newProfile());
    expect(a.kind).toBe('attack');
    expect(a.label).toBe('Attack: Porch Light');
    expect(a.first).toBe(true);
    expect(a.why).toMatch(/^Your first raid\./);
  });

  it('moves on to the next uncleared network once one has stars', () => {
    const p = pr.newProfile();
    p.best.porch = 3;
    p.raidsPlayed = 1;
    const a = fr.nextAction(p);
    expect(a).toMatchObject({ kind: 'attack', key: 'doors', label: 'Attack: Two Doors', first: false });
  });

  it('comes back to a partly-starred network once every network has been tried', () => {
    const p = pr.newProfile();
    p.raidsPlayed = 3;
    p.best = { porch: 3, doors: 1 };
    expect(fr.nextAction(p)).toMatchObject({ kind: 'attack', key: 'watch' });
    p.best.watch = 1;
    const a = fr.nextAction(p);
    expect(a).toMatchObject({ kind: 'attack', key: 'doors' });
    expect(a.why).toMatch(/1 of 3★/);
  });

  it('makes climbing the Core the primary action once stars and credits are in hand', () => {
    const p = pr.newProfile();
    p.raidsPlayed = 3;
    p.best = { porch: 3, doors: 2 };
    p.credits = 250;
    expect(fr.nextAction(p)).toMatchObject({ kind: 'upgrade', level: 2, label: 'Upgrade to Core 2' });
  });

  it('keeps attacking while the stars are done but credits are short', () => {
    const p = pr.newProfile();
    p.raidsPlayed = 3;
    p.best = { porch: 3, doors: 2 };
    p.credits = 10;
    expect(fr.nextAction(p).kind).toBe('attack');
  });
});
