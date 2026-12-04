import { describe, expect, it } from 'vitest';
import { hashState, m0Balance, raidResult, runToEnd, type Input, type Layout, type PayloadKind } from '../src';
import { deploy, idx, lineBase, mk, raid, run } from './helpers';

/**
 * Golden scenarios (M0 spec §8). Each asserts the *behavior* the design depends on, and the
 * final-state hash is snapshotted so any unintended sim change shows up as a diff.
 */

function golden(layout: Layout, army: Partial<Record<PayloadKind, number>>, inputs: Input[], bal = m0Balance) {
  const setup = { simVersion: 'test', balanceVersion: bal.version, layout, army, seed: 1 };
  const a = runToEnd(setup, inputs, bal);
  const b = runToEnd(setup, inputs, bal);
  expect(b.hash).toBe(a.hash); // determinism
  return a;
}

describe('golden scenarios', () => {
  it('1. ping squads vs an IDS line: the IDS kills pings', () => {
    const g = golden(lineBase({ ids: true }), { ping: 2 }, [deploy(0, 'ping', 1), deploy(5, 'ping', 1)]);
    const ids = g.result.perDefense.filter((d) => d.kind === 'ids');
    expect(ids.reduce((a, d) => a + d.kills, 0)).toBeGreaterThan(0);
    expect(g.result.perPayload.find((p) => p.kind === 'ping')!.lost).toBeGreaterThan(0);
    expect(g.hash).toMatchSnapshot();
  });

  it('2. SYN flood breaks a firewall (x5 vs state tables)', () => {
    const s = raid(lineBase({ fw: {} }), { syn: 3 });
    const log = run(s, [deploy(0, 'syn', 1), deploy(0, 'syn', 1), deploy(0, 'syn', 1)]);
    expect(log.events.some((e) => e.t === 'nodeDestroyed' && e.node === 9)).toBe(true);
    expect(hashState(s)).toMatchSnapshot();
  });

  it('3. amplifier on a copper SPOF isolates the network; breach after ~10 s', () => {
    const s = raid(lineBase(), { amp: 1 });
    const log = run(s, [deploy(0, 'amp', 1)]);
    const sat = log.events.find((e) => e.t === 'linkSaturated');
    const rc = log.events.find((e) => e.t === 'routingChanged');
    const hubBreach = log.events.find((e) => e.t === 'breach' && e.node === 4);
    expect(sat).toBeDefined();
    expect(rc!.tick - sat!.tick).toBe(m0Balance.rules.convergenceTicks);
    expect(hubBreach).toBeDefined();
    expect(hubBreach!.tick - rc!.tick).toBe(m0Balance.rules.breachTicks - 1);
    expect(s.stars.sev2).toBe(true); // NOC breached too
    expect(s.stars.sev1).toBe(false); // the border itself never goes offline
    expect(hashState(s)).toMatchSnapshot();
  });

  it('4. amplifier killed by defenses: link recovers before anything breaches', () => {
    const s = raid(lineBase({ ids: true, rl: true }), { amp: 1 });
    const log = run(s, [deploy(0, 'amp', 1)]);
    expect(log.events.some((e) => e.t === 'linkSaturated')).toBe(true);
    expect(log.events.some((e) => e.t === 'routingChanged')).toBe(true); // it did cut the link…
    expect(log.events.some((e) => e.t === 'unitDied' && e.by !== 'drop')).toBe(true); // …but died in time
    expect(s.endReason).toBe('exhausted');
    expect(log.events.filter((e) => e.t === 'breach')).toEqual([]);
    expect(hashState(s)).toMatchSnapshot();
  });

  it('5. ECMP splits units across equal-cost paths', () => {
    // B1 — R1 — {R2 | R3} — R4 — FW (SYN target) — NOC
    const layout = mk(
      [
        [1, 'border', 0, 10],
        [2, 'router', 6, 11],
        [3, 'router', 11, 7],
        [4, 'router', 11, 15],
        [5, 'router', 16, 11, { level: 2 }],
        [6, 'firewall', 21, 11],
        [7, 'noc', 26, 10],
        [8, 'hub', 16, 15],
        [9, 'dns', 16, 7],
      ],
      [
        [10, 1, 2],
        [11, 2, 3],
        [12, 2, 4],
        [13, 3, 5],
        [14, 4, 5],
        [15, 5, 6],
        [16, 6, 7],
        [17, 8, 5],
        [18, 9, 5],
      ],
    );
    const s = raid(layout, { syn: 2 });
    const via = new Map<number, number>();
    run(s, [deploy(0, 'syn', 1), deploy(0, 'syn', 1)], (st) => {
      for (const u of st.units) if (u.pos.at === 'link' && u.pos.from === idx(st, 2)) via.set(u.id, st.world.ids[u.pos.to]);
      return via.size >= 2;
    });
    expect(new Set(via.values())).toEqual(new Set([3, 4]));
    expect(hashState(s)).toMatchSnapshot();
  });

  it('6. fail-closed overload cuts off everything behind the firewall; fail-open does not', () => {
    const swarm = [deploy(0, 'ping', 1), deploy(0, 'ping', 1)]; // 10 pings > 6/s throughput
    const closed = raid(lineBase({ fw: { failMode: 'closed' } }), { ping: 2 });
    const cLog = run(closed, swarm, (s) => s.events.some((e) => e.t === 'fwOverload'), 200);
    expect(cLog.events.some((e) => e.t === 'fwOverload')).toBe(true);
    run(closed, [], undefined, 2);
    expect(closed.nodes[idx(closed, 3)].reachable).toBe(false); // NOC cut off by our own firewall

    const open = raid(lineBase({ fw: { failMode: 'open' } }), { ping: 2 });
    const oLog = run(open, swarm, (s) => s.events.some((e) => e.t === 'fwOverload'), 200);
    expect(oLog.events.some((e) => e.t === 'fwOverload')).toBe(true);
    run(open, [], undefined, 2);
    expect(open.nodes[idx(open, 3)].reachable).toBe(true);
    expect(hashState(closed) + hashState(open)).toMatchSnapshot();
  });

  it('7. fail-open swarm passes through without inspection once overloaded', () => {
    const g = golden(lineBase({ fw: { failMode: 'open' } }), { ping: 2 }, [deploy(0, 'ping', 1), deploy(0, 'ping', 1)]);
    const fw = g.result.perDefense.find((d) => d.node === 9)!;
    const perInspection = 15000 * 50 / 100; // inspectDmg x volumetric 50%
    expect(fw.damageDealt).toBeLessThanOrEqual(perInspection * 6); // only the first 6 units were inspected
    expect(g.hash).toMatchSnapshot();
  });

  it('8. ACL deny-volumetric stops pings at the firewall and reveals the rule', () => {
    const s = raid(lineBase({ fw: { deny: ['volumetric'] } }), { ping: 1 });
    const log = run(s, [deploy(0, 'ping', 1)], undefined, 60);
    expect(log.events.some((e) => e.t === 'fwReveal' && e.node === 9)).toBe(true);
    expect(s.units.every((u) => u.mode === 'blocked' || u.mode === 'attacking')).toBe(true);
    expect(s.nodes[idx(s, 2)].hp).toBe(s.world.maxHp[idx(s, 2)]); // nothing behind the firewall touched
    expect(hashState(s)).toMatchSnapshot();
  });

  it('9. "It\'s always DNS": DNS down => every hub breaches, the NOC does not', () => {
    const s = raid(lineBase(), {});
    s.nodes[idx(s, 5)].hp = 0; // DNS destroyed at tick 0
    const log = run(s, [], undefined, 150);
    const hub = log.events.find((e) => e.t === 'breach' && e.node === 4);
    expect(hub).toBeDefined();
    expect(log.events.some((e) => e.t === 'breach' && e.node === 3)).toBe(false);
    expect(hashState(s)).toMatchSnapshot();
  });

  it('10. rubble rule: units standing on a destroyed building can still leave', () => {
    // B1 — R1 —(cost 50)— NOC ; HUB off R1 is the nearest service, the NOC is far.
    const l = lineBase();
    l.links.find((x) => x.id === 11)!.cost = 50;
    const s = raid(l, { ping: 1 });
    const hub = idx(s, 4);
    run(s, [deploy(0, 'ping', 1)], (st) => !st.nodes[hub].alive);
    expect(s.nodes[hub].alive).toBe(false);
    run(s, [], undefined, 5);
    expect(s.units.some((u) => u.pos.at === 'link' && u.pos.from === hub)).toBe(true);
    expect(hashState(s)).toMatchSnapshot();
  });

  it('11. rate limiter slows units by 40% and damages them', () => {
    const s = raid(lineBase({ rl: true }), { ping: 1 });
    const progress: number[] = [];
    run(s, [deploy(0, 'ping', 1)], (st) => {
      const u = st.units[0];
      if (u && u.pos.at === 'link') progress.push(u.pos.progress);
      return progress.length >= 4;
    });
    const deltas = progress.slice(1).map((p, i) => p - progress[i]);
    expect(deltas).toContain(180); // 300 * 60%
    const rl = raidResult(s).perDefense.find((d) => d.kind === 'ratelimiter')!;
    expect(rl.damageDealt).toBeGreaterThan(0);
    expect(hashState(s)).toMatchSnapshot();
  });

  it('12. losing every border is a total outage (SEV-1)', () => {
    const s = raid(lineBase(), {});
    s.nodes[idx(s, 1)].hp = 0;
    run(s);
    expect(s.endReason).toBe('total');
    expect(s.stars).toEqual({ sev3: true, sev2: true, sev1: true, count: 3 });
    expect(hashState(s)).toMatchSnapshot();
  });
});

describe('end conditions', () => {
  it('ends when the army is exhausted and all units are dead', () => {
    // A long clock, so the raid can only end because the army ran out.
    const long = { ...m0Balance, rules: { ...m0Balance.rules, raidTicks: 6000 } };
    const g = golden(lineBase({ ids: true, rl: true }), { ping: 1 }, [deploy(0, 'ping', 1)], long);
    expect(['exhausted', 'total']).toContain(g.result.endReason);
  });
  it('ends at the time limit when nothing is deployed', () => {
    const g = golden(lineBase(), {}, []);
    expect(g.result.endReason).toBe('time');
    expect(g.result.ticks).toBe(m0Balance.rules.raidTicks);
  });
  it('surrender ends the raid', () => {
    const g = golden(lineBase(), {}, [{ tick: 3, kind: 'surrender' }]);
    expect(g.result.endReason).toBe('surrender');
    expect(g.result.ticks).toBe(4);
  });
});
