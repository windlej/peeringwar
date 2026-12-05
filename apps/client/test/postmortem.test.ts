import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, indexInputs, m0Balance, raidResult, step, type Input, type Layout, type SimEvent } from '@peeringwar/sim';
import { starProgress } from '../src/combatView';
import { noWayIn } from '../src/raidControls';
import {
  ampCutLinks, attackerEffect, entryOverlap, fmtDamage, lossBreakdown, lossLine, postmortem, raidEvents, rootCause, starSlots, starsLabel,
  strandedAtDoor, topDefenseNode, topDefenseOnEveryDoor, type RaidEvent,
} from '../src/postmortem';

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
      'After that, 1 building was cut off for 10 seconds and went dark.',
    ]);
    expect(text.join(' ')).not.toContain('Cable 100');
  });

  it('blames a destroyed building, and counts what went dark after it without claiming it was "behind it"', () => {
    expect(rootCause([
      ev(10, { t: 'nodeDestroyed', node: 10 }),
      ev(20, { t: 'breach', node: 40 }),
      ev(21, { t: 'breach', node: 41 }),
    ], layout)).toEqual([
      'Router 10 was destroyed.',
      'After that, 2 buildings were cut off and went dark.',
    ]);
  });

  it('calls the NOC "NOC", matching the live toasts (not "NOC 1")', () => {
    const text = rootCause([ev(10, { t: 'nodeDestroyed', node: 1 })], layout).join(' ');
    expect(text).toContain('NOC was destroyed.');
    expect(text).not.toContain('NOC 1');
  });

  it('reports what an IDS stopped', () => {
    const events: RaidEvent[] = [];
    for (let unit = 1; unit <= 20; unit++) events.push(ev(0, { t: 'spawn', unit, kind: 'ping', border: 2 }));
    for (let unit = 1; unit <= 7; unit++) events.push(ev(10 + unit, { t: 'unitDied', unit, by: 31 }));
    expect(rootCause(events, layout)).toEqual(['IDS Sensor 31 stopped 7 of 20 Pings.']);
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
    expect(pm.cause).toContain('Rate Limiter 32 stopped 42 of 50 Pings (1,364 damage).');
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
    expect(attackerEffect('ping', 1364400, 0)).toBe('1,364 damage');
  });
});

describe('star slots', () => {
  it('lights each slot from its own condition, not from the count', () => {
    expect(starSlots({ sev3: false, sev2: true, sev1: false })).toEqual([false, true, false]);
    expect(starsLabel({ sev3: false, sev2: true, sev1: false })).toBe('1 of 3 stars: NOC dark');
    expect(starsLabel({ sev3: false, sev2: false, sev1: false })).toBe('0 of 3 stars');
  });

  it('formats damage compactly', () => {
    // Same points as building cards: the NOC has 4,000 health, a Ping 60.
    expect(fmtDamage(1364400)).toBe('1,364');
    expect(fmtDamage(12000)).toBe('12');
    expect(fmtDamage(40000000)).toBe('40,000');
    expect(fmtDamage(600)).toBe('0.6');
    expect(fmtDamage(0)).toBe('0');
  });
});

// ------------------------------------------------------------ T4: truthful "Try next", loss breakdown, stranded Amplifiers

describe('result screen: Try next, losses, stranded Amplifiers (T4)', () => {
  const dep = (tick: number, payload: 'ping' | 'syn' | 'amp', border: number): Input => ({ tick, kind: 'deploy', payload, border });
  const net0 = (key: string) => CAMPAIGN.find((c) => c.key === key)!;
  /** Play a campaign network to the end: final sim state, result and events. */
  const play = (key: string, army: Partial<Record<'ping' | 'syn' | 'amp', number>>, inputs: Input[]) => {
    const net = CAMPAIGN.find((c) => c.key === key)!;
    const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army, seed: 1 };
    const s = createRaid(setup, m0Balance);
    const byTick = indexInputs(inputs);
    while (!s.ended) step(s, byTick.get(s.tick) ?? []);
    return { net, setup, s, res: raidResult(s), events: raidEvents(setup, inputs) };
  };

  it('names the standing Border Router when only "all dark" is missing (Maze, Border Router 3 standing)', () => {
    // Amplifiers at once into the east door, Pings one a second into the north door: 2★, BR 2 and 3 stand.
    const { net, s, res, events } = play('maze', { ping: 6, amp: 4 }, [
      ...[0, 0, 0, 0].map((t) => dep(t, 'amp', 3)), ...[0, 1, 2, 3, 4, 5].map((i) => dep(i * 10, 'ping', 4)),
    ]);
    const standing = starProgress(s).all.standing;
    expect(standing).toContain(3);
    expect(res.stars.sev1).toBe(false);
    expect(res.stars.sev2 && res.stars.sev3).toBe(true);
    const pm = postmortem(events, net.layout, {
      defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp, standingBorders: standing, openingStars: net.opening!.stars,
    });
    expect(pm.tryNext).toContain('Border Router 3');
    expect(pm.tryNext).toMatch(/^Try next: everything dark needs every Border Router destroyed, and .* still standing\. Squads go for Border Routers last\./);
    expect(pm.tryNext).toContain('The known opening for this network tops out at 2★.');
    expect(pm.tryNext).not.toMatch(/Keep squads coming/);
  });

  it('F2: Fortress opening (2★) points a held-back Ping squad at the dead-end Border Router 3, with no 2★ cap', () => {
    // The campaign opening: 2 SYN Floods into the east Border Router 3, then 13 Pings alternating west 2 and north 4, one a second.
    const { net, s, res, events } = play('fortress', net0('fortress').opening!.army, [
      dep(0, 'syn', 3), dep(0, 'syn', 3), ...Array.from({ length: 13 }, (_, i) => dep(i * 10, 'ping', i % 2 ? 4 : 2)),
    ]);
    expect(res.stars.sev1).toBe(false);
    expect(res.stars.sev2 && res.stars.sev3).toBe(true);
    const standing = starProgress(s).all.standing;
    expect(standing).toEqual([3]);
    const deadEndBorders = standing.filter((b) => noWayIn(s, b));
    expect(deadEndBorders).toEqual([3]);
    const pm = postmortem(events, net.layout, {
      defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp, standingBorders: standing, deadEndBorders, openingStars: net.opening!.stars,
    });
    expect(pm.tryNext).toBe('Try next: everything dark needs every Border Router destroyed, and Border Router 3 is still standing with nothing left behind it. Keep a Ping squad back and send it straight into Border Router 3: it attacks the door itself.');
    expect(pm.tryNext).not.toMatch(/tops out at 2★/);
  });

  it('F2: ECMP Split opening (2★) names both dead-end Border Routers', () => {
    // The campaign opening: 3 SYN Floods into the west Border Router 2 at once, then 10 Pings into the north Border Router 4, one a second.
    const { net, s, res, events } = play('ecmp', net0('ecmp').opening!.army, [
      dep(0, 'syn', 2), dep(0, 'syn', 2), dep(0, 'syn', 2), ...Array.from({ length: 10 }, (_, i) => dep(i * 10, 'ping', 4)),
    ]);
    expect(res.stars.count).toBe(2);
    const standing = starProgress(s).all.standing;
    const deadEndBorders = standing.filter((b) => noWayIn(s, b));
    expect(deadEndBorders).toEqual([2, 3]);
    const pm = postmortem(events, net.layout, {
      defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp, standingBorders: standing, deadEndBorders, openingStars: net.opening!.stars,
    });
    expect(pm.tryNext).toContain('Border Router 2 and Border Router 3 are still standing with nothing left behind them.');
    expect(pm.tryNext).toContain('send it straight into');
    expect(pm.tryNext).not.toMatch(/tops out at 2★/);
  });

  it('F2: names only the dead-end door when another standing door still has a way in', () => {
    const twoDoors: Layout = { ...layout, nodes: [...layout.nodes, { id: 3, kind: 'border', level: 1, x: 0, y: 0 }] };
    const pm = postmortem([], twoDoors, { stars: { sev3: true, sev2: true, sev1: false }, standingBorders: [2, 3], deadEndBorders: [3], openingStars: 2 });
    expect(pm.tryNext).toBe('Try next: everything dark needs every Border Router destroyed, and Border Router 2 and Border Router 3 are still standing, with nothing left behind Border Router 3. Keep a Ping squad back and send it straight into Border Router 3: it attacks the door itself.');
  });

  it('words one standing Border Router, and says nothing about a cap on a 3★ network', () => {
    const pm = postmortem([], layout, { stars: { sev3: true, sev2: true, sev1: false }, standingBorders: [2], openingStars: 3 });
    expect(pm.tryNext).toBe('Try next: everything dark needs every Border Router destroyed, and Border Router 2 is still standing. Squads go for Border Routers last.');
  });

  it('keeps the old all-dark advice when no Border Router stands', () => {
    expect(postmortem([], layout, { stars: { sev3: true, sev2: true, sev1: false }, standingBorders: [] }).tryNext)
      .toBe('Try next: everything dark is the last star. Keep squads coming until the very end.');
  });

  it('on ECMP Split, Rate Limiter 32 stops most of the army from every door: never "another border"', () => {
    const net = CAMPAIGN.find((c) => c.key === 'ecmp')!;
    // Pings 2.5 s apart into the north door: they arrive one by one and the Rate Limiter grinds them down.
    const { res, events } = play('ecmp', { ping: 8 }, Array.from({ length: 8 }, (_, i) => dep(i * 25, 'ping', 4)));
    expect(topDefenseNode(res.perDefense)).toBe(32);
    const every = topDefenseOnEveryDoor(net.layout, res.perDefense, 8);
    expect(every).toBe(true);
    const pm = postmortem(events, net.layout, {
      defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp, topDefenseOnEveryDoor: every,
      standingBorders: [], openingStars: net.opening!.stars,
    });
    expect(pm.tryNext).toBe('Try next: Rate Limiter 32 stopped most of your army, and every door passes it. Send Ping squads about a second apart so they arrive as one wave, or take it out first.');
    expect(pm.tryNext).not.toMatch(/another border/);
  });

  it('keeps "Come in from another border" only when some door avoids the top defense', () => {
    const events: RaidEvent[] = [];
    for (let unit = 1; unit <= 10; unit++) events.push(ev(Math.floor((unit - 1) / 5) * 40, { t: 'spawn', unit, kind: 'ping', border: 2 }));
    for (let unit = 1; unit <= 8; unit++) events.push(ev(20, { t: 'unitDied', unit, by: 32 }));
    const defenses = [{ node: 32, kind: 'ratelimiter' as const, kills: 8, damageDealt: 500000 }];
    expect(postmortem(events, rlLayout, { stars: none, defenses, topDefenseOnEveryDoor: false }).tryNext).toMatch(/Come in from another border/);
    expect(postmortem(events, rlLayout, { stars: none, defenses, topDefenseOnEveryDoor: true }).tryNext).not.toMatch(/another border/);
  });

  it('overlap advice is about Ping squads (only Pings jam a cable)', () => {
    const events = [...squad(0, 1), ev(0, { t: 'linkSaturated', link: 100 }), ...squad(2, 6), ev(30, { t: 'linkCleared', link: 100 })];
    expect(postmortem(events, layout, { stars: none }).tryNext).toBe(
      'Try next: after each Ping squad, wait for the entry cable to clear before sending the next one there, or alternate borders.',
    );
  });

  it('lossBreakdown totals equal the result\'s per-payload losses', () => {
    for (const run of [
      play('ecmp', { ping: 8 }, Array.from({ length: 8 }, (_, i) => dep(i * 25, 'ping', 4))),
      play('star', { ping: 6, syn: 3, amp: 2 }, [dep(15, 'syn', 2), dep(19, 'syn', 2), dep(24, 'syn', 2), dep(29, 'amp', 2), dep(33, 'amp', 2),
        ...[0, 1, 2, 3, 4, 5].map((i) => dep(83 + i * 10, 'ping', 4))]),
      play('fronts', { ping: 12 }, Array.from({ length: 12 }, (_, i) => dep(i * 10, 'ping', i % 2 ? 3 : 2))),
    ]) {
      const rows = lossBreakdown(run.events);
      for (const p of run.res.perPayload) {
        const row = rows.find((r) => r.kind === p.kind);
        expect(row?.lost ?? 0).toBe(p.lost);
        if (row) expect(row.byDefense.reduce((a, d) => a + d.n, 0) + row.drop).toBe(row.lost);
      }
      // Per-defense kills match the result's table.
      for (const d of run.res.perDefense) {
        const n = rows.reduce((a, r) => a + (r.byDefense.find((x) => x.node === d.node)?.n ?? 0), 0);
        expect(n).toBe(d.kills);
      }
    }
  });

  it('words the loss line: defenses most first, then drops', () => {
    const rows = lossBreakdown([
      ...Array.from({ length: 30 }, (_, i) => ev(0, { t: 'spawn', unit: i + 1, kind: 'ping', border: 2 })),
      ...Array.from({ length: 15 }, (_, i) => ev(5, { t: 'unitDied', unit: i + 1, by: 32 })),
      ...Array.from({ length: 10 }, (_, i) => ev(5, { t: 'unitDied', unit: i + 16, by: 31 })),
      ...Array.from({ length: 5 }, (_, i) => ev(5, { t: 'unitDied', unit: i + 26, by: 'drop' })),
    ]);
    expect(rows).toEqual([{ kind: 'ping', lost: 30, byDefense: [{ node: 32, n: 15 }, { node: 31, n: 10 }], drop: 5 }]);
    expect(lossLine(rlLayout, rows)).toBe('Lost: 15 to Rate Limiter 32 · 10 to IDS Sensor 31 · 5 dropped when the building ahead fell');
    expect(lossLine(rlLayout, [])).toBeNull();
  });

  it('Two Fronts: Amplifiers sent after both firewalls fell are stranded at their doors', () => {
    // 4 Pings alternating destroy Firewall 20 and 21 (by 0:09); the Amplifiers go in at 0:10.
    const inputs = [...[0, 1, 2, 3].map((i) => dep(i * 10, 'ping', i % 2 ? 3 : 2)), dep(100, 'amp', 2), dep(100, 'amp', 2), dep(100, 'amp', 3), dep(100, 'amp', 3)];
    const { net, setup, events } = play('fronts', { ping: 4, amp: 4 }, inputs);
    expect(events.filter(({ e }) => e.t === 'nodeDestroyed' && (e.node === 20 || e.node === 21)).every(({ tick }) => tick < 100)).toBe(true);
    const stranded = strandedAtDoor(setup, inputs);
    expect(stranded.filter((x) => x.kind === 'amp').reduce((a, x) => a + x.n, 0)).toBe(4);
    expect(stranded).toEqual([{ kind: 'amp', border: 2, n: 2 }, { kind: 'amp', border: 3, n: 2 }]);
    expect(ampCutLinks(setup, inputs)).toEqual([]);
    expect(lossLine(net.layout, lossBreakdown(events), stranded)).toMatch(/2 Amplifiers never left Border Router 2 \(no way in\) · 2 Amplifiers never left Border Router 3 \(no way in\)$/);
  });
});
