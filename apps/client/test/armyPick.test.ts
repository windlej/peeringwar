import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, armyHousing, m0Balance } from '@peeringwar/sim';

// T3 / G4: the army builder opens on the network's known opening whatever army was used last, and a
// disabled "More …" button always comes with a reason saying what to remove.
let CORES: typeof import('../src/progress').CORES;
let pick: typeof import('../src/armyPick');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // progress.ts reads location.search at module scope
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  ({ CORES } = await import('../src/progress'));
  pick = await import('../src/armyPick');
});

const core = (level: number) => CORES.find((c) => c.level === level)!;
// Armies list every payload kind (m0-sim-3 added http, slowloris, frag); unused kinds are 0.
const full = (a: Partial<Record<'ping' | 'syn' | 'amp', number>>) => ({ ping: 0, syn: 0, amp: 0, http: 0, slowloris: 0, frag: 0, ...a });
const CARRIED = { ping: 6, syn: 0, amp: 4 }; // the playtest's Maze army carried into the next level

describe('initialArmy (T3)', () => {
  for (const net of CAMPAIGN.filter((c) => c.opening)) {
    for (const level of [net.core, 5]) {
      it(`#${net.num} ${net.name} at Core ${level}: opens on the known opening, not the carried-over army`, () => {
        const a = pick.initialArmy({ net, core: core(level), saved: CARRIED });
        expect(a).toEqual(full(net.opening!.army));
        expect(pick.suggestedArmy(net, core(level))).toEqual(full(net.opening!.army));
      });
    }
  }

  it('every campaign network has an opening (so none falls back to the saved army)', () => {
    expect(CAMPAIGN.every((c) => c.opening)).toBe(true);
  });

  it('range (no network) falls back to the saved army, trimmed to unlocked payloads', () => {
    expect(pick.initialArmy({ net: null, core: core(4), saved: CARRIED })).toEqual(full(CARRIED));
    expect(pick.initialArmy({ net: null, core: core(2), saved: { ping: 3, syn: 1, amp: 4 } })).toEqual(full({ ping: 3, syn: 1 }));
  });

  it('range: an empty, oversized or missing saved army becomes all Pings', () => {
    expect(pick.initialArmy({ net: null, core: core(4), saved: null })).toEqual(full({ ping: 12 }));
    expect(pick.initialArmy({ net: null, core: core(4), saved: { ping: 0 } })).toEqual(full({ ping: 12 }));
    expect(pick.initialArmy({ net: null, core: core(1), saved: { ping: 20 } })).toEqual(full({ ping: 4 }));
  });
});

describe('maxSquads', () => {
  it('counts Ping squads per Core budget (there is no 8-squad cap)', () => {
    expect(pick.maxSquads('ping', 60000)).toBe(12);
    expect(pick.maxSquads('ping', 70000)).toBe(14);
  });
});

describe('addBlockedReason (T3)', () => {
  const bump = CAMPAIGN.find((c) => c.key === 'bump')!;

  it('Speed Bump at Core 4 with 8 Pings + 4 Amplifiers: says to remove an Amplifier', () => {
    expect(bump.core).toBe(4);
    const army = full({ ping: 8, amp: 4 });
    expect(armyHousing(army, m0Balance)).toBe(core(4).armyMbps);
    const why = pick.addBlockedReason(army, 'ping', core(4));
    expect(why).toMatch(/Amplifier/);
    expect(why).toMatch(/remove 1 Amplifier\b/);
  });

  it('12 Pings at Core 4: names the Core limit of 12', () => {
    const why = pick.addBlockedReason(full({ ping: 12 }), 'ping', core(4));
    expect(why).toMatch(/12/);
    expect(why).toMatch(/Core 4/);
  });

  it('null whenever another squad fits', () => {
    expect(pick.addBlockedReason(full({ ping: 11 }), 'ping', core(4))).toBeNull();
    expect(pick.addBlockedReason(full({ ping: 6, amp: 4 }), 'ping', core(4))).toBeNull();
  });

  it('a disabled "More" is exactly when a reason exists, for every payload and Core', () => {
    for (const c of CORES) {
      for (const k of c.payloads) {
        for (let n = 0; n <= pick.maxSquads(k, c.armyMbps); n++) {
          const army = full({ [k]: n });
          const fits = armyHousing(army, m0Balance) + pick.squadCost(k) <= c.armyMbps;
          expect(pick.addBlockedReason(army, k, c) === null).toBe(fits);
        }
      }
    }
  });
});

describe('Ops in the army builder (Cores 4–5)', () => {
  const base = CAMPAIGN.find((c) => c.opening)!;
  const withOps = { ...base, opening: { ...base.opening!, ops: { portscan: 1 } } };

  it('suggests the opening’s Ops when the Core has them, none when the opening has none', () => {
    expect(pick.suggestedOps(withOps, core(5))).toEqual({ portscan: 1, dnsamp: 0, lsa: 0 });
    expect(pick.suggestedOps(base, core(5))).toEqual({ portscan: 0, dnsamp: 0, lsa: 0 });
    expect(pick.suggestedOps(withOps, core(3))).toBeNull(); // Port Scan is Core 4
    expect(pick.suggestedOps({ ...base, opening: { ...base.opening!, ops: { portscan: 1, lsa: 1 } } }, core(4))).toBeNull(); // LSA is Core 5
    expect(pick.suggestedOps(null, core(5))).toBeNull();
  });

  it('opens on the opening’s Ops; otherwise the saved Ops trimmed to the Core, if they fit', () => {
    expect(pick.initialOps({ net: withOps, core: core(5), saved: { lsa: 3 } })).toEqual({ portscan: 1, dnsamp: 0, lsa: 0 });
    expect(pick.initialOps({ net: null, core: core(5), saved: { lsa: 2, dnsamp: 1 } })).toEqual({ portscan: 0, dnsamp: 1, lsa: 2 });
    expect(pick.initialOps({ net: null, core: core(4), saved: { lsa: 2, portscan: 1 } })).toEqual({ portscan: 1, dnsamp: 0, lsa: 0 });
    expect(pick.initialOps({ net: null, core: core(4), saved: { portscan: 2 } })).toEqual({ portscan: 0, dnsamp: 0, lsa: 0 }); // over the 1 slot
    expect(pick.initialOps({ net: null, core: core(5), saved: 'junk' })).toEqual({ portscan: 0, dnsamp: 0, lsa: 0 });
  });

  it('says why another Op doesn’t fit', () => {
    expect(pick.addOpBlockedReason({ portscan: 0 }, 'portscan', core(4))).toBeNull();
    expect(pick.addOpBlockedReason({ portscan: 1 }, 'portscan', core(4))).toBe('Your 1 Op slot is used: remove an Op to take a Port Scan.');
    expect(pick.addOpBlockedReason({ portscan: 1, lsa: 2 }, 'dnsamp', core(5))).toBe('All 3 Op slots are used: remove one to take a DNS Amp Burst.');
    expect(pick.addOpBlockedReason({}, 'lsa', core(4))).toBe("LSA Injection isn't unlocked at Core 4.");
    expect(pick.opsTotal({ portscan: 1, lsa: 2 })).toBe(3);
  });

  it('names the next attacks to unlock', () => {
    expect(pick.nextUnlockText(core(1), CORES)).toBe('SYN Flood unlocks at Core 2.');
    expect(pick.nextUnlockText(core(3), CORES)).toBe('HTTP Flood and Slowloris unlock at Core 4.');
    expect(pick.nextUnlockText(core(5), CORES)).toBeNull();
  });
});
