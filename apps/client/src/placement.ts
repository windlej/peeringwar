import type { Layout, NodeKind } from '@peeringwar/sim';

/** What placement checks need to know beyond the layout itself. */
export interface PlaceRules {
  mapTiles: number;
  size: (kind: NodeKind) => number;
  name: (kind: NodeKind) => string;
  /** How many of `kind` this Core allows (omit to skip the cap check). */
  cap?: number;
  /** Credits to build one, and credits on hand (omit to skip the cost check). */
  cost?: number;
  credits?: number;
  /** A node to ignore when checking overlaps (the one being moved). */
  ignoreId?: number;
}

/**
 * Why a `kind` footprint can't go at tile (x, y), in a few words for a toast or the ghost label,
 * or null if it can. Checks, in order: the Core's cap, the lot's edge, other buildings, credits.
 */
export function placementRefusal(layout: Layout, kind: NodeKind, x: number, y: number, rules: PlaceRules): string | null {
  const name = rules.name(kind);
  if (rules.cap !== undefined) {
    if (rules.cap <= 0) return `${name} unlocks at a higher Core`;
    const have = layout.nodes.filter((n) => n.kind === kind).length;
    if (have >= rules.cap) return `${name} limit reached (${rules.cap} at this Core)`;
  }
  const s = rules.size(kind);
  if (x < 0 || y < 0 || x + s > rules.mapTiles || y + s > rules.mapTiles) return 'Outside the lot';
  const hit = layout.nodes.find((n) => {
    if (n.id === rules.ignoreId) return false;
    const ns = rules.size(n.kind);
    return x < n.x + ns && n.x < x + s && y < n.y + ns && n.y < y + s;
  });
  if (hit) return hit.kind === 'noc' ? 'Overlaps the NOC' : `Overlaps ${rules.name(hit.kind)} ${hit.id}`;
  if (rules.cost !== undefined && rules.credits !== undefined && rules.cost > rules.credits) return `Needs ₵${rules.cost}`;
  return null;
}

/** True when `id` is the network's only NOC: selling it needs a second look. */
export function isOnlyNoc(layout: Layout, id: number): boolean {
  const nocs = layout.nodes.filter((n) => n.kind === 'noc');
  return nocs.length === 1 && nocs[0].id === id;
}

/**
 * Toast debouncer: the same refusal repeated within `ms` (a drag, or clicking again and again)
 * is shown once. Returns whether to show `text` now, and records it if so.
 */
export function makeRefusalGate(ms = 1500) {
  let last: { text: string; at: number } | null = null;
  return (text: string, now: number): boolean => {
    if (last && last.text === text && now - last.at < ms) return false;
    last = { text, at: now };
    return true;
  };
}
