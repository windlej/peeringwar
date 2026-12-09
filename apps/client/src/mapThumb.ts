import { SIM_VERSION, createRaid, m0Balance, previewPaths, type Layout } from '@peeringwar/sim';
import type { ArtOpts, Loop } from './nightArt';

/**
 * Map card thumbnails in the "Lights on" look (nightArt.ts draws them). Three states:
 * - `locked`: every building dark (the card adds the lock and "Unlocks at Core N");
 * - `lit`: your-colour lights, still (not yet 3-starred);
 * - `raid`: a 3★ network replays a tiny raid on a loop: cold packets come in along the real Ping
 *   routes, the lights go out nearest the doors first, then everything comes back on.
 * Pure apart from running the sim's route preview; memoized per layout.
 */
export type ThumbState = 'locked' | 'lit' | 'raid';

/** Seconds per loop, and the calm (no new traffic, lights out) at its end. */
export const THUMB_PERIOD = 9;
export const THUMB_CALM: [number, number] = [5.2, THUMB_PERIOD];

/** The route a Ping swarm walks from `border` (the sim's own preview), as node ids from the door on. */
export function pingRoute(layout: Layout, border: number): number[] {
  const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army: {}, seed: 1 }, m0Balance);
  const p = previewPaths(s, border, ['any'])[0];
  const path = [border];
  if (!p) return path;
  for (let i = 0; i < 24; i++) {
    const e = p.edges.find((x) => x.from === path[path.length - 1] && !path.includes(x.to));
    if (!e) break;
    path.push(e.to);
  }
  return path;
}

/** Cable hops from the nearest Border Router to every building (unreachable ones get the max + 1). */
export function hopsFromBorders(layout: Layout): Map<number, number> {
  const adj = new Map<number, number[]>(layout.nodes.map((n) => [n.id, []]));
  for (const l of layout.links) {
    adj.get(l.a)?.push(l.b);
    adj.get(l.b)?.push(l.a);
  }
  const hops = new Map<number, number>();
  let queue = layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
  for (const id of queue) hops.set(id, 0);
  for (let d = 1; queue.length; d++) {
    const next: number[] = [];
    for (const id of queue) for (const m of adj.get(id) ?? []) if (!hops.has(m)) { hops.set(m, d); next.push(m); }
    queue = next;
  }
  const max = Math.max(0, ...hops.values());
  for (const n of layout.nodes) if (!hops.has(n.id)) hops.set(n.id, max + 1);
  return hops;
}

/**
 * The 3★ loop: everything relights at the start (a slight ripple out from the doors), traffic runs,
 * and buildings go dark nearest the doors first, all before the calm. The still frame (reduced
 * motion) is the blackout, which is what three stars means.
 */
export function thumbLoop(layout: Layout): Loop {
  const hops = hopsFromBorders(layout);
  const max = Math.max(1, ...hops.values());
  const nodes = layout.nodes.map((n) => {
    const d = (hops.get(n.id) ?? max) / max;
    return { id: n.id, on: +(0.1 + 0.4 * d).toFixed(2), off: +(2.6 + 2.4 * d).toFixed(2), flicker: n.kind === 'firewall' };
  });
  return { period: THUMB_PERIOD, calm: THUMB_CALM, nodes };
}

const cache = new Map<string, ArtOpts>();

/** nightArt options for a Map card. `key` names the network (the cache key); `seed` varies the stars and homes. */
export function thumbOpts(key: string, layout: Layout, state: ThumbState, seed: number): ArtOpts {
  const id = `${key}:${state}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const base: ArtOpts = { seed, homes: 26, costs: false };
  let o: ArtOpts = base;
  if (state === 'locked') o = { ...base, dark: new Set(layout.nodes.map((n) => n.id)), homes: 0, haze: 0 };
  if (state === 'raid') {
    const borders = layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
    const attacks = borders.map((b) => ({ path: pingRoute(layout, b), units: 3 })).filter((a) => a.path.length > 1);
    o = { ...base, attacks, packet: 0.9, dark: new Set(layout.nodes.map((n) => n.id)), loop: thumbLoop(layout) };
  }
  cache.set(id, o);
  return o;
}
