import type { NodeKind } from '@peeringwar/sim';

/**
 * Raid building labels without overlaps. Dense networks (the bonus networks, Backbone) put
 * buildings 2–3 tiles apart, so "Rate Limiter 32" ran into "Router 10". Labels are placed greedily
 * by importance; each tries below, above, right, then left of its building, avoiding every
 * building and every label already placed. One that fits nowhere is hidden (hovering a building
 * always shows its name). Pure: world units in, positions out.
 */
export interface LabelItem {
  id: number;
  kind: NodeKind;
  cx: number;
  cy: number;
  /** Building size (world units). */
  s: number;
  text: string;
  /** Font size in world units (screen size ÷ camera scale). */
  size: number;
}
export interface LabelSpot {
  x: number;
  y: number;
  anchor: [number, number];
}
/** A box that labels must avoid (e.g. a firewall's rule label). */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const PRIORITY: Record<NodeKind, number> = { border: 0, noc: 1, firewall: 2, ids: 3, ratelimiter: 4, dns: 5, vault: 6, hub: 7, router: 8 };
/** Rough text width for Host Grotesk at weight 500, per character, as a share of the font size. */
const CHAR_W = 0.56;

const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export function layoutLabels(items: LabelItem[], avoid: Box[] = []): Map<number, LabelSpot | null> {
  const placed: Box[] = [...avoid];
  // Buildings are obstacles too (a little smaller than their footprint: their art is inset).
  for (const n of items) placed.push({ x0: n.cx - n.s * 0.36, y0: n.cy - n.s * 0.36, x1: n.cx + n.s * 0.36, y1: n.cy + n.s * 0.36 });
  const out = new Map<number, LabelSpot | null>();
  const order = [...items].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || a.id - b.id);
  for (const n of order) {
    const w = n.text.length * n.size * CHAR_W;
    const h = n.size * 1.25;
    const gap = n.size * 0.3;
    const cands: { spot: LabelSpot; box: Box }[] = [
      { spot: { x: n.cx, y: n.cy + n.s * 0.8 + gap, anchor: [0.5, 0] }, box: { x0: n.cx - w / 2, y0: n.cy + n.s * 0.8 + gap, x1: n.cx + w / 2, y1: n.cy + n.s * 0.8 + gap + h } },
      { spot: { x: n.cx, y: n.cy - n.s * 0.8 - gap, anchor: [0.5, 1] }, box: { x0: n.cx - w / 2, y0: n.cy - n.s * 0.8 - gap - h, x1: n.cx + w / 2, y1: n.cy - n.s * 0.8 - gap } },
      { spot: { x: n.cx + n.s * 0.6 + gap, y: n.cy, anchor: [0, 0.5] }, box: { x0: n.cx + n.s * 0.6 + gap, y0: n.cy - h / 2, x1: n.cx + n.s * 0.6 + gap + w, y1: n.cy + h / 2 } },
      { spot: { x: n.cx - n.s * 0.6 - gap, y: n.cy, anchor: [1, 0.5] }, box: { x0: n.cx - n.s * 0.6 - gap - w, y0: n.cy - h / 2, x1: n.cx - n.s * 0.6 - gap, y1: n.cy + h / 2 } },
    ];
    const free = cands.find((c) => !placed.some((p) => hit(c.box, p)));
    if (free) {
      placed.push(free.box);
      out.set(n.id, free.spot);
    } else out.set(n.id, null);
  }
  return out;
}
