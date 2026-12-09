/**
 * "Why pick this here?": one short sentence per attack or Op, read from the live raid (or a fresh
 * one built for the army builder). Pure: reads a SimState, never changes it (the Route Preview
 * helpers it calls only fill the SPF row cache, as the scout preview does). Firewall rules the
 * attacker hasn't seen stay unsaid: only a revealed gate's deny list is named; fail modes are
 * visible on the board, so those are fair game. Tested in apps/client/test/advice.test.ts.
 */
import { previewProfile, type AttackClass, type OpKind, type PayloadKind, type SimState, type TargetProfile } from '@peeringwar/sim';
import { cableName, nodeName } from './raidToasts';

export type AdviceKind = PayloadKind | OpKind;
export interface Advice {
  text: string;
  /** False when there is nothing for it to do here ("Nothing to break for SYN here"). */
  useful: boolean;
}

const CLASS_NAME: Record<AttackClass, string> = { volumetric: 'Volumetric', protocol: 'Protocol', application: 'Application', intrusion: 'Intrusion' };
const CLASS_ORDER: AttackClass[] = ['volumetric', 'protocol', 'application', 'intrusion'];

const name = (s: SimState, i: number) => nodeName(s.setup.layout, s.world.ids[i]);
const standing = (s: SimState, i: number) => s.nodes[i].alive && !s.nodes[i].breached;
const isDefense = (s: SimState, i: number) => s.world.kind[i] === 'ids' || s.world.kind[i] === 'ratelimiter';
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Indices of alive Border Routers with at least one alive neighbour (a way in). */
function doors(s: SimState): number[] {
  const w = s.world;
  return w.borders.filter((b) => s.nodes[b].alive && w.adj[b].some(({ o }) => s.nodes[o].alive));
}

/** The classes a revealed firewall denies (empty when its rules are still hidden). */
function deniedSeen(s: SimState, i: number): AttackClass[] {
  const fw = s.world.fw[i];
  if (!fw || !s.nodes[i].revealed) return [];
  return CLASS_ORDER.filter((_, c) => fw.deny[c]);
}

/** Squared distance from point (px, py) to segment a–b, milli-tiles. */
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const x = ax + t * dx - px;
  const y = ay + t * dy - py;
  return x * x + y * y;
}

function defenseRange(s: SimState, i: number): number {
  const k = s.world.kind[i];
  return k === 'ids' ? s.bal.nodes.ids.range : k === 'ratelimiter' ? s.bal.nodes.ratelimiter.range : 0;
}

/** True when defense `d`'s range reaches any part of link index `l`. */
function covers(s: SimState, d: number, l: number): boolean {
  const w = s.world;
  const L = w.links[l];
  const r = defenseRange(s, d);
  return segDist2(w.cx[d], w.cy[d], w.cx[L.a], w.cy[L.a], w.cx[L.b], w.cy[L.b]) <= r * r;
}

/** Link indices on the routes a profile's squads take from each door. */
function routeLinks(s: SimState, profile: TargetProfile): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  const w = s.world;
  for (const b of doors(s)) {
    const p = previewProfile(s, w.ids[b], profile);
    const set = new Set<number>();
    for (const e of p.edges) {
      const li = w.linkIdx.get(e.link);
      if (li !== undefined) set.add(li);
    }
    out.set(b, set);
  }
  return out;
}

/** Live defenses (IDS / Rate Limiter) by how many doors' routes they cover, most first, then lowest id. */
interface OnRoute {
  /** Defense index. */
  d: number;
  /** How many doors' routes it covers. */
  doors: number;
  /** The first door (index) whose route it covers. */
  door: number;
  /** A covered route link that has a backup (raising its cost moves traffic), or -1. */
  link: number;
}
function defensesOnRoutes(s: SimState, profile: TargetProfile, kinds: ('ids' | 'ratelimiter')[] = ['ids', 'ratelimiter']): OnRoute[] {
  const routes = routeLinks(s, profile);
  const w = s.world;
  const spof = new Set(s.spof);
  const out: OnRoute[] = [];
  for (let d = 0; d < w.n; d++) {
    if (!standing(s, d) || !(kinds as string[]).includes(w.kind[d])) continue;
    let n = 0;
    let door = -1;
    let link = -1;
    for (const [b, set] of routes) {
      let hit = false;
      for (const l of set) {
        if (!covers(s, d, l)) continue;
        hit = true;
        if (link < 0 && !spof.has(l)) link = l;
      }
      if (hit) {
        n++;
        if (door < 0) door = b;
      }
    }
    if (n > 0) out.push({ d, doors: n, door, link });
  }
  out.sort((a, b) => b.doors - a.doors || w.ids[a.d] - w.ids[b.d]);
  return out;
}

/** A standing firewall without which no door reaches the NOC (by cable, ignoring jams). */
function onlyWayIn(s: SimState): number {
  const w = s.world;
  if (w.noc < 0 || !s.nodes[w.noc].alive) return -1;
  const ds = doors(s);
  if (ds.length === 0) return -1;
  for (let f = 0; f < w.n; f++) {
    if (w.kind[f] !== 'firewall' || !s.nodes[f].alive) continue;
    const seen = new Uint8Array(w.n);
    const queue = [...ds];
    for (const b of ds) seen[b] = 1;
    seen[f] = 1;
    for (let q = 0; q < queue.length; q++) {
      for (const { o } of w.adj[queue[q]]) {
        if (seen[o] || !s.nodes[o].alive) continue;
        seen[o] = 1;
        queue.push(o);
      }
    }
    if (!queue.includes(w.noc)) return f;
  }
  return -1;
}

function ping(s: SimState): Advice {
  const w = s.world;
  for (let i = 0; i < w.n; i++) {
    if (w.kind[i] === 'firewall' && s.nodes[i].alive && deniedSeen(s, i).includes('volumetric')) {
      return { text: `Ping: ${name(s, i)} denies Volumetric; open it with a SYN Flood first`, useful: true };
    }
  }
  let copper = 0;
  for (let l = 0; l < w.links.length; l++) {
    const L = w.links[l];
    if (L.tier === 'copper' && s.nodes[L.a].alive && s.nodes[L.b].alive) copper++;
  }
  if (copper > 0) return { text: `Ping: ${copper} copper cable${copper === 1 ? '' : 's'} here jam under one squad and cut off what’s behind them`, useful: true };
  return { text: 'Ping: every cable here is fiber, so Pings hit buildings instead of jamming cables', useful: true };
}

function syn(s: SimState): Advice {
  const w = s.world;
  const fws: number[] = [];
  for (let i = 0; i < w.n; i++) if (w.kind[i] === 'firewall' && s.nodes[i].alive) fws.push(i);
  if (fws.length === 0) return { text: 'Nothing to break for SYN here: no firewalls standing', useful: false };
  const only = onlyWayIn(s);
  if (only >= 0) return { text: `SYN first: ${name(s, only)} is the only way in`, useful: true };
  const p = doors(s).map((b) => previewProfile(s, w.ids[b], 'firewall_then_any').targetNodes).flat();
  const first = p.find((id) => w.kind[w.idx.get(id)!] === 'firewall');
  if (first !== undefined) return { text: `SYN: ${nodeName(s.setup.layout, first)} stands in the way, and SYNs hit gates five times harder`, useful: true };
  return { text: `SYN: ${fws.length} firewall${fws.length === 1 ? '' : 's'} standing; SYNs hit gates five times harder`, useful: true };
}

/** Weighted share (whole %) of lit buildings no door reaches once link index `cut` is gone. */
function behindPct(s: SimState, cut: number): number {
  const w = s.world;
  const ds = doors(s);
  if (ds.length === 0 || w.totalWeight <= 0) return 0;
  const seen = new Uint8Array(w.n);
  const queue = [...ds];
  for (const b of ds) seen[b] = 1;
  for (let q = 0; q < queue.length; q++) {
    for (const { l, o } of w.adj[queue[q]]) {
      if (l === cut || seen[o] || !s.nodes[o].alive) continue;
      seen[o] = 1;
      queue.push(o);
    }
  }
  let lost = 0;
  for (let i = 0; i < w.n; i++) if (!seen[i] && standing(s, i)) lost += w.weight[i];
  return Math.round((100 * lost) / w.totalWeight);
}

function amp(s: SimState): Advice {
  const w = s.world;
  const live = s.spof.filter((l) => s.nodes[w.links[l].a].alive && s.nodes[w.links[l].b].alive && s.links[l].routingUp);
  if (live.length === 0) return { text: 'Nothing for an Amplifier here: every cable has a backup', useful: false };
  let target = w.links[live[0]].id;
  for (const b of doors(s)) {
    const t = previewProfile(s, w.ids[b], 'spof_link').targetLinks[0];
    if (t !== undefined) {
      target = t;
      break;
    }
  }
  const behind = behindPct(s, w.linkIdx.get(target)!);
  const tail = behind > 0 ? `; ${behind}% of the network is behind it` : '';
  return { text: `Amplifier: the ${cableName(s.setup.layout, target)} has no backup${tail}`, useful: true };
}

function http(s: SimState): Advice {
  const w = s.world;
  const targets: number[] = [];
  for (let i = 0; i < w.n; i++) if ((w.kind[i] === 'hub' || w.kind[i] === 'dns' || w.kind[i] === 'vault') && standing(s, i)) targets.push(i);
  if (targets.length === 0) return { text: 'Nothing for HTTP here: no Hubs, DNS or Credit Vaults left lit', useful: false };
  const rl = defensesOnRoutes(s, 'hub_dns_storage', ['ratelimiter'])[0];
  if (rl) return { text: `HTTP Flood: ${name(s, rl.d)} covers the routes to the Hubs, and it does half damage to HTTP`, useful: true };
  const hubs = targets.filter((i) => w.kind[i] === 'hub').length;
  const dns = targets.filter((i) => w.kind[i] === 'dns').length;
  const parts = [hubs ? `${hubs} Hub${hubs === 1 ? '' : 's'}` : '', dns ? `${dns} DNS Server${dns === 1 ? '' : 's'}` : ''].filter(Boolean);
  if (parts.length) return { text: `HTTP Flood: double damage to the ${parts.join(' and ')} here, and it loads no cables`, useful: true };
  return { text: 'HTTP Flood: goes straight for the Credit Vaults and loads no cables', useful: true };
}

function slowloris(s: SimState): Advice {
  const w = s.world;
  const live: number[] = [];
  for (let i = 0; i < w.n; i++) if (isDefense(s, i) && standing(s, i)) live.push(i);
  if (live.length === 0) return { text: 'Nothing for Slowloris to hold here: no IDS Sensors or Rate Limiters standing', useful: false };
  // A defense already stopping your squads is the one to hold open.
  let top = -1;
  for (const i of live) if ((s.stats.defKills[i] ?? 0) > 0 && (top < 0 || s.stats.defKills[i] > s.stats.defKills[top])) top = i;
  if (top >= 0) return { text: `Slowloris: ${name(s, top)} has stopped ${s.stats.defKills[top]} squad${s.stats.defKills[top] === 1 ? '' : 's'}; hold it open`, useful: true };
  const on = defensesOnRoutes(s, 'any');
  const ds = doors(s).length;
  if (on[0] && ds > 0 && on[0].doors >= ds) return { text: `Slowloris: ${name(s, on[0].d)} covers every way in; hold it open`, useful: true };
  if (on[0]) return { text: `Slowloris: ${name(s, on[0].d)} covers the route from ${name(s, on[0].door)}; hold it open and it fires 60% slower`, useful: true };
  return { text: `Slowloris: hold ${name(s, live[0])} open and it fires 60% slower`, useful: true };
}

function frag(s: SimState): Advice {
  const w = s.world;
  for (let i = 0; i < w.n; i++) {
    if (w.kind[i] !== 'firewall' || !s.nodes[i].alive) continue;
    const deny = deniedSeen(s, i);
    const closed = !!w.fw[i]?.failClosed;
    if (closed && deny.length) return { text: `Frag Storm: ${name(s, i)} fails closed and denies ${list(deny.map((c) => CLASS_NAME[c]))}; Frag walks through`, useful: true };
    if (deny.includes('protocol')) return { text: `Frag Storm: ${name(s, i)} denies Protocol; Frag walks through`, useful: true };
  }
  const defs: number[] = [];
  for (let i = 0; i < w.n; i++) if (isDefense(s, i) && standing(s, i)) defs.push(i);
  if (defs.length === 0) return { text: 'Frag Storm: no IDS Sensors or Rate Limiters left to hunt; it hits the nearest building', useful: false };
  const closed = Array.from({ length: w.n }, (_, i) => i).find((i) => w.kind[i] === 'firewall' && s.nodes[i].alive && w.fw[i]?.failClosed);
  if (closed !== undefined) return { text: `Frag Storm: ${name(s, closed)} fails closed when swamped; Frag walks through anyway`, useful: true };
  return { text: `Frag Storm: hunts ${list(defs.slice(0, 2).map((i) => name(s, i)))}${defs.length > 2 ? ' and the rest' : ''}`, useful: true };
}

function portscan(s: SimState): Advice {
  const w = s.world;
  const hidden: number[] = [];
  let fws = 0;
  for (let i = 0; i < w.n; i++) {
    if (w.kind[i] !== 'firewall' || !s.nodes[i].alive) continue;
    fws++;
    if (!s.nodes[i].revealed) hidden.push(i);
  }
  if (fws === 0) return { text: 'Nothing to scan: no firewalls standing', useful: false };
  if (hidden.length === 0) return { text: 'Port Scan: every gate’s rules are already showing', useful: false };
  if (hidden.length === 1) return { text: `Port Scan: ${name(s, hidden[0])}’s rules are still hidden`, useful: true };
  return { text: `Port Scan: ${hidden.length} gates’ rules are still hidden`, useful: true };
}

function dnsamp(s: SimState): Advice {
  const w = s.world;
  for (let i = 0; i < w.n; i++) if (w.kind[i] === 'dns' && standing(s, i)) return { text: `DNS Amp Burst: ${name(s, i)} is up: bounce off it`, useful: true };
  return { text: 'No DNS Server up to bounce off: DNS Amp Burst can’t be cast here', useful: false };
}

function lsa(s: SimState): Advice {
  const on = defensesOnRoutes(s, 'any');
  if (on[0] && on[0].link >= 0) {
    return { text: `LSA Injection: the cheap route runs past ${name(s, on[0].d)}; cost 100 on the ${cableName(s.setup.layout, s.world.links[on[0].link].id)} sends squads around it`, useful: true };
  }
  if (on[0]) return { text: `LSA Injection: the cheap route runs past ${name(s, on[0].d)}; raise a cable’s cost to send squads around it`, useful: true };
  return { text: 'LSA Injection: cost 1 on a cable draws your squads onto it, 100 pushes them off', useful: true };
}

const RULES: Record<AdviceKind, (s: SimState) => Advice> = { ping, syn, amp, http, slowloris, frag, portscan, dnsamp, lsa };

/** Cache per sim: advice changes only when buildings fall, go dark, gates are revealed or routing moves. */
const memo = new WeakMap<SimState, { key: string; map: Map<AdviceKind, Advice> }>();
function stateKey(s: SimState): string {
  let alive = 0;
  let dark = 0;
  let seen = 0;
  for (const n of s.nodes) {
    if (n.alive) alive++;
    if (n.breached) dark++;
    if (n.revealed) seen++;
  }
  let kills = 0;
  for (const k of s.stats.defKills) kills += k;
  return `${s.routingVersion}:${alive}:${dark}:${seen}:${kills}`;
}

/** One short sentence on why you'd pick `kind` on this network right now. */
export function adviceFor(s: SimState, kind: AdviceKind): Advice {
  const key = stateKey(s);
  let m = memo.get(s);
  if (!m || m.key !== key) memo.set(s, (m = { key, map: new Map() }));
  let a = m.map.get(kind);
  if (!a) m.map.set(kind, (a = RULES[kind](s)));
  return a;
}
