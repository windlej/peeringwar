import { describe, expect, it } from 'vitest';
import { CAMPAIGN, m0Balance, runToEnd, type Input, type PayloadKind } from '../src';

// B7 (playtest M0.5): the ArmyBuilder's "Known opening" text must work for a human playing in
// real time, not just for the tick-0 plan campaign.test.ts pins. Read-only: these replay the plan
// each opening's TEXT describes, with human-realistic timing: the first click lands 1–3 s after the
// attack starts, a burst "at once" is several clicks 0.2–0.8 s apart, and "one a second" drifts ±0.5 s.
// Pinned star minimums mirror campaign.test.ts (Star 2★, Maze 2★).

/** Small deterministic PRNG (mulberry32) so the jitter is reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return (lo: number, hi: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return lo + Math.floor(u * (hi - lo + 1));
  };
}
type Rnd = ReturnType<typeof rng>;
type Plan = (r: Rnd) => Input[];
const dep = (tick: number, payload: PayloadKind, border: number): Input => ({ tick, kind: 'deploy', payload, border });

function stars(key: string, inputs: Input[]): number {
  const net = CAMPAIGN.find((c) => c.key === key)!;
  const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: net.opening!.army, seed: 1 };
  return runToEnd(setup, [...inputs].sort((a, b) => a.tick - b.tick), m0Balance).result.stars.count;
}

/** "Send … at once": n clicks on one border, 0.2–0.8 s apart. Returns roughly the last click's tick. */
function burst(out: Input[], r: Rnd, t: number, n: number, payload: PayloadKind, border: number) {
  for (let i = 0; i < n; i++) {
    out.push(dep(t, payload, border));
    t += r(2, 8);
  }
  return t;
}

// Star: "Send the 3 SYN Floods and 2 Amplifiers into the west Border Router 2 at once. Once the
// Amplifiers are out, wait 5 seconds, then send the 6 Pings into the north Border Router 4, one a second."
const starText: Plan = (r) => {
  const out: Input[] = [];
  let t = burst(out, r, r(10, 30), 3, 'syn', 2);
  t = burst(out, r, t + r(2, 8), 2, 'amp', 2);
  t += 50 + r(-10, 10); // "wait 5 seconds", counted by a human
  for (let i = 0; i < 6; i++, t += 10 + r(-5, 5)) out.push(dep(t, 'ping', 4));
  return out;
};

// Maze: "Pings first: send the 6 Pings alternating the west Border Router 2 and the north Border
// Router 4, one every 2 seconds. Once the last one is out, send the 4 Amplifiers into the west
// Border Router 2 at once."
const mazeText: Plan = (r) => {
  const out: Input[] = [];
  let t = r(10, 30);
  for (let i = 0; i < 6; i++) {
    out.push(dep(t, 'ping', i % 2 === 0 ? 2 : 4));
    if (i < 5) t += 20 + r(-5, 5);
  }
  burst(out, r, t + r(5, 40), 4, 'amp', 2);
  return out;
};

// The old Maze text ("4 Amplifiers into the east Border Router 3 at once, and the 6 Pings into the
// north Border Router 4, one a second"), played at human speed: what the verifier saw (0★).
const mazeOldText: Plan = (r) => {
  const out: Input[] = [];
  let t = burst(out, r, r(10, 30), 4, 'amp', 3);
  t += r(5, 15);
  for (let i = 0; i < 6; i++, t += 10 + r(-5, 5)) out.push(dep(t, 'ping', 4));
  return out;
};

function sample(key: string, plan: Plan, n = 60, seed = 1) {
  const r = rng(seed);
  return Array.from({ length: n }, () => stars(key, plan(r)));
}
const share = (xs: number[], min: number) => xs.filter((x) => x >= min).length / xs.length;

describe('Known openings, played as written in real time (B7)', () => {
  it('the opening armies match the pinned campaign armies', () => {
    expect(CAMPAIGN.find((c) => c.key === 'star')!.opening!.army).toEqual({ ping: 6, syn: 3, amp: 2 });
    expect(CAMPAIGN.find((c) => c.key === 'maze')!.opening!.army).toEqual({ ping: 6, amp: 4 });
  });

  it('Maze: the text describes the plan this test replays', () => {
    const text = CAMPAIGN.find((c) => c.key === 'maze')!.opening!.text;
    expect(text).toMatch(/Pings first/);
    expect(text).toMatch(/west Border Router 2 and the north Border Router 4, one every 2 seconds/);
    expect(text).toMatch(/4 Amplifiers into the west Border Router 2/);
  });

  it('Maze: following the text with human timing reaches the pinned 2★ (≥ 90% of runs)', () => {
    const got = sample('maze', mazeText);
    expect(share(got, 2)).toBeGreaterThanOrEqual(0.9);
  });

  it('Maze: the old text at human speed did not (why it was rewritten)', () => {
    expect(share(sample('maze', mazeOldText), 2)).toBeLessThan(0.5);
  });

  it('Star: following the text with human timing reaches the pinned 2★ (≥ 80% of runs)', () => {
    const text = CAMPAIGN.find((c) => c.key === 'star')!.opening!.text;
    expect(text).toMatch(/Once the Amplifiers are out, wait 5 seconds/);
    // Star is pacing-sensitive (uneven Ping spacing costs the NOC star now and then): ~90% measured.
    expect(share(sample('star', starText, 100), 2)).toBeGreaterThanOrEqual(0.8);
  });
});
