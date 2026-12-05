import { describe, expect, it } from 'vitest';
import { CAMPAIGN, m0Balance, runToEnd, type Input, type Layout } from '@peeringwar/sim';
import { borderIds, compareBorders, ecmpSplit, hasDefenses, lossesText, outcomeText, predictFlood, scoutSentence, splitText } from '../src/predict';
import { getScoutOverlay, setScoutOverlay } from '../src/scoutOverlay';

const net = (key: string) => CAMPAIGN.find((c) => c.key === key)!.layout;

describe('Porch Light (proven by the real sim)', () => {
  const layout = net('porch');
  it('one squad heads for the NOC and jams the cable from Border Router 2 to Router 10, cutting off 5 buildings', () => {
    const p = predictFlood(layout, 2);
    expect(p.target).toBe('NOC');
    expect(p.noJam).toBe(false);
    expect(p.jamLinks[0]).toBe(100);
    expect(p.jamCables[0]).toBe('Border Router 2 → Router 10');
    expect([...p.cutNodes].sort((a, b) => a - b)).toEqual([1, 10, 40, 41, 60]);
    expect(p.jamSeconds).toBeCloseTo(2.2, 5);
    expect(scoutSentence(layout, p)).toBe(
      'One Ping Flood squad jams the cable from Border Router 2 to Router 10 for about 2 seconds, cutting off 5 buildings: ' +
        'Router 10, NOC, Customer Hub 40, DNS Server 60 and Customer Hub 41. A building goes dark after 10 seconds cut off in total.',
    );
    // One squad alone: the 2 s jam doesn't make anything dark; the squad itself grinds down the NOC.
    expect(p.darkNames).toEqual(['NOC', 'Customer Hub 41']);
    expect(outcomeText(p)).toBe('≈48% outage → ★ NOC dark');
  });
  it('the default army (4 squads) one a second takes everything; all at once only the NOC', () => {
    const paced = predictFlood(layout, 2, { squads: 4, gap: 10 });
    expect(paced.pctDark).toBe(100);
    expect(paced.stars).toEqual({ half: true, noc: true, all: true });
    const rush = predictFlood(layout, 2, { squads: 4, gap: 0 });
    expect(rush.pctDark).toBe(48);
    expect(rush.stars).toEqual({ half: false, noc: true, all: false });
  });
  it('has no defenses', () => expect(hasDefenses(layout)).toBe(false));
});

describe('Two Doors (proven by the real sim)', () => {
  const layout = net('doors');
  it('left door: first target is Customer Hub 40, not the NOC; it jams Border Router 2 → Customer Hub 40', () => {
    const p = predictFlood(layout, 2);
    expect(p.target).toBe('Customer Hub 40');
    expect(p.jamCables[0]).toBe('Border Router 2 → Customer Hub 40');
    expect(p.cutNodes).toEqual([40]);
    // Then DNS 61 falls, so Hub 41 on the other half goes dark by the DNS rule, then the NOC.
    expect(p.darkNodes.slice(0, 4)).toEqual([40, 61, 41, 1]);
  });
  it('right door: jams Border Router 3 → Router 11, cutting off Router 11, IDS Sensor 30, Customer Hub 41', () => {
    const p = predictFlood(layout, 3);
    expect(p.target).toBe('Customer Hub 41');
    expect(p.jamLinks[0]).toBe(104);
    expect([...p.cutNodes].sort((a, b) => a - b)).toEqual([11, 30, 41]);
  });
  it('compares both doors with the default army: left ≈75% 2★, right ≈33% 0★', () => {
    const [l, r] = compareBorders(layout, { squads: 4, gap: 10 });
    expect([l.border, l.pctDark, l.stars]).toEqual([2, 75, { half: true, noc: true, all: false }]);
    expect([r.border, r.pctDark, r.stars]).toEqual([3, 33, { half: false, noc: false, all: false }]);
  });
  it('has defenses', () => expect(hasDefenses(layout)).toBe(true));
});

describe('prediction equals a real run', () => {
  for (const c of CAMPAIGN.slice(0, 6)) {
    it(`${c.name}: every door, 4 squads one a second`, () => {
      for (const p of compareBorders(c.layout, { squads: 4, gap: 10 })) {
        const inputs: Input[] = [0, 10, 20, 30].map((tick) => ({ tick, kind: 'deploy', payload: 'ping', border: p.border }));
        const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: c.layout, army: { ping: 4 }, seed: 1 };
        const { result } = runToEnd(setup, inputs, m0Balance);
        expect(p.pctDark).toBe(Math.round(result.outageBp / 100));
        expect(p.stars).toEqual({ half: result.stars.sev3, noc: result.stars.sev2, all: result.stars.sev1 });
      }
    });
  }
});

describe('noJam and edge cases', () => {
  it('says so when one squad never drops a cable (Star: fiber/firewall entries)', () => {
    const p = predictFlood(net('star'), 2);
    expect(p.noJam).toBe(true);
    expect(scoutSentence(net('star'), p)).toBe('One Ping Flood squad doesn’t jam any cable long enough to drop its routing.');
  });
  it('memoizes per layout and options', () => {
    const l = net('porch');
    expect(predictFlood(l, 2)).toBe(predictFlood(l, 2, { squads: 1, gap: 10, payload: 'ping' }));
    expect(predictFlood(l, 2)).not.toBe(predictFlood(l, 2, { squads: 2 }));
  });
  it('returns an empty prediction for a layout the sim refuses', () => {
    const bad: Layout = { schema: 1, ecmp: false, nodes: [], links: [] };
    const p = predictFlood(bad, 2);
    expect(p.noJam).toBe(true);
    expect(p.pctDark).toBe(0);
  });
});

describe('scout overlay', () => {
  it('stores a copy and clears', () => {
    const jam = [100];
    setScoutOverlay({ border: 2, jamLinks: jam, cutNodes: [10] });
    jam.push(5);
    expect(getScoutOverlay()).toEqual({ border: 2, jamLinks: [100], cutNodes: [10] });
    setScoutOverlay(null);
    expect(getScoutOverlay()).toBeNull();
  });
});

describe('defenses in the plan (defenseKills)', () => {
  const kindOf = (layout: Layout, id: number) => layout.nodes.find((n) => n.id === id)!.kind;
  it('ECMP Split: Rate Limiter 32 stops the most of the opening’s 10 Pings, one a second, from every door', () => {
    const layout = net('ecmp');
    for (const b of borderIds(layout)) {
      const p = predictFlood(layout, b, { squads: 10, gap: 10 });
      expect(p.unitsSent).toBe(10 * m0Balance.payloads.ping.squad);
      expect(p.defenseKills[0].node).toBe(32);
      expect(lossesText(layout, p)).toMatch(new RegExp(`^Losses in this plan: Rate Limiter 32 stops ≈${p.defenseKills[0].kills} of ${p.unitsSent} Pings`));
    }
  });
  it('is sorted most kills first and only lists defenses that killed', () => {
    for (const c of CAMPAIGN) {
      for (const p of compareBorders(c.layout, { squads: 6, gap: 10 })) {
        for (let i = 0; i < p.defenseKills.length; i++) {
          expect(p.defenseKills[i].kills).toBeGreaterThan(0);
          if (i) expect(p.defenseKills[i - 1].kills).toBeGreaterThanOrEqual(p.defenseKills[i].kills);
        }
      }
    }
  });
  for (const key of ['watch', 'ring', 'ecmp']) {
    it(`${key}: equals the kills of a real runToEnd of the same plan`, () => {
      const layout = net(key);
      for (const b of borderIds(layout)) {
        const squads = 8;
        const p = predictFlood(layout, b, { squads, gap: 10 });
        const inputs: Input[] = Array.from({ length: squads }, (_, k) => ({ tick: k * 10, kind: 'deploy', payload: 'ping', border: b }));
        const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout, army: { ping: squads }, seed: 1 };
        const { result } = runToEnd(setup, inputs, m0Balance);
        const real = result.perDefense
          .filter((d) => d.kills > 0)
          .map((d) => ({ node: d.node, kills: d.kills }))
          .sort((x, y) => y.kills - x.kills || x.node - y.node);
        expect(p.defenseKills).toEqual(real);
        expect(p.unitsSent).toBe(result.perPayload.find((x) => x.kind === 'ping')!.deployed);
      }
    });
  }
  it('Speed Bump, 12 Pings one a second: the Rate Limiter kills nothing from any door', () => {
    const layout = net('bump');
    expect(layout.nodes.some((n) => n.kind === 'ratelimiter')).toBe(true);
    for (const b of borderIds(layout)) {
      const p = predictFlood(layout, b, { squads: 12, gap: 10 });
      expect(p.defenseKills.filter((d) => kindOf(layout, d.node) === 'ratelimiter')).toEqual([]);
    }
  });
  it('says so when no defense touches the plan', () => {
    const layout = net('porch');
    expect(lossesText(layout, predictFlood(layout, 2, { squads: 4, gap: 10 }))).toBe('No defense touches this plan.');
  });
});

describe('ecmpSplit', () => {
  it('ECMP Split: at least one door forks into equal-cost halves, on the real preview path', () => {
    const layout = net('ecmp');
    const splits = borderIds(layout).map((b) => ecmpSplit(layout, b)).filter((x) => x !== null);
    expect(splits.length).toBeGreaterThan(0);
    for (const sp of splits) {
      expect(sp.via.length).toBeGreaterThan(1);
      expect(splitText(layout, sp)).toMatch(/splits at .+: half via .+, half via .+\.$/i);
    }
  });
  it('is null on Porch Light (no ECMP)', () => {
    const layout = net('porch');
    for (const b of borderIds(layout)) expect(ecmpSplit(layout, b)).toBeNull();
  });
});
