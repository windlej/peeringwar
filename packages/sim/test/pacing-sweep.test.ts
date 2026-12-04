import { describe, expect, it } from 'vitest';
import { CAMPAIGN, m0Balance, runToEnd, type Input } from '../src';

// C7 (playtest M0.5): how wide is the 3★ pacing window on Two Doors and Night Watch?
// Read-only sweep with the full Core 1 army (4 Ping squads), two squads through each border.
// The result screen's pacing tip quotes these windows; if this fails, re-sweep and update the copy
// in apps/client/src/ui/RaidResult.tsx (PACING_TIP).
//
// Measured at balance m0 (10 ticks = 1 s):
//   Two Doors:   3★ when the left door's 2nd squad follows its 1st by 0–36 ticks (also 47–62, 88+).
//                The right door's spacing and the offset between doors barely matter. 3 left + 1 right
//                and 4 through one door are 2★ at every gap.
//   Night Watch: 3★ when BOTH doors space their two squads 21–42 ticks apart (window = 22 ticks);
//                the offset between the two doors does not matter (0–54 s tested). 3+1 splits are 2★.
function stars(key: string, left: number[], right: number[]): number {
  const net = CAMPAIGN.find((c) => c.key === key)!;
  const deploy = (border: number) => (tick: number): Input => ({ tick, kind: 'deploy', payload: 'ping', border });
  const inputs = [...left.map(deploy(2)), ...right.map(deploy(3))].sort((a, b) => a.tick - b.tick);
  const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 4 }, seed: 1 };
  return runToEnd(setup, inputs, m0Balance).result.stars.count;
}

describe('C7 pacing windows (read-only sweep)', () => {
  it('Two Doors: 3★ across a wide window (left-door spacing 0–36 ticks), 2★ just past it', () => {
    for (let g = 0; g <= 36; g += 3) expect(stars('doors', [0, g], [0, 10])).toBe(3);
    expect(stars('doors', [0, 40], [0, 10])).toBe(2);
    expect(stars('doors', [0, 10, 20], [30])).toBe(2); // 3+1 split never reaches 3★
  });

  it('Night Watch: 3★ only when each door spaces its squads 2.1–4.2 s apart (window ≥ 5 ticks)', () => {
    for (let g = 21; g <= 42; g++) expect(stars('watch', [0, g], [0, g])).toBe(3);
    expect(stars('watch', [0, 20], [0, 20])).toBe(2);
    expect(stars('watch', [0, 43], [0, 43])).toBe(2);
    expect(stars('watch', [0, 30], [70, 100])).toBe(3); // the offset between doors does not matter
  });
});
