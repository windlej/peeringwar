import { describe, expect, it } from 'vitest';
import {
  chooseTarget,
  createRaid,
  hashState,
  m0Balance,
  nextHops,
  previewProfile,
  runToEnd,
  serializeState,
  step,
  usesExtensions,
  withLinkCost,
  type Input,
  type Layout,
  type OpKind,
  type PayloadKind,
  type SimState,
} from '../src';
import { deploy, idx, lineBase, mk, run } from './helpers';

// m0-sim-3: HTTP Flood, Slowloris, Frag Storm and the Ops (docs/design/GAME_FEEL_PLAN.md, "Exact rules").

function raidX(layout: Layout, army: Partial<Record<PayloadKind, number>>, ops?: Partial<Record<OpKind, number>>): SimState {
  return createRaid({ simVersion: 'test', balanceVersion: m0Balance.version, layout, army, ops, seed: 1 }, m0Balance);
}
const cast = (tick: number, op: OpKind, extra: { x?: number; y?: number; link?: number; cost?: number }): Input => ({ tick, kind: 'cast', op, ...extra });

/** B1 — R1 — {R2 | R3} — R4 — FW — NOC (golden scenario 5's layout). */
const ecmpLayout = () =>
  mk(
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

describe('extensions: hashing stays backward compatible', () => {
  it('a raid with only M0 payloads and no Ops is not an extension raid', () => {
    expect(usesExtensions({ army: { ping: 3, syn: 1, amp: 1 } })).toBe(false);
    expect(usesExtensions({ army: { ping: 3 }, ops: {} })).toBe(false);
    expect(usesExtensions({ army: { ping: 3, http: 0 }, ops: { lsa: 0 } })).toBe(false);
    expect(usesExtensions({ army: { http: 1 } })).toBe(true);
    expect(usesExtensions({ army: {}, ops: { portscan: 1 } })).toBe(true);
  });
  it('an empty `ops` or zero new-kind counts serialize exactly like the M0 setup', () => {
    const a = raidX(lineBase({ ids: true }), { ping: 2 });
    const b = raidX(lineBase({ ids: true }), { ping: 2, http: 0, frag: 0 }, {});
    const inputs = [deploy(0, 'ping', 1), deploy(8, 'ping', 1)];
    run(a, inputs);
    run(b, inputs);
    expect(serializeState(b)).toEqual(serializeState(a));
    expect(serializeState(a)).not.toContain(0x7e57);
  });
  it('Op charges are capped by rules.opSlots', () => {
    expect(() => raidX(lineBase(), { ping: 1 }, { portscan: 2, dnsamp: 2 })).toThrow(/Op charges/);
    expect(() => raidX(lineBase(), { ping: 1 }, { portscan: 1, dnsamp: 1, lsa: 1 })).not.toThrow();
  });
});

describe('HTTP Flood', () => {
  it('targets the nearest Hub, DNS Server or Credit Vault, not the NOC', () => {
    const s = raidX(lineBase(), { http: 1 });
    const t = chooseTarget(s, 'hub_dns_storage', idx(s, 1), -1);
    expect(s.world.ids[t.node]).toBe(4); // Customer Hub 4 (cost 20) before DNS 5 (cost 30)
    // A Ping squad from the same door goes for the same Hub, but an HTTP Flood skips Routers and the NOC entirely.
    const noServices = raidX(mk([[1, 'border', 2, 10], [2, 'router', 8, 11], [3, 'noc', 14, 10]], [[10, 1, 2], [11, 2, 3]]), { http: 1 });
    expect(noServices.world.ids[chooseTarget(noServices, 'hub_dns_storage', 0, -1).node]).toBe(3); // falls back to "any"
  });
  it('deals double damage to Hubs, carries no cable load, and squads are 3', () => {
    const s = raidX(lineBase(), { http: 1 });
    const hub = idx(s, 4);
    let seenLoad = 0;
    let perTick = 0;
    run(s, [deploy(0, 'http', 1)], (st) => {
      for (const l of st.links) seenLoad = Math.max(seenLoad, l.load);
      return false;
    }, 1);
    expect(s.units.filter((u) => u.kind === 'http')).toHaveLength(3);
    while (!s.ended && perTick === 0) {
      const before = s.nodes[hub].hp;
      step(s, []);
      for (const l of s.links) seenLoad = Math.max(seenLoad, l.load);
      const attackers = s.units.filter((u) => u.kind === 'http' && u.mode === 'attacking' && u.targetNode === hub).length;
      if (attackers === 3) perTick = before - s.nodes[hub].hp;
    }
    expect(perTick).toBe(3 * 1400 * 2);
    expect(seenLoad).toBe(0);
  });
});

describe('Slowloris', () => {
  it('walks to the nearest IDS Sensor and slows its fire rate by 60% (cooldown 10 → 25)', () => {
    expect(chooseTarget(raidX(lineBase({ ids: true }), { slowloris: 1 }), 'attach_defense', 0, -1).node).toBe(5); // IDS 6 ties IDS 7 → lower index
    // One level-1 IDS (two level-3 sensors kill a lone Slowloris before it arrives: overlapping coverage is its counter).
    const layout = lineBase({ ids: true });
    layout.nodes = layout.nodes.filter((n) => n.id !== 7).map((n) => (n.id === 6 ? { ...n, level: 1 as const } : n));
    layout.links = layout.links.filter((l) => l.id !== 15);
    const s = raidX(layout, { slowloris: 1 });
    const ids6 = idx(s, 6);
    let cooldownAfterShot = -1;
    run(s, [deploy(0, 'slowloris', 1)], (st) => {
      const u = st.units.find((x) => x.kind === 'slowloris');
      const attached = !!u && u.mode === 'attacking' && u.pos.at === 'node' && u.pos.node === ids6;
      if (attached && st.events.some((e) => e.t === 'shot' && e.from === 6)) cooldownAfterShot = st.nodes[ids6].cooldown;
      return cooldownAfterShot >= 0;
    });
    expect(cooldownAfterShot).toBe(25);
    expect(s.stats.damage.slowloris).toBe(0); // it never hurts anything
  });
  it('at most 2 attach to one defense; a third goes to the next', () => {
    const s = raidX(lineBase({ ids: true }), { slowloris: 3 });
    run(s, [deploy(0, 'slowloris', 1), deploy(0, 'slowloris', 1), deploy(0, 'slowloris', 1)], () => false, 5);
    const targets = s.units.filter((u) => u.kind === 'slowloris').map((u) => s.world.ids[u.targetNode]).sort();
    expect(targets).toEqual([6, 6, 7]);
  });
  it('an attached Rate Limiter deals 40% aura damage (its slow is unchanged)', () => {
    const s = raidX(lineBase({ rl: true }), { slowloris: 1, ping: 1 });
    const rl = idx(s, 8);
    run(s, [deploy(0, 'slowloris', 1)], (st) => st.units.some((u) => u.kind === 'slowloris' && u.mode === 'attacking' && u.pos.at === 'node' && u.pos.node === rl));
    // Rate Limiter 8 is level 3: 600 × 1.2 = 720 per tick; × 40% = 288; × Volumetric 150% = 432 per Ping per tick.
    run(s, [deploy(s.tick, 'ping', 1)], () => false, 1);
    const ping = s.units.find((u) => u.kind === 'ping')!;
    const before = ping.hp;
    step(s, []);
    expect(ping.slowedTick).toBe(s.tick - 1);
    expect(before - ping.hp).toBe(432);
  });
});

describe('Frag Storm', () => {
  it('targets IDS Sensors and Rate Limiters first', () => {
    const s = raidX(lineBase({ ids: true, rl: true }), { frag: 1 });
    const k = s.world.kind[chooseTarget(s, 'defense_then_any', idx(s, 1), -1).node];
    expect(['ids', 'ratelimiter']).toContain(k);
  });
  it('walks through a firewall that denies its class, taking inspection damage (×1.5 Protocol)', () => {
    const s = raidX(lineBase({ fw: { deny: ['protocol'] } }), { frag: 1 });
    const fw = idx(s, 9);
    let blocked = false;
    let passed = false;
    run(s, [deploy(0, 'frag', 1)], (st) => {
      const u = st.units.find((x) => x.kind === 'frag');
      if (!u) return true;
      if (u.mode === 'blocked') blocked = true;
      if (u.pos.at === 'link' && u.pos.from === fw) passed = true;
      return passed;
    });
    expect(blocked).toBe(false);
    expect(passed).toBe(true);
    expect(s.units.find((x) => x.kind === 'frag')!.hp).toBe(180000 - 22500);
    // A gate that denies its class stops any other unit: a Ping squad at a deny-Volumetric gate attacks it instead.
    const ping = raidX(lineBase({ fw: { deny: ['volumetric'] } }), { ping: 1 });
    const log = run(ping, [deploy(0, 'ping', 1)], (st) => st.units.some((u) => u.mode === 'blocked'), 200);
    expect(ping.units.some((u) => u.mode === 'blocked')).toBe(true);
    expect(log.events.some((e) => e.t === 'fwReveal')).toBe(true);
  });
  it('walks through a fail-closed gate while it is overloaded', () => {
    const s = raidX(lineBase({ fw: { failMode: 'closed' } }), { frag: 1, ping: 1 });
    const fw = idx(s, 9);
    s.nodes[fw].fwOverloadedUntil = 10_000; // swamped for the whole raid
    let passed = false;
    run(s, [deploy(0, 'frag', 1)], (st) => {
      const u = st.units.find((x) => x.kind === 'frag');
      if (u && u.pos.at === 'link' && u.pos.from === fw) passed = true;
      return passed || !u;
    }, 300);
    expect(passed).toBe(true);
    const p = raidX(lineBase({ fw: { failMode: 'closed' } }), { ping: 1 });
    p.nodes[idx(p, 9)].fwOverloadedUntil = 10_000;
    run(p, [deploy(0, 'ping', 1)], (st) => st.units.some((u) => u.mode === 'blocked'), 300);
    expect(p.units.some((u) => u.mode === 'blocked')).toBe(true);
  });
});

describe('Ops', () => {
  it('Port Scan reveals firewalls within 7 tiles of the point, and only those', () => {
    const s = raidX(lineBase({ fw: {} }), { ping: 1 }, { portscan: 2 });
    const fw = idx(s, 9);
    const far = run(s, [cast(0, 'portscan', { x: 40000, y: 40000 })], () => true, 1);
    expect(s.nodes[fw].revealed).toBe(false);
    expect(s.opsLeft.portscan).toBe(1); // a scan is never refused
    expect(far.events.some((e) => e.t === 'cast')).toBe(true);
    const near = run(s, [cast(1, 'portscan', { x: s.world.cx[fw] + 6000, y: s.world.cy[fw] })], () => true, 1);
    expect(s.nodes[fw].revealed).toBe(true);
    expect(near.events.some((e) => e.t === 'fwReveal' && e.node === 9)).toBe(true);
  });
  it('DNS Amp Burst needs a live DNS Server within 3 tiles; otherwise it is ignored and costs nothing', () => {
    const s = raidX(lineBase(), { ping: 1 }, { dnsamp: 1 });
    run(s, [cast(0, 'dnsamp', { x: 40000, y: 40000 })], () => true, 1);
    expect(s.opsLeft.dnsamp).toBe(1);
    expect(s.bursts).toEqual([]);
  });
  it('DNS Amp Burst: 300 damage in a 3-tile radius and +4 Gbps on nearby cables for 6 s', () => {
    const s = raidX(lineBase(), { ping: 1 }, { dnsamp: 1 });
    const dns = idx(s, 5);
    const x = s.world.cx[dns];
    const y = s.world.cy[dns];
    const dnsLink = s.world.linkIdx.get(13)!; // DNS 5 — NOC 3, copper (2 Gbps)
    const log = run(s, [cast(0, 'dnsamp', { x, y })], () => true, 1);
    expect(s.nodes[dns].hp).toBe(450000 - 300000);
    expect(s.nodes[idx(s, 2)].hp).toBe(s.world.maxHp[idx(s, 2)]); // Router 2 is 4 tiles away
    expect(s.links[dnsLink].load).toBe(4000);
    expect(s.links[dnsLink].saturated).toBe(true);
    expect(s.links[s.world.linkIdx.get(11)!].load).toBe(0); // Router–NOC cable is 4 tiles away
    expect(log.events.some((e) => e.t === 'cast' && e.op === 'dnsamp')).toBe(true);
    const more = run(s, [], (st) => st.links[dnsLink].load === 0, 200);
    expect(s.tick).toBe(61); // load on ticks 0..59, gone at tick 60
    expect(more.events.some((e) => e.t === 'opEnd' && e.op === 'dnsamp')).toBe(true);
    expect(more.events.some((e) => e.t === 'routingChanged')).toBe(true); // the jam cut the cable for a while
  });
  it('LSA Injection reroutes at once and reverts after 12 s; bad targets are ignored', () => {
    const s = raidX(ecmpLayout(), { syn: 1 }, { lsa: 2 });
    const r1 = idx(s, 2);
    const r4 = idx(s, 5);
    expect(nextHops(s, r1, r4).map((h) => s.world.ids[h.node])).toEqual([3, 4]); // ECMP: both
    run(s, [cast(0, 'lsa', { link: 11, cost: 50 })], () => true, 1); // 50 is not an allowed cost
    expect(s.opsLeft.lsa).toBe(2);
    const log = run(s, [cast(1, 'lsa', { link: 11, cost: 100 })], () => true, 1);
    expect(s.opsLeft.lsa).toBe(1);
    expect(nextHops(s, r1, r4).map((h) => s.world.ids[h.node])).toEqual([4]);
    expect(log.events.some((e) => e.t === 'routingChanged')).toBe(true);
    const end = run(s, [], (st) => st.lsa.length === 0, 300);
    expect(s.tick).toBe(1 + 120 + 1);
    expect(s.world.links[s.world.linkIdx.get(11)!].cost).toBe(10);
    expect(nextHops(s, r1, r4).map((h) => s.world.ids[h.node])).toEqual([3, 4]);
    expect(end.events.some((e) => e.t === 'opEnd' && e.op === 'lsa' && e.link === 11)).toBe(true);
  });
  it('withLinkCost previews a reroute without touching the raid', () => {
    const s = raidX(ecmpLayout(), { syn: 1 }, { lsa: 1 });
    const before = hashState(s);
    const p = withLinkCost(s, 11, 100, () => previewProfile(s, 1, 'firewall_then_any'));
    expect(p.edges.some((e) => e.link === 11)).toBe(false);
    expect(previewProfile(s, 1, 'firewall_then_any').edges.some((e) => e.link === 11)).toBe(true);
    expect(hashState(s)).toBe(before);
    expect(s.world.links[s.world.linkIdx.get(11)!].cost).toBe(10);
  });
  it('an active Op keeps a spent raid from ending "exhausted" until it runs out', () => {
    const s = raidX(lineBase(), { ping: 1 }, { dnsamp: 1 });
    const dns = idx(s, 5);
    const log = run(s, [deploy(0, 'ping', 1), cast(0, 'dnsamp', { x: s.world.cx[dns], y: s.world.cy[dns] })]);
    const end = log.events.find((e) => e.t === 'end')!;
    expect(end.tick).toBeGreaterThanOrEqual(60);
  });
});

describe('golden scenarios (m0-sim-3 content)', () => {
  const golden = (layout: Layout, army: Partial<Record<PayloadKind, number>>, inputs: Input[], ops?: Partial<Record<OpKind, number>>) => {
    const setup = { simVersion: 'test', balanceVersion: m0Balance.version, layout, army, ops, seed: 1 };
    const a = runToEnd(setup, inputs, m0Balance);
    const b = runToEnd(setup, inputs, m0Balance);
    expect(b.hash).toBe(a.hash);
    expect(serializeState(a.final)).toContain(0x7e57);
    return a;
  };
  it('X1. HTTP Floods vs an IDS line', () => {
    const g = golden(lineBase({ ids: true }), { http: 3 }, [deploy(0, 'http', 1), deploy(10, 'http', 1), deploy(20, 'http', 1)]);
    expect(g.result.perPayload.find((p) => p.kind === 'http')!.damageDealt).toBeGreaterThan(0);
    expect(g.hash).toMatchSnapshot();
  });
  it('X2. Slowloris and Pings vs an IDS line', () => {
    const g = golden(lineBase({ ids: true }), { slowloris: 2, ping: 2 }, [deploy(0, 'slowloris', 1), deploy(0, 'slowloris', 1), deploy(120, 'ping', 1), deploy(130, 'ping', 1)]);
    expect(g.hash).toMatchSnapshot();
  });
  it('X3. Frag Storm walks through a deny-Protocol firewall to the IDS', () => {
    const layout = lineBase({ fw: { deny: ['protocol'] } });
    layout.nodes.push({ id: 6, kind: 'ids', level: 1, x: 14, y: 16 });
    layout.links.push({ id: 40, a: 6, b: 2, tier: 'copper', cost: 10 });
    const g = golden(layout, { frag: 2 }, [deploy(0, 'frag', 1), deploy(5, 'frag', 1)]);
    expect(g.result.perPayload.find((p) => p.kind === 'frag')!.damageDealt).toBeGreaterThan(0);
    expect(g.hash).toMatchSnapshot();
  });
  it('X4. Port Scan, then Pings', () => {
    const g = golden(lineBase({ fw: { deny: ['volumetric'] } }), { ping: 3 }, [cast(0, 'portscan', { x: 7000, y: 12000 }), deploy(10, 'ping', 1), deploy(20, 'ping', 1), deploy(30, 'ping', 1)], { portscan: 1 });
    expect(g.result.opsUsed).toEqual([{ op: 'portscan', used: 1 }]);
    expect(g.hash).toMatchSnapshot();
  });
  it('X5. DNS Amp Burst jams the DNS cable and the Hub goes dark', () => {
    const g = golden(lineBase(), { ping: 1 }, [cast(0, 'dnsamp', { x: 9000, y: 8000 }), cast(60, 'dnsamp', { x: 9000, y: 8000 }), deploy(5, 'ping', 1)], { dnsamp: 2 });
    expect(g.result.opsUsed).toEqual([{ op: 'dnsamp', used: 2 }]);
    expect(g.result.breaches.map((b) => b.node)).toContain(4);
    expect(g.hash).toMatchSnapshot();
  });
  it('X6. LSA Injection steers SYN Floods down one side of an ECMP split', () => {
    const g = golden(ecmpLayout(), { syn: 2 }, [cast(0, 'lsa', { link: 12, cost: 100 }), deploy(1, 'syn', 1), deploy(1, 'syn', 1)], { lsa: 1 });
    expect(g.result.opsUsed).toEqual([{ op: 'lsa', used: 1 }]);
    expect(g.hash).toMatchSnapshot();
  });
});
