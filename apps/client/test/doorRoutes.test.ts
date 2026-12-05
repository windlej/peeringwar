/**
 * Scouting truth regressions (playtest of mission 2, "Two Doors"):
 *  1. A door hint and the Scout report's route (first target → final destination) agree, for every network.
 *  2. The route's first target is the Route Preview's target; its final destination matches real runs.
 *  3. The star HUD shows the current weighted % and the 50% target, and explains the gap at 5 of 9 / 36%.
 *  4. The result's dark list contains every building that went dark (destroyed or cut off), in order.
 */
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, createRaid, indexInputs, m0Balance, runToEnd, step, type Input, type Layout } from '@peeringwar/sim';
import { borderIds, doorRoute, finalText, predictFlood, routeChainText } from '../src/predict';
import { outageBreakdown, outageGapText, starLines, starProgress } from '../src/combatView';
import { darkEntryText, darkTimeline, postmortem, raidEvents } from '../src/postmortem';
import { nodeName } from '../src/raidToasts';

const net = (key: string) => CAMPAIGN.find((c) => c.key === key)!;
const NOC = (layout: Layout) => layout.nodes.find((n) => n.kind === 'noc')!.id;
const dep = (tick: number, border: number): Input => ({ tick, kind: 'deploy', payload: 'ping', border });
const setupFor = (layout: Layout, ping = 4) => ({ simVersion: 't', balanceVersion: m0Balance.version, layout, army: { ping }, seed: 1 });

/** Sentences of a hint ("The left door … NOC." / "The right door never …"). */
const sentences = (s: string) => s.split(/(?<=[.!?])\s+/);
const DOOR_WORDS = /\b(left|right|west|east|north|south)\b[^.]*\b(door|border)\b|\b(door|border)\b[^.]*\b(left|right|west|east|north|south)\b/i;

// ------------------------------------------------------------------ 1. door hint ↔ route, every network
describe('door hints agree with the Scout route chain (every network)', () => {
  for (const c of CAMPAIGN) {
    it(`#${c.num} ${c.name}: every door claim in the hint matches the route's final destination`, () => {
      const claims = c.doors ?? [];
      // A hint that talks about a particular door AND the NOC makes a reach claim: it must be declared as data.
      const doorAndNoc = sentences(c.hint).some((s) => DOOR_WORDS.test(s) && /NOC/.test(s));
      if (doorAndNoc) expect(claims.length, `${c.name}: hint makes a door/NOC claim but declares no doors`).toBeGreaterThan(0);
      if (!claims.length) return;
      // Claims cover every door, and name a real Border Router.
      expect(claims.map((d) => d.border).sort((a, b) => a - b)).toEqual(borderIds(c.layout));
      for (const d of claims) {
        const r = doorRoute(c.layout, d.border);
        expect(r.reachesNoc, `${c.name} ${d.side} door (Border Router ${d.border}) reachesNoc`).toBe(d.reachesNoc);
        // The hint sentence about this door says the same thing as the data.
        const said = sentences(c.hint).filter((s) => new RegExp(`\\b${d.side}\\b`, 'i').test(s));
        expect(said.length, `${c.name}: hint never mentions the ${d.side} door`).toBeGreaterThan(0);
        const text = said.join(' ');
        if (d.reachesNoc) {
          expect(text).toMatch(/NOC/);
          expect(text).not.toMatch(/never reaches the NOC|doesn.t reach the NOC|only reaches/);
          expect(finalText(c.layout, r)).toBe('Final destination: NOC');
        } else {
          expect(text).toMatch(/never reaches the NOC/);
          expect(finalText(c.layout, r)).toMatch(/^Never reaches the NOC: ends at /);
        }
        // If the hint names the first target, it is the route's first target.
        const named = text.match(/first target is ([A-Z][\w ]+? \d+)/);
        if (named) expect(nodeName(c.layout, r.first!)).toBe(named[1]);
      }
    });
  }

  for (const c of CAMPAIGN) {
    it(`#${c.num} ${c.name}: every door's first target is the Route Preview target and the final destination ends the chain`, () => {
      for (const b of borderIds(c.layout)) {
        const r = doorRoute(c.layout, b);
        const p = predictFlood(c.layout, b);
        expect(r.first).not.toBeNull();
        expect(p.target.split(', ')).toContain(nodeName(c.layout, r.first!));
        if (r.reachesNoc) expect(r.final).toBe(NOC(c.layout));
        else expect(r.final).toBe(r.chain[r.chain.length - 1]);
        expect(routeChainText(c.layout, r).endsWith(nodeName(c.layout, r.final!))).toBe(true);
        expect(routeChainText(c.layout, r).startsWith(nodeName(c.layout, r.first!))).toBe(true);
      }
    });
  }
});

describe('Two Doors route chain (the playtest case)', () => {
  const layout = net('doors').layout;
  it('left door: first target Customer Hub 40, then DNS Server 61, final destination NOC', () => {
    const r = doorRoute(layout, 2);
    expect(routeChainText(layout, r)).toBe('Customer Hub 40 → DNS Server 61 → NOC');
    expect(finalText(layout, r)).toBe('Final destination: NOC');
    expect(r.firewalls).toEqual([]);
  });
  it('right door: first target Customer Hub 41, ends at IDS Sensor 30, never reaches the NOC', () => {
    const r = doorRoute(layout, 3);
    expect(routeChainText(layout, r)).toBe('Customer Hub 41 → IDS Sensor 30');
    expect(r.reachesNoc).toBe(false);
    expect(finalText(layout, r)).toBe('Never reaches the NOC: ends at IDS Sensor 30');
  });
  it('the real sim agrees: 4 squads into the left door destroy Hub 40, DNS 61, then the NOC, in that order', () => {
    const inputs = [0, 10, 20, 30].map((t) => dep(t, 2));
    const destroyed = raidEvents(setupFor(layout), inputs).flatMap(({ e }) => (e.t === 'nodeDestroyed' ? [e.node] : []));
    const chain = doorRoute(layout, 2).chain;
    expect(destroyed.filter((id) => chain.includes(id)).slice(0, 3)).toEqual([40, 61, 1]);
  });
  it('the real sim agrees: squads through the right door alone never damage the NOC', () => {
    const { final } = runToEnd(setupFor(layout), [0, 10, 20, 30].map((t) => dep(t, 3)), m0Balance);
    const noc = final.world.idx.get(1)!;
    expect(final.nodes[noc].hp).toBe(final.world.maxHp[noc]);
  });
});

// ------------------------------------------------------------------ 3. star HUD shows current % and target %
describe('star HUD: current weighted % and target %, with the reason', () => {
  it('Two Doors at 5 of 9 buildings dark = 36%: the pill shows "36% / 50%" and the gap line explains the weighting', () => {
    const layout = net('doors').layout;
    const s = createRaid(setupFor(layout), m0Balance);
    const by = indexInputs([dep(0, 2), dep(10, 2), dep(20, 3), dep(30, 3)]);
    let seen = false;
    while (!s.ended && !seen) {
      step(s, by.get(s.tick) ?? []);
      const b = outageBreakdown(s);
      if (b.darkCount !== 5 || b.pct !== 36) continue;
      seen = true;
      const half = starLines(starProgress(s))[0];
      expect(half).toMatchObject({ label: '50% outage', detail: '36% / 50%', met: false });
      expect(half.why).toBe('not yet: 36% of the 50% weighted outage needed');
      expect(outageGapText(layout, b)).toBe(
        '5 of 9 buildings dark = 36% outage, 50% needed. Outage is weighted by building size: still lit, NOC 28%, Border Router 2 17%, Border Router 3 17%.',
      );
    }
    expect(seen).toBe(true);
  });

  it('every network, opening played as pinned: while unearned the 50% pill always shows "<current>% / 50%", matching the outage', () => {
    for (const c of CAMPAIGN.filter((n) => n.opening?.army.ping && Object.keys(n.opening.army).length === 1)) {
      const borders = borderIds(c.layout);
      const n = c.opening!.army.ping!;
      const s = createRaid(setupFor(c.layout, n), m0Balance);
      const by = indexInputs(Array.from({ length: n }, (_, k) => dep(k * 10, borders[k % borders.length])));
      while (!s.ended) {
        step(s, by.get(s.tick) ?? []);
        const half = starLines(starProgress(s))[0];
        const pct = Math.floor(s.outageBp / 100);
        if (half.met) expect(s.outageBp).toBeGreaterThanOrEqual(5000);
        else {
          expect(half.detail).toBe(`${pct}% / 50%`);
          expect(outageGapText(c.layout, outageBreakdown(s))).toContain(`= ${pct}% outage, 50% needed`);
        }
      }
    }
  });
});

// ------------------------------------------------------------------ 4. result list = event log
describe('result: what went dark matches the event log', () => {
  it('Two Doors, one left squad then a right squad: destroyed buildings are listed too (Hub 40, DNS 61, NOC), in order', () => {
    const layout = net('doors').layout;
    const inputs = [dep(0, 2), dep(60, 3)];
    const tl = darkTimeline(setupFor(layout), inputs);
    const { final } = runToEnd(setupFor(layout), inputs, m0Balance);
    const outIds = final.world.ids.filter((_, i) => !final.nodes[i].alive || final.nodes[i].breached);
    expect(tl.map((d) => d.node).sort((a, b) => a - b)).toEqual([...outIds].sort((a, b) => a - b));
    expect(tl.map((d) => d.tick)).toEqual([...tl.map((d) => d.tick)].sort((a, b) => a - b));
    expect(tl.slice(0, 2).map((d) => darkEntryText(layout, d))).toEqual([
      expect.stringMatching(/Customer Hub 40 — destroyed$/),
      expect.stringMatching(/DNS Server 61 — destroyed$/),
    ]);
    // Hub 41 on the other half goes dark because no DNS Server is online, and the list says so.
    expect(tl.find((d) => d.node === 41)?.how).toBe('no DNS');
    // The key event is one sentence-pair; it never claims to be the full list.
    const pm = postmortem(raidEvents(setupFor(layout), inputs), layout, {});
    expect(pm.key.length).toBeGreaterThan(0);
    expect(pm.key.join(' ')).not.toMatch(/behind it/);
  });

  it('every network, opening played as pinned: the dark list equals the buildings dark at the end, once each', () => {
    for (const c of CAMPAIGN.filter((n) => n.opening?.army.ping && Object.keys(n.opening.army).length === 1)) {
      const borders = borderIds(c.layout);
      const n = c.opening!.army.ping!;
      const inputs = Array.from({ length: n }, (_, k) => dep(k * 10, borders[k % borders.length]));
      const { final } = runToEnd(setupFor(c.layout, n), inputs, m0Balance);
      const outIds = final.world.ids.filter((_, i) => !final.nodes[i].alive || final.nodes[i].breached).sort((a, b) => a - b);
      const tl = darkTimeline(setupFor(c.layout, n), inputs);
      expect(tl.map((d) => d.node).sort((a, b) => a - b), c.name).toEqual(outIds);
      expect(new Set(tl.map((d) => d.node)).size).toBe(tl.length);
    }
  });
});
