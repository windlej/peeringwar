import { describe, expect, it } from 'vitest';
import { CAMPAIGN, m0Balance, runToEnd, validateLayout, type Input, type PayloadKind } from '../src';

// Army budget (Gbps of housing) per Core. Mirrors apps/client/src/progress.ts.
const BUDGET = { 1: 20000, 2: 35000, 3: 50000, 4: 60000, 5: 70000 } as const;

// One known plan per network, found by a brute-force search over army mix, borders, delay and pacing.
// `min` is the star count that plan must keep reaching; a lower result means a balance or sim change
// made the network harder than the chapter's star requirement assumes.
interface Plan { army: Partial<Record<PayloadKind, number>>; ping: number[]; gap: number; delay?: number; syn?: number; amp?: number; min: number }
const PLANS: Record<string, Plan> = {
  porch: { army: { ping: 4 }, ping: [2], gap: 10, min: 3 },
  doors: { army: { ping: 4 }, ping: [2, 3], gap: 30, min: 3 },
  watch: { army: { ping: 4 }, ping: [2, 3], gap: 20, min: 3 },
  closed: { army: { ping: 7 }, ping: [2], gap: 10, min: 3 },
  knock: { army: { ping: 6, syn: 1 }, ping: [2, 3], gap: 30, syn: 2, min: 3 },
  hidden: { army: { ping: 7 }, ping: [2, 3], gap: 50, min: 3 },
  star: { army: { ping: 6, syn: 3, amp: 2 }, ping: [4], gap: 10, delay: 60, syn: 2, amp: 2, min: 2 },
  ring: { army: { ping: 8, syn: 3 }, ping: [4], gap: 10, syn: 3, min: 2 },
  maze: { army: { ping: 6, amp: 4 }, ping: [4], gap: 10, amp: 3, min: 2 },
  bump: { army: { ping: 12 }, ping: [3, 4], gap: 10, min: 3 },
  ecmp: { army: { ping: 10, syn: 3 }, ping: [4], gap: 10, syn: 2, min: 2 },
  fronts: { army: { ping: 12 }, ping: [2, 3], gap: 10, min: 3 },
  fortress: { army: { ping: 13, syn: 2 }, ping: [2, 4], gap: 10, syn: 3, min: 2 },
  failopen: { army: { ping: 14 }, ping: [3, 4], gap: 10, min: 3 },
  backbone: { army: { ping: 10, amp: 4 }, ping: [2, 4], gap: 10, amp: 2, min: 2 },
};

function inputsFor(p: Plan): Input[] {
  const out: Input[] = [];
  for (let i = 0; i < (p.army.amp ?? 0); i++) out.push({ tick: 0, kind: 'deploy', payload: 'amp', border: p.amp! });
  for (let i = 0; i < (p.army.syn ?? 0); i++) out.push({ tick: 0, kind: 'deploy', payload: 'syn', border: p.syn! });
  for (let i = 0; i < (p.army.ping ?? 0); i++) out.push({ tick: (p.delay ?? 0) + i * p.gap, kind: 'deploy', payload: 'ping', border: p.ping[i % p.ping.length] });
  return out;
}

describe('campaign', () => {
  it('has 15 networks, 3 per Core', () => {
    expect(CAMPAIGN).toHaveLength(15);
    for (const core of [1, 2, 3, 4, 5]) expect(CAMPAIGN.filter((c) => c.core === core)).toHaveLength(3);
  });
  for (const c of CAMPAIGN) {
    it(`#${c.num} ${c.name}: the Known opening's army and stars are the pinned plan's`, () => {
      expect(c.opening, `${c.name} has no opening`).toBeTruthy();
      expect(PLANS[c.key].army).toEqual(c.opening!.army);
      expect(PLANS[c.key].min).toBe(c.opening!.stars);
    });
    it(`#${c.num} ${c.name}: valid, and its known plan still reaches its stars within the chapter budget`, () => {
      expect(validateLayout(c.layout, m0Balance).filter((i) => i.severity === 'error')).toEqual([]);
      const plan = PLANS[c.key];
      const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: c.layout, army: plan.army, seed: 1 };
      const housing = (plan.army.ping ?? 0) * 5000 + (plan.army.syn ?? 0) * 2000 + (plan.army.amp ?? 0) * 5000;
      expect(housing).toBeLessThanOrEqual(BUDGET[c.core]);
      expect(runToEnd(setup, inputsFor(plan), m0Balance).result.stars.count).toBeGreaterThanOrEqual(plan.min);
    });
  }

  it('Two Doors: the guarded door scores lower than the unguarded door at every pacing', () => {
    const net = CAMPAIGN.find((c) => c.key === 'doors')!;
    const gaps = [15, 20, 30, 40, 50]; // 1.5 s to 5 s between squads
    const run = (border: number, gap: number) => {
      const plan: Plan = { army: { ping: 4 }, ping: [border], gap, min: 0 };
      const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: plan.army, seed: 1 };
      return runToEnd(setup, inputsFor(plan), m0Balance).result;
    };
    const unguarded = gaps.map((gap) => run(2, gap));
    const guarded = gaps.map((gap) => run(3, gap));
    const counts = (results: typeof unguarded) => results.map((r) => r.stars.count);
    expect(new Set(counts(unguarded)).size).toBe(1); // not a timing knife-edge
    expect(new Set(counts(guarded)).size).toBe(1);
    expect(Math.min(...counts(unguarded))).toBeGreaterThanOrEqual(2);
    expect(Math.max(...counts(guarded))).toBeLessThan(Math.min(...counts(unguarded)));
    const sensor = net.layout.nodes.find((n) => n.kind === 'ids')!;
    expect(
      guarded.every((r) => {
        const d = r.perDefense.find((x) => x.node === sensor.id);
        return (d?.damageDealt ?? 0) > 0 && (d?.kills ?? 0) > 0;
      }),
    ).toBe(true);
  });
});
