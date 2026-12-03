import type { Balance } from './balance';
import { isqrt, scaleByLevel } from './math';
import type { AttackClass, Layout, LinkTier, NodeKind } from './types';

export interface WorldLink {
  id: number;
  a: number; // node index
  b: number;
  tier: LinkTier;
  cost: number;
  length: number; // centre-to-centre travel length, milli-tiles
  cableLength: number; // edge-to-edge length used for tier max-length validation
  capacity: number; // Mbps
}

export interface WorldFirewall {
  deny: boolean[]; // indexed by class code
  failClosed: boolean;
  throughput: number;
  inspectDmg: number;
  inspectDelay: number;
  overloadTicks: number;
}

/** Static, derived view of a layout + balance. Never mutated during a raid. */
export interface World {
  n: number;
  ids: number[];
  idx: Map<number, number>;
  kind: NodeKind[];
  level: number[];
  size: number[];
  transit: boolean[];
  weight: number[];
  maxHp: number[];
  cx: number[]; // centre, milli-tiles
  cy: number[];
  links: WorldLink[];
  linkIdx: Map<number, number>;
  adj: { l: number; o: number }[][]; // sorted by neighbour index, then link index
  borders: number[];
  noc: number;
  hasDns: boolean;
  totalWeight: number;
  fw: (WorldFirewall | undefined)[];
  ecmp: boolean;
}

export const CLASS_CODE: Record<AttackClass, number> = { volumetric: 0, protocol: 1, application: 2, intrusion: 3 };

export function nodeCenter(kindSize: number, x: number, y: number): [number, number] {
  return [x * 1000 + kindSize * 500, y * 1000 + kindSize * 500];
}

export function linkGeometry(sizeA: number, ax: number, ay: number, sizeB: number, bx: number, by: number) {
  const [acx, acy] = nodeCenter(sizeA, ax, ay);
  const [bcx, bcy] = nodeCenter(sizeB, bx, by);
  const dx = acx - bcx;
  const dy = acy - bcy;
  const length = Math.max(1, isqrt(dx * dx + dy * dy));
  const cableLength = Math.max(1000, length - 500 * (sizeA + sizeB));
  return { length, cableLength };
}

/** Assumes structural validity (unique ids, link endpoints exist). */
export function buildWorld(layout: Layout, bal: Balance): World {
  const nodes = [...layout.nodes].sort((p, q) => p.id - q.id);
  const links = [...layout.links].sort((p, q) => p.id - q.id);
  const n = nodes.length;
  const idx = new Map<number, number>();
  nodes.forEach((d, i) => idx.set(d.id, i));

  const w: World = {
    n,
    ids: nodes.map((d) => d.id),
    idx,
    kind: nodes.map((d) => d.kind),
    level: nodes.map((d) => d.level),
    size: nodes.map((d) => bal.nodes[d.kind].size),
    transit: nodes.map((d) => bal.nodes[d.kind].transit),
    weight: nodes.map((d) => bal.nodes[d.kind].weight),
    maxHp: nodes.map((d) => scaleByLevel(bal.nodes[d.kind].hp, d.level, bal.rules.levelHpPct)),
    cx: [],
    cy: [],
    links: [],
    linkIdx: new Map(),
    adj: nodes.map(() => []),
    borders: [],
    noc: -1,
    hasDns: false,
    totalWeight: 0,
    fw: [],
    ecmp: layout.ecmp,
  };

  nodes.forEach((d, i) => {
    const [cx, cy] = nodeCenter(w.size[i], d.x, d.y);
    w.cx.push(cx);
    w.cy.push(cy);
    if (d.kind === 'border') w.borders.push(i);
    if (d.kind === 'noc') w.noc = i;
    if (d.kind === 'dns') w.hasDns = true;
    w.totalWeight += w.weight[i];
    if (d.kind === 'firewall') {
      const fb = bal.nodes.firewall;
      const cfg = d.firewall ?? { deny: [], failMode: 'closed' as const };
      const deny = [false, false, false, false];
      for (const c of cfg.deny) deny[CLASS_CODE[c]] = true;
      w.fw.push({
        deny,
        failClosed: cfg.failMode === 'closed',
        throughput: fb.throughputPerSec[d.level - 1],
        inspectDmg: scaleByLevel(fb.inspectDmg, d.level, bal.rules.levelDpsPct),
        inspectDelay: fb.inspectDelayTicks,
        overloadTicks: fb.overloadTicks,
      });
    } else {
      w.fw.push(undefined);
    }
  });

  links.forEach((l, li) => {
    const a = idx.get(l.a)!;
    const b = idx.get(l.b)!;
    const na = nodes[a];
    const nb = nodes[b];
    const g = linkGeometry(w.size[a], na.x, na.y, w.size[b], nb.x, nb.y);
    w.links.push({
      id: l.id,
      a,
      b,
      tier: l.tier,
      cost: l.cost,
      length: g.length,
      cableLength: g.cableLength,
      capacity: bal.linkTiers[l.tier].capacity,
    });
    w.linkIdx.set(l.id, li);
    w.adj[a].push({ l: li, o: b });
    w.adj[b].push({ l: li, o: a });
  });
  for (const list of w.adj) list.sort((p, q) => p.o - q.o || p.l - q.l);
  return w;
}
