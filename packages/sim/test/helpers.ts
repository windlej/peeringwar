import {
  createRaid,
  m0Balance,
  step,
  type AttackClass,
  type Input,
  type Layout,
  type NodeDef,
  type LinkTier,
  type NodeKind,
  type PayloadKind,
  type SimEvent,
  type SimState,
} from '../src';

export type N = [id: number, kind: NodeKind, x: number, y: number, opts?: { level?: 1 | 2 | 3; deny?: AttackClass[]; failMode?: 'open' | 'closed' }];
export type L = [id: number, a: number, b: number, tier?: LinkTier, cost?: number];

export function mk(nodes: N[], links: L[], ecmp = true): Layout {
  return {
    schema: 1,
    ecmp,
    nodes: nodes.map(([id, kind, x, y, o]) => ({
      id,
      kind,
      x,
      y,
      level: o?.level ?? 1,
      ...(kind === 'firewall' ? { firewall: { deny: o?.deny ?? [], failMode: o?.failMode ?? 'closed' } } : {}),
    })),
    links: links.map(([id, a, b, tier, cost]) => ({
      id,
      a,
      b,
      tier: tier ?? 'copper',
      cost: cost ?? (tier === 'fiber' ? 4 : 10),
    })),
  };
}

export function raid(layout: Layout, army: Partial<Record<PayloadKind, number>>): SimState {
  return createRaid({ simVersion: 'test', balanceVersion: m0Balance.version, layout, army, seed: 1 }, m0Balance);
}

export interface RunLog {
  events: (SimEvent & { tick: number })[];
}

/** Step until `until` returns true or the raid ends, applying inputs by tick; collects events. */
export function run(
  s: SimState,
  inputs: Input[] = [],
  until: (s: SimState) => boolean = () => false,
  maxTicks = 1800,
  log: RunLog = { events: [] },
): RunLog {
  let n = 0;
  while (!s.ended && n++ < maxTicks) {
    const tick = s.tick;
    step(s, inputs.filter((i) => i.tick === tick));
    for (const e of s.events) log.events.push({ ...e, tick });
    if (until(s)) break;
  }
  return log;
}

export const idx = (s: SimState, id: number) => s.world.idx.get(id)!;
export const deploy = (tick: number, payload: PayloadKind, border: number): Input => ({ tick, kind: 'deploy', payload, border });

/**
 * "Line" base used by most scenarios:
 *   B1(1) — R1(2) — NOC(3)          DNS(5) hangs off the NOC, HUB(4) off R1.
 * Optional defenses near the B1–R1 link.
 */
export function lineBase(opts: { ids?: boolean; rl?: boolean; fw?: { deny?: AttackClass[]; failMode?: 'open' | 'closed' } } = {}): Layout {
  const nodes: N[] = [
    [1, 'border', 2, 10],
    [2, 'router', 8, 11, { level: 3 }],
    [3, 'noc', 14, 10],
    [4, 'hub', 8, 15],
    [5, 'dns', 8, 7],
  ];
  const links: L[] = [
    [10, 1, 2],
    [11, 2, 3],
    [12, 2, 4],
    [13, 5, 3],
  ];
  if (opts.ids) {
    nodes.push([6, 'ids', 5, 14, { level: 3 }], [7, 'ids', 5, 7, { level: 3 }]);
    links.push([14, 6, 2], [15, 7, 2]);
  }
  if (opts.rl) {
    nodes.push([8, 'ratelimiter', 2, 14, { level: 3 }]);
    links.push([16, 8, 2]);
  }
  if (opts.fw) {
    // Insert a firewall between B1 and R1: B1(2,10) — FW(5,11)? too cramped; move R1 east instead.
    const n2 = nodes.find((n) => n[0] === 2)!;
    n2[2] = 11;
    const n3 = nodes.find((n) => n[0] === 3)!;
    n3[2] = 16;
    nodes.find((n) => n[0] === 4)![2] = 11;
    nodes.find((n) => n[0] === 5)![2] = 11;
    nodes.push([9, 'firewall', 6, 11, { deny: opts.fw.deny, failMode: opts.fw.failMode }]);
    links.splice(0, 1, [10, 1, 9], [17, 9, 2]);
  }
  return mk(nodes, links);
}

/** 150-node grid network (M0 spec §1: 150 nodes, 300 units, < 100 ms per raid). */
export function bigLayout(): Layout {
  const nodes: NodeDef[] = [];
  const links: Layout['links'] = [];
  let lid = 1;
  const slot = (i: number, j: number) => 1000 + i * 10 + j;
  const special = (i: number, j: number): NodeKind =>
    (i === 0 || i === 9) && (j === 0 || j === 9) ? 'border' : i === 5 && j === 5 ? 'noc' : 'router';
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) nodes.push({ id: slot(i, j), kind: special(i, j), level: 3, x: 2 + 4 * i, y: 2 + 4 * j });
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      if (i < 9) links.push({ id: lid++, a: slot(i, j), b: slot(i + 1, j), tier: 'copper', cost: 10 });
      if (j < 9) links.push({ id: lid++, a: slot(i, j), b: slot(i, j + 1), tier: 'copper', cost: 10 });
    }
  const stubKinds: NodeKind[] = ['hub', 'ids', 'dns', 'ratelimiter', 'hub', 'ids']; // 2x2 stubs only (gaps are 2 tiles)
  let k = 0;
  for (let i = 0; i < 9 && k < 50; i++)
    for (let j = 0; j < 9 && k < 50; j++) {
      if (special(i, j) !== 'router' || special(i + 1, j + 1) !== 'router' || special(i + 1, j) !== 'router' || special(i, j + 1) !== 'router') continue;
      const kind = stubKinds[k % stubKinds.length];
      const id = 5000 + k++;
      nodes.push({ id, kind, level: 1, x: 4 + 4 * i, y: 4 + 4 * j });
      links.push({ id: lid++, a: id, b: slot(i, j), tier: 'copper', cost: 10 });
    }
  return { schema: 1, nodes, links, ecmp: true };
}
