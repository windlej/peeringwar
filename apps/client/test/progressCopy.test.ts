import { beforeAll, describe, expect, it, vi } from 'vitest';
import { m0Balance } from '@peeringwar/sim';

type PC = typeof import('../src/progressCopy');
type PR = typeof import('../src/progress');
let pc: PC;
let pr: PR;

beforeAll(async () => {
  // progress.ts reads location.search at module scope.
  vi.stubGlobal('location', { search: '' });
  pr = await import('../src/progress');
  pc = await import('../src/progressCopy');
});

const profile = (best: Record<string, number>, core: 1 | 2 | 3 | 4 | 5 = 1, credits = 0) => {
  const p = pr.newProfile();
  p.best = best;
  p.core = core;
  p.credits = credits;
  return p;
};

describe('chapterProgress: one denominator for Home and The Map', () => {
  it('the gate counts stars needed for the next Core (5 for Core 1); the chapter tally is labelled "earned", out of 9', () => {
    const cp = pc.chapterProgress(profile({}));
    expect(cp).toMatchObject({ have: 0, need: 5, max: 9, done: false, text: '0 of 5★ needed for Core 2', earnedText: '0 of 9★ earned in Home Lab' });
    expect(cp.text).not.toMatch(/of 9/);
  });

  it('the playtest case: 3 stars in Home Lab reads "3 of 5★ needed" (Home) and "3 of 9★ earned" (Map), never a bare "3 of 9 stars"', () => {
    const keys = pr.chapter(1).map((c) => c.key);
    const p = profile({ [keys[0]]: 3 });
    const cp = pc.chapterProgress(p);
    expect(cp.text).toBe('3 of 5★ needed for Core 2');
    expect(cp.earnedText).toBe('3 of 9★ earned in Home Lab');
    expect(pc.chapterMeta(p, 1)).toBe('3 of 9★ earned in Home Lab · 3 of 5★ needed for Core 2 · 2 more to go');
  });

  it('Home (default core) and the Map (current chapter) agree for every star count', () => {
    const keys = pr.chapter(1).map((c) => c.key);
    for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) {
      const p = profile({ [keys[0]]: a, [keys[1]]: b });
      const home = pc.chapterProgress(p);
      const map = pc.chapterProgress(p, p.core);
      expect(home).toEqual(map);
      expect(home.need).toBe(pr.starsToAdvance(1));
      expect(home.have).toBe(Math.min(a + b, 5));
    }
  });

  it('caps at the requirement and marks it done', () => {
    const keys = pr.chapter(1).map((c) => c.key);
    const cp = pc.chapterProgress(profile({ [keys[0]]: 3, [keys[1]]: 3, [keys[2]]: 1 }));
    expect(cp).toMatchObject({ have: 5, need: 5, earned: 7, done: true, text: '5 of 5★ needed for Core 2', earnedText: '7 of 9★ earned in Home Lab' });
  });

  it('Core 5 has no next Core', () => {
    expect(pc.chapterProgress(profile({}, 5)).need).toBe(0);
  });
});

describe('coreGateText', () => {
  it('writes the unlock once: stars + credits', () => {
    expect(pc.coreGateText(profile({}))).toBe('Core 2 unlocks at 5★ + ₵250');
    expect(pc.coreGateText(profile({}, 2))).toBe(`Core 3 unlocks at ${pr.starsToAdvance(2)}★ + ₵600`);
    expect(pc.coreGateText(profile({}, 5))).toBe('');
  });
});

describe('incomeLabel', () => {
  it('reads as income plus storage, not a fraction', () => {
    const l = pc.incomeLabel(32, 150);
    expect(l.text).toBe('+₵32/h · holds ₵150');
    expect(l.text).not.toContain('/h of');
    expect(l.aria).toBe('Income ₵32 per hour; storage holds up to ₵150');
  });
  it('labels lifetime stars as a total', () => {
    expect(pc.totalStarsLabel(7).text).toBe('7 total');
    expect(pc.totalStarsLabel(7).aria).toMatch(/in total/);
  });
});

describe('squads and units', () => {
  it('4 Ping squads are 20 Pings (squad size from balance data)', () => {
    expect(m0Balance.payloads.ping.squad).toBe(5);
    expect(pc.squadsLabel('ping', 4)).toBe('4 squads (20 Pings)');
    expect(pc.squadsLabel('ping', 1)).toBe('1 squad (5 Pings)');
    expect(pc.unitsToSquads('ping', 20)).toBe(4);
  });
  it('single-unit payloads are counted plainly', () => {
    expect(pc.squadsLabel('syn', 3)).toBe('3 SYN Floods');
    expect(pc.squadsLabel('amp', 1)).toBe('1 Amplifier');
    expect(pc.unitsLabel('ping', 12)).toBe('12 Pings');
  });
});

describe('repeat payout', () => {
  it('pays REPEAT_STAR_PCT of the first-time price, floored like game.award()', () => {
    expect(pr.REPEAT_STAR_PCT).toBe(15);
    const per = pr.coreDef(1).starCredits; // 60
    expect(pc.repeatPayout(1, 1)).toBe(Math.floor((per * 15) / 100));
    expect(pc.repeatPayout(1, 3)).toBe(Math.floor((3 * per * 15) / 100));
    expect(pc.repeatPayout(1, 3)).toBe(27);
  });
  it('mixes fresh and repeat stars on a new best', () => {
    // prevBest 1, now 3: two new at 60, one repeat at 15% of 60.
    expect(pc.clearPayout(1, 3, 1)).toBe(2 * 60 + 9);
    expect(pc.clearPayout(1, 2, 0)).toBe(120);
  });
  it('shows the replay rate on cleared cards before you replay', () => {
    expect(pc.payoutHint(1, 3)).toBe('Replay pays ₵9 per star');
    expect(pc.payoutHint(2, 0)).toBe('Each star pays ₵120');
  });
});

describe('damage scale', () => {
  it('uses building-card health points and compares to the NOC (4,000 health at L1)', () => {
    expect(m0Balance.nodes.noc.hp).toBe(4_000_000);
    expect(pc.fmtImpact(7_300_000)).toBe("7,300 damage (1.8× the NOC's health)");
    expect(pc.fmtImpact(400_000)).toBe("400 damage (10% of the NOC's health)");
    expect(pc.fmtImpact(0)).toBe('0 damage');
  });
  it('scales the NOC by its level on the layout', () => {
    const layout = { schema: 1 as const, ecmp: false, nodes: [{ id: 1, kind: 'noc' as const, level: 2 as const, x: 0, y: 0 }], links: [] };
    expect(pc.nocHealth(layout)).toBeGreaterThan(4_000_000);
  });
  it('a Ping has 60 health on the same scale', () => {
    expect(pc.pingHealth()).toBe(60);
  });
});
