import { describe, expect, it } from 'vitest';
import { BONUS, CAMPAIGN, m0Balance, runToEnd, type Input, type OpKind, type PayloadKind } from '../src';

// B7 (playtest M0.5): the ArmyBuilder's "Known opening" text must work for a human playing in
// real time, not just for the tick-0 plan campaign.test.ts pins. Read-only: these replay the plan
// each opening's TEXT describes, with human-realistic timing: the first click lands 1–3 s after the
// attack starts, a burst "at once" is several clicks 0.2–0.8 s apart, and "one a second" drifts ±0.5 s.
// Each network's target is its `opening.stars` (campaign.test.ts pins it against the plan).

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

function stars(key: string, inputs: Input[], army?: Partial<Record<PayloadKind, number>>): number {
  const net = CAMPAIGN.find((c) => c.key === key)!;
  const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: army ?? net.opening!.army, seed: 1 };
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

// Two Doors: "two through each door: left, left, right, right, one a second. Keep the two left-door
// squads within 3.5 seconds of each other". Border Router 2 is the left door, 3 the right.
const doorsText: Plan = (r) => {
  const out: Input[] = [];
  let t = r(10, 30);
  for (const b of [2, 2, 3, 3]) {
    out.push(dep(t, 'ping', b));
    t += 10 + r(-5, 5);
  }
  return out;
};
// The old Two Doors text ("left, right, left, right, 3 seconds apart"): its left pair lands 6 s apart,
// on a narrow 3★ island between two 2★ bands (pacing-sweep.test.ts), so human drift often misses it.
const doorsOldText: Plan = (r) => {
  const out: Input[] = [];
  let t = r(10, 30);
  for (const b of [2, 3, 2, 3]) {
    out.push(dep(t, 'ping', b));
    t += 30 + r(-5, 5);
  }
  return out;
};
// Night Watch: "two into the west Border Router 2 about 3 seconds apart, then two into the north
// Border Router 3 about 3 seconds apart".
const watchText: Plan = (r) => {
  const out: Input[] = [];
  let t = r(10, 30);
  for (const b of [2, 2, 3, 3]) {
    out.push(dep(t, 'ping', b));
    t += 30 + r(-5, 5);
  }
  return out;
};
// The old Night Watch text ("alternating the west and north borders, one squad every 2 seconds"):
// 4 s between the squads at each door, right at the edge of the 2.1–4.2 s window.
const watchOldText: Plan = (r) => {
  const out: Input[] = [];
  let t = r(10, 30);
  for (const b of [2, 3, 2, 3]) {
    out.push(dep(t, 'ping', b));
    t += 20 + r(-5, 5);
  }
  return out;
};

/** "n squads, one every `gap` ticks, cycling `doors`" with ±0.5 s human drift. Returns the tick after the last. */
function paced(out: Input[], r: Rnd, t: number, n: number, gap: number, doors: number[], payload: PayloadKind = 'ping') {
  for (let i = 0; i < n; i++) {
    out.push(dep(t, payload, doors[i % doors.length]));
    t += gap + r(-5, 5);
  }
  return t;
}

// Fortress (T8): SYN Floods into the east door, then Pings alternating west and north. `wait` is the
// pause after the last SYN, `gap` the Ping spacing (both in ticks, before human drift).
const fortressPlan = (wait: [number, number], gap: number): Plan => (r) => {
  const o: Input[] = [];
  const t = burst(o, r, r(10, 30), 2, 'syn', 3);
  paced(o, r, t + r(wait[0], wait[1]), 13, gap, [2, 4]);
  return o;
};
const fortressText = fortressPlan([2, 50], 10);
// The old Fortress text ("3 SYN Floods into the east Border Router 3 at once, then the 12 Pings
// alternating west and east, one every 2 seconds"): ~40% 2★ with human timing.
const fortressOldText: Plan = (r) => {
  const o: Input[] = [];
  const t = burst(o, r, r(10, 30), 3, 'syn', 3);
  paced(o, r, t + r(2, 8), 12, 20, [2, 3]);
  return o;
};
const fortressOldArmy = { ping: 12, syn: 3 };

// ------------------------------------------------------------------ T1: a text replay for every network
// Each plan is a literal reading of its opening text (doors, order, spacing, waits); `phrases` pin the
// parts of the text the plan relies on, so editing the text without editing the plan fails.
interface TextCase { key: string; phrases: RegExp[]; plan: Plan; min?: number; skip?: string }
const PACE = /one a second \(no slower than one every 1\.5 seconds: slower squads arrive one by one and the Rate Limiter grinds them down\)/;
const AT_ONCE_SAFE = /at once \(they are single units that don’t load a cable, so at once is safe\)/;
const TEXT_CASES: TextCase[] = [
  // "4 Ping Floods into Border Router 2, one squad a second."
  { key: 'porch', phrases: [/^4 Ping Floods into Border Router 2, one squad a second\.$/], plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 4, 10, [2]); return o; } },
  { key: 'doors', phrases: [/left, left, right, right, one a second/], plan: doorsText },
  { key: 'watch', phrases: [/two into the west Border Router 2 about 3 seconds apart, then two into the north Border Router 3 about 3 seconds apart/], plan: watchText },
  // "7 Ping Floods into Border Router 2, one squad a second."
  { key: 'closed', phrases: [/^7 Ping Floods into Border Router 2, one squad a second\.$/], plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 7, 10, [2]); return o; } },
  // "Send 1 SYN Flood into the west Border Router 2. Right after, send the 6 Pings alternating the west
  // and north borders, one every 3 seconds." West is Border Router 2, north 3; "right after" = 0–1 s.
  { key: 'knock', phrases: [/^Send 1 SYN Flood into the west Border Router 2\./, /Right after, send the 6 Pings alternating the west and north borders, one every 3 seconds/],
    plan: (r) => { const o: Input[] = []; const t = r(10, 30); o.push(dep(t, 'syn', 2)); paced(o, r, t + r(0, 10), 6, 30, [2, 3]); return o; } },
  // "7 Ping Floods, alternating the west and east borders, one squad every 5 seconds." West 2, east 3.
  { key: 'hidden', phrases: [/^7 Ping Floods, alternating the west and east borders, one squad every 5 seconds\.$/],
    plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 7, 50, [2, 3]); return o; } },
  { key: 'star', min: 0.8, phrases: [/3 SYN Floods and 2 Amplifiers into the west Border Router 2/, AT_ONCE_SAFE, /Once the Amplifiers are out, wait 5 seconds/, /6 Pings into the north Border Router 4/, PACE], plan: starText },
  // "Send the 3 SYN Floods into the east Border Router 3 at once (…), then the 8 Pings into the north
  // Border Router 4, one a second (…)."
  { key: 'ring', phrases: [/^Send the 3 SYN Floods into the east Border Router 3/, AT_ONCE_SAFE, /then the 8 Pings into the north Border Router 4/, PACE],
    plan: (r) => { const o: Input[] = []; const t = burst(o, r, r(10, 30), 3, 'syn', 3); paced(o, r, t + r(2, 8), 8, 10, [4]); return o; } },
  { key: 'maze', phrases: [/Pings first/, /west Border Router 2 and the north Border Router 4, one every 2 seconds/, /4 Amplifiers into the west Border Router 2/], plan: mazeText },
  // "12 Ping Floods, alternating the north and east borders, one squad a second." North 3, east 4.
  { key: 'bump', phrases: [/^12 Ping Floods, alternating the north and east borders, one squad a second\.$/],
    plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 12, 10, [3, 4]); return o; } },
  // "Send the 3 SYN Floods into the west Border Router 2 at once (…), then the 10 Pings into the north
  // Border Router 4, one a second (…)."
  { key: 'ecmp', phrases: [/^Send the 3 SYN Floods into the west Border Router 2/, AT_ONCE_SAFE, /then the 10 Pings into the north Border Router 4/, PACE],
    plan: (r) => { const o: Input[] = []; const t = burst(o, r, r(10, 30), 3, 'syn', 2); paced(o, r, t + r(2, 8), 10, 10, [4]); return o; } },
  // "12 Ping Floods, alternating the west and east borders, one squad a second." West 2, east 3.
  { key: 'fronts', phrases: [/^12 Ping Floods, alternating the west and east borders, one squad a second\.$/],
    plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 12, 10, [2, 3]); return o; } },
  // T8: "Send the 2 SYN Floods into the east Border Router 3, then the 13 Pings alternating the west Border
  // Router 2 and the north Border Router 4, one a second." West first; "then" = whatever wait a human
  // takes (0.2–5 s modelled; the plan holds for any wait up to 10 s, see the T8 tests below).
  { key: 'fortress', phrases: [/^Send the 2 SYN Floods into the east Border Router 3, then/, /the 13 Pings alternating the west Border Router 2 and the north Border Router 4, one a second\.$/],
    plan: fortressText },
  // "14 Ping Floods, alternating the north and east borders, one squad a second." North 3, east 4.
  { key: 'failopen', phrases: [/^14 Ping Floods, alternating the north and east borders, one squad a second\.$/],
    plan: (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 14, 10, [3, 4]); return o; } },
  // "Send the 4 Amplifiers into the west Border Router 2 at once, then the 10 Pings alternating west and
  // east, one a second." West 2, east 4, west first.
  { key: 'backbone', phrases: [/^Send the 4 Amplifiers into the west Border Router 2 at once/, /then the 10 Pings alternating west and east, one a second/],
    plan: (r) => { const o: Input[] = []; const t = burst(o, r, r(10, 30), 4, 'amp', 2); paced(o, r, t + r(2, 8), 10, 10, [2, 4]); return o; } },
];

function sample(key: string, plan: Plan, n = 60, seed = 1, army?: Partial<Record<PayloadKind, number>>) {
  const r = rng(seed);
  return Array.from({ length: n }, () => stars(key, plan(r), army));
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

  it('Two Doors: the text says left, left, right, right and the same 3.5 s window as its 3★ tip', () => {
    const o = CAMPAIGN.find((c) => c.key === 'doors')!.opening!;
    expect(o.text).toMatch(/left, left, right, right, one a second/);
    expect(o.text).toMatch(/within 3\.5 seconds/);
    expect(o.tip).toMatch(/within 3\.5 seconds/);
  });

  it('Two Doors: following the text with human timing reaches 3★ (≥ 95% of runs)', () => {
    expect(share(sample('doors', doorsText, 100), 3)).toBeGreaterThanOrEqual(0.95);
  });

  it('Two Doors: the old "left, right, left, right, 3 seconds apart" text did not (why it was rewritten)', () => {
    expect(share(sample('doors', doorsOldText, 100), 3)).toBeLessThan(0.9);
  });

  it('Night Watch: following the text with human timing reaches 3★ (≥ 95% of runs); the old text did not', () => {
    expect(CAMPAIGN.find((c) => c.key === 'watch')!.opening!.text).toMatch(/about 3 seconds apart/);
    expect(share(sample('watch', watchText, 100), 3)).toBeGreaterThanOrEqual(0.95);
    expect(share(sample('watch', watchOldText, 100), 3)).toBeLessThan(0.9);
  });
});

describe('Every Known opening, replayed from its text with human timing, reaches its stated stars (T1)', () => {
  it('covers all 15 networks', () => {
    expect(TEXT_CASES.map((c) => c.key).sort()).toEqual(CAMPAIGN.map((c) => c.key).sort());
  });
  for (const tc of TEXT_CASES) {
    const net = CAMPAIGN.find((c) => c.key === tc.key)!;
    const min = tc.min ?? 0.9;
    const title = `#${net.num} ${net.name}: the text says what the replay plays, and ≥ ${min * 100}% of 100 runs reach ${net.opening!.stars}★`;
    const body = () => {
      for (const re of tc.phrases) expect(net.opening!.text).toMatch(re);
      expect(share(sample(tc.key, tc.plan, 100), net.opening!.stars)).toBeGreaterThanOrEqual(min);
    };
    if (tc.skip) it.skip(`${title} [${tc.skip}]`, body);
    else it(title, body);
  }

  it('Knock First: the opening, hint and tip agree (SYN first, then Pings about 3 s apart)', () => {
    const net = CAMPAIGN.find((c) => c.key === 'knock')!;
    expect(net.opening!.army).toEqual({ syn: 1, ping: 6 });
    expect(net.hint).toMatch(/SYN first/);
    expect(net.opening!.tip).toMatch(/SYN Flood first/);
    expect(net.opening!.tip).toMatch(/2\.5 seconds/);
  });

  it('Knock First: Ping spacing below the tip’s 2.5 s is unreliable (why the text says 3 s)', () => {
    const fast: Plan = (r) => { const o: Input[] = []; const t = r(10, 30); o.push(dep(t, 'syn', 2)); paced(o, r, t + r(0, 10), 6, 20, [2, 3]); return o; };
    expect(share(sample('knock', fast, 100), 3)).toBeLessThan(0.9);
  });

  it('Hidden Rules: the old "one squad every 4 seconds" text did not reach 3★ reliably (why it was rewritten)', () => {
    expect(CAMPAIGN.find((c) => c.key === 'hidden')!.opening!.tip).toMatch(/4\.5 seconds/);
    const old: Plan = (r) => { const o: Input[] = []; paced(o, r, r(10, 30), 7, 40, [2, 3]); return o; };
    expect(share(sample('hidden', old, 100), 3)).toBeLessThan(0.9);
  });

  it('Fortress (T8): the text reaches 2★ in ≥ 90% of 100 runs for each of 5 seeds', () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(share(sample('fortress', fortressText, 100, seed), 2)).toBeGreaterThanOrEqual(0.9);
  });

  it('Fortress (T8): neither the wait after the SYN Floods nor the Ping spacing is a knife-edge', () => {
    // Any wait from 0 to 10 s after the last SYN (±1 s), and Pings anywhere from 1 to 4 s apart.
    for (const wait of [[0, 10], [10, 30], [40, 60], [90, 110]] as [number, number][])
      for (const gap of [10, 20, 40]) expect(share(sample('fortress', fortressPlan(wait, gap), 40, 7), 2)).toBeGreaterThanOrEqual(0.9);
  });

  it('Fortress (T8): the old text did not reach 2★ reliably (why it was rewritten)', () => {
    expect(share(sample('fortress', fortressOldText, 100, 1, fortressOldArmy), 2)).toBeLessThan(0.6);
  });

  it('Two Fronts: the hint agrees with the opening (alternate, one a second), not "at the same time"', () => {
    const net = CAMPAIGN.find((c) => c.key === 'fronts')!;
    expect(net.hint).toMatch(/alternate them, one squad a second/);
    expect(net.hint).not.toMatch(/same time/);
    expect(net.opening!.text).toMatch(/alternating the west and east borders, one squad a second/);
  });
});

// ---------------------------------------------------------------- Bonus networks (m0-sim-3)
// Same human model. A recast "as soon as it wears off" lands 0.5–2 s after the 12 s expiry; a Port
// Scan "between the west and north gates" lands within a tile of the midpoint.
function bonusRun(key: string, inputs: Input[], army?: Partial<Record<PayloadKind, number>>, ops?: Partial<Record<OpKind, number>>) {
  const net = BONUS.find((c) => c.key === key)!;
  const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: army ?? net.opening!.army, ops: ops ?? net.opening!.ops, seed: 1 };
  return runToEnd(setup, [...inputs].sort((a, b) => a.tick - b.tick), m0Balance).result.stars.count;
}
function rate(key: string, plan: Plan, stars: number, seed = 1, army?: Partial<Record<PayloadKind, number>>, ops?: Partial<Record<OpKind, number>>) {
  const r = rng(seed);
  let ok = 0;
  for (let i = 0; i < 100; i++) if (bonusRun(key, plan(r), army, ops) >= stars) ok++;
  return ok;
}
// Busy Signal: "10 HTTP Floods, alternating the west and east borders, one every 5 seconds."
const busyText = (gap = 50, payload: PayloadKind = 'http', n = 10): Plan => (r) => {
  const o: Input[] = [];
  paced(o, r, r(10, 30), n, gap, [2, 4], payload);
  return o;
};
// Blind Spot: "Cast the Port Scan between the west and north gates. Then send the 10 HTTP Floods, one a
// second, into the door whose gate doesn't deny Application." The west door (Border Router 2) is that door.
const blindText = (door = 2, scan = true): Plan => (r) => {
  const o: Input[] = [];
  let t = r(10, 30);
  if (scan) { o.push({ tick: t, kind: 'cast', op: 'portscan', x: 15500 + r(-1000, 1000), y: 18500 + r(-1000, 1000) }); t += r(10, 30); }
  paced(o, r, t, 10, 10, [door], 'http');
  return o;
};
// Detour: "Cast LSA Injection on the Router 10–Router 11 cable at cost 100, and cast it again as soon as
// it wears off. Right after the first cast, send the 2 Frag Storms into Border Router 2 at once, then the
// 12 Pings one a second."
const detourText = (lsa = 2, frag = 2): Plan => (r) => {
  const o: Input[] = [];
  const t0 = r(10, 30);
  let cast = t0;
  for (let k = 0; k < lsa; k++) { o.push({ tick: cast, kind: 'cast', op: 'lsa', link: 101, cost: 100 }); cast += 120 + r(5, 20); }
  const t = frag ? burst(o, r, t0 + r(5, 15), frag, 'frag', 2) : t0 + r(5, 15);
  paced(o, r, t, 12 + (2 - frag), 10, [2]);
  return o;
};

describe('Bonus openings, played as written in real time (m0-sim-3)', () => {
  for (const seed of [1, 2, 3]) {
    it(`Busy Signal (seed ${seed}): ≥ 90% of 100 runs reach 2★`, () => expect(rate('busy', busyText(), 2, seed)).toBeGreaterThanOrEqual(90));
    it(`Blind Spot (seed ${seed}): ≥ 90% of 100 runs reach 2★`, () => expect(rate('blind', blindText(), 2, seed)).toBeGreaterThanOrEqual(90));
    it(`Detour (seed ${seed}): ≥ 90% of 100 runs reach 2★`, () => expect(rate('detour', detourText(), 2, seed)).toBeGreaterThanOrEqual(90));
  }
  it('Busy Signal: the same budget in Ping Floods, one a second or one every 2 s, never reaches 2★', () => {
    for (const gap of [10, 20]) expect(rate('busy', busyText(gap, 'ping', 12), 2, 1, { ping: 12 })).toBe(0);
  });
  it('Blind Spot: the same plan through either wrong door reaches 2★ far less often (why scan first)', () => {
    const right = rate('blind', blindText(2), 2);
    for (const door of [3, 4]) expect(rate('blind', blindText(door), 2)).toBeLessThanOrEqual(right - 50);
  });
  it('Detour: without the LSA Injection the same army stays below 2★ in most runs', () => {
    expect(rate('detour', detourText(0), 2, 1, undefined, {})).toBeLessThanOrEqual(25);
  });
});
