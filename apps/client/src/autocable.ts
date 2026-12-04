import { linkGeometry, type Balance, type Layout, type LinkTier, type NodeDef, type ValidationIssue } from '@peeringwar/sim';

/**
 * The toast after Auto-Cable runs. When it adds nothing, say why, so the Core 1 unlock doesn't
 * look broken on the starter network (which ships fully wired).
 */
export function autoCableMessage(added: number, issuesAfter: ValidationIssue[]): string {
  if (added > 0) return `Auto-Cable added ${added} cable${added > 1 ? 's' : ''}`;
  const stuck = issuesAfter.some((i) => i.severity === 'error' && (i.code === 'unlinked' || i.code === 'isolated'));
  if (stuck) return 'Auto-Cable couldn’t reach everything: move buildings closer or free a port, then try again.';
  return 'Already fully wired. Auto-Cable fills gaps when you add buildings.';
}

/**
 * Editor-only helper (M0 spec §9.5): ring the forwarding nodes, dual-attach the NOC, then hang
 * every unlinked stub off the nearest forwarding node with a free port. Mutates `layout` and
 * returns the number of links added. Not part of the deterministic sim, so floats are fine here.
 */
export function autoCable(layout: Layout, bal: Balance, allowFiber = true): number {
  const size = (n: NodeDef) => bal.nodes[n.kind].size;
  const center = (n: NodeDef) => [n.x + size(n) / 2, n.y + size(n) / 2] as const;
  const used = new Map<number, number>();
  for (const l of layout.links) {
    used.set(l.a, (used.get(l.a) ?? 0) + 1);
    used.set(l.b, (used.get(l.b) ?? 0) + 1);
  }
  const free = (n: NodeDef) => bal.nodes[n.kind].ports[n.level - 1] - (used.get(n.id) ?? 0);
  const linked = (a: number, b: number) => layout.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  let nextId = Math.max(99, ...layout.links.map((l) => l.id)) + 1;
  let added = 0;

  const tierFor = (a: NodeDef, b: NodeDef): LinkTier | null => {
    const g = linkGeometry(size(a), a.x, a.y, size(b), b.x, b.y);
    if (g.cableLength <= bal.linkTiers.copper.maxLength) return 'copper';
    if (allowFiber && g.cableLength <= bal.linkTiers.fiber.maxLength) return 'fiber';
    return null;
  };
  const tryLink = (a: NodeDef, b: NodeDef): boolean => {
    if (a.id === b.id || linked(a.id, b.id) || free(a) <= 0 || free(b) <= 0) return false;
    const tier = tierFor(a, b);
    if (!tier) return false;
    layout.links.push({ id: nextId++, a: a.id, b: b.id, tier, cost: bal.linkTiers[tier].defaultCost });
    used.set(a.id, (used.get(a.id) ?? 0) + 1);
    used.set(b.id, (used.get(b.id) ?? 0) + 1);
    added++;
    return true;
  };
  const dist = (a: NodeDef, b: NodeDef) => {
    const [ax, ay] = center(a);
    const [bx, by] = center(b);
    return Math.hypot(ax - bx, ay - by);
  };

  // 1. ring of forwarding nodes (excluding the NOC, which is dual-attached in step 2)
  const transit = layout.nodes.filter((n) => bal.nodes[n.kind].transit && n.kind !== 'noc');
  if (transit.length >= 2) {
    const cx = transit.reduce((s, n) => s + center(n)[0], 0) / transit.length;
    const cy = transit.reduce((s, n) => s + center(n)[1], 0) / transit.length;
    const ring = [...transit].sort(
      (p, q) => Math.atan2(center(p)[1] - cy, center(p)[0] - cx) - Math.atan2(center(q)[1] - cy, center(q)[0] - cx),
    );
    for (let i = 0; i < ring.length; i++) tryLink(ring[i], ring[(i + 1) % ring.length]);
  }
  // 2. NOC to its two nearest forwarding nodes
  const noc = layout.nodes.find((n) => n.kind === 'noc');
  if (noc) {
    const near = [...transit].sort((p, q) => dist(noc, p) - dist(noc, q));
    let done = layout.links.filter((l) => l.a === noc.id || l.b === noc.id).length;
    for (const t of near) {
      if (done >= 2) break;
      if (tryLink(noc, t)) done++;
    }
  }
  // 3. unlinked stubs to the nearest forwarding node with a free port
  const pref: Record<string, number> = { router: 0, noc: 1, border: 2, firewall: 3 };
  for (const stub of layout.nodes.filter((n) => !bal.nodes[n.kind].transit && (used.get(n.id) ?? 0) === 0)) {
    const options = layout.nodes
      .filter((n) => bal.nodes[n.kind].transit && free(n) > 0 && tierFor(stub, n))
      .sort((p, q) => (pref[p.kind] ?? 9) - (pref[q.kind] ?? 9) || dist(stub, p) - dist(stub, q));
    for (const o of options) if (tryLink(stub, o)) break;
  }
  return added;
}
