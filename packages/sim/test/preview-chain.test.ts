import { describe, expect, it } from 'vitest';
import { CAMPAIGN, chooseTarget, createRaid, hashState, m0Balance, previewChain } from '../src';

const raid = (key: string) =>
  createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout: CAMPAIGN.find((c) => c.key === key)!.layout, army: { ping: 4 }, seed: 1 }, m0Balance);

describe('previewChain (route chain for scouting)', () => {
  it('never touches the state it is given', () => {
    for (const c of CAMPAIGN) {
      const s = raid(c.key);
      const before = hashState(s);
      for (const n of c.layout.nodes.filter((x) => x.kind === 'border')) previewChain(s, n.id, 'any');
      expect(hashState(s)).toBe(before);
    }
  });

  it('starts with the same target the live sim picks from that door', () => {
    for (const c of CAMPAIGN) {
      const s = raid(c.key);
      for (const n of c.layout.nodes.filter((x) => x.kind === 'border')) {
        const t = chooseTarget(s, 'any', s.world.idx.get(n.id)!, -1);
        expect(previewChain(s, n.id, 'any')[0].node).toBe(s.world.ids[t.node]);
      }
    }
  });

  it('Two Doors: left door 40 → 61 → NOC → Router 10 → its own border; right door 41 → IDS 30 → Router 11 → border', () => {
    const s = raid('doors');
    expect(previewChain(s, 2).map((x) => [x.node, x.tier])).toEqual([[40, 'service'], [61, 'service'], [1, 'service'], [10, 'infra'], [2, 'border']]);
    expect(previewChain(s, 3).map((x) => x.node)).toEqual([41, 30, 11, 3]);
  });

  it('names the firewall squads pass through on the way (Closed Door)', () => {
    expect(previewChain(raid('closed'), 2)[0]).toEqual({ node: 1, tier: 'service', via: [20] });
  });

  it('returns nothing for Amplifiers (they target cables) and for an unknown border', () => {
    expect(previewChain(raid('doors'), 2, 'spof_link')).toEqual([]);
    expect(previewChain(raid('doors'), 999)).toEqual([]);
  });
});
