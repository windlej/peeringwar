import { chooseTarget, createRaid, destroyForPreview, nextHops, type SimState } from './sim';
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

/** The editor's Route Preview profiles (the three M0 payloads). */
export const PREVIEW_PROFILES: TargetProfile[] = ['any', 'firewall_then_any', 'spof_link'];
/** Every targeting profile, in payload order (ping, syn, amp, http, slowloris, frag). */
export const ALL_PROFILES: TargetProfile[] = ['any', 'firewall_then_any', 'spof_link', 'hub_dns_storage', 'attach_defense', 'defense_then_any'];

/**
 * Run `fn` as if link `linkId` had OSPF cost `cost` (the LSA Injection preview: "where would the
 * squads go if I cast this?"). Read-only: the cost and the SPF row cache are restored afterwards,
 * and rows computed under the trial cost are thrown away.
 */
export function withLinkCost<T>(s: SimState, linkId: LinkId, cost: number, fn: () => T): T {
  const li = s.world.linkIdx.get(linkId);
  if (li === undefined) return fn();
  const L = s.world.links[li];
  const prevCost = L.cost;
  const prevRows = s.rows;
  L.cost = cost;
  s.rows = new Array(s.world.n);
  try {
    return fn();
  } finally {
    L.cost = prevCost;
    s.rows = prevRows;
  }
}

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

export function previewPaths(s: SimState, fromId: NodeId, profiles: TargetProfile[] = PREVIEW_PROFILES): PreviewPath[] {
  return profiles.map((p) => previewProfile(s, fromId, p));
}

export interface ChainStep {
  /** The building targeted at this step (id). */
  node: NodeId;
  /** 'service' (weighted, not a router/firewall/border), 'infra' (router or firewall), or 'border'. */
  tier: 'service' | 'infra' | 'border';
  /** Firewalls the squads pass through (not target) on the way to this step. */
  via: NodeId[];
}

/**
 * Route chain ("where does this door lead?"): the order in which squads sent into `fromId` pick
 * their targets *if every target falls*. Same targeting rule and next-hop forwarding as the live
 * sim (`chooseTarget`, `nextHops`), replayed on a private fresh copy of the raid: each target is
 * marked destroyed (cables converged down) and the next one is chosen from the door again, exactly
 * as a fresh squad sent there would choose. Read-only: `s` is never touched.
 *
 * What it cannot know (and the UI says so): whether squads survive defenses, hidden firewall rules
 * that stop them at a gate, and buildings that go dark by being cut off rather than destroyed.
 * Only for node-targeting profiles ('any', 'firewall_then_any'); 'spof_link' returns [].
 */
export function previewChain(s: SimState, fromId: NodeId, profile: TargetProfile = 'any', max = 64): ChainStep[] {
  if (profile === 'spof_link') return [];
  const c = createRaid(s.setup, s.bal);
  const w = c.world;
  const start = w.idx.get(fromId);
  if (start === undefined) return [];
  const at = start;
  const out: ChainStep[] = [];
  for (let k = 0; k < max; k++) {
    const t = chooseTarget(c, profile, at, -1);
    if (t.node < 0) break;
    const via: NodeId[] = [];
    let u = at;
    for (let hop = 0; hop < 128 && u !== t.node; hop++) {
      const h = nextHops(c, u, t.node);
      if (!h.length) break;
      u = h[0].node;
      if (u !== t.node && w.fw[u] && !via.includes(w.ids[u])) via.push(w.ids[u]);
    }
    const kind = w.kind[t.node];
    const tier = kind === 'border' ? 'border' : kind === 'router' || kind === 'firewall' ? 'infra' : 'service';
    out.push({ node: w.ids[t.node], tier, via });
    destroyForPreview(c, t.node);
    if (t.node === start) break; // the door itself fell: nothing more comes in here
  }
  return out;
}
