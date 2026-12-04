import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, m0Balance, type Input, type Layout, type SimEvent } from '@peeringwar/sim';
import { ampCutLinks, attackerEffect, entryOverlap, fmtDamage, postmortem, raidEvents, rootCause, starSlots, starsLabel, type RaidEvent } from '../src/postmortem';

const layout: Layout = {
  schema: 1,
  ecmp: true,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 0, y: 0 },
    { id: 2, kind: 'border', level: 1, x: 0, y: 0 },
    { id: 10, kind: 'router', level: 1, x: 0, y: 0 },
    { id: 31, kind: 'ids', level: 1, x: 0, y: 0 },
    { id: 40, kind: 'hub', level: 1, x: 0, y: 0 },
    { id: 41, kind: 'hub', level: 1, x: 0, y: 0 },
  ],
  links: [
    { id: 100, a: 2, b: 10, tier: 'copper', cost: 10 },
    { id: 101, a: 10, b: 41, tier: 'copper', cost: 10 },
  ],
};

const ev = (tick: number, e: SimEvent): RaidEvent => ({ tick, e });
/** One ping squad (5 units, ids from `first`) spawning at border 2. */
const squad = (tick: number, first: number) =>
  Array.from({ length: 5 }, (_, i) => ev(tick, { t: 'spawn', unit: first + i, kind: 'ping', border: 2 }));
const none = { sev3: false, sev2: false, sev1: false };
const rlLayout: Layout = { ...layout, nodes: [...layout.nodes, { id: 32, kind: 'ratelimiter', level: 1, x: 0, y: 0 }] };

describe('root cause', () => {
  it('names a flooded cable by its endpoints and says what went dark', () => {
    const text = rootCause([
      ev(5, { t: 'linkSaturated', link: 100 }),
      ev(20, { t: 'breach', node: 41 }),
    ], layout);

    expect(text).toEqual([
      'Your swarm flooded the cable from Border Router 2 to Router 10.',
      '1 building behind it was cut off for 10 seconds and went dark.',
    ]);
    expect(text.join(' ')).not.toContain('Cable 100');
  });

  it('blames a destroyed building for the cut-off behind it', () => {
    expect(rootCause([
      ev(10, { t: 'nodeDestroyed', node: 10 }),
      ev(20, { t: 'breach', node: 40 }),
      ev(21, { t: 'breach', node: 41 }),
    ], layout)).toEqual([
      'Router 10 was destroyed.',
      '2 buildings behind it were cut off and went dark.',
    ]);
  });

  it('reports what an IDS stopped', () => {
    const events: RaidEvent[] = [];
    for (let unit = 1; unit <= 20; unit++) events.push(ev(0, { t: 'spawn', unit, kind: 'ping', border: 2 }));
    for (let unit = 1; unit <= 7; unit++) events.push(ev(10 + unit, { t: 'unitDied', unit, by: 31 }));
    expect(rootCause(events, layout)).toEqual(['IDS Sensor 31 stopped 7 of 20 pings.']);
  });

  it('does not claim an outage when a flooded cable recovered', () => {
    expect(rootCause([
      ev(5, { t: 'linkSaturated', link: 101 }),
      ev(9, { t: 'linkCleared', link: 101 }),
    ], layout)).toEqual(['Your swarm flooded the cable from Router 10 to Customer Hub 41.']);
  });

  it('says nothing when nothing happened', () => {
    expect(rootCause([], layout)).toEqual([]);
  });

  it('does not blame one squad briefly saturating its own entry cable', () => {
    const events = [
      ...squad(0, 1),
      ev(0, { t: 'linkSaturated', link: 100 }),
      ev(15, { t: 'linkCleared', link: 100 }),
    ];
    expect(rootCause(events, layout)).toEqual([]);
    expect(entryOverlap(events, layout)).toBeNull();
  });

  it('names an entry-cable overlap when squads are clicked in on top of each other', () => {
    const events = [
      ...squad(0, 1),
      ev(0, { t: 'linkSaturated', link: 100 }),
      ...squad(2, 6),
      ev(30, { t: 'linkCleared', link: 100 }),
    ];
    expect(entryOverlap(events, layout)).toEqual({ link: 100, border: 2, tick: 2 });
    const pm = postmortem(events, layout, { stars: none, outageBp: 1200 });
    expect(pm.cause).toEqual(['Your squads overlapped on the entry cable at Border Router 2 and jammed it (0:01).']);
    expect(pm.tryNext).toMatch(/wait for the entry cable to clear/);
  });

  it('does not call a squad a second after the last one an overlap, though the cable is still saturated', () => {
    expect(entryOverlap([
      ...squad(0, 1),
      ev(1, { t: 'linkSaturated', link: 100 }),
      ...squad(10, 6),
      ...squad(20, 11),
      ev(42, { t: 'linkCleared', link: 100 }),
    ], layout)).toBeNull();
  });

  it('counts two squads on the same tick at one border as an overlap once the cable jams', () => {
    expect(entryOverlap([...squad(0, 1), ...squad(0, 6)], layout)).toBeNull();
    expect(entryOverlap([...squad(0, 1), ...squad(0, 6), ev(0, { t: 'linkSaturated', link: 100 })], layout))
      .toEqual({ link: 100, border: 2, tick: 0 });
  });

  it('names the top defense by kills from the result, with its damage', () => {
    const events: RaidEvent[] = [];
    // Ten squads, well paced: no overlap.
    for (let unit = 1; unit <= 50; unit++) events.push(ev(Math.floor((unit - 1) / 5) * 40, { t: 'spawn', unit, kind: 'ping', border: 2 }));
    for (let unit = 1; unit <= 42; unit++) events.push(ev(20, { t: 'unitDied', unit, by: 32 }));
    for (let unit = 43; unit <= 47; unit++) events.push(ev(20, { t: 'unitDied', unit, by: 31 }));
    events.push(ev(30, { t: 'nodeDestroyed', node: 31 }));
    const pm = postmortem(events, rlLayout, {
      stars: none,
      outageBp: 900,
      defenses: [
        { node: 31, kind: 'ids', kills: 5, damageDealt: 300000 },
        { node: 32, kind: 'ratelimiter', kills: 42, damageDealt: 1364400 },
      ],
    });
    expect(pm.cause).toContain('Rate Limiter 32 stopped 42 of 50 pings (1.4M damage).');
    expect(pm.tryNext).toBe('Try next: Rate Limiter 32 stopped most of your army. Come in from another border, or take it out first.');
  });

  it('speaks as the defender on your own network and suggests a fix', () => {
    const pm = postmortem([
      ev(5, { t: 'linkSaturated', link: 101 }),
      ev(20, { t: 'breach', node: 41 }),
    ], layout, { voice: 'defender', stars: { sev3: true, sev2: false, sev1: false } });
    expect(pm.cause[0]).toBe('The attack flooded the cable from Router 10 to Customer Hub 41.');
    expect(pm.cause.join(' ')).not.toMatch(/Your swarm|Your squads/);
    expect(pm.tryNext).toBe('Try next: upgrade the cable from Router 10 to Customer Hub 41 to fiber, or add a second path around it.');
  });

  it('suggests the missing star when nothing else stands out', () => {
    expect(postmortem([], layout, { stars: { sev3: true, sev2: false, sev1: false }, outageBp: 5500 }).tryNext).toMatch(/NOC/);
    expect(postmortem([], layout, { stars: { sev3: false, sev2: true, sev1: false }, outageBp: 4800 }).tryNext).toMatch(/reached 48%/);
    expect(postmortem([], layout, { stars: { sev3: true, sev2: true, sev1: true } }).tryNext).toBeNull();
  });
});

describe('entry overlap on a real raid', () => {
  const porch = CAMPAIGN.find((c) => c.key === 'porch')!.layout;
  const border = porch.nodes.find((n) => n.kind === 'border')!.id;
  const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: porch, army: { ping: 8 }, seed: 0 };

  it('names the overlap when squads are rushed in together', () => {
    const rush: Input[] = Array.from({ length: 8 }, () => ({ tick: 0, kind: 'deploy', payload: 'ping', border }));
    expect(entryOverlap(raidEvents(setup, rush), porch)).not.toBeNull();
  });

  it('stays quiet when each squad waits for the cable to clear', () => {
    const paced: Input[] = Array.from({ length: 8 }, (_, i) => ({ tick: i * 60, kind: 'deploy', payload: 'ping', border }));
    expect(entryOverlap(raidEvents(setup, paced), porch)).toBeNull();
  });

  it('stays quiet for one squad alone, and for a Ping a second (B5 / F-verify-combat-02)', () => {
    expect(entryOverlap(raidEvents(setup, [{ tick: 10, kind: 'deploy', payload: 'ping', border }]), porch)).toBeNull();
    const perSecond: Input[] = Array.from({ length: 8 }, (_, i) => ({ tick: 10 + i * 10, kind: 'deploy', payload: 'ping', border }));
    expect(entryOverlap(raidEvents(setup, perSecond), porch)).toBeNull();
  });
});

describe('entry overlap: openings and overnight raids played as paced (B5 / F-vf-02)', () => {
  const run = (key: string, inputs: Input[]) => {
    const net = CAMPAIGN.find((c) => c.key === key)!;
    const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: net.opening!.army, seed: 1 };
    return entryOverlap(raidEvents(setup, inputs), net.layout);
  };
  const dep = (tick: number, payload: 'ping' | 'syn' | 'amp', border: number): Input => ({ tick, kind: 'deploy', payload, border });

  it('Star opening (and its old one-a-second pinned plan) is not an overlap', () => {
    expect(run('star', [dep(15, 'syn', 2), dep(19, 'syn', 2), dep(24, 'syn', 2), dep(29, 'amp', 2), dep(33, 'amp', 2),
      ...[0, 1, 2, 3, 4, 5].map((i) => dep(83 + i * 10, 'ping', 4))])).toBeNull();
    expect(run('star', [dep(0, 'syn', 2), dep(0, 'syn', 2), dep(0, 'syn', 2), dep(0, 'amp', 2), dep(0, 'amp', 2),
      ...[0, 1, 2, 3, 4, 5].map((i) => dep(60 + i * 10, 'ping', 4))])).toBeNull();
  });

  it('Maze: the old one-a-second plan and the new opening are not overlaps', () => {
    expect(run('maze', [0, 0, 0, 0].map((t) => dep(t, 'amp', 3)).concat([0, 1, 2, 3, 4, 5].map((i) => dep(i * 10, 'ping', 4))))).toBeNull();
    expect(run('maze', [0, 1, 2, 3, 4, 5].map((i) => dep(15 + i * 20, 'ping', i % 2 ? 4 : 2)).concat([125, 130, 134, 139].map((t) => dep(t, 'amp', 2))))).toBeNull();
  });

  it('a rush at one Maze border is still an overlap', () => {
    expect(run('maze', [0, 1, 2, 3, 4, 5].map(() => dep(10, 'ping', 4)))).not.toBeNull();
  });
});

describe('Amplifier effect in the Attackers table (F-verify-combat-03)', () => {
  it('counts the cables Amplifiers cut on Maze instead of showing 0 dmg', () => {
    const net = CAMPAIGN.find((c) => c.key === 'maze')!;
    const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 6, amp: 4 }, seed: 1 };
    const inputs: Input[] = [0, 0, 0, 0].map((tick) => ({ tick, kind: 'deploy', payload: 'amp', border: 3 }));
    const cuts = ampCutLinks(setup, inputs);
    expect(cuts.length).toBeGreaterThan(0);
    expect(attackerEffect('amp', 0, cuts.length)).toMatch(/^cut \d+ cables?$/);
  });
  it('words the cell', () => {
    expect(attackerEffect('amp', 0, 1)).toBe('cut 1 cable');
    expect(attackerEffect('amp', 0, 3)).toBe('cut 3 cables');
    expect(attackerEffect('amp', 0, 0)).toBe('cut no cables');
    expect(attackerEffect('ping', 1364400, 0)).toBe('1.4M dmg');
  });
});

describe('star slots', () => {
  it('lights each slot from its own condition, not from the count', () => {
    expect(starSlots({ sev3: false, sev2: true, sev1: false })).toEqual([false, true, false]);
    expect(starsLabel({ sev3: false, sev2: true, sev1: false })).toBe('1 of 3 stars: NOC dark');
    expect(starsLabel({ sev3: false, sev2: false, sev1: false })).toBe('0 of 3 stars');
  });

  it('formats damage compactly', () => {
    expect(fmtDamage(1364400)).toBe('1.4M');
    expect(fmtDamage(12000)).toBe('12k');
    expect(fmtDamage(40000000)).toBe('40M');
  });
});
