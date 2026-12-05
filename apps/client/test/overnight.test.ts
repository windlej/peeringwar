import { beforeAll, describe, expect, it, vi } from 'vitest';
import { m0Balance, validateLayout, type Layout } from '@peeringwar/sim';

type Mod = typeof import('../src/overnight');
let o: Mod;
let starter: () => Layout;

beforeAll(async () => {
  // progress.ts reads location.search at module scope.
  vi.stubGlobal('location', { search: '' });
  o = await import('../src/overnight');
  ({ starterHome: starter } = await import('../src/progress'));
});

describe('overnight stamps (C3)', () => {
  it('spreads raids across the absence, oldest first, inside the window', () => {
    const from = 0;
    const now = 10 * 3_600_000;
    const s = o.overnightStamps(from, now, 2, 42);
    expect(s).toHaveLength(2);
    expect(s[0]).toBeLessThan(s[1]);
    for (const t of s) expect(t).toBeGreaterThanOrEqual(from);
    for (const t of s) expect(t).toBeLessThanOrEqual(now);
    // Hours apart, not a minute before the visit.
    expect(now - s[1]).toBeGreaterThan(2 * 3_600_000);
    expect(s[1] - s[0]).toBeGreaterThan(2 * 3_600_000);
    expect(o.overnightStamps(from, now, 2, 42)).toEqual(s); // deterministic
  });
});

describe('raid variety (C3)', () => {
  it('a second raid differs in tactic and border from the first', () => {
    for (let seed = 1; seed < 50; seed++) {
      const a = o.pickRaid(['swarm', 'paced', 'pincer'], [2, 3], seed);
      const b = o.pickRaid(['swarm', 'paced', 'pincer'], [2, 3], seed + 7, [a]);
      expect(b.tactic).not.toBe(a.tactic);
      expect(b.border).not.toBe(a.border);
    }
  });
  it('still varies something with only one border', () => {
    const a = o.pickRaid(['swarm', 'paced'], [2], 5);
    const b = o.pickRaid(['swarm', 'paced'], [2], 5, [a]);
    expect(b.key).not.toBe(a.key);
  });
  it('two raids on the starter in one night are not clones, and pickOf reads a stored raid back', () => {
    const home = starter();
    const a = o.overnightRaid(home, 1, 123, 1000)!;
    const pa = o.pickOf(a)!;
    expect(pa).not.toBeNull();
    const b = o.overnightRaid(home, 1, 456, 2000, [pa])!;
    expect(b.tactic).not.toBe(a.tactic);
    expect(a.at).toBe(1000);
  });
});

describe('overnight postmortem pacing (F-vf-02)', () => {
  it('a "Paced Pings" raid is not described as overlapping squads; a "Ping swarm" is', async () => {
    const { entryOverlap, raidEvents } = await import('../src/postmortem');
    const home = starter();
    const overlap = (r: NonNullable<ReturnType<Mod['overnightRaid']>>) => entryOverlap(raidEvents(r.replay.setup, r.replay.inputs), r.replay.setup.layout);
    const seen = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const first = o.overnightRaid(home, 1, seed, 1000)!;
      const second = o.overnightRaid(home, 1, seed + 1000, 2000, [o.pickOf(first)!])!;
      for (const r of [first, second]) {
        const kind = r.tactic.split(',')[0];
        seen.add(kind);
        if (kind === 'Paced Pings') expect(overlap(r), r.tactic).toBeNull();
        if (kind === 'Ping swarm') expect(overlap(r), r.tactic).not.toBeNull();
      }
    }
    expect(seen).toContain('Paced Pings');
    expect(seen).toContain('Ping swarm');
  });
});

describe('worstOutagePct (B8)', () => {
  it('uses the real worst outage', () => {
    expect(o.worstOutagePct([{ outageBp: 3000 }, { outageBp: 6512 }])).toBe(65);
    expect(o.worstOutagePct([])).toBe(0);
  });
});

describe('fixTarget (B8)', () => {
  it('has nothing to point at before Core 3 on the starter (weak cables hidden)', () => {
    const home = starter();
    const issues = validateLayout(home, m0Balance);
    expect(issues.some((i) => i.code === 'spof')).toBe(true);
    expect(o.fixTarget(home, issues, { spofVisible: false })).toBeNull();
  });
  it('selects a weak cable once Amplifiers exist, preferring one next to what broke', () => {
    const home = starter();
    const issues = validateLayout(home, m0Balance);
    const t = o.fixTarget(home, issues, { spofVisible: true })!;
    expect(t.type).toBe('link');
    expect(t.message).toMatch(/Weak cable/);
    expect(t.message).not.toMatch(/\d{3}/); // named by its endpoints, not the internal id (F-verify-combat-04)
    expect(t.message).toMatch(/the cable from .+ to .+ has no backup/);
    // Link 105 feeds DNS 60; if the DNS fell, point there.
    const spofs = issues.find((i) => i.code === 'spof')!.links!;
    const dnsLink = home.links.find((l) => (l.a === 60 || l.b === 60) && spofs.includes(l.id));
    if (dnsLink) expect(o.fixTarget(home, issues, { spofVisible: true, breached: [60] })!.id).toBe(dnsLink.id);
  });
  it('errors come first', () => {
    const home = starter();
    home.links = home.links.filter((l) => l.id !== 102); // hub 40 now unlinked
    const issues = validateLayout(home, m0Balance);
    const t = o.fixTarget(home, issues, { spofVisible: false })!;
    expect(t).toMatchObject({ type: 'node', id: 40 });
  });
});
