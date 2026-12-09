import {
  createRaid,
  indexInputs,
  m0Balance,
  step,
  type Input,
  type Layout,
  type OpKind,
  type PayloadKind,
  type RaidResult,
  type RaidSetup,
  type SimEvent,
} from '@peeringwar/sim';
import { borderIds, listNames, predictFlood } from './predict';
import { OverlapDetector, nodeName, type Overlap } from './raidToasts';

/** A sim event, stamped with the tick it happened on. */
export interface RaidEvent {
  tick: number;
  e: SimEvent;
}

const PAY_NOUN: Record<PayloadKind, string> = { ping: 'Pings', syn: 'SYN Floods', amp: 'Amplifiers', http: 'HTTP Floods', slowloris: 'Slowloris', frag: 'Frag Storms' };

/** Canonical names (raidToasts.nodeName): "NOC", "Router 10"; cables read "the cable from A to B". */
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

/** One building going dark, for the result's full timeline. */
export interface DarkEntry {
  tick: number;
  node: number;
  /** 'destroyed' (health 0), 'cut off' (10 s without a path to a Border Router), or 'no DNS' (a Customer Hub with no DNS Server online). */
  how: 'destroyed' | 'cut off' | 'no DNS';
  /** Went dark by being cut off first, then destroyed later. */
  laterDestroyed: boolean;
}

/**
 * Every building that went dark, in the order it happened: destroyed and cut-off alike (the
 * "Cut off and went dark" list used to show breaches only, so a destroyed building never appeared).
 * Re-runs the raid deterministically; one entry per building, at the moment it first went dark.
 */
export function darkTimeline(setup: RaidSetup, inputs: Input[]): DarkEntry[] {
  const s = createRaid(setup, m0Balance);
  const w = s.world;
  const byTick = indexInputs(inputs);
  const out = new Map<number, DarkEntry>();
  const dnsOnline = () => w.kind.some((k, i) => k === 'dns' && s.nodes[i].alive && s.nodes[i].reachable);
  const routedReachableNeighbour = (i: number) =>
    w.links.some((L, l) => s.links[l].routingUp && (L.a === i || L.b === i) && s.nodes[L.a === i ? L.b : L.a].alive && s.nodes[L.a === i ? L.b : L.a].reachable);
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    for (const e of s.events) {
      if (e.t === 'nodeDestroyed') {
        const had = out.get(e.node);
        if (had) had.laterDestroyed = had.how !== 'destroyed';
        else out.set(e.node, { tick: s.tick, node: e.node, how: 'destroyed', laterDestroyed: false });
      } else if (e.t === 'breach' && !out.has(e.node)) {
        const i = w.idx.get(e.node)!;
        const dns = w.kind[i] === 'hub' && w.hasDns && !dnsOnline() && routedReachableNeighbour(i);
        out.set(e.node, { tick: s.tick, node: e.node, how: dns ? 'no DNS' : 'cut off', laterDestroyed: false });
      }
    }
  }
  return [...out.values()].sort((a, b) => a.tick - b.tick || a.node - b.node);
}

/** "0:12 · Customer Hub 40 — destroyed", "0:31 · Customer Hub 41 — cut off (no DNS)". */
export function darkEntryText(layout: Layout, d: DarkEntry): string {
  const how = d.how === 'destroyed' ? 'destroyed' : d.how === 'no DNS' ? 'cut off (no DNS Server online)' : 'cut off 10 s';
  return `${fmtTicks(d.tick)} · ${nodeName(layout, d.node)} — ${how}${d.laterDestroyed ? ', later destroyed' : ''}`;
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

/** One defense a Slowloris held open, and for how many ticks in all. */
export interface SlowlorisHold {
  node: number;
  ticks: number;
}

/**
 * The defenses Slowloris held open: each tick one stands at its target IDS Sensor or Rate Limiter
 * in `attacking` mode (the sim's attach rule), that defense counts the tick once however many
 * Slowloris are on it (the effect doesn't stack). Slowloris deal no damage, so the result table
 * shows this instead of "0 damage".
 */
export function slowlorisHolds(setup: RaidSetup, inputs: Input[]): SlowlorisHold[] {
  const s = createRaid(setup, m0Balance);
  const byTick = indexInputs(inputs);
  const held = new Map<number, number>();
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    const now = new Set<number>();
    for (const u of s.units) {
      if (u.kind !== 'slowloris' || u.hp <= 0 || u.mode !== 'attacking' || u.pos.at !== 'node' || u.pos.node !== u.targetNode) continue;
      // With no defense left it falls back to a service and does nothing there: not a hold.
      const k = s.world.kind[u.targetNode];
      if (k !== 'ids' && k !== 'ratelimiter') continue;
      now.add(s.world.ids[u.targetNode]);
    }
    for (const id of now) held.set(id, (held.get(id) ?? 0) + 1);
  }
  return [...held.entries()].map(([node, ticks]) => ({ node, ticks })).sort((a, b) => b.ticks - a.ticks || a.node - b.node);
}

/** "held IDS Sensor 30 open for 14 s", "held 2 defenses open (22 s in all)". */
export function slowlorisEffect(layout: Layout, holds: SlowlorisHold[]): string {
  const held = holds.filter((h) => h.ticks > 0);
  if (!held.length) return 'held no defenses open';
  const secs = (t: number) => `${Math.max(1, Math.round(t / 10))} s`;
  if (held.length === 1) return `held ${nodeName(layout, held[0].node)} open for ${secs(held[0].ticks)}`;
  return `held ${held.length} defenses open (${secs(held.reduce((a, h) => a + h.ticks, 0))} in all)`;
}

/**
 * The Attackers-table cell for a payload: its damage, for Amplifiers what they cut, and for
 * Slowloris (no damage of their own) what they held open, when `holds` is given.
 */
export function attackerEffect(kind: PayloadKind, damageDealt: number, ampCuts: number, extra: { holds?: SlowlorisHold[]; layout?: Layout } = {}): string {
  if (kind === 'amp' && damageDealt === 0) return ampCuts === 0 ? 'cut no cables' : `cut ${ampCuts} cable${ampCuts === 1 ? '' : 's'}`;
  if (kind === 'slowloris' && damageDealt === 0 && extra.holds && extra.layout) return slowlorisEffect(extra.layout, extra.holds);
  return `${fmtDamage(damageDealt)} damage`;
}

/** What each Op did, counted from the raid's events: casts, and what landed on the cast tick. */
export interface OpStats {
  casts: number;
  /** Port Scan: gates whose rules it exposed. */
  revealed: number;
  /** DNS Amp Burst: buildings its burst destroyed outright. */
  destroyed: number;
  /** LSA Injection: cables whose cost it rewrote. */
  cables: number;
}

export function opStats(events: RaidEvent[]): Record<OpKind, OpStats> {
  const zero = (): OpStats => ({ casts: 0, revealed: 0, destroyed: 0, cables: 0 });
  const out: Record<OpKind, OpStats> = { portscan: zero(), dnsamp: zero(), lsa: zero() };
  const castAt = new Map<number, OpKind[]>();
  for (const { tick, e } of events) {
    if (e.t !== 'cast') continue;
    out[e.op].casts++;
    if (e.op === 'lsa') out.lsa.cables++;
    castAt.set(tick, [...(castAt.get(tick) ?? []), e.op]);
  }
  for (const { tick, e } of events) {
    const ops = castAt.get(tick);
    if (!ops) continue;
    if (e.t === 'fwReveal' && ops.includes('portscan')) out.portscan.revealed++;
    if (e.t === 'nodeDestroyed' && ops.includes('dnsamp')) out.dnsamp.destroyed++;
  }
  return out;
}

/** The Attackers-table cell for an Op: "revealed 3 gates", "2 bursts · destroyed 1 building", "rewrote 1 cable's cost". */
export function opEffect(op: OpKind, st: OpStats): string {
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  if (op === 'portscan') return st.revealed ? `revealed ${n(st.revealed, 'gate')}` : 'revealed no gates';
  if (op === 'dnsamp') return `${n(st.casts, 'burst')}${st.destroyed ? ` · destroyed ${n(st.destroyed, 'building')}` : ''}`;
  return st.cables === 1 ? 'rewrote 1 cable’s cost' : `rewrote ${st.cables} cables’ costs`;
}

// ------------------------------------------------------------ stars

/** The three star conditions, in slot order: slot 1 is a 50% (weighted) outage, 2 the NOC, 3 everything. */
export interface StarSet {
  sev3: boolean;
  sev2: boolean;
  sev1: boolean;
}
export const STAR_SLOTS = [
  { key: 'sev3', label: '50% outage', hint: 'Star 1: outage 50% or more. Outage is weighted: the NOC and Border Routers count for more than small buildings' },
  { key: 'sev2', label: 'NOC dark', hint: 'Star 2: the NOC dark, cut off or destroyed' },
  { key: 'sev1', label: 'all dark', hint: 'Star 3: everything dark (100% outage)' },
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
  /** Border Router ids still standing (alive) when the raid ended: what "all dark" still needs destroyed. */
  standingBorders?: number[];
  /**
   * Standing Border Routers whose every neighbour is destroyed (raidControls `noWayIn` in the final
   * state). A Ping squad sent straight into one attacks the door itself, so "all dark" is still reachable.
   */
  deadEndBorders?: number[];
  /** The star count this network's known opening reaches (campaign `opening.stars`). */
  openingStars?: 2 | 3;
  /**
   * True when the top defense (by kills) stops Pings sent in through every Border Router, so
   * "come in from another border" would be false advice (measured with predict.ts `predictFlood`).
   */
  topDefenseOnEveryDoor?: boolean;
}

export interface Postmortem {
  /** Up to three plain sentences: what broke, any entry-cable jam, the top defense. */
  cause: string[];
  /**
   * Just the key event (the first one or two sentences of `cause`): one moment picked from the
   * log, labelled "Key event" on the result so it never reads as the whole story.
   */
  key: string[];
  /** One "Try next: …" sentence, or null when there is nothing useful to suggest. */
  tryNext: string | null;
}

/** Squads that clumped on an entry cable that then jammed (same rule as the live toast). */
export type { Overlap };

const fmtTicks = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Sim health/damage units per displayed point. Building cards show health in these points (the
 * NOC has 4,000 at level 1, a Ping 60), so every damage figure uses the same scale.
 */
export const HEALTH_UNIT = 1000;

/** Raw sim damage in display points: 1364400 → "1,364", 12000 → "12", 600 → "0.6". */
export function fmtDamage(n: number): string {
  const v = n / HEALTH_UNIT;
  if (v <= 0) return '0';
  if (v < 10) return String(Math.round(v * 10) / 10);
  return Math.round(v).toLocaleString('en-US');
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
      lines.push(`After that, ${cutOff} building${cutOff === 1 ? ' was' : 's were'} cut off and went dark.`);
    }
  } else if (cause) {
    lines.push(`${them ? 'The attack' : 'Your swarm'} flooded ${cableName(layout, cause.link)}.`);
    if (cutOff > 0) {
      lines.push(`After that, ${cutOff} building${cutOff === 1 ? ' was' : 's were'} cut off for ${secs} seconds and went dark.`);
    }
  } else if (breaches.length > 0) {
    lines.push(`${breaches.length} building${breaches.length === 1 ? '' : 's'} ${breaches.length === 1 ? 'was' : 'were'} cut off for ${secs} seconds and went dark.`);
  }

  const key = [...lines];
  if (overlap) {
    lines.push(
      `${them ? 'Their' : 'Your'} squads overlapped on the entry cable at ${nodeName(layout, overlap.border)} and jammed it (${fmtTicks(overlap.tick)}).`,
    );
  }

  const top = topDefense(events, layout, opts.defenses);
  if (top) lines.push(top.text);

  return { cause: lines.slice(0, 3), key, tryNext: tryNext() };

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
    // Only "all dark" missing and a standing door has nothing behind it: that door is the way to 3★,
    // ahead of any defense or pacing advice. A Ping squad sent into it attacks the door itself.
    if (st && st.sev3 && st.sev2) {
      const left = opts.standingBorders ?? [];
      const dead = left.filter((id) => opts.deadEndBorders?.includes(id));
      if (dead.length > 0) {
        const names = listNames(left.map((id) => nodeName(layout, id)));
        const deadNames = listNames(dead.map((id) => nodeName(layout, id)));
        const where = dead.length === left.length
          ? `${names} ${left.length === 1 ? 'is' : 'are'} still standing with nothing left behind ${left.length === 1 ? 'it' : 'them'}.`
          : `${names} are still standing, with nothing left behind ${deadNames}.`;
        const send = dead.length === 1
          ? `Keep a Ping squad back and send it straight into ${deadNames}: it attacks the door itself.`
          : `Keep a Ping squad back for each of ${deadNames} and send it straight into that Border Router: it attacks the door itself.`;
        return `Try next: everything dark needs every Border Router destroyed, and ${where} ${send}`;
      }
    }
    // Only Ping squads load (and so jam) a cable; SYN Floods and Amplifiers never do.
    if (overlap) return 'Try next: after each Ping squad, wait for the entry cable to clear before sending the next one there, or alternate borders.';
    if (top && top.share >= 0.5) {
      return opts.topDefenseOnEveryDoor
        ? `Try next: ${top.name} stopped most of your army, and every door passes it. Send Ping squads about a second apart so they arrive as one wave, or take it out first.`
        : `Try next: ${top.name} stopped most of your army. Come in from another border, or take it out first.`;
    }
    if (st && !st.sev2) return 'Try next: the NOC going dark earns a star on its own. Lead with the border closest to it.';
    if (st && !st.sev3 && opts.outageBp !== undefined) {
      return `Try next: a 50% outage earns a star; you reached ${(opts.outageBp / 100).toFixed(0)}%. Outage is weighted, so the NOC and Border Routers count most. Cut a cable that feeds several buildings.`;
    }
    if (st && !st.sev1) {
      const cap = opts.openingStars === 2 ? ' The known opening for this network tops out at 2★.' : '';
      const left = opts.standingBorders ?? [];
      if (left.length > 0) {
        const names = listNames(left.map((id) => nodeName(layout, id)));
        return `Try next: everything dark needs every Border Router destroyed, and ${names} ${left.length === 1 ? 'is' : 'are'} still standing. Squads go for Border Routers last.${cap}`;
      }
      return `Try next: everything dark is the last star. Keep squads coming until the very end.${cap}`;
    }
    return null;
  }
}

/** Back-compat: just the cause sentences. */
export function rootCause(events: RaidEvent[], layout: Layout, opts: PostmortemOpts = {}): string[] {
  return postmortem(events, layout, opts).cause;
}

/**
 * The defense the result's "top defense" line names: most kills, then most damage, then lowest id
 * (the same order `postmortem` uses), or null when no defense killed or hurt anything.
 */
export function topDefenseNode(defenses: RaidResult['perDefense']): number | null {
  const top = defenses
    .filter((d) => d.kills > 0 || d.damageDealt > 0)
    .sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt || a.node - b.node)[0];
  return top ? top.node : null;
}

/**
 * Does the top defense stop Pings from every door? Runs the Scout's prediction (`predictFlood`:
 * `pingSquads` Ping squads, one a second) into each Border Router and checks the top defense kills
 * in all of them. When true, "come in from another border" is false advice.
 */
export function topDefenseOnEveryDoor(layout: Layout, defenses: RaidResult['perDefense'], pingSquads: number): boolean {
  const top = topDefenseNode(defenses);
  const doors = borderIds(layout);
  if (top === null || doors.length === 0) return false;
  const squads = Math.max(1, pingSquads);
  return doors.every((b) => predictFlood(layout, b, { payload: 'ping', squads, gap: 10 }).defenseKills.some((d) => d.node === top));
}

// ------------------------------------------------------------ losses

/** How one payload's units were lost: kills by each defense, plus drops (the building ahead fell under it). */
export interface PayloadLosses {
  kind: PayloadKind;
  /** All units of this payload that died (equals the result's `perPayload.lost`). */
  lost: number;
  /** Kills by defense node id, most first (then lowest id). */
  byDefense: { node: number; n: number }[];
  /** Units dropped because the building they were heading into was destroyed under them. */
  drop: number;
}

/** Per payload (only payloads that lost units), from the recorded `unitDied` events. */
export function lossBreakdown(events: RaidEvent[]): PayloadLosses[] {
  const kindOf = new Map<number, PayloadKind>();
  const rows = new Map<PayloadKind, { lost: number; by: Map<number, number>; drop: number }>();
  for (const { e } of events) {
    if (e.t === 'spawn') kindOf.set(e.unit, e.kind);
    else if (e.t === 'unitDied') {
      const kind = kindOf.get(e.unit);
      if (!kind) continue;
      const r = rows.get(kind) ?? { lost: 0, by: new Map<number, number>(), drop: 0 };
      r.lost++;
      if (e.by === 'drop') r.drop++;
      else r.by.set(e.by, (r.by.get(e.by) ?? 0) + 1);
      rows.set(kind, r);
    }
  }
  const order: PayloadKind[] = ['ping', 'syn', 'amp'];
  return order.filter((k) => rows.has(k)).map((kind) => {
    const r = rows.get(kind)!;
    const byDefense = [...r.by.entries()].map(([node, n]) => ({ node, n })).sort((a, b) => b.n - a.n || a.node - b.node);
    return { kind, lost: r.lost, byDefense, drop: r.drop };
  });
}

/** Units still alive at the end, holding at a Border Router they could never leave: per payload, per door. */
export interface Stranded {
  kind: PayloadKind;
  border: number;
  n: number;
}

/**
 * Units alive when the raid ended that sat holding at a Border Router (every building behind that
 * door was destroyed, so they had no next hop). Re-runs the raid deterministically.
 */
export function strandedAtDoor(setup: RaidSetup, inputs: Input[]): Stranded[] {
  const s = createRaid(setup, m0Balance);
  const byTick = indexInputs(inputs);
  while (!s.ended) step(s, byTick.get(s.tick) ?? []);
  const w = s.world;
  const count = new Map<string, Stranded>();
  for (const u of s.units) {
    if (u.hp <= 0 || u.mode !== 'holding' || u.pos.at !== 'node' || w.kind[u.pos.node] !== 'border') continue;
    const border = w.ids[u.pos.node];
    const key = `${u.kind}|${border}`;
    const row = count.get(key) ?? { kind: u.kind, border, n: 0 };
    row.n++;
    count.set(key, row);
  }
  return [...count.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.border - b.border);
}

/**
 * The one-line loss breakdown under the Attackers table, all payloads together:
 * "Lost: 15 to Rate Limiter 32 · 10 to IDS Sensor 31 · 5 dropped when the building ahead fell",
 * then any stranded Amplifiers: "· 4 Amplifiers never left Border Router 2 (no way in)". Null when there is nothing to say.
 */
export function lossLine(layout: Layout, losses: PayloadLosses[], stranded: Stranded[] = []): string | null {
  const by = new Map<number, number>();
  let drop = 0;
  for (const p of losses) {
    drop += p.drop;
    for (const d of p.byDefense) by.set(d.node, (by.get(d.node) ?? 0) + d.n);
  }
  const parts = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([node, n]) => `${n} to ${nodeName(layout, node)}`);
  if (drop > 0) parts.push(`${drop} dropped when the building ahead fell`);
  const amps = stranded.filter((x) => x.kind === 'amp' && x.n > 0).map((x) => `${x.n} Amplifier${x.n === 1 ? '' : 's'} never left ${nodeName(layout, x.border)} (no way in)`);
  if (!parts.length && !amps.length) return null;
  const lost = parts.length ? `Lost: ${parts.join(' · ')}` : '';
  return [lost, ...amps].filter(Boolean).join(' · ');
}

/**
 * "Rate Limiter 32 stopped 42 of 50 Pings (1,364 damage)." for the defense with the most kills
 * (then damage). Uses the result's per-defense stats when given, so it matches the table.
 */
function topDefense(
  events: RaidEvent[],
  layout: Layout,
  defenses?: RaidResult['perDefense'],
): { name: string; text: string; share: number } | null {
  const spawned: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0, http: 0, slowloris: 0, frag: 0 };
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

