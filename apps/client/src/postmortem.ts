import {
  createRaid,
  indexInputs,
  m0Balance,
  step,
  type Input,
  type Layout,
  type NodeKind,
  type PayloadKind,
  type RaidResult,
  type RaidSetup,
  type SimEvent,
} from '@peeringwar/sim';
import { OverlapDetector, type Overlap } from './raidToasts';

/** A sim event, stamped with the tick it happened on. */
export interface RaidEvent {
  tick: number;
  e: SimEvent;
}

const KIND: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};
const PAY_NOUN: Record<PayloadKind, string> = { ping: 'pings', syn: 'SYN floods', amp: 'amplifiers' };

function nodeName(layout: Layout, id: number): string {
  const n = layout.nodes.find((x) => x.id === id);
  return n ? `${KIND[n.kind]} ${n.id}` : `building ${id}`;
}
function cableName(layout: Layout, id: number): string {
  const l = layout.links.find((x) => x.id === id);
  return l ? `the cable from ${nodeName(layout, l.a)} to ${nodeName(layout, l.b)}` : `cable ${id}`;
}

/** Re-run a raid deterministically and collect every event with its tick. */
export function raidEvents(setup: RaidSetup, inputs: Input[]): RaidEvent[] {
  const s = createRaid(setup, m0Balance);
  const byTick = indexInputs(inputs);
  const out: RaidEvent[] = [];
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    for (const e of s.events) out.push({ tick: s.tick, e });
  }
  return out;
}

/**
 * The cables Amplifiers cut: links an Amplifier parked on while that link was saturated (down).
 * Amplifiers deal no damage, so the result table shows this instead of a misleading "0 dmg".
 */
export function ampCutLinks(setup: RaidSetup, inputs: Input[]): number[] {
  const s = createRaid(setup, m0Balance);
  const byTick = indexInputs(inputs);
  const cut = new Set<number>();
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    for (const u of s.units) {
      if (u.kind !== 'amp' || u.hp <= 0 || u.mode !== 'parked' || u.pos.at !== 'link') continue;
      if (s.links[u.pos.link].saturated) cut.add(s.world.links[u.pos.link].id);
    }
  }
  return [...cut];
}

/** The Attackers-table cell for a payload: its damage, or for Amplifiers what they cut. */
export function attackerEffect(kind: PayloadKind, damageDealt: number, ampCuts: number): string {
  if (kind === 'amp' && damageDealt === 0) return ampCuts === 0 ? 'cut no cables' : `cut ${ampCuts} cable${ampCuts === 1 ? '' : 's'}`;
  return `${fmtDamage(damageDealt)} dmg`;
}

// ------------------------------------------------------------ stars

/** The three star conditions, in slot order: slot 1 is half dark, 2 the NOC, 3 everything. */
export interface StarSet {
  sev3: boolean;
  sev2: boolean;
  sev1: boolean;
}
export const STAR_SLOTS = [
  { key: 'sev3', label: 'half dark' },
  { key: 'sev2', label: 'NOC dark' },
  { key: 'sev1', label: 'all dark' },
] as const;

/** Which slots are lit. Each slot shows its own condition, never "the first n". */
export function starSlots(s: StarSet): boolean[] {
  return STAR_SLOTS.map((x) => s[x.key]);
}

/** "1 of 3 stars: NOC dark" for screen readers. */
export function starsLabel(s: StarSet): string {
  const met = STAR_SLOTS.filter((x) => s[x.key]).map((x) => x.label);
  return `${met.length} of 3 stars${met.length ? `: ${met.join(', ')}` : ''}`;
}

// ------------------------------------------------------------ postmortem

export type Voice = 'attacker' | 'defender';

export interface PostmortemOpts {
  /** 'defender' for raids on your own network (overnight, test attacks). Default 'attacker'. */
  voice?: Voice;
  /** The result's per-defense stats; preferred over event counts so text and table agree. */
  defenses?: RaidResult['perDefense'];
  stars?: StarSet;
  outageBp?: number;
}

export interface Postmortem {
  /** Up to three plain sentences: what broke, any entry-cable jam, the top defense. */
  cause: string[];
  /** One "Try next: …" sentence, or null when there is nothing useful to suggest. */
  tryNext: string | null;
}

/** Squads that clumped on an entry cable that then jammed (same rule as the live toast). */
export type { Overlap };

const fmtTicks = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 1364400 → "1.4M", 12000 → "12k". */
export function fmtDamage(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}

function isEntry(layout: Layout, linkId: number): number | null {
  const l = layout.links.find((x) => x.id === linkId);
  if (!l) return null;
  const kind = (id: number) => layout.nodes.find((n) => n.id === id)?.kind;
  return kind(l.a) === 'border' ? l.a : kind(l.b) === 'border' ? l.b : null;
}

/**
 * Did ping squads overlap on an entry cable? One squad saturating a copper entry cable is
 * intended, and so is a Ping a second; the mistake is sending squads in at one border so close
 * together that they ride the cable as one clump (see `OverlapDetector` in raidToasts.ts, which the
 * live "Entry cable jammed" toast uses too). Read from events alone (spawns and saturation changes).
 */
export function entryOverlap(events: RaidEvent[], layout: Layout): Overlap | null {
  const d = new OverlapDetector(layout, m0Balance);
  for (const { tick, e } of events) {
    const hit = d.push(tick, e);
    if (hit) return hit;
  }
  return null;
}

/**
 * Why the raid ended the way it did, plus one thing to try next. Deliberately small and
 * deterministic: it reads only the recorded sim events (and, if given, the result's stats).
 */
export function postmortem(events: RaidEvent[], layout: Layout, opts: PostmortemOpts = {}): Postmortem {
  const voice = opts.voice ?? 'attacker';
  const them = voice === 'defender';
  let firstFlood: { kind: 'flood'; tick: number; link: number } | null = null;
  let floodAtBreach: { kind: 'flood'; tick: number; link: number } | null = null;
  let firstBroken: { kind: 'broken'; tick: number; node: number } | null = null;
  const breaches: number[] = [];
  const activeFloods = new Map<number, number>();

  for (const { tick, e } of events) {
    if (e.t === 'linkSaturated') {
      if (!firstFlood) firstFlood = { kind: 'flood', tick, link: e.link };
      activeFloods.set(e.link, tick);
    } else if (e.t === 'linkCleared') {
      activeFloods.delete(e.link);
    } else if (e.t === 'breach') {
      breaches.push(tick);
      if (!floodAtBreach && activeFloods.size > 0) {
        const [link, at] = [...activeFloods.entries()].sort((a, b) => a[1] - b[1])[0];
        floodAtBreach = { kind: 'flood', tick: at, link };
      }
    } else if (e.t === 'nodeDestroyed' && !firstBroken) {
      firstBroken = { kind: 'broken', tick, node: e.node };
    }
  }

  const overlap = opts.stars && starSlots(opts.stars).every(Boolean) ? null : entryOverlap(events, layout);
  // A single squad briefly saturating its own entry cable is the intended pace, not a cause.
  // Only blame a flood that cut something off, or an entry jam that came from overlapping squads.
  if (firstFlood && !floodAtBreach && isEntry(layout, firstFlood.link) !== null) firstFlood = null;

  // Prefer the flood that was still active when the first building went dark; otherwise
  // the first building destroyed; otherwise the first overloaded cable.
  const brokenFirst = firstBroken && (!breaches.length || firstBroken.tick <= breaches[0]);
  const cause = floodAtBreach ?? (brokenFirst ? firstBroken : firstFlood);
  const cutOff = cause ? breaches.filter((t) => t >= cause.tick).length : breaches.length;
  const secs = Math.round((m0Balance.rules.breachTicks * m0Balance.rules.tickMs) / 1000);
  const lines: string[] = [];

  if (cause?.kind === 'broken') {
    lines.push(`${nodeName(layout, cause.node)} was destroyed.`);
    if (cutOff > 0) {
      lines.push(`${cutOff} building${cutOff === 1 ? '' : 's'} behind it ${cutOff === 1 ? 'was' : 'were'} cut off and went dark.`);
    }
  } else if (cause) {
    lines.push(`${them ? 'The attack' : 'Your swarm'} flooded ${cableName(layout, cause.link)}.`);
    if (cutOff > 0) {
      lines.push(`${cutOff} building${cutOff === 1 ? '' : 's'} behind it ${cutOff === 1 ? 'was' : 'were'} cut off for ${secs} seconds and went dark.`);
    }
  } else if (breaches.length > 0) {
    lines.push(`${breaches.length} building${breaches.length === 1 ? '' : 's'} ${breaches.length === 1 ? 'was' : 'were'} cut off for ${secs} seconds and went dark.`);
  }

  if (overlap) {
    lines.push(
      `${them ? 'Their' : 'Your'} squads overlapped on the entry cable at ${nodeName(layout, overlap.border)} and jammed it (${fmtTicks(overlap.tick)}).`,
    );
  }

  const top = topDefense(events, layout, opts.defenses);
  if (top) lines.push(top.text);

  return { cause: lines.slice(0, 3), tryNext: tryNext() };

  function tryNext(): string | null {
    const st = opts.stars;
    if (them) {
      if (st && !st.sev3 && !st.sev2 && !st.sev1) return null; // it held
      if (cause?.kind === 'broken') return `Try next: put a defense in front of ${nodeName(layout, cause.node)}, or give what's behind it a second path.`;
      if (cause) return `Try next: upgrade ${cableName(layout, cause.link)} to fiber, or add a second path around it.`;
      if (breaches.length) return 'Try next: give the buildings that went dark a second path to the NOC.';
      if (!top) return 'Try next: build a defense where the attack comes in.';
      return null;
    }
    if (st && st.sev3 && st.sev2 && st.sev1) return null;
    if (overlap) return 'Try next: after each squad, wait for the entry cable to clear before sending the next one there, or alternate borders.';
    if (top && top.share >= 0.5) return `Try next: ${top.name} stopped most of your army. Come in from another border, or take it out first.`;
    if (st && !st.sev2) return 'Try next: the NOC going dark earns a star on its own. Lead with the border closest to it.';
    if (st && !st.sev3 && opts.outageBp !== undefined) {
      return `Try next: half the network dark earns a star; you reached ${(opts.outageBp / 100).toFixed(0)}%. Cut a cable that feeds several buildings.`;
    }
    if (st && !st.sev1) return 'Try next: everything dark is the last star. Keep squads coming until the very end.';
    return null;
  }
}

/** Back-compat: just the cause sentences. */
export function rootCause(events: RaidEvent[], layout: Layout, opts: PostmortemOpts = {}): string[] {
  return postmortem(events, layout, opts).cause;
}

/**
 * "Rate Limiter 32 stopped 42 of 50 pings (1.4M damage)." for the defense with the most kills
 * (then damage). Uses the result's per-defense stats when given, so it matches the table.
 */
function topDefense(
  events: RaidEvent[],
  layout: Layout,
  defenses?: RaidResult['perDefense'],
): { name: string; text: string; share: number } | null {
  const spawned: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0 };
  const kindOf = new Map<number, PayloadKind>();
  const kills = new Map<number, Map<PayloadKind, number>>();

  for (const { e } of events) {
    if (e.t === 'spawn') {
      kindOf.set(e.unit, e.kind);
      spawned[e.kind]++;
    } else if (e.t === 'unitDied' && e.by !== 'drop') {
      const kind = kindOf.get(e.unit);
      if (!kind) continue;
      const byKind = kills.get(e.by) ?? new Map<PayloadKind, number>();
      byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
      kills.set(e.by, byKind);
    }
  }

  const rows = defenses
    ? defenses.map((d) => ({ node: d.node, n: d.kills, dmg: d.damageDealt as number | undefined }))
    : [...kills.entries()].map(([node, m]) => ({ node, n: [...m.values()].reduce((a, b) => a + b, 0), dmg: undefined as number | undefined }));
  const top = rows
    .filter((r) => r.n > 0 || (r.dmg ?? 0) > 0)
    .sort((a, b) => b.n - a.n || (b.dmg ?? 0) - (a.dmg ?? 0) || a.node - b.node)[0];
  if (!top) return null;

  const name = nodeName(layout, top.node);
  const all = Object.values(spawned).reduce((a, b) => a + b, 0);
  const dmg = top.dmg ? ` (${fmtDamage(top.dmg)} damage)` : '';
  if (top.n === 0) return { name, text: `${name} dealt the most damage${dmg}.`, share: 0 };
  const byKind = [...(kills.get(top.node)?.entries() ?? [])];
  const oneKind = byKind.length === 1 ? byKind[0][0] : null;
  const total = oneKind ? spawned[oneKind] : all;
  const noun = oneKind ? PAY_NOUN[oneKind] : 'attackers';
  const text = total > 0 ? `${name} stopped ${top.n} of ${total} ${noun}${dmg}.` : `${name}: ${top.n} kills${dmg}.`;
  return { name, text, share: all > 0 ? top.n / all : 0 };
}

