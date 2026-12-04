/**
 * Pure helpers for raid feedback: player-facing names for buildings and cables, the
 * Route Preview legend, toast dedupe/debounce, and sustained-jam detection.
 * No game state here, so it is unit-tested directly (apps/client/test/raidToasts.test.ts).
 */
import type { Layout, NodeKind, PayloadKind, PreviewPath, TargetProfile } from '@peeringwar/sim';

const KIND: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};

/** "NOC" (there is only one), otherwise "Router 3". */
export function nodeName(layout: Layout, id: number): string {
  const n = layout.nodes.find((x) => x.id === id);
  if (!n) return `building ${id}`;
  return n.kind === 'noc' ? 'NOC' : `${KIND[n.kind]} ${n.id}`;
}

/** "NOC–Router 3 cable", named by its endpoints rather than its internal id. */
export function cableName(layout: Layout, id: number): string {
  const l = layout.links.find((x) => x.id === id);
  return l ? `${nodeName(layout, l.a)}–${nodeName(layout, l.b)} cable` : 'a cable';
}

/** True when the cable touches a Border Router (the squads' entry cable). */
export function isEntryCable(layout: Layout, id: number): boolean {
  const l = layout.links.find((x) => x.id === id);
  if (!l) return false;
  return layout.nodes.some((n) => n.kind === 'border' && (n.id === l.a || n.id === l.b));
}

export const PROFILE_SHORT: Record<TargetProfile, string> = { any: 'Ping', firewall_then_any: 'SYN', spof_link: 'Amp' };
export const PAYLOAD_PROFILE: Record<PayloadKind, TargetProfile> = { ping: 'any', syn: 'firewall_then_any', amp: 'spof_link' };

/** Where a previewed payload ends up: "NOC", "Firewall 21, Router 3", "NOC–Router 3 cable", or "no target". */
export function previewTarget(layout: Layout, p: Pick<PreviewPath, 'targetNodes' | 'targetLinks'>): string {
  if (p.targetNodes.length) return p.targetNodes.map((id) => nodeName(layout, id)).join(', ');
  if (p.targetLinks.length) return p.targetLinks.map((id) => cableName(layout, id)).join(', ');
  return 'no target';
}

/** One Route Preview legend line: "Ping → NOC". */
export function previewLine(layout: Layout, p: PreviewPath): string {
  return `${PROFILE_SHORT[p.profile]} → ${previewTarget(layout, p)}`;
}

export interface ToastLike {
  id: number;
  text: string;
  tone: string;
  at: number;
}

/**
 * Add a toast without stacking duplicates: if the same text is already showing, refresh it
 * (moved to the newest slot, timer restarted) instead of adding a second copy. Keeps at most `max`.
 */
export function mergeToast<T extends ToastLike>(list: T[], next: T, max = 6): T[] {
  const out = list.filter((t) => t.text !== next.text);
  out.push(next);
  return out.length > max ? out.slice(out.length - max) : out;
}

/**
 * Debounce by key: a key that fired less than `windowMs` ago stays quiet.
 * Returns true (and records `now`) when the toast should show.
 */
export class ToastGate {
  private last = new Map<string, number>();
  constructor(private windowMs = 3000) {}
  allow(key: string, now: number): boolean {
    const prev = this.last.get(key);
    if (prev !== undefined && now - prev < this.windowMs) return false;
    this.last.set(key, now);
    return true;
  }
}

/** Ticks a cable must stay saturated before it counts as jammed (1.5 s at 100 ms ticks). */
export const JAM_TICKS = 15;

/**
 * Sustained-saturation detector. A single squad briefly saturating copper is normal pacing
 * and stays silent; a cable saturated for `JAM_TICKS` straight ticks is reported once per episode.
 */
export class JamTracker {
  private since = new Map<number, number>();
  private reported = new Set<number>();
  constructor(private ticks = JAM_TICKS) {}
  saturated(link: number, tick: number) {
    if (!this.since.has(link)) this.since.set(link, tick);
  }
  cleared(link: number) {
    this.since.delete(link);
    this.reported.delete(link);
  }
  /** Links that have just crossed the jam threshold at `tick` (each reported once per episode). */
  due(tick: number): number[] {
    const out: number[] = [];
    for (const [link, from] of this.since) {
      if (!this.reported.has(link) && tick - from >= this.ticks) {
        this.reported.add(link);
        out.push(link);
      }
    }
    return out;
  }
}

/** The toast text for a jammed cable. */
export function jamText(layout: Layout, link: number): string {
  return isEntryCable(layout, link) ? 'Entry cable jammed: wait for it to clear.' : `${cableName(layout, link)} jammed: wait for it to clear.`;
}

/** localStorage key marking a raid whose attack started but has not ended. */
export const RAID_MARKER = 'pw.raidInProgress';
