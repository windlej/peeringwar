import { describe, expect, it } from 'vitest';
import { CAMPAIGN, computeReach, createRaid, m0Balance, step, type Input, type SimState } from '@peeringwar/sim';
import { bfsHops } from '../src/fxParticles';
import { RaidFx } from '../src/raidFx';
import { endMoment, fxBus, type FxEvent } from '../src/fx';

const porch = CAMPAIGN.find((c) => c.key === 'porch')!.layout;
const raid = (ping: number) => createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout: porch, army: { ping }, seed: 1 }, m0Balance);
const deploy = (tick: number, n = 1): Input[] => Array.from({ length: n }, () => ({ tick, kind: 'deploy', payload: 'ping', border: 2 }));

/** Play a sustained Ping raid, feeding each tick's events to `fx` with a fixed 100 ms clock. */
function play(fx: RaidFx, ticks: number, onTick?: (s: SimState, evs: FxEvent[]) => void) {
  const s = raid(14);
  let now = 1000;
  for (let t = 0; t < ticks && !s.ended; t++) {
    step(s, t % 10 === 0 && t < 140 ? deploy(s.tick, 1) : []);
    const evs = s.events.map((e) => ({ ...e, tick: s.tick - 1 }));
    fx.onEvents(evs, s, now);
    onTick?.(s, evs);
    for (let f = 0; f < 6; f++) {
      now += 100 / 6;
      fx.frame(now);
    }
  }
  return s;
}

describe('RaidFx', () => {
  it('a replay looks identical every time (seeded particles and timings)', () => {
    const a = new RaidFx(20);
    const b = new RaidFx(20);
    play(a, 400);
    play(b, 400);
    expect(a.pool.count).toBe(b.pool.count);
    expect(Array.from(a.pool.x.slice(0, a.pool.count))).toEqual(Array.from(b.pool.x.slice(0, b.pool.count)));
    expect([...a.darkAt]).toEqual([...b.darkAt]);
    expect([...a.cutAt]).toEqual([...b.cutAt]);
  });

  it('records the house-light wave for buildings that go dark, and a cascade for cut-offs', () => {
    const fx = new RaidFx(20);
    let breaches = 0;
    let cuts = 0;
    play(fx, 600, (s, evs) => {
      for (const e of evs) if (e.t === 'breach') breaches++;
      cuts += s.nodes.filter((n) => n.alive && !n.reachable && !n.breached).length > 0 ? 1 : 0;
    });
    if (breaches) expect(fx.darkAt.size).toBeGreaterThan(0);
    if (cuts) expect(fx.cutAt.size).toBeGreaterThan(0);
    expect(breaches + cuts).toBeGreaterThan(0);
  });

  it('an Amplifier cable cut: lock-on, snap, then cut-offs cascade 120 ms a hop in BFS order', () => {
    // Star (network 7) has cables with no backup. Stage the cut on a private raid state (this test
    // plays the sim's part): an Amplifier parked on a SPOF cable whose routing just dropped.
    const layout = CAMPAIGN.find((c) => c.key === 'star')!.layout;
    const s = createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout, army: { amp: 1 }, seed: 1 }, m0Balance);
    const w = s.world;
    const fx = new RaidFx(20);
    fx.onEvents([], s, 1000); // baseline reachability
    // The SPOF cable that cuts off the most buildings.
    let best = -1;
    let bestCut: boolean[] = [];
    for (const l of s.spof) {
      const up = s.links.map((x, i) => i !== l && x.routingUp);
      const reach = computeReach(w, up, s.nodes.map((n) => n.alive));
      if (reach.filter((r) => !r).length > bestCut.filter((r) => !r).length) {
        best = l;
        bestCut = reach;
      }
    }
    expect(best).toBeGreaterThanOrEqual(0);
    s.links[best].routingUp = false;
    s.nodes.forEach((n, i) => (n.reachable = bestCut[i]));
    step(s, [{ tick: 0, kind: 'deploy', payload: 'amp', border: w.ids[w.borders[0]] }]);
    const u = s.units[0];
    u.mode = 'parked';
    u.targetLink = best;
    s.links[best].routingUp = false;
    s.nodes.forEach((n, i) => (n.reachable = bestCut[i]));
    fx.onEvents([{ t: 'routingChanged', links: [w.links[best].id], tick: 1 }], s, 1100);
    expect(fx.snaps.some((x) => x.big)).toBe(true);
    expect(fx.parkedAt.has(u.id)).toBe(true);
    expect(fx.lockOn(u.id)).toBe(0);
    // BFS hops from the cut through the cut-off buildings, recomputed independently.
    const cut = new Set(bestCut.flatMap((r, i) => (r ? [] : [i])));
    const L = w.links[best];
    const hops = bfsHops(w.adj, [L.a, L.b].filter((x) => !cut.has(x)), (i) => cut.has(i));
    expect(cut.size).toBeGreaterThan(0);
    for (const i of cut) {
      const at = fx.cutAt.get(w.ids[i]);
      expect(at).toBeDefined();
      expect(at! - fx.t).toBe(hops.get(i)! * 120);
    }
    // Lights of a cut building stay as they were until the cascade reaches them.
    const far = [...cut].sort((a, b) => hops.get(b)! - hops.get(a)!)[0];
    expect(fx.cutShowing(w.ids[far])).toBe(false);
    for (let ms = 0; ms <= 120 * (hops.get(far)! + 1); ms += 16) fx.frame(2000 + ms);
    expect(fx.cutShowing(w.ids[far])).toBe(true);
  });

  it('holds the result dialog for the end moment, and a reset drops everything', () => {
    const fx = new RaidFx(20);
    const s = play(fx, 900);
    expect(s.ended).toBe(true);
    expect(endMoment.until).toBeGreaterThan(0);
    fx.reset();
    expect(fx.pool.count).toBe(0);
    expect(fx.darkAt.size + fx.cutAt.size + fx.marks.length + fx.spawns.length).toBe(0);
    expect(fx.blackout).toBeNull();
    fxBus.reset();
    expect(endMoment.until).toBe(0);
  });

  it('reduced motion: no camera offset and a quarter of the particles', () => {
    const fx = new RaidFx(20);
    fx.reduced = true;
    fx.frame(0);
    expect(fx.pool.cap).toBe(150);
    expect(fx.n(40)).toBe(10);
    fx.shake = { at: 0, amp: 6, dur: 250, seed: 1 };
    expect(fx.cameraOffset(50, () => ({ x: 1, y: 0 }))).toEqual({ x: 0, y: 0 });
  });
});
