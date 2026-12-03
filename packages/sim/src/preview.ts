import { chooseTarget, nextHops, type SimState } from './sim';
import type { NodeId, LinkId, TargetProfile } from './types';

export interface PreviewPath {
  profile: TargetProfile;
  /** Directed hops on any equal-cost path the profile's units could take (node ids). */
  edges: { from: NodeId; to: NodeId; link: LinkId }[];
  targetNodes: NodeId[];
  targetLinks: LinkId[];
  /** Firewalls traversed (not targeted) along the paths. */
  firewalls: NodeId[];
}

export const PREVIEW_PROFILES: TargetProfile[] = ['any', 'firewall_then_any', 'spof_link'];

/**
 * Route Preview ("show ip route"): replays target selection + next-hop forwarding from `from`
 * without mutating state (M0 spec §7.10). Follows every ECMP branch when ECMP is on.
 */
export function previewProfile(s: SimState, fromId: NodeId, profile: TargetProfile): PreviewPath {
  const w = s.world;
  const out: PreviewPath = { profile, edges: [], targetNodes: [], targetLinks: [], firewalls: [] };
  const start = w.idx.get(fromId);
  if (start === undefined) return out;
  const visited = new Set<number>([start]);
  const queue = [start];
  const edgeKeys = new Set<string>();
  const tn = new Set<number>();
  const tl = new Set<number>();
  const fws = new Set<number>();
  for (let qi = 0; qi < queue.length && qi < 500; qi++) {
    const u = queue[qi];
    const t = chooseTarget(s, profile, u, -1);
    if (t.node < 0 && t.link < 0) continue;
    if (t.node === u) {
      tn.add(w.ids[u]);
      continue;
    }
    if (w.fw[u] && u !== start) fws.add(w.ids[u]);
    if (t.link >= 0 && t.approach === u) {
      tl.add(w.links[t.link].id);
      continue;
    }
    const dest = t.node >= 0 ? t.node : t.approach;
    let hops = nextHops(s, u, dest);
    if (!w.ecmp) hops = hops.slice(0, 1);
    for (const h of hops) {
      const key = `${u}>${h.node}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        out.edges.push({ from: w.ids[u], to: w.ids[h.node], link: w.links[h.link].id });
      }
      if (!visited.has(h.node)) {
        visited.add(h.node);
        queue.push(h.node);
      }
    }
  }
  out.targetNodes = [...tn];
  out.targetLinks = [...tl];
  out.firewalls = [...fws];
  return out;
}

export function previewPaths(s: SimState, fromId: NodeId): PreviewPath[] {
  return PREVIEW_PROFILES.map((p) => previewProfile(s, fromId, p));
}
