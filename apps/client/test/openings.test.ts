import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, armyHousing, m0Balance, type PayloadKind } from '@peeringwar/sim';

// B7: every "Use suggested army" in the ArmyBuilder must be fieldable at the network's own Core:
// only unlocked payloads, within the Core's attack capacity, and not empty.
let CORES: typeof import('../src/progress').CORES;
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // progress.ts reads location.search at module scope
  ({ CORES } = await import('../src/progress'));
});

describe('campaign known openings (B7)', () => {
  it('Core 3 networks all have an opening (the chapter the playtest got stuck on)', () => {
    for (const key of ['star', 'ring', 'maze']) expect(CAMPAIGN.find((c) => c.key === key)?.opening).toBeTruthy();
  });

  it('Star and Maze openings match the plans pinned in campaign.test.ts', () => {
    expect(CAMPAIGN.find((c) => c.key === 'star')!.opening!.army).toEqual({ ping: 6, syn: 3, amp: 2 });
    expect(CAMPAIGN.find((c) => c.key === 'maze')!.opening!.army).toEqual({ ping: 6, amp: 4 });
  });

  for (const net of CAMPAIGN.filter((c) => c.opening)) {
    it(`#${net.num} ${net.name}: suggested army fits Core ${net.core}'s budget and unlocks`, () => {
      const core = CORES.find((c) => c.level === net.core)!;
      const army = net.opening!.army;
      for (const [k, n] of Object.entries(army) as [PayloadKind, number][]) {
        expect(Number.isInteger(n) && n > 0).toBe(true);
        expect(core.payloads).toContain(k);
      }
      const housing = armyHousing(army, m0Balance);
      expect(housing).toBeGreaterThan(0);
      expect(housing).toBeLessThanOrEqual(core.armyMbps);
      expect(net.opening!.text.length).toBeGreaterThan(10);
    });
  }
});
