import type { AttackClass, Layout, LinkTier, NodeDef, NodeKind, PayloadKind } from '../types';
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

// Two Doors: the left door reaches the NOC; the right one only reaches a sensor-guarded
// customer edge. The expensive spur keeps the IDS alive long enough to be a real deterrent.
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
   * The client offers it as "Use suggested army" plus a one-line "Known opening".
   */
  opening?: { army: Partial<Record<PayloadKind, number>>; text: string };
}

export const CAMPAIGN: CampaignNetwork[] = [
  { key: 'porch', num: 1, core: 1, name: 'Porch Light', idea: 'Click a border to send traffic in.', hint: 'Wait for the entry cable to clear before the next squad.', layout: porchLight,
    opening: { army: { ping: 4 }, text: '4 Ping Floods into Border Router 2, one squad a second.' } },
  { key: 'doors', num: 2, core: 1, name: 'Two Doors', idea: 'Where you enter decides where you go.', hint: 'The left door reaches the NOC. The right one only reaches a sensor-guarded side site: a few squads there can earn the last star.', layout: twoDoors,
    opening: { army: { ping: 4 }, text: '4 Ping Floods, two through each door: left, right, left, right, 3 seconds apart.' } },
  { key: 'watch', num: 3, core: 1, name: 'Night Watch', idea: 'An IDS sensor can only shoot one thing at a time.', hint: 'Come in from two sides so it can’t cover both.', layout: nightWatch,
    opening: { army: { ping: 4 }, text: '4 Ping Floods, alternating the west and north borders, one squad every 2 seconds.' } },
  { key: 'closed', num: 4, core: 2, name: 'Closed Door', idea: 'Break the only gate and everything behind it goes dark.', hint: 'Blocked traffic attacks the firewall. SYN Floods break it five times faster.', layout: closedDoor,
    opening: { army: { ping: 7 }, text: '7 Ping Floods into Border Router 2, one squad a second.' } },
  { key: 'knock', num: 5, core: 2, name: 'Knock First', idea: 'Open the gate, then send the crowd.', hint: 'SYN first, wait a few seconds, then the Pings.', layout: knockFirst,
    opening: { army: { ping: 7 }, text: '7 Ping Floods, alternating the west and north borders, one squad every 2 seconds.' } },
  { key: 'hidden', num: 6, core: 2, name: 'Hidden Rules', idea: 'Rules are hidden until you trace them.', hint: 'Use your Traceroute (T) before you commit.', layout: hiddenRules,
    opening: { army: { ping: 7 }, text: '7 Ping Floods, alternating the west and east borders, one squad every 4 seconds.' } },
  { key: 'star', num: 7, core: 3, name: 'Star', idea: 'A cable with no backup is a weak point.', hint: 'Pings only chip at the NOC. Amplifiers cut the cables with no backup.', layout: preset('star'),
    opening: { army: { ping: 6, syn: 3, amp: 2 }, text: 'Send the 3 SYN Floods and 2 Amplifiers into the west Border Router 2 at once. Once the Amplifiers are out, wait 5 seconds, then send the 6 Pings into the north Border Router 4, one a second.' } },
  { key: 'ring', num: 8, core: 3, name: 'Ring', idea: 'Redundancy shrugs off a cut cable.', hint: 'Cutting won’t work here. Pick the border with the clearest path.', layout: preset('ring'),
    opening: { army: { ping: 8, syn: 3 }, text: 'Send the 3 SYN Floods into the east Border Router 3 at once, and the 8 Pings into the north Border Router 4, one a second.' } },
  { key: 'maze', num: 9, core: 3, name: 'Maze', idea: 'Link costs drag your traffic past the sensors.', hint: 'Compare the preview from every border.', layout: preset('maze'),
    opening: { army: { ping: 6, amp: 4 }, text: 'Pings first: send the 6 Pings alternating the west Border Router 2 and the north Border Router 4, one every 2 seconds. Once the last one is out, send the 4 Amplifiers into the west Border Router 2 at once.' } },
  { key: 'bump', num: 10, core: 4, name: 'Speed Bump', idea: 'A Rate Limiter slows and grinds whatever passes it.', hint: 'Go around the aura, or go big through it.', layout: speedBump,
    opening: { army: { ping: 12 }, text: '12 Ping Floods, alternating the north and east borders, one squad a second.' } },
  { key: 'ecmp', num: 11, core: 4, name: 'ECMP Split', idea: 'Equal-cost paths split a swarm in two.', hint: 'Half your swarm goes each way. Plan for both halves.', layout: preset('ecmp'),
    opening: { army: { ping: 10, syn: 3 }, text: 'Send the 3 SYN Floods into the west Border Router 2 at once, and the 10 Pings into the north Border Router 4, one a second.' } },
  { key: 'fronts', num: 12, core: 4, name: 'Two Fronts', idea: 'Split your army so no defense sees all of it.', hint: 'Send half through each border at the same time.', layout: twoFronts,
    opening: { army: { ping: 12 }, text: '12 Ping Floods, alternating the west and east borders, one squad a second.' } },
  { key: 'fortress', num: 13, core: 5, name: 'Fortress', idea: 'Fail-closed gates cut off what’s behind them.', hint: 'Breaking a gate can do the work for you.', layout: preset('fortress'),
    opening: { army: { ping: 12, syn: 3 }, text: 'Send the 3 SYN Floods into the east Border Router 3 at once, then the 12 Pings alternating west and east, one every 2 seconds.' } },
  { key: 'failopen', num: 14, core: 5, name: 'Fail Open', idea: 'Overload a fail-open gate and walk through.', hint: 'One gate lets the swarm through when swamped.', layout: failOpen,
    opening: { army: { ping: 14 }, text: '14 Ping Floods, alternating the north and east borders, one squad a second.' } },
  { key: 'backbone', num: 15, core: 5, name: 'Backbone', idea: 'Everything at once.', hint: 'Scout every border. Spend your Traceroute well.', layout: backbone,
    opening: { army: { ping: 10, amp: 4 }, text: 'Send the 4 Amplifiers into the west Border Router 2 at once, then the 10 Pings alternating west and east, one a second.' } },
];
