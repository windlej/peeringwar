import type { AttackClass, Layout, LinkTier, NodeDef, NodeKind, OpKind, PayloadKind } from '../types';
import { PRESETS } from './presets';

// The Map: 15 NPC networks, 3 per Core. Each teaches one idea.
// Coordinates below are node *centres* in tiles; `place` converts them to top-left.

const SIZE: Record<NodeKind, number> = { noc: 4, border: 3, router: 2, firewall: 2, ids: 2, ratelimiter: 2, hub: 2, vault: 3, dns: 2 };

type Opt = { level?: 1 | 2 | 3; deny?: AttackClass[]; failMode?: 'open' | 'closed' };
type N = [id: number, kind: NodeKind, cx: number, cy: number, opt?: Opt];
type L = [a: number, b: number, tier?: LinkTier, cost?: number];

function place(nodes: N[], links: L[], ecmp = false): Layout {
  const defs: NodeDef[] = nodes.map(([id, kind, cx, cy, o]) => ({
    id,
    kind,
    level: o?.level ?? 1,
    x: Math.round(cx - SIZE[kind] / 2),
    y: Math.round(cy - SIZE[kind] / 2),
    ...(kind === 'firewall' ? { firewall: { deny: o?.deny ?? [], failMode: o?.failMode ?? 'closed' } } : {}),
  }));
  return {
    schema: 1,
    ecmp,
    nodes: defs,
    links: links.map(([a, b, tier, cost], i) => ({ id: 100 + i, a, b, tier: tier ?? 'copper', cost: cost ?? (tier === 'fiber' ? 4 : 10) })),
  };
}

// ---------------------------------------------------------------- Core 1 · Home Lab
const porchLight = place(
  [[1, 'noc', 26, 22], [2, 'border', 12.5, 22.5], [10, 'router', 19, 22], [40, 'hub', 19, 15], [41, 'hub', 26, 15], [60, 'dns', 19, 29]],
  [[2, 10], [10, 1], [10, 40], [10, 60], [1, 41]],
);

// Two Doors: the left door's first target is Customer Hub 40, then DNS 61, then the NOC; the right
// one never reaches the NOC, only a sensor-guarded customer edge (the two halves share no cable). The expensive spur keeps the IDS alive long enough to be a real deterrent.
const twoDoors = place(
  [
    [1, 'noc', 22, 22], [2, 'border', 8.5, 22.5], [3, 'border', 35.5, 22.5],
    [10, 'router', 15, 22], [11, 'router', 29, 22],
    [30, 'ids', 32, 18, { level: 2 }],
    [40, 'hub', 10, 15], [41, 'hub', 29, 15], [61, 'dns', 12, 29],
  ],
  [[2, 10], [10, 1], [2, 40], [2, 61], [3, 11], [11, 41], [11, 30, 'copper', 20]],
);

const nightWatch = place(
  [
    [1, 'noc', 22, 22], [2, 'border', 8.5, 22.5], [3, 'border', 22.5, 8.5],
    [10, 'router', 15, 22], [11, 'router', 22, 15], [12, 'router', 22, 30],
    [30, 'ids', 16, 16, { level: 2 }], [31, 'ids', 28, 22, { level: 2 }],
    [40, 'hub', 15, 30], [41, 'hub', 29, 15], [60, 'dns', 29, 30],
  ],
  [[2, 10], [10, 1], [10, 30], [3, 11], [11, 1], [11, 41], [1, 31], [1, 12], [12, 60], [12, 40]],
);

// ---------------------------------------------------------------- Core 2 · SOHO
const closedDoor = place(
  [
    [1, 'noc', 27, 22], [2, 'border', 8.5, 22.5], [20, 'firewall', 14, 22, { deny: ['volumetric'] }],
    [10, 'router', 20, 22], [30, 'ids', 20, 15], [40, 'hub', 27, 15], [60, 'dns', 20, 29], [50, 'vault', 27.5, 29.5],
  ],
  [[2, 20], [20, 10], [10, 1], [10, 30], [10, 60], [1, 40], [1, 50]],
);

const knockFirst = place(
  [
    [1, 'noc', 22, 22, { level: 2 }], [2, 'border', 8.5, 22.5], [3, 'border', 22.5, 8.5],
    [20, 'firewall', 14, 22, { deny: ['volumetric'] }], [21, 'firewall', 22, 14, { deny: ['volumetric'] }],
    [30, 'ids', 16, 16, { level: 2 }], [31, 'ids', 28, 28],
    [10, 'router', 22, 30], [11, 'router', 29, 22],
    [40, 'hub', 15, 30], [41, 'hub', 29, 15], [60, 'dns', 29, 30], [50, 'vault', 22.5, 36.5],
  ],
  [[2, 20], [20, 1], [3, 21], [21, 1], [20, 30], [1, 10], [1, 11], [10, 40], [10, 50], [11, 41], [11, 60], [11, 31]],
);

const hiddenRules = place(
  [
    [1, 'noc', 22, 22], [2, 'border', 8.5, 22.5], [3, 'border', 35.5, 22.5],
    [20, 'firewall', 14, 22, { deny: ['protocol'] }], [21, 'firewall', 30, 22, { deny: ['volumetric'] }],
    [10, 'router', 22, 15], [11, 'router', 22, 29],
    [30, 'ids', 15, 15, { level: 2 }], [31, 'ids', 29, 29, { level: 2 }],
    [40, 'hub', 29, 15], [41, 'hub', 15, 29], [60, 'dns', 22, 9], [50, 'vault', 22.5, 35.5],
  ],
  [[2, 20], [20, 1], [3, 21], [21, 1], [1, 10], [1, 11], [10, 30], [10, 40], [10, 60], [11, 31], [11, 41], [11, 50]],
);

// ---------------------------------------------------------------- Core 4 · Regional ISP
const speedBump = place(
  [
    [1, 'noc', 22, 22, { level: 2 }], [2, 'border', 8.5, 22.5], [3, 'border', 22.5, 8.5], [4, 'border', 35.5, 22.5],
    [10, 'router', 15, 22], [11, 'router', 22, 15], [12, 'router', 29, 22], [13, 'router', 22, 29],
    [20, 'firewall', 29, 15, { deny: ['protocol'] }],
    [32, 'ratelimiter', 17, 17, { level: 3 }], [33, 'ratelimiter', 27, 27, { level: 2 }],
    [30, 'ids', 16, 28, { level: 2 }],
    [40, 'hub', 16, 34], [41, 'hub', 28, 34], [42, 'hub', 35, 15], [60, 'dns', 22, 36], [50, 'vault', 15.5, 10.5],
  ],
  [
    [2, 10], [10, 1, 'fiber'], [3, 11], [11, 1, 'fiber'], [4, 12], [12, 1, 'fiber'], [1, 13, 'fiber'],
    [10, 32], [10, 30], [11, 50], [11, 20], [20, 42], [12, 33], [13, 40], [13, 41], [13, 60],
  ],
  true,
);

const twoFronts = place(
  [
    [1, 'noc', 22, 24, { level: 3 }], [2, 'border', 8.5, 12.5], [3, 'border', 35.5, 12.5],
    [20, 'firewall', 14, 15, { deny: ['volumetric'], level: 2 }], [21, 'firewall', 30, 15, { deny: ['protocol', 'volumetric'], level: 2 }],
    [10, 'router', 17, 22], [11, 'router', 27, 22], [12, 'router', 22, 31, { level: 2 }], [13, 'router', 22, 15],
    [30, 'ids', 22, 9, { level: 2 }], [31, 'ids', 16, 30, { level: 2 }], [32, 'ratelimiter', 27, 29, { level: 2 }],
    [40, 'hub', 10, 22], [41, 'hub', 34, 22], [42, 'hub', 17, 36], [43, 'hub', 27, 36], [60, 'dns', 22, 38], [50, 'vault', 11.5, 27.5],
  ],
  [
    [2, 20], [20, 10], [20, 13], [3, 21], [21, 11], [21, 13], [13, 30],
    [10, 1, 'fiber'], [11, 1, 'fiber'], [1, 12, 'fiber'], [10, 40], [11, 41], [12, 42], [12, 43], [12, 60], [10, 50], [12, 31], [11, 32],
  ],
  true,
);

// ---------------------------------------------------------------- Core 5 · Metro Carrier
const failOpen = place(
  [
    [1, 'noc', 22, 26, { level: 3 }], [2, 'border', 8.5, 12.5], [3, 'border', 22.5, 6.5], [4, 'border', 35.5, 12.5],
    [20, 'firewall', 14, 15, { deny: ['volumetric', 'protocol'], level: 3 }],
    [21, 'firewall', 22, 13, { deny: ['volumetric'], failMode: 'open', level: 1 }],
    [22, 'firewall', 30, 15, { deny: ['volumetric', 'protocol'], level: 3 }],
    [10, 'router', 17, 21], [11, 'router', 27, 21], [12, 'router', 22, 19], [13, 'router', 22, 33, { level: 3 }],
    [30, 'ids', 16, 28, { level: 3 }], [31, 'ids', 28, 28, { level: 3 }], [32, 'ratelimiter', 22, 38, { level: 2 }],
    [40, 'hub', 10, 21], [41, 'hub', 34, 21], [42, 'hub', 15, 35], [43, 'hub', 29, 35], [60, 'dns', 27, 38], [50, 'vault', 17.5, 38.5],
  ],
  [
    [2, 20], [20, 10], [3, 21], [21, 12], [4, 22], [22, 11], [12, 1, 'fiber'],
    [10, 1, 'fiber'], [11, 1, 'fiber'], [1, 13, 'fiber'], [10, 40], [11, 41], [13, 42], [13, 43], [13, 60], [13, 50], [10, 30], [11, 31], [13, 32],
  ],
  true,
);

const backbone = place(
  [
    [1, 'noc', 22, 22, { level: 3 }], [2, 'border', 6.5, 22.5], [3, 'border', 22.5, 6.5], [4, 'border', 37.5, 22.5],
    [20, 'firewall', 12, 22, { deny: ['volumetric'], level: 3 }], [21, 'firewall', 22, 12, { deny: ['protocol'], level: 2 }],
    [22, 'firewall', 32, 22, { deny: ['volumetric', 'protocol'], level: 2, failMode: 'open' }],
    [10, 'router', 16, 16, { level: 2 }], [11, 'router', 28, 16, { level: 2 }], [12, 'router', 16, 28, { level: 2 }], [13, 'router', 28, 28, { level: 2 }],
    [14, 'router', 22, 34, { level: 2 }],
    [30, 'ids', 11, 15, { level: 3 }], [31, 'ids', 33, 15, { level: 3 }], [32, 'ratelimiter', 22, 28, { level: 3 }], [33, 'ids', 22, 40, { level: 2 }],
    [40, 'hub', 10, 30], [41, 'hub', 34, 30], [42, 'hub', 28, 9], [43, 'hub', 16, 9], [60, 'dns', 16, 35], [50, 'vault', 28.5, 35.5],
  ],
  [
    [2, 20], [20, 10, 'fiber'], [20, 12, 'fiber'], [3, 21], [21, 10, 'fiber'], [21, 11, 'fiber'], [4, 22], [22, 11, 'fiber'], [22, 13, 'fiber'],
    [10, 1, 'fiber'], [11, 1, 'fiber'], [12, 14, 'fiber'], [13, 14, 'fiber'], [1, 32],
    [10, 30], [11, 31], [10, 43], [11, 42], [12, 40], [13, 41], [14, 60], [14, 33], [13, 50],
    [12, 1, 'fiber', 20],
  ],
  false,
);

const preset = (key: string) => PRESETS.find((p) => p.key === key)!.layout;

/** Stars needed from a chapter to unlock the next Core (tuned from the solver: see campaign.test.ts). */
export const CHAPTER_STARS_TO_ADVANCE: Record<1 | 2 | 3 | 4, number> = { 1: 5, 2: 6, 3: 4, 4: 5 };

export interface CampaignNetwork {
  key: string;
  num: number;
  core: 1 | 2 | 3 | 4 | 5;
  name: string;
  idea: string;
  hint: string;
  layout: Layout;
  /**
   * A known opening (pure data): the army of the plan campaign.test.ts pins for this network, and a
   * timing a human can follow in real time (openings.test.ts replays the text with click jitter).
   * The client offers it as "Use suggested army" plus a one-line "Known opening". `stars` is the star
   * count the pinned plan reaches and the text reliably reaches when a human follows it (2 on the
   * networks where no known plan gets everything dark: see docs/design/PROGRESSION.md §3.1);
   * campaign.test.ts pins `army`/`stars` against its plan and openings.test.ts replays the text.
   * `tip` is the 3★ pacing advice the result screen shows below 3★; it lives here, next to the
   * opening, so the two can't disagree (doorRoutes.test.ts, openings.test.ts; windows from
   * pacing-sweep.test.ts and openings.test.ts).
   */
  opening?: { army: Partial<Record<PayloadKind, number>>; ops?: Partial<Record<OpKind, number>>; text: string; stars: 2 | 3; tip?: string };
  /**
   * Bonus network (m0-sim-3): teaches a Core 4–5 tool. Its stars never count toward a Core upgrade,
   * so climbing is no harder than before. Lives in BONUS, not CAMPAIGN.
   */
  bonus?: boolean;
  /** The new attacks or Ops this network is built to teach (shown as "Recommended"). */
  teaches?: (PayloadKind | OpKind)[];
  /**
   * What the hint claims about where each door leads (its final destination), as data so the claim
   * can be checked against the Scout report's route chain for every network (client test
   * doorRoutes.test.ts). Any hint that says a door does or doesn't reach the NOC must declare it here.
   */
  doors?: { border: number; side: string; reachesNoc: boolean }[];
}

export const CAMPAIGN: CampaignNetwork[] = [
  { key: 'porch', num: 1, core: 1, name: 'Porch Light', idea: 'Click a border to send traffic in.', hint: 'Space your squads about a second apart: all at once jams your own entry cable and stalls the swarm.', layout: porchLight,
    opening: { stars: 3, army: { ping: 4 }, text: '4 Ping Floods into Border Router 2, one squad a second.' } },
  { key: 'doors', num: 2, core: 1, name: 'Two Doors', idea: 'Where you enter decides where you go.', hint: 'The left door’s first target is Customer Hub 40, but its route goes on to the NOC. The right door never reaches the NOC: it ends at a sensor-guarded side site, and “all dark” needs that too.', layout: twoDoors,
    doors: [{ border: 2, side: 'left', reachesNoc: true }, { border: 3, side: 'right', reachesNoc: false }],
    opening: { stars: 3, army: { ping: 4 }, text: '4 Ping Floods, two through each door: left, left, right, right, one a second. Keep the two left-door squads within 3.5 seconds of each other; the right door’s timing doesn’t matter.',
      tip: 'For 3★: two squads through each door, with the left door’s two squads within 3.5 seconds of each other (longer gaps are hit and miss). The right door’s timing doesn’t matter.' } },
  { key: 'watch', num: 3, core: 1, name: 'Night Watch', idea: 'An IDS sensor can only shoot one thing at a time.', hint: 'Come in from two sides so it can’t cover both.', layout: nightWatch,
    opening: { stars: 3, army: { ping: 4 }, text: '4 Ping Floods, two through each door: two into the west Border Router 2 about 3 seconds apart, then two into the north Border Router 3 about 3 seconds apart.',
      tip: 'For 3★: two squads through each door, about 3 seconds apart at each door (2.5–4 s is safe). The gap between the doors doesn’t matter.' } },
  { key: 'closed', num: 4, core: 2, name: 'Closed Door', idea: 'Break the only gate and everything behind it goes dark.', hint: 'Blocked traffic attacks the firewall. SYN Floods break it five times faster.', layout: closedDoor,
    opening: { stars: 3, army: { ping: 7 }, text: '7 Ping Floods into Border Router 2, one squad a second.' } },
  { key: 'knock', num: 5, core: 2, name: 'Knock First', idea: 'Open the gate, then send the crowd.', hint: 'SYN first, wait a few seconds, then the Pings.', layout: knockFirst,
    opening: { stars: 3, army: { syn: 1, ping: 6 }, text: 'Send 1 SYN Flood into the west Border Router 2. Right after, send the 6 Pings alternating the west and north borders, one every 3 seconds.',
      tip: 'For 3★: the SYN Flood first, then the Pings alternating west and north at least 2.5 seconds apart (3 s is safe; one every 2 seconds or faster is hit and miss). How long you wait after the SYN doesn’t matter.' } },
  { key: 'hidden', num: 6, core: 2, name: 'Hidden Rules', idea: 'Rules are hidden until you trace them.', hint: 'Use your Traceroute (T) before you commit.', layout: hiddenRules,
    opening: { stars: 3, army: { ping: 7 }, text: '7 Ping Floods, alternating the west and east borders, one squad every 5 seconds.',
      tip: 'For 3★: alternate the west and east borders at least 4.5 seconds apart (5 s is safe; one every 4 seconds or faster is hit and miss).' } },
  { key: 'star', num: 7, core: 3, name: 'Star', idea: 'A cable with no backup is a weak point.', hint: 'Pings only chip at the NOC. Amplifiers cut the cables with no backup.', layout: preset('star'),
    opening: { stars: 2, army: { ping: 6, syn: 3, amp: 2 }, text: 'Send the 3 SYN Floods and 2 Amplifiers into the west Border Router 2 at once (they are single units that don’t load a cable, so at once is safe). Once the Amplifiers are out, wait 5 seconds, then send the 6 Pings into the north Border Router 4, one a second (no slower than one every 1.5 seconds: slower squads arrive one by one and the Rate Limiter grinds them down).' } },
  { key: 'ring', num: 8, core: 3, name: 'Ring', idea: 'Redundancy shrugs off a cut cable.', hint: 'Cutting won’t work here. Pick the border with the clearest path.', layout: preset('ring'),
    opening: { stars: 2, army: { ping: 8, syn: 3 }, text: 'Send the 3 SYN Floods into the east Border Router 3 at once (they are single units that don’t load a cable, so at once is safe), then the 8 Pings into the north Border Router 4, one a second (no slower than one every 1.5 seconds: slower squads arrive one by one and the Rate Limiter grinds them down).' } },
  { key: 'maze', num: 9, core: 3, name: 'Maze', idea: 'Link costs drag your traffic past the sensors.', hint: 'Compare the preview from every border.', layout: preset('maze'),
    opening: { stars: 2, army: { ping: 6, amp: 4 }, text: 'Pings first: send the 6 Pings alternating the west Border Router 2 and the north Border Router 4, one every 2 seconds. Once the last one is out, send the 4 Amplifiers into the west Border Router 2 at once.' } },
  { key: 'bump', num: 10, core: 4, name: 'Speed Bump', idea: 'A Rate Limiter slows and grinds whatever passes it.', hint: 'Go around the aura, or go big through it.', layout: speedBump,
    opening: { stars: 3, army: { ping: 12 }, text: '12 Ping Floods, alternating the north and east borders, one squad a second.' } },
  { key: 'ecmp', num: 11, core: 4, name: 'ECMP Split', idea: 'Equal-cost paths split a swarm in two.', hint: 'Half your swarm goes each way. Plan for both halves.', layout: preset('ecmp'),
    opening: { stars: 2, army: { ping: 10, syn: 3 }, text: 'Send the 3 SYN Floods into the west Border Router 2 at once (they are single units that don’t load a cable, so at once is safe), then the 10 Pings into the north Border Router 4, one a second (no slower than one every 1.5 seconds: slower squads arrive one by one and the Rate Limiter grinds them down).' } },
  { key: 'fronts', num: 12, core: 4, name: 'Two Fronts', idea: 'Split your army so no defense sees all of it.', hint: 'Keep both borders busy: alternate them, one squad a second.', layout: twoFronts,
    opening: { stars: 3, army: { ping: 12 }, text: '12 Ping Floods, alternating the west and east borders, one squad a second.' } },
  { key: 'fortress', num: 13, core: 5, name: 'Fortress', idea: 'Fail-closed gates cut off what’s behind them.', hint: 'Breaking a gate can do the work for you.', layout: preset('fortress'),
    opening: { stars: 2, army: { ping: 13, syn: 2 }, text: 'Send the 2 SYN Floods into the east Border Router 3, then the 13 Pings alternating the west Border Router 2 and the north Border Router 4, one a second.' } },
  { key: 'failopen', num: 14, core: 5, name: 'Fail Open', idea: 'Overload a fail-open gate and walk through.', hint: 'One gate lets the swarm through when swamped.', layout: failOpen,
    opening: { stars: 3, army: { ping: 14 }, text: '14 Ping Floods, alternating the north and east borders, one squad a second.' } },
  { key: 'backbone', num: 15, core: 5, name: 'Backbone', idea: 'Everything at once.', hint: 'Scout every border. Spend your Traceroute well.', layout: backbone,
    opening: { stars: 2, army: { ping: 10, amp: 4 }, text: 'Send the 4 Amplifiers into the west Border Router 2 at once, then the 10 Pings alternating west and east, one a second.' } },
];

// ---------------------------------------------------------------- Bonus networks (m0-sim-3)
// Each teaches one Core 4–5 tool. Their stars pay credits but never count toward a Core upgrade.
// Layouts and openings tuned with packages/sim/solve (see docs/design/PROGRESSION.md §3.2).

// Busy Signal: every Hub sits inside two level-3 Rate Limiter auras, on fiber (Pings can't jam their
// way to a cut-off). Pings melt there (×1.5); HTTP Floods take half (×0.5) and hit Hubs and DNS twice as hard.
const busySignal = place(
  [
    [1, 'noc', 22, 22, { level: 2 }], [2, 'border', 8.5, 13.5], [4, 'border', 35.5, 13.5],
    [10, 'router', 13, 22, { level: 3 }], [11, 'router', 31, 22, { level: 3 }],
    [32, 'ratelimiter', 16, 22, { level: 3 }], [35, 'ratelimiter', 10, 22, { level: 3 }],
    [33, 'ratelimiter', 28, 22, { level: 3 }], [37, 'ratelimiter', 34, 22, { level: 3 }],
    [40, 'hub', 13, 19, { level: 2 }], [42, 'hub', 13, 25, { level: 2 }], [41, 'hub', 31, 19, { level: 2 }], [43, 'hub', 31, 25, { level: 2 }],
    [60, 'dns', 22, 27, { level: 2 }],
    [30, 'ids', 22, 16, { level: 2 }],
  ],
  [
    [2, 10, 'fiber'], [10, 1, 'fiber'], [10, 32, 'fiber'], [10, 35, 'fiber'], [10, 40, 'fiber'], [10, 42, 'fiber'],
    [4, 11, 'fiber'], [11, 1, 'fiber'], [11, 33, 'fiber'], [11, 37, 'fiber'], [11, 41, 'fiber'], [11, 43, 'fiber'],
    [1, 60, 'fiber'], [1, 30, 'fiber'],
  ],
);

// Blind Spot: three doors behind identical-looking level-3 gates, each guarded by a Rate Limiter. Every
// gate denies Volumetric; only the west one lets Application through. A Port Scan between the west and
// north gates reads both.
const blindSpot = place(
  [
    [1, 'noc', 22, 24, { level: 2 }], [2, 'border', 6.5, 24.5], [3, 'border', 18.5, 6.5], [4, 'border', 37.5, 24.5],
    [20, 'firewall', 12, 24, { level: 3, deny: ['volumetric', 'protocol'] }],
    [21, 'firewall', 19, 13, { level: 3, deny: ['volumetric', 'application'] }],
    [22, 'firewall', 32, 24, { level: 3, deny: ['volumetric', 'application'] }],
    [12, 'router', 16, 24, { level: 2 }], [13, 'router', 22, 18, { level: 2 }], [14, 'router', 28, 24, { level: 2 }],
    [32, 'ratelimiter', 14, 20, { level: 3 }], [34, 'ratelimiter', 25, 15, { level: 3 }], [36, 'ratelimiter', 30, 20, { level: 3 }],
    [10, 'router', 22, 31, { level: 3 }],
    [40, 'hub', 16, 30], [41, 'hub', 28, 30], [42, 'hub', 17, 35], [43, 'hub', 27, 35], [60, 'dns', 22, 36], [50, 'vault', 10.5, 30.5],
  ],
  [
    [2, 20], [20, 12], [12, 1], [3, 21], [21, 13], [13, 1], [4, 22], [22, 14], [14, 1],
    [12, 32], [13, 34], [14, 36],
    [1, 10], [10, 40], [10, 41], [10, 42], [10, 43], [10, 60], [12, 50, 'fiber'],
  ],
);

// Detour: the cheap route (Router 10 → Router 11) is a kill corridor of three sensors and two Rate
// Limiters. The bypass costs 30 more and runs through a fail-closed gate that denies Volumetric and
// Protocol. LSA Injection at cost 100 on cable 101 (Router 10–Router 11) pushes everything onto the bypass.
const detour = place(
  [
    [1, 'noc', 29, 22, { level: 3 }], [2, 'border', 6.5, 22.5],
    [10, 'router', 13, 22, { level: 3 }], [11, 'router', 21, 22, { level: 3 }],
    [30, 'ids', 17, 18, { level: 3 }], [31, 'ids', 17, 26, { level: 3 }], [32, 'ratelimiter', 21, 18, { level: 3 }], [33, 'ratelimiter', 21, 26, { level: 3 }],
    [34, 'ids', 25, 18, { level: 3 }],
    [12, 'router', 13, 31], [20, 'firewall', 20, 31, { level: 3, deny: ['volumetric', 'protocol'] }], [13, 'router', 27, 31],
    [40, 'hub', 35, 17], [41, 'hub', 35, 27], [60, 'dns', 29, 15], [50, 'vault', 30.5, 36.5],
  ],
  [
    [2, 10, 'fiber', 10], [10, 11, 'fiber', 10], [11, 1, 'fiber', 10], [10, 30], [10, 31], [11, 32], [11, 33], [11, 34],
    [10, 12, 'fiber', 10], [12, 20, 'fiber', 30], [20, 13, 'fiber', 10], [13, 1, 'fiber', 10],
    [1, 40], [1, 41], [1, 60], [13, 50],
  ],
);

export const BONUS: CampaignNetwork[] = [
  { key: 'busy', num: 16, core: 4, bonus: true, teaches: ['http', 'slowloris'], name: 'Busy Signal',
    idea: 'Rate Limiters grind volumetric floods. HTTP Floods barely notice them.',
    hint: 'Every Hub sits inside two Rate Limiter auras: Pings melt there. HTTP Floods take half damage and hit Hubs and DNS twice as hard; a Slowloris on each Rate Limiter cuts its grind by 60%. Pace them so each squad finds a Hub still standing.',
    layout: busySignal,
    opening: { stars: 2, army: { http: 10 }, text: '10 HTTP Floods, alternating the west and east borders, one every 5 seconds.',
      tip: 'For 2★: one HTTP Flood squad every 5 seconds (4.5–5.5 s is safe). Faster, and squads walk toward Hubs that are already falling and are lost; slower, and the NOC doesn’t fall in time.' } },
  { key: 'blind', num: 17, core: 4, bonus: true, teaches: ['portscan', 'http'], name: 'Blind Spot',
    idea: 'Gate rules are hidden. A Port Scan reads every gate in reach.',
    hint: 'The three gates look the same, and every one of them stops Pings. Scan between the west and north gates before you commit your HTTP Floods: only one gate lets Application traffic through.',
    layout: blindSpot,
    opening: { stars: 2, army: { http: 10 }, ops: { portscan: 1 },
      text: 'Cast the Port Scan between the west and north gates. Then send the 10 HTTP Floods, one a second, into the door whose gate doesn’t deny Application (if neither does, the east door).' } },
  { key: 'detour', num: 18, core: 5, bonus: true, teaches: ['lsa', 'frag'], name: 'Detour',
    idea: 'Rewrite their routing: push the swarm off the kill corridor.',
    hint: 'The cheap route runs past three sensors and two Rate Limiters. An LSA Injection at cost 100 on the Router 10–Router 11 cable sends everything down the bypass, through a fail-closed gate that stops Pings but not Frag Storms.',
    layout: detour,
    opening: { stars: 2, army: { frag: 2, ping: 12 }, ops: { lsa: 2 },
      text: 'Cast LSA Injection on the Router 10–Router 11 cable at cost 100, and cast it again as soon as it wears off. Right after the first cast, send the 2 Frag Storms into Border Router 2 at once, then the 12 Pings one a second.' } },
];

/** Every Map network, the 15 chapter networks first, then the bonus networks. */
export const ALL_NETWORKS = (): CampaignNetwork[] => [...CAMPAIGN, ...BONUS];

/** A Map network by key (chapter or bonus). */
export function findNetwork(key: string): CampaignNetwork | undefined {
  return CAMPAIGN.find((c) => c.key === key) ?? BONUS.find((c) => c.key === key);
}
