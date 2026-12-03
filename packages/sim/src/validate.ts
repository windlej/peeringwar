import type { Balance } from './balance';
import { computeReach, computeSpofs } from './routing';
import { ATTACK_CLASSES, NODE_KINDS, type Layout, type ValidationIssue } from './types';
import { buildWorld, linkGeometry } from './world';

export function validateLayout(layout: Layout, bal: Balance): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const err = (code: string, message: string, extra: Partial<ValidationIssue> = {}) =>
    out.push({ severity: 'error', code, message, ...extra });
  const warn = (code: string, message: string, extra: Partial<ValidationIssue> = {}) =>
    out.push({ severity: 'warning', code, message, ...extra });

  const map = bal.rules.mapTiles;
  const byId = new Map<number, Layout['nodes'][number]>();
  for (const d of layout.nodes) {
    if (byId.has(d.id)) err('dup_node', `Duplicate node id ${d.id}`, { nodes: [d.id] });
    byId.set(d.id, d);
    if (!NODE_KINDS.includes(d.kind)) {
      err('bad_kind', `Unknown node kind "${d.kind}"`, { nodes: [d.id] });
      continue;
    }
    if (![1, 2, 3].includes(d.level)) err('bad_level', `Node ${d.id} has invalid level ${d.level}`, { nodes: [d.id] });
    const s = bal.nodes[d.kind].size;
    if (!Number.isInteger(d.x) || !Number.isInteger(d.y) || d.x < 0 || d.y < 0 || d.x + s > map || d.y + s > map)
      err('out_of_bounds', `${d.kind} ${d.id} is outside the map`, { nodes: [d.id] });
    if (d.kind === 'firewall') {
      const cfg = d.firewall;
      const slots = bal.nodes.firewall.aclSlots[d.level - 1] ?? 0;
      if (cfg) {
        if (cfg.deny.length > slots)
          err('acl_slots', `Firewall ${d.id} has ${cfg.deny.length} ACL rules but only ${slots} slot(s)`, { nodes: [d.id] });
        if (cfg.deny.some((c) => !ATTACK_CLASSES.includes(c)))
          err('acl_class', `Firewall ${d.id} has an unknown ACL class`, { nodes: [d.id] });
      }
    }
  }
  // overlap (O(n^2), fine for <= 150 nodes)
  const nodes = layout.nodes.filter((d) => NODE_KINDS.includes(d.kind));
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const p = nodes[i];
      const q = nodes[j];
      const ps = bal.nodes[p.kind].size;
      const qs = bal.nodes[q.kind].size;
      if (p.x < q.x + qs && q.x < p.x + ps && p.y < q.y + qs && q.y < p.y + ps)
        err('overlap', `${p.kind} ${p.id} overlaps ${q.kind} ${q.id}`, { nodes: [p.id, q.id] });
    }
  }
  const nocs = nodes.filter((d) => d.kind === 'noc');
  if (nocs.length !== 1) err('noc_count', `Exactly one NOC required (found ${nocs.length})`);
  if (!nodes.some((d) => d.kind === 'border')) err('no_border', 'At least one Border Router is required');
  if (nodes.some((d) => d.kind === 'hub') && !nodes.some((d) => d.kind === 'dns'))
    err('hub_no_dns', 'Customer Hubs need at least one DNS Server');

  // links
  const portsUsed = new Map<number, number>();
  const pairs = new Set<string>();
  const linkIds = new Set<number>();
  for (const l of layout.links) {
    if (linkIds.has(l.id)) err('dup_link_id', `Duplicate link id ${l.id}`, { links: [l.id] });
    linkIds.add(l.id);
    const a = byId.get(l.a);
    const b = byId.get(l.b);
    if (!a || !b || !NODE_KINDS.includes(a.kind) || !NODE_KINDS.includes(b.kind)) {
      err('link_endpoint', `Link ${l.id} references a missing node`, { links: [l.id] });
      continue;
    }
    if (l.a === l.b) err('self_link', `Link ${l.id} connects a node to itself`, { links: [l.id] });
    const key = l.a < l.b ? `${l.a}-${l.b}` : `${l.b}-${l.a}`;
    if (pairs.has(key)) err('dup_link', `Nodes ${l.a} and ${l.b} are linked twice`, { links: [l.id] });
    pairs.add(key);
    if (!Number.isInteger(l.cost) || l.cost < 1 || l.cost > 100)
      err('bad_cost', `Link ${l.id} cost must be an integer 1–100`, { links: [l.id] });
    const tier = bal.linkTiers[l.tier];
    if (!tier) {
      err('bad_tier', `Link ${l.id} has unknown tier "${l.tier}"`, { links: [l.id] });
      continue;
    }
    const sa = bal.nodes[a.kind].size;
    const sb = bal.nodes[b.kind].size;
    const g = linkGeometry(sa, a.x, a.y, sb, b.x, b.y);
    if (g.cableLength > tier.maxLength)
      err('too_long', `Link ${l.id} is ${(g.cableLength / 1000).toFixed(1)} tiles; ${l.tier} max is ${tier.maxLength / 1000}`, {
        links: [l.id],
      });
    if (!bal.nodes[a.kind].transit && !bal.nodes[b.kind].transit)
      err('stub_stub', `Link ${l.id} joins two non-forwarding buildings`, { links: [l.id] });
    portsUsed.set(l.a, (portsUsed.get(l.a) ?? 0) + 1);
    portsUsed.set(l.b, (portsUsed.get(l.b) ?? 0) + 1);
  }
  for (const d of nodes) {
    const used = portsUsed.get(d.id) ?? 0;
    const max = bal.nodes[d.kind].ports[d.level - 1] ?? 0;
    if (used > max) err('ports', `${d.kind} ${d.id} uses ${used} ports (max ${max})`, { nodes: [d.id] });
    if (used === 0) err('unlinked', `${d.kind} ${d.id} is not linked`, { nodes: [d.id] });
  }

  // graph-level checks only on structurally sound layouts
  if (out.some((i) => i.severity === 'error')) return out;
  const w = buildWorld(layout, bal);
  const up = w.links.map(() => true);
  const alive = new Array<boolean>(w.n).fill(true);
  const reach = computeReach(w, up, alive);
  const isolated = w.ids.filter((_, i) => !reach[i]);
  if (isolated.length > 0) err('isolated', 'Some buildings have no path to a Border Router', { nodes: isolated });
  else {
    const spofs = computeSpofs(w, up, alive).map((l) => w.links[l].id);
    if (spofs.length > 0)
      warn('spof', `${spofs.length} link(s) are single points of failure (Amplifiers target these)`, { links: spofs });
  }
  return out;
}
