/**
 * Pure helpers for raid feedback: player-facing names for buildings and cables, the
 * Route Preview legend, toast dedupe/debounce, and entry-cable overlap (jam) detection.
 * No game state here, so it is unit-tested directly (apps/client/test/raidToasts.test.ts).
 */
import { CLASS_CODE, createRaid, m0Balance, step } from '@peeringwar/sim';
import type { AttackClass, Balance, Layout, NodeKind, PayloadKind, PreviewPath, SimEvent, SimState, TargetProfile } from '@peeringwar/sim';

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

/**
 * Canonical short cable label: "Border Router 2 → Router 10". A Border Router end is named first
 * (that is the way squads come in); otherwise the cable's own a → b order. Prose form:
 * "the cable from Border Router 2 to Router 10" (see `cableFromTo`).
 */
export function cableLabel(layout: Layout, id: number): string {
  const ends = cableEnds(layout, id);
  return ends ? `${nodeName(layout, ends[0])} → ${nodeName(layout, ends[1])}` : 'a cable';
}

/** "the cable from Border Router 2 to Router 10" (same end order as `cableLabel`). */
export function cableFromTo(layout: Layout, id: number): string {
  const ends = cableEnds(layout, id);
  return ends ? `the cable from ${nodeName(layout, ends[0])} to ${nodeName(layout, ends[1])}` : 'a cable';
}

function cableEnds(layout: Layout, id: number): [number, number] | null {
  const l = layout.links.find((x) => x.id === id);
  if (!l) return null;
  const isBorder = (n: number) => layout.nodes.some((x) => x.id === n && x.kind === 'border');
  return isBorder(l.b) && !isBorder(l.a) ? [l.b, l.a] : [l.a, l.b];
}

/** True when the cable touches a Border Router (the squads' entry cable). */
export function isEntryCable(layout: Layout, id: number): boolean {
  const l = layout.links.find((x) => x.id === id);
  if (!l) return false;
  return layout.nodes.some((n) => n.kind === 'border' && (n.id === l.a || n.id === l.b));
}

export const PROFILE_SHORT: Record<TargetProfile, string> = {
  any: 'Ping', firewall_then_any: 'SYN', spof_link: 'Amp', hub_dns_storage: 'HTTP', attach_defense: 'Slowloris', defense_then_any: 'Frag',
};
export const PAYLOAD_PROFILE: Record<PayloadKind, TargetProfile> = {
  ping: 'any', syn: 'firewall_then_any', amp: 'spof_link', http: 'hub_dns_storage', slowloris: 'attach_defense', frag: 'defense_then_any',
};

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

/**
 * How many ticks one Ping squad, sent alone, spends on a border's entry cable: measured by running
 * the real sim on this layout (one squad, nothing else), so cable length, tier, rate-limiter slow
 * and forwarding delay all count. Porch Light's copper entry measures 21 ticks: one squad keeps that
 * cable saturated for about that long, which is normal pacing, not a jam. Memoized per layout.
 */
const passMemo = new WeakMap<Layout, Map<number, number>>();
export function squadPassTicks(layout: Layout, border: number, bal: Balance = m0Balance): number {
  let byBorder = passMemo.get(layout);
  if (!byBorder) passMemo.set(layout, (byBorder = new Map()));
  const hit = byBorder.get(border);
  if (hit !== undefined) return hit;
  const entry = new Set(layout.links.filter((l) => l.a === border || l.b === border).map((l) => l.id));
  // Fallback (layout the sim refuses): a full-length copper cable at Ping speed.
  let pass = Math.ceil(bal.linkTiers.copper.maxLength / bal.payloads.ping.speed);
  try {
    const s = createRaid({ simVersion: 'pass', balanceVersion: bal.version, layout, army: { ping: 1 }, seed: 1 }, bal);
    const linkId = s.world.links.map((l) => l.id);
    let first = -1;
    let last = -1;
    for (let t = 0; t < 200 && !s.ended; t++) {
      step(s, t === 0 ? [{ tick: 0, kind: 'deploy', payload: 'ping', border }] : []);
      const on = s.units.some((u) => u.hp > 0 && u.pos.at === 'link' && entry.has(linkId[u.pos.link]));
      if (on) {
        if (first < 0) first = t;
        last = t;
      } else if (first >= 0) break;
    }
    if (first >= 0) pass = last - first + 1;
  } catch {
    /* keep the fallback */
  }
  byBorder.set(border, pass);
  return pass;
}

/**
 * Squads sent to one border closer together than this ride its entry cable as one clump: the
 * next squad arrives while the previous one still has most (3/4) of its own pass ahead of it.
 * That is a rush. Anything wider (a Ping a second, about 10 ticks, on a ~21-tick pass) is pacing,
 * even though the cable stays saturated between squads. Derived from the measured pass, so a
 * longer or slower entry cable allows proportionally slower clicks before it counts.
 */
export function clumpTicks(pass: number): number {
  return Math.max(1, Math.floor(pass / 4));
}

/** Squads that clumped on an entry cable that then jammed. */
export interface Overlap {
  link: number;
  border: number;
  /** When the clumped squad was sent. */
  tick: number;
}

/**
 * The one rule for "your squads overlapped and jammed the entry cable", shared by the live toast
 * (game.ts) and the result postmortem (postmortem.ts) so the two never disagree. Feed it sim events
 * in order. A Ping squad sent to a border within `clumpTicks` of the previous squad there (or two
 * on one tick) is a clump; it is reported once that border's entry cable is saturated. One squad
 * alone, or squads paced a second apart, never report however long the cable stays saturated.
 */
export class OverlapDetector {
  private squadUnits: number;
  private units = new Map<number, { tick: number; n: number }>(); // border -> ping units spawned this tick
  private lastSquad = new Map<number, number>(); // border -> tick of the previous squad
  private pending = new Map<number, number>(); // border -> tick of a clumped squad not yet reported
  private saturated = new Map<number, number>(); // saturated entry link -> its border
  private reported = new Set<number>(); // borders already reported this saturation episode
  constructor(private layout: Layout, private bal: Balance = m0Balance) {
    this.squadUnits = bal.payloads.ping.squad;
  }
  private borderOf(link: number): number | null {
    const l = this.layout.links.find((x) => x.id === link);
    if (!l) return null;
    const isBorder = (id: number) => this.layout.nodes.some((n) => n.id === id && n.kind === 'border');
    return isBorder(l.a) ? l.a : isBorder(l.b) ? l.b : null;
  }
  private fire(border: number, link: number, now: number): Overlap | null {
    const tick = this.pending.get(border);
    if (tick === undefined || this.reported.has(border)) return null;
    this.pending.delete(border);
    // A clump whose squads already passed without jamming anything is old news.
    if (now - tick > squadPassTicks(this.layout, border, this.bal)) return null;
    this.reported.add(border);
    return { link, border, tick };
  }
  /** Returns an Overlap the moment one is confirmed (once per border per saturation episode). */
  push(tick: number, e: SimEvent): Overlap | null {
    if (e.t === 'spawn' && e.kind === 'ping') {
      const b = e.border;
      const cur = this.units.get(b);
      const n = cur && cur.tick === tick ? cur.n + 1 : 1;
      this.units.set(b, { tick, n });
      if ((n - 1) % this.squadUnits !== 0) return null; // not the first unit of a new squad
      const prev = this.lastSquad.get(b);
      this.lastSquad.set(b, tick);
      const pass = squadPassTicks(this.layout, b, this.bal);
      const pend = this.pending.get(b);
      if (prev !== undefined && tick - prev < clumpTicks(pass) && (pend === undefined || tick - pend > pass)) this.pending.set(b, tick);
      for (const [link, lb] of this.saturated) if (lb === b) return this.fire(b, link, tick);
    } else if (e.t === 'linkSaturated') {
      const b = this.borderOf(e.link);
      if (b === null) return null;
      this.saturated.set(e.link, b);
      return this.fire(b, e.link, tick);
    } else if (e.t === 'linkCleared') {
      const b = this.saturated.get(e.link);
      this.saturated.delete(e.link);
      if (b !== undefined && ![...this.saturated.values()].includes(b)) this.reported.delete(b);
    }
    return null;
  }
}

/** The toast text for a jammed cable (an `OverlapDetector` hit): says why, and what to do next. */
export function jamText(layout: Layout, link: number): string {
  return isEntryCable(layout, link)
    ? 'Entry cable jammed: those Pings went in together. Pace them about a second apart.'
    : `${cableName(layout, link)} jammed: wait for it to clear.`;
}

// ------------------------------------------------------------ Failure toasts that explain why

const CLASS_NAME: Record<AttackClass, string> = { volumetric: 'Volumetric', protocol: 'Protocol', application: 'Application', intrusion: 'Intrusion' };
const PLURAL: Record<PayloadKind, string> = { ping: 'Pings', syn: 'SYN Floods', amp: 'Amplifiers', http: 'HTTP Floods', slowloris: 'Slowloris', frag: 'Frag Storms' };

/**
 * A squad stopped at a gate by its rules: "Firewall 20 denies Volumetric: send a SYN first".
 * The fix named is the one the army has: a SYN Flood breaks the gate, a Frag Storm walks through.
 */
export function deniedText(layout: Layout, fwId: number, cls: AttackClass, payload: PayloadKind, have: readonly PayloadKind[]): string {
  const head = `${nodeName(layout, fwId)} denies ${CLASS_NAME[cls]}`;
  if (payload !== 'syn' && have.includes('syn')) return `${head}: send a SYN first`;
  if (payload !== 'frag' && have.includes('frag')) return `${head}: a Frag Storm walks through it`;
  return `${head}: your ${PLURAL[payload]} attack the gate instead. Try another Border Router`;
}

/** A swamped fail-closed gate stopping everything: say why, and that pacing is the fix. */
export function failClosedText(layout: Layout, fwId: number, have: readonly PayloadKind[]): string {
  const tail = have.includes('frag') ? ' Frag Storms still walk through.' : ' Send squads further apart.';
  return `${nodeName(layout, fwId)} is swamped and fails closed: nothing passes until it recovers.${tail}`;
}

/** A Slowloris holding a defense open. */
export function slowlorisText(layout: Layout, defId: number, kind: NodeKind, fireRatePct = 40): string {
  const down = 100 - fireRatePct;
  return kind === 'ratelimiter'
    ? `Slowloris attached to ${nodeName(layout, defId)}: its aura does ${down}% less damage`
    : `Slowloris attached to ${nodeName(layout, defId)}: its fire rate is down ${down}%`;
}

/** A Frag Storm passing a gate that stops other squads. */
export function fragPassText(layout: Layout, fwId: number, why: 'deny' | 'closed'): string {
  return why === 'closed'
    ? `Frag Storm walked through ${nodeName(layout, fwId)} while it was swamped and failing closed`
    : `Frag Storm walked through ${nodeName(layout, fwId)}: its rules deny Protocol, and Frags ignore them`;
}

/**
 * What to do about a defense that keeps destroying squads, appended to its milestone toast:
 * " Go around it, or send squads closer together." Empty when there's nothing better to say.
 */
export function defenseAdvice(kind: NodeKind | undefined, payload: PayloadKind, have: readonly PayloadKind[]): string {
  if (kind === 'ratelimiter') {
    if (payload !== 'http' && have.includes('http')) return ' HTTP Floods take half damage from it.';
    if (payload !== 'slowloris' && have.includes('slowloris')) return ' A Slowloris holds it open.';
    return ' Go around it, or go big: send squads closer together.';
  }
  if (kind === 'ids') {
    if (payload !== 'slowloris' && have.includes('slowloris')) return ' A Slowloris holds it open so it fires 60% slower.';
    if (payload !== 'frag' && have.includes('frag')) return ' Frag Storms hunt sensors.';
  }
  return '';
}

export interface FeedbackToast {
  key: string;
  text: string;
  tone: 'bad' | 'info';
  icon: PayloadKind;
}

/**
 * Reads the units once per tick and says, once per raid for each gate or defense, why squads are
 * stuck or what an attack just did: denied at a gate, stopped by a swamped fail-closed gate, a
 * Slowloris attached, a Frag Storm through a gate. Pure over the sim state; one per raid session.
 */
export class RaidFeedback {
  private said = new Set<string>();
  constructor(private layout: Layout) {}
  scan(s: SimState, have: readonly PayloadKind[]): FeedbackToast[] {
    const w = s.world;
    const out: FeedbackToast[] = [];
    const say = (t: FeedbackToast) => {
      if (this.said.has(t.key)) return;
      this.said.add(t.key);
      out.push(t);
    };
    for (const u of s.units) {
      if (u.hp <= 0 || u.pos.at !== 'node') continue;
      const n = u.pos.node;
      const id = w.ids[n];
      const fw = w.fw[n];
      if (fw && s.nodes[n].alive) {
        const swamped = s.nodes[n].fwOverloadedUntil > s.tick;
        if (u.mode === 'blocked') {
          if (swamped && fw.failClosed) say({ key: `closed${id}`, text: failClosedText(this.layout, id, have), tone: 'bad', icon: u.kind });
          else if (u.kind !== 'syn') {
            const cls = s.bal.payloads[u.kind].class as AttackClass;
            if (fw.deny[CLASS_CODE[cls]]) say({ key: `deny${id}:${cls}`, text: deniedText(this.layout, id, cls, u.kind, have), tone: 'bad', icon: u.kind });
          }
        } else if (u.kind === 'frag' && u.mode === 'forwarding') {
          const why = swamped && fw.failClosed ? 'closed' : fw.deny[CLASS_CODE.protocol] ? 'deny' : null;
          if (why) say({ key: `frag${id}`, text: fragPassText(this.layout, id, why), tone: 'info', icon: 'frag' });
        }
      }
      if (u.kind === 'slowloris' && u.mode === 'attacking' && u.targetNode === n && (w.kind[n] === 'ids' || w.kind[n] === 'ratelimiter') && s.nodes[n].alive) {
        const pct = (s.bal.payloads.slowloris as { fireRatePct?: number }).fireRatePct ?? 40;
        say({ key: `slow${id}`, text: slowlorisText(this.layout, id, w.kind[n], pct), tone: 'info', icon: 'slowloris' });
      }
    }
    return out;
  }
}

/** localStorage key marking a raid whose attack started but has not ended. */
export const RAID_MARKER = 'pw.raidInProgress';
