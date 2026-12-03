import type { FirewallConfig, Layout, LinkTier, NodeDef, NodeKind } from '../types';

// Shared coordinate plan for the M0 presets (top-left tiles on the 44x44 map).
const P = {
  noc: [20, 20], b1: [3, 20], b2: [38, 20], b3: [20, 3],
  r1: [14, 14], r2: [28, 14], r3: [14, 28], r4: [28, 28], r5: [20, 33], r6: [20, 9],
  fwW: [9, 21], fwE: [33, 21], fwN: [20, 14], fwS: [20, 27],
  ids1: [16, 20], ids2: [26, 20], rl: [20, 25],
  hub1: [10, 10], hub2: [32, 10], hub3: [10, 32], hub4: [32, 32],
  vault1: [24, 15], vault2: [16, 24], dns: [24, 25],
} as const;

type Key = keyof typeof P;
const ID: Record<Key, number> = {
  noc: 1, b1: 2, b2: 3, b3: 4, r1: 10, r2: 11, r3: 12, r4: 13, r5: 14, r6: 15,
  fwW: 20, fwE: 21, fwN: 22, fwS: 23, ids1: 30, ids2: 31, rl: 32,
  hub1: 40, hub2: 41, hub3: 42, hub4: 43, vault1: 50, vault2: 51, dns: 60,
};
const KIND: Record<Key, NodeKind> = {
  noc: 'noc', b1: 'border', b2: 'border', b3: 'border',
  r1: 'router', r2: 'router', r3: 'router', r4: 'router', r5: 'router', r6: 'router',
  fwW: 'firewall', fwE: 'firewall', fwN: 'firewall', fwS: 'firewall',
  ids1: 'ids', ids2: 'ids', rl: 'ratelimiter',
  hub1: 'hub', hub2: 'hub', hub3: 'hub', hub4: 'hub', vault1: 'vault', vault2: 'vault', dns: 'dns',
};

interface Build {
  nodes: (Key | [Key, { level?: 1 | 2 | 3; firewall?: FirewallConfig }])[];
  links: [Key, Key, LinkTier, number?][];
  ecmp: boolean;
}

const DEFAULT_COST: Record<LinkTier, number> = { copper: 10, fiber: 4 };

function build(b: Build): Layout {
  const nodes: NodeDef[] = b.nodes.map((entry) => {
    const [k, opts] = typeof entry === 'string' ? [entry, {}] : entry;
    const d: NodeDef = { id: ID[k], kind: KIND[k], level: opts.level ?? 1, x: P[k][0], y: P[k][1] };
    if (KIND[k] === 'firewall') d.firewall = opts.firewall ?? { deny: [], failMode: 'closed' };
    return d;
  });
  const links = b.links.map(([a, c, tier, cost], i) => ({
    id: 100 + i,
    a: ID[a],
    b: ID[c],
    tier,
    cost: cost ?? DEFAULT_COST[tier],
  }));
  return { schema: 1, nodes, links, ecmp: b.ecmp };
}

/** 1. Star — hub-and-spoke tree. Single points of failure everywhere. */
const star = build({
  ecmp: true,
  nodes: [
    ['noc', { level: 3 }], 'b1', 'b2', 'b3', 'fwW', 'fwE', 'r1', 'r2', 'r3', 'r4', ['r5', { level: 2 }], ['r6', { level: 2 }],
    'ids1', 'ids2', 'rl', 'hub1', 'hub2', 'hub3', 'hub4', 'vault1', 'vault2', 'dns',
  ],
  links: [
    ['b1', 'fwW', 'copper'], ['fwW', 'noc', 'fiber'],
    ['b2', 'fwE', 'copper'], ['fwE', 'noc', 'fiber'],
    ['b3', 'r6', 'copper'], ['r6', 'noc', 'fiber'],
    ['r5', 'noc', 'fiber'],
    ['r6', 'r1', 'fiber'], ['r6', 'r2', 'fiber'], ['r5', 'r3', 'fiber'], ['r5', 'r4', 'fiber'],
    ['hub1', 'r1', 'copper'], ['hub2', 'r2', 'copper'], ['hub3', 'r3', 'copper'], ['hub4', 'r4', 'copper'],
    ['ids1', 'noc', 'copper'], ['ids2', 'noc', 'copper'],
    ['vault1', 'r6', 'copper'], ['vault2', 'r3', 'copper'], ['dns', 'r5', 'fiber'], ['rl', 'r5', 'copper'],
  ],
});

const ringNodes: Build['nodes'] = [
  'noc', 'b1', 'b2', 'b3', 'fwW', 'fwE', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6',
  'ids1', 'ids2', 'rl', 'hub1', 'hub2', 'hub3', 'hub4', 'vault1', 'vault2', 'dns',
];
const ringLinks = (c: (k: string, d: number) => number): Build['links'] => [
  ['b1', 'fwW', 'copper', c('b1fw', 10)], ['fwW', 'r1', 'fiber', c('fwr1', 4)], ['fwW', 'r3', 'fiber', c('fwr3', 4)],
  ['b2', 'fwE', 'copper', c('b2fw', 10)], ['fwE', 'r2', 'fiber', c('fer2', 4)], ['fwE', 'r4', 'fiber', c('fer4', 4)],
  ['b3', 'r6', 'copper', c('b3r6', 10)], ['r6', 'r1', 'fiber', c('r6r1', 4)], ['r6', 'r2', 'fiber', c('r6r2', 4)],
  ['r3', 'r5', 'fiber', c('r3r5', 4)], ['r5', 'r4', 'fiber', c('r5r4', 4)],
  ['r1', 'noc', 'fiber', c('r1noc', 4)], ['r4', 'noc', 'fiber', c('r4noc', 4)],
  ['hub1', 'r1', 'copper'], ['hub2', 'r2', 'copper'], ['hub3', 'r3', 'copper'], ['hub4', 'r4', 'copper'],
  ['ids2', 'r2', 'copper'], ['ids1', 'r3', 'fiber'], ['vault1', 'r6', 'copper'], ['rl', 'r5', 'copper'],
  ['dns', 'r5', 'fiber'], ['vault2', 'noc', 'copper'],
];

/** 2. Ring — redundant backbone, tier-default costs, no mazing. */
const ring = build({ ecmp: false, nodes: ringNodes, links: ringLinks((_, d) => d) });

/** 3. Maze — the same ring, but costs drag western and northern traffic past the IDS. */
const maze = build({
  ecmp: false,
  nodes: ringNodes,
  links: ringLinks((k, d) => ({ fwr1: 60, r6r1: 60, r6r2: 1, r3r5: 1, r5r4: 1 } as Record<string, number>)[k] ?? d),
});

/** 4. Fortress — every border funnels through a firewall into the NOC; a single chokepoint to the back. */
const fortress = build({
  ecmp: true,
  nodes: [
    ['noc', { level: 3 }], 'b1', 'b2', 'b3',
    ['fwW', { firewall: { deny: ['volumetric'], failMode: 'closed' } }],
    ['fwE', { firewall: { deny: ['protocol'], failMode: 'closed' } }],
    ['fwN', { firewall: { deny: ['volumetric'], failMode: 'closed' } }],
    ['fwS', { firewall: { deny: [], failMode: 'open' } }],
    'r1', 'r2', 'r3', 'r4', ['r5', { level: 2 }], 'r6',
    'ids1', 'ids2', 'rl', 'hub1', 'hub2', 'hub3', 'hub4', 'vault1', 'vault2', 'dns',
  ],
  links: [
    ['b1', 'fwW', 'copper'], ['fwW', 'noc', 'fiber'],
    ['b2', 'fwE', 'copper'], ['fwE', 'noc', 'fiber'],
    ['b3', 'fwN', 'fiber'], ['fwN', 'noc', 'copper'],
    ['noc', 'fwS', 'copper'], ['fwS', 'r5', 'copper'],
    ['ids1', 'noc', 'copper'], ['ids2', 'noc', 'copper'],
    ['r5', 'r3', 'fiber'], ['r5', 'r4', 'fiber'], ['r3', 'r1', 'fiber'], ['r4', 'r2', 'fiber'],
    ['r1', 'r6', 'fiber'], ['r2', 'r6', 'fiber'],
    ['hub1', 'r1', 'copper'], ['hub2', 'r2', 'copper'], ['hub3', 'r3', 'copper'], ['hub4', 'r4', 'copper'],
    ['vault1', 'r6', 'copper'], ['vault2', 'r3', 'copper'], ['dns', 'r5', 'fiber'], ['rl', 'r5', 'copper'],
  ],
});

/** 5. ECMP Split — the ring with uniform costs and ECMP on: swarms split across two kill zones. */
const ecmpSplit = build({ ecmp: true, nodes: ringNodes, links: ringLinks(() => 10) });

export const PRESETS: { key: string; name: string; lesson: string; layout: Layout }[] = [
  { key: 'star', name: 'Star', lesson: 'Hub-and-spoke: every link is a single point of failure.', layout: star },
  { key: 'ring', name: 'Ring', lesson: 'Redundant backbone — cutting one link reroutes instead of isolating.', layout: ring },
  { key: 'maze', name: 'Maze', lesson: 'OSPF costs drag attackers past the IDS line.', layout: maze },
  { key: 'fortress', name: 'Fortress', lesson: 'Fail-closed firewall chokepoints — and a single link behind them.', layout: fortress },
  { key: 'ecmp', name: 'ECMP Split', lesson: 'Equal-cost paths split swarms across two kill zones.', layout: ecmpSplit },
];
