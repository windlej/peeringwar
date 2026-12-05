/**
 * Combat legibility: derived, read-only views of a running raid (cable load, cut-off countdowns,
 * star progress, the at-risk list and the map legend). Pure functions of the sim state, so the
 * renderer and the HUD say the same thing and apps/client/test/combatView.test.ts can pin it down.
 * Never mutates the sim; never changes an outcome.
 */
import type { Layout, NodeKind, SimState } from '@peeringwar/sim';
import { cableLabel, nodeName } from './raidToasts';

const tps = (s: SimState) => 1000 / s.bal.rules.tickMs;
/** Whole seconds, rounded up, never below 0: "drops in 1s" while any tick is left. */
const secs = (s: SimState, ticks: number) => Math.max(0, Math.ceil(ticks / tps(s)));

export interface LinkLoad {
  /** load / capacity (0 = idle, 1+ = jammed). */
  ratio: number;
  /** More traffic than the cable can carry right now. */
  saturated: boolean;
  /** Routing has dropped the cable while both ends still stand (it was jammed long enough). */
  routingDown: boolean;
  /** One end is destroyed: the cable is gone for good. */
  dead: boolean;
  /** While jammed and still routed: seconds until routing drops it. Otherwise null. */
  secsUntilDown: number | null;
  /** While down but no longer jammed: seconds until routing brings it back. Otherwise null. */
  secsUntilUp: number | null;
}

export function linkLoad(s: SimState, linkIdx: number): LinkLoad {
  const ls = s.links[linkIdx];
  const wl = s.world.links[linkIdx];
  const dead = !s.nodes[wl.a].alive || !s.nodes[wl.b].alive;
  const pending = ls.changeAt >= 0 ? ls.changeAt - s.tick : -1;
  const routingDown = !dead && !ls.routingUp;
  return {
    ratio: wl.capacity > 0 ? ls.load / wl.capacity : 0,
    saturated: ls.saturated,
    routingDown,
    dead,
    secsUntilDown: !dead && ls.routingUp && !ls.rawUp && pending >= 0 ? secs(s, pending) : null,
    secsUntilUp: routingDown && ls.rawUp && pending >= 0 ? secs(s, pending) : null,
  };
}

export type NodeStatusKind = 'lit' | 'cut' | 'dark' | 'destroyed' | 'defenseDim';
export interface NodeStatus {
  status: NodeStatusKind;
  /** Seconds of cut-off left before the building goes dark (cumulative clock; also set while lit). */
  secsLeft: number;
  /** 0..1 of the cut-off clock used: the blue ring. */
  clock: number;
  /** Why a cut building is cut: 'dns' when it's a Customer Hub and no DNS Server is reachable. */
  why: 'route' | 'dns' | null;
}

function dnsOnline(s: SimState): boolean {
  const w = s.world;
  for (let i = 0; i < w.n; i++) if (w.kind[i] === 'dns' && s.nodes[i].alive && s.nodes[i].reachable) return true;
  return false;
}

/** A hub's own route is fine (a routed cable to a reachable building): only the DNS outage cuts it. */
function routedNeighbourReachable(s: SimState, idx: number): boolean {
  const w = s.world;
  for (let l = 0; l < w.links.length; l++) {
    const L = w.links[l];
    if (!s.links[l].routingUp || (L.a !== idx && L.b !== idx)) continue;
    const o = L.a === idx ? L.b : L.a;
    if (s.nodes[o].alive && s.nodes[o].reachable) return true;
  }
  return false;
}

export function nodeStatus(s: SimState, idx: number): NodeStatus {
  const ns = s.nodes[idx];
  const breach = s.bal.rules.breachTicks;
  const left = Math.max(0, breach - ns.unreachableTicks);
  const base = { secsLeft: secs(s, left), clock: Math.min(1, ns.unreachableTicks / breach), why: null };
  if (!ns.alive) return { ...base, status: 'destroyed', secsLeft: 0 };
  if (ns.breached) return { ...base, status: 'dark', secsLeft: 0 };
  if (!ns.reachable) {
    const why = s.world.kind[idx] === 'hub' && s.world.hasDns && !dnsOnline(s) && routedNeighbourReachable(s, idx) ? 'dns' : 'route';
    return { ...base, status: 'cut', why };
  }
  if (ns.dark) return { ...base, status: 'defenseDim' };
  return { ...base, status: 'lit' };
}

/** Counts as dark for the outage % and the stars. */
export const isOut = (st: NodeStatusKind) => st === 'dark' || st === 'destroyed';

export interface StarProgress {
  half: { pct: number; met: boolean; /** % if every building cut off right now runs out its clock. */ ifCutGoDark: number };
  noc: { met: boolean; state: NodeStatusKind | null; secsLeft: number };
  all: {
    pct: number;
    bordersLeft: number;
    met: boolean;
    /** Ids of the Border Routers still standing (alive), ascending: what "all dark" still needs destroyed. */
    standing: number[];
  };
}

export function starProgress(s: SimState): StarProgress {
  const w = s.world;
  const pct = s.outageBp / 100;
  let pending = 0;
  const standing: number[] = [];
  for (let i = 0; i < w.n; i++) {
    const st = nodeStatus(s, i).status;
    if (isOut(st) || st === 'cut') pending += w.weight[i];
    if (w.kind[i] === 'border' && s.nodes[i].alive) standing.push(w.ids[i]);
  }
  standing.sort((a, b) => a - b);
  const noc = w.noc >= 0 ? nodeStatus(s, w.noc) : null;
  return {
    half: { pct, met: s.stars.sev3, ifCutGoDark: w.totalWeight ? Math.floor((10000 * pending) / w.totalWeight) / 100 : 0 },
    noc: { met: s.stars.sev2, state: noc?.status ?? null, secsLeft: noc?.secsLeft ?? 0 },
    all: { pct, bordersLeft: standing.length, met: s.stars.sev1, standing },
  };
}

/**
 * Why the outage % is what it is: it is weighted by building size, not a building count. At Two
 * Doors 5 of 9 buildings can be dark at only 36% because the NOC (28%) and the two Border Routers
 * (17% each) are still lit. `litHeaviest` names the biggest still-lit shares, largest first.
 */
export interface OutageBreakdown {
  /** Weighted outage, whole-number-floored percent as the HUD shows it. */
  pct: number;
  darkCount: number;
  total: number;
  /** Still-lit buildings by share of the outage total, largest first (at most 3). */
  litHeaviest: { id: number; share: number }[];
}

export function outageBreakdown(s: SimState): OutageBreakdown {
  const w = s.world;
  let dark = 0;
  const lit: { id: number; share: number; w: number }[] = [];
  for (let i = 0; i < w.n; i++) {
    if (isOut(nodeStatus(s, i).status)) dark++;
    else if (w.weight[i] > 0) lit.push({ id: w.ids[i], share: w.totalWeight ? Math.round((100 * w.weight[i]) / w.totalWeight) : 0, w: w.weight[i] });
  }
  lit.sort((a, b) => b.w - a.w || a.id - b.id);
  return { pct: Math.floor(s.outageBp / 100), darkCount: dark, total: w.n, litHeaviest: lit.slice(0, 3).map(({ id, share }) => ({ id, share })) };
}

/**
 * The visible "why" under the star pills while the 50% star is unearned, e.g. "5 of 9 buildings
 * dark = 36% outage, 50% needed. Outage is weighted: still lit, NOC 28%, Border Router 2 17%,
 * Border Router 3 17%." Null once the star is earned.
 */
export function outageGapText(layout: Layout, b: OutageBreakdown): string | null {
  if (b.pct >= 50) return null;
  const lit = b.litHeaviest.map((x) => `${nodeName(layout, x.id)} ${x.share}%`).join(', ');
  return `${b.darkCount} of ${b.total} buildings dark = ${b.pct}% outage, 50% needed. Outage is weighted by building size${lit ? `: still lit, ${lit}` : ''}.`;
}

/** "needs every Border Router destroyed; still standing: Border Router 3, Border Router 4". */
function allNeeds(a: StarProgress['all']): string {
  // `standing` is additive; a caller-built StarProgress may lack it, so fall back to the count.
  const ids = a.standing ?? [];
  if (ids.length === 0) return `needs every Border Router destroyed (${a.bordersLeft} left)`;
  return `needs every Border Router destroyed; still standing: ${ids.map((id) => `Border Router ${id}`).join(', ')}`;
}

/** Star checklist lines, exactly as the HUD shows them. `why` is the full reason a star is or isn't earned. */
export function starLines(p: StarProgress): { key: 'half' | 'noc' | 'all'; label: string; detail: string; met: boolean; why: string }[] {
  const pc = (n: number) => `${Math.floor(n)}%`;
  const nocDetail = p.noc.met ? '' : p.noc.state === 'cut' ? `cut off · ${p.noc.secsLeft}s` : '';
  const allDetail = p.all.met ? '' : p.all.bordersLeft > 0
    ? `needs every Border Router destroyed (${p.all.bordersLeft} left)`
    : `${pc(p.all.pct)} / 100%`;
  return [
    {
      key: 'half', label: '50% outage', detail: p.half.met ? '' : `${pc(p.half.pct)} / 50%`, met: p.half.met,
      why: p.half.met ? 'earned: the weighted outage reached 50%' : `not yet: ${pc(p.half.pct)} of the 50% weighted outage needed`,
    },
    {
      key: 'noc', label: 'NOC dark', detail: nocDetail, met: p.noc.met,
      why: p.noc.met ? 'earned: the NOC went dark' : p.noc.state === 'cut' ? `not yet: the NOC is cut off, dark in ${p.noc.secsLeft}s unless it reconnects` : 'not yet: the NOC is still lit',
    },
    {
      key: 'all', label: 'All dark', detail: allDetail, met: p.all.met,
      why: p.all.met ? 'earned: 100% outage' : p.all.bordersLeft > 0 ? `not yet: ${allNeeds(p.all)}` : `not yet: ${pc(p.all.pct)} of 100%`,
    },
  ];
}

/** Canonical cable label: "Border Router 2 → Router 10" (raidToasts.cableLabel). */
export const cableArrow = (layout: Layout, linkId: number): string => cableLabel(layout, linkId);

const SHORT: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border', router: 'Router', firewall: 'Firewall', ids: 'IDS', ratelimiter: 'Limiter', hub: 'Hub', vault: 'Vault', dns: 'DNS',
};
/** Compact canvas label for busy maps: "Hub 40"; the full name shows on hover. */
export function shortName(kind: NodeKind, id: number): string {
  return kind === 'noc' ? 'NOC' : `${SHORT[kind]} ${id}`;
}

export interface RiskItem {
  key: string;
  name: string;
  /** "cut off · 7s", "dark", "destroyed", "jammed, routing drops in 1s" */
  state: string;
  tone: 'cut' | 'dark' | 'jam';
  /** Sort key: smaller = more urgent. */
  urgency: number;
}

/** What is going dark and why: cut buildings (soonest first), jammed cables, then what is already dark. */
export function atRisk(s: SimState, layout: Layout): RiskItem[] {
  const w = s.world;
  const cut: RiskItem[] = [];
  const out: RiskItem[] = [];
  const jam: RiskItem[] = [];
  for (let i = 0; i < w.n; i++) {
    const st = nodeStatus(s, i);
    const name = nodeName(layout, w.ids[i]);
    if (st.status === 'cut') cut.push({ key: `n${w.ids[i]}`, name, state: `cut off · ${st.secsLeft}s${st.why === 'dns' ? ' (no DNS)' : ''}`, tone: 'cut', urgency: st.secsLeft });
    else if ((st.status === 'lit' || st.status === 'defenseDim') && st.clock > 0)
      cut.push({ key: `n${w.ids[i]}`, name, state: `reconnected · ${st.secsLeft}s left on its clock`, tone: 'cut', urgency: 100 + st.secsLeft });
    else if (isOut(st.status)) out.push({ key: `n${w.ids[i]}`, name, state: st.status === 'destroyed' ? 'destroyed' : 'dark', tone: 'dark', urgency: 1000 });
  }
  for (let l = 0; l < w.links.length; l++) {
    const ll = linkLoad(s, l);
    if (ll.dead) continue;
    let state: string | null = null;
    if (ll.saturated && ll.secsUntilDown !== null) state = `jammed, routing drops in ${ll.secsUntilDown}s`;
    else if (ll.saturated && ll.routingDown) state = 'jammed, routing down';
    else if (ll.routingDown) state = ll.secsUntilUp !== null ? `down, back in ${ll.secsUntilUp}s` : 'down';
    else if (ll.saturated) state = 'jammed';
    if (state) jam.push({ key: `l${w.links[l].id}`, name: cableArrow(layout, w.links[l].id), state, tone: 'jam', urgency: ll.secsUntilDown ?? 50 });
  }
  cut.sort((a, b) => a.urgency - b.urgency);
  jam.sort((a, b) => a.urgency - b.urgency);
  return [...cut, ...jam, ...out];
}

export interface DefenseTally {
  id: number;
  /** "Rate Limiter 32" */
  name: string;
  kind: NodeKind;
  /** Squads this defense has destroyed so far. */
  kills: number;
  /** Damage it has dealt so far (tie-break after kills). */
  damage: number;
  /** How it works, in one phrase: "aura: hurts everything within range". */
  note: string;
}

const DEFENSE_NOTE: Partial<Record<NodeKind, string>> = {
  ratelimiter: 'aura: hurts everything within range',
  ids: 'one target at a time',
  firewall: 'blocks squads it doesn’t allow through',
};

/**
 * Who is stopping your squads: every defense with at least one kill, most kills first (then most
 * damage, then lowest id). Read from the sim's own per-defense stats, so it matches the result screen.
 */
export function defenseTally(s: SimState, layout: Layout): DefenseTally[] {
  const w = s.world;
  const out: DefenseTally[] = [];
  for (let i = 0; i < w.n; i++) {
    const kills = s.stats.defKills[i] ?? 0;
    if (kills <= 0) continue;
    const kind = w.kind[i];
    out.push({ id: w.ids[i], name: nodeName(layout, w.ids[i]), kind, kills, damage: s.stats.defDamage[i] ?? 0, note: DEFENSE_NOTE[kind] ?? '' });
  }
  out.sort((a, b) => b.kills - a.kills || b.damage - a.damage || a.id - b.id);
  return out;
}

export interface LegendEntry {
  key: 'clock' | 'jam' | 'down' | 'dark' | 'scout' | 'scoutCut' | 'route' | 'load' | 'aura' | 'lock';
  text: string;
}
/** Map legend. Wording is fixed by the clarity-pass contract (item 5) and shared with Help. */
export const LEGEND: LegendEntry[] = [
  { key: 'clock', text: "Blue ring on a building — cut-off clock. Fills while the building can't reach a Border Router. Full (10 s total) = dark. Time adds up; it doesn't reset." },
  { key: 'jam', text: 'Bright pulsing cable — jammed: more traffic than it can carry. Routing drops after 2 s jammed.' },
  { key: 'down', text: 'Dashed cable — down: jammed long enough, or one end destroyed.' },
  { key: 'dark', text: 'Dark building — cut off for 10 s total. Dark with ✕ — destroyed.' },
  { key: 'scout', text: 'Dotted coloured line (scouting) — the path to a payload’s first target (its nearest building), not its whole route.' },
  { key: 'scoutCut', text: 'Dashed blue ring (scouting) — would be cut off when the "jams first" cable jams.' },
  { key: 'route', text: 'Numbered badges (scouting) — route order from the previewed door: 1 = first target (nearest building), "end" = final destination.' },
  { key: 'load', text: 'Small bar on a cable — how full it is. Full and blue = jammed.' },
  { key: 'aura', text: 'Faint amber circle — a Rate Limiter’s aura or an IDS Sensor’s range: squads inside are slowed and/or shot.' },
  { key: 'lock', text: 'Lock — not unlocked yet; earn stars and credits.' },
];
