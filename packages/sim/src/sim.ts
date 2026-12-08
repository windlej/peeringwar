import type { Balance } from './balance';
import { INF, dist2, idiv, scaleByLevel } from './math';
import { computeReach, computeSpofs, dijkstra } from './routing';
import {
  EXT_PAYLOADS,
  OP_KINDS,
  PAYLOAD_KINDS,
  type CastInput,
  type EndReason,
  type OpKind,
  type Input,
  type LinkState,
  type NodeState,
  type PayloadKind,
  type RaidResult,
  type RaidSetup,
  type SimEvent,
  type Stars,
  type TargetProfile,
  type UnitState,
} from './types';
import { validateLayout } from './validate';
import { CLASS_CODE, buildWorld, type World } from './world';

export const SIM_VERSION = 'm0-sim-3';

const DROPPED = -2;

export interface SimState {
  tick: number;
  setup: RaidSetup;
  bal: Balance;
  world: World;
  nodes: NodeState[];
  links: LinkState[];
  units: UnitState[];
  nextUnitId: number;
  armyLeft: Record<PayloadKind, number>;
  /**
   * True when the setup uses anything added in m0-sim-3 (a new payload or any Op). Only then does
   * `serializeState` append the extension block, so older raids keep their exact hashes.
   */
  ext: boolean;
  opsLeft: Record<OpKind, number>;
  /** Active DNS Amp Bursts: extra load on `links` (indices) until tick `until` (exclusive). */
  bursts: { until: number; links: number[] }[];
  /** Active LSA Injections: link index, injected cost, authored cost, expiry tick. Sorted by link. */
  lsa: { link: number; cost: number; base: number; until: number }[];
  /** Lazily computed SPF rows per source node; cleared on routing change (alive rows) or node death (rubble rows). */
  rows: (Int32Array | undefined)[];
  /** Cached snapshots of node liveness / link routing state (invalidated on change). */
  aliveCache: boolean[] | null;
  upCache: boolean[] | null;
  spof: number[];
  routingVersion: number;
  rr: Int32Array;
  ended: boolean;
  endReason: EndReason | null;
  surrendered: boolean;
  events: SimEvent[];
  stars: Stars;
  outageBp: number;
  stats: {
    defDamage: number[];
    defKills: number[];
    deployed: Record<PayloadKind, number>;
    lost: Record<PayloadKind, number>;
    damage: Record<PayloadKind, number>;
    breaches: { node: number; tick: number }[];
    deployedAny: boolean;
    /** Damage dealt to buildings by Ops (DNS Amp Burst). */
    opDamage: number;
    opsUsed: Record<OpKind, number>;
  };
}

const zeroByPayload = (): Record<PayloadKind, number> => ({ ping: 0, syn: 0, amp: 0, http: 0, slowloris: 0, frag: 0 });
const zeroByOp = (): Record<OpKind, number> => ({ portscan: 0, dnsamp: 0, lsa: 0 });

/** Total Op charges in a setup. */
export function opCharges(ops: Partial<Record<OpKind, number>> | undefined): number {
  let sum = 0;
  for (const k of OP_KINDS) sum += ops?.[k] ?? 0;
  return sum;
}

/** Whether a setup uses m0-sim-3 content (a new payload or an Op). See `SimState.ext`. */
export function usesExtensions(setup: Pick<RaidSetup, 'army' | 'ops'>): boolean {
  return EXT_PAYLOADS.some((k) => (setup.army[k] ?? 0) > 0) || opCharges(setup.ops) > 0;
}

// ---------------------------------------------------------------- creation

/** Total attack capacity (Mbps) an army of squads occupies. */
export function armyHousing(army: Partial<Record<PayloadKind, number>>, bal: Balance): number {
  let sum = 0;
  for (const k of PAYLOAD_KINDS) sum += (army[k] ?? 0) * bal.payloads[k].housing * bal.payloads[k].squad;
  return sum;
}

export function createRaid(setup: RaidSetup, bal: Balance): SimState {
  const errors = validateLayout(setup.layout, bal).filter((i) => i.severity === 'error');
  if (errors.length > 0) throw new Error(`Invalid layout: ${errors.map((e) => e.message).join('; ')}`);
  const housing = armyHousing(setup.army, bal);
  if (housing > bal.rules.armyBudgetMbps)
    throw new Error(`Army uses ${housing / 1000} Gbps; budget is ${bal.rules.armyBudgetMbps / 1000} Gbps`);
  const charges = opCharges(setup.ops);
  if (charges > bal.rules.opSlots) throw new Error(`Raid carries ${charges} Op charges; the most is ${bal.rules.opSlots}`);
  const world = buildWorld(setup.layout, bal);
  const s: SimState = {
    tick: 0,
    setup,
    bal,
    world,
    nodes: world.maxHp.map((hp) => ({
      hp,
      alive: true,
      reachable: true,
      unreachableTicks: 0,
      contiguousUnreachable: 0,
      breached: false,
      dark: false,
      fwEntries: new Int8Array(10),
      fwOverloadedUntil: 0,
      revealed: false,
      cooldown: 0,
      currentTarget: -1,
    })),
    links: world.links.map(() => ({ load: 0, rawUp: true, routingUp: true, changeAt: -1, saturated: false })),
    units: [],
    nextUnitId: 1,
    armyLeft: { ...zeroByPayload(), ...setup.army },
    ext: usesExtensions(setup),
    opsLeft: { ...zeroByOp(), ...setup.ops },
    bursts: [],
    lsa: [],
    rows: [],
    aliveCache: null,
    upCache: null,
    spof: [],
    routingVersion: 0,
    rr: new Int32Array(world.n),
    ended: false,
    endReason: null,
    surrendered: false,
    events: [],
    stars: { sev3: false, sev2: false, sev1: false, count: 0 },
    outageBp: 0,
    stats: {
      defDamage: new Array(world.n).fill(0),
      defKills: new Array(world.n).fill(0),
      deployed: zeroByPayload(),
      lost: zeroByPayload(),
      damage: zeroByPayload(),
      breaches: [],
      deployedAny: false,
      opDamage: 0,
      opsUsed: zeroByOp(),
    },
  };
  recomputeRouting(s);
  updateReachability(s, false);
  return s;
}

// ---------------------------------------------------------------- routing helpers

function aliveArr(s: SimState): boolean[] {
  return (s.aliveCache ??= s.nodes.map((n) => n.alive));
}
function upArr(s: SimState): boolean[] {
  return (s.upCache ??= s.links.map((l) => l.routingUp));
}

function recomputeRouting(s: SimState) {
  const alive = aliveArr(s);
  const up = upArr(s);
  s.rows = new Array(s.world.n);
  s.spof = computeSpofs(s.world, up, alive);
  s.routingVersion++;
}

/**
 * Scouting only (never called by `step`, so it cannot change a raid): mark node `i` destroyed with
 * its cables already converged down, i.e. how the network looks once that building has fallen.
 * Used by `previewChain` on a private copy of the state.
 */
export function destroyForPreview(s: SimState, i: number): void {
  const ns = s.nodes[i];
  ns.alive = false;
  ns.hp = 0;
  const w = s.world;
  for (let l = 0; l < w.links.length; l++) {
    if (w.links[l].a !== i && w.links[l].b !== i) continue;
    s.links[l].rawUp = false;
    s.links[l].routingUp = false;
  }
  s.aliveCache = null;
  s.upCache = null;
  recomputeRouting(s);
}

/** Distance row from node `u` (rubble rule for destroyed nodes). */
export function distRow(s: SimState, u: number): Int32Array {
  let row = s.rows[u];
  if (!row) {
    row = new Int32Array(s.world.n);
    dijkstra(s.world, upArr(s), aliveArr(s), u, !s.nodes[u].alive, row);
    s.rows[u] = row;
  }
  return row;
}

/**
 * Equal-cost next hops from `u` toward `dest`, ascending node index (M0 spec §7.2).
 * Uses the *destination's* SPF row: link costs and the transit rule are symmetric, so
 * dist(o -> dest) == row(dest)[o]. One cached row per destination serves every unit heading there.
 * For a destroyed `u` (rubble rule) the first hop may use any link whose far end is alive.
 */
export function nextHops(s: SimState, u: number, dest: number): { node: number; link: number }[] {
  const w = s.world;
  const rowD = distRow(s, dest);
  const uAlive = s.nodes[u].alive;
  let best = uAlive ? rowD[u] : INF;
  const cands: { node: number; link: number; d: number }[] = [];
  for (const e of w.adj[u]) {
    const o = e.o;
    if (!s.nodes[o].alive) continue;
    if (uAlive && !s.links[e.l].routingUp) continue;
    if (o !== dest && !w.transit[o]) continue;
    if (rowD[o] >= INF) continue;
    const d = w.links[e.l].cost + rowD[o];
    cands.push({ node: o, link: e.l, d });
    if (!uAlive && d < best) best = d;
  }
  if (best >= INF) return [];
  return cands.filter((c) => c.d === best).map(({ node, link }) => ({ node, link }));
}

function isFwBlocking(s: SimState, v: number): boolean {
  const fw = s.world.fw[v];
  return !!fw && fw.failClosed && s.nodes[v].fwOverloadedUntil > s.tick;
}

// ---------------------------------------------------------------- targeting

export interface TargetChoice {
  node: number;
  link: number;
  approach: number;
}
const NO_TARGET: TargetChoice = { node: -1, link: -1, approach: -1 };

const isInfra = (w: World, i: number) => w.kind[i] === 'router' || w.kind[i] === 'firewall';
/** Defenses that fire: what Frag Storm hunts and Slowloris attaches to. */
const isActiveDefense = (w: World, i: number) => w.kind[i] === 'ids' || w.kind[i] === 'ratelimiter';

/** Other live Slowloris units already heading for (or attached to) node `i`. */
function slowlorisOn(s: SimState, i: number, selfId: number): number {
  let n = 0;
  for (const u of s.units) if (u.hp > 0 && u.kind === 'slowloris' && u.targetNode === i && u.id !== selfId) n++;
  return n;
}

function bestNode(s: SimState, row: Int32Array, pred: (i: number) => boolean): number {
  let best = -1;
  let bestD = INF;
  let bestB = -1;
  let bestBD = INF;
  for (let i = 0; i < s.world.n; i++) {
    const ns = s.nodes[i];
    if (!ns.alive || ns.hp <= 0 || !pred(i)) continue;
    const d = row[i];
    if (d >= INF) continue;
    if (!ns.breached) {
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    } else if (d < bestBD) {
      bestBD = d;
      bestB = i;
    }
  }
  return best >= 0 ? best : bestB;
}

function committedLoad(s: SimState, link: number, selfId: number): number {
  const load = s.bal.payloads.amp.loadParked;
  let sum = 0;
  for (const u of s.units) if (u.hp > 0 && u.kind === 'amp' && u.targetLink === link && u.id !== selfId) sum += load;
  return sum;
}

function linkDistance(s: SimState, row: Int32Array, l: number): { d: number; approach: number } {
  const L = s.world.links[l];
  let d = INF;
  let approach = -1;
  for (const e of L.a < L.b ? [L.a, L.b] : [L.b, L.a]) {
    if (!s.nodes[e].alive) continue;
    if (row[e] < d) {
      d = row[e];
      approach = e;
    }
  }
  return { d, approach };
}

function linkUsable(s: SimState, l: number): boolean {
  const L = s.world.links[l];
  return s.links[l].routingUp && s.nodes[L.a].alive && s.nodes[L.b].alive;
}

export function chooseTarget(s: SimState, profile: TargetProfile, u: number, selfId: number): TargetChoice {
  const row = distRow(s, u);
  const w = s.world;
  if (profile === 'spof_link') {
    let best: TargetChoice = NO_TARGET;
    let bestD = INF;
    for (const l of s.spof) {
      if (!linkUsable(s, l)) continue;
      if (committedLoad(s, l, selfId) >= w.links[l].capacity) continue;
      const { d, approach } = linkDistance(s, row, l);
      if (d < bestD) {
        bestD = d;
        best = { node: -1, link: l, approach };
      }
    }
    if (best.link >= 0) return best;
    let minCap = INF;
    for (let l = 0; l < w.links.length; l++) if (linkUsable(s, l)) minCap = Math.min(minCap, w.links[l].capacity);
    for (let l = 0; l < w.links.length; l++) {
      if (!linkUsable(s, l) || w.links[l].capacity !== minCap) continue;
      const { d, approach } = linkDistance(s, row, l);
      if (d < bestD) {
        bestD = d;
        best = { node: -1, link: l, approach };
      }
    }
    return best;
  }
  if (profile === 'firewall_then_any') {
    const fw = bestNode(s, row, (i) => w.kind[i] === 'firewall');
    if (fw >= 0) return { node: fw, link: -1, approach: -1 };
  } else if (profile === 'hub_dns_storage') {
    const t = bestNode(s, row, (i) => w.kind[i] === 'hub' || w.kind[i] === 'dns' || w.kind[i] === 'vault');
    if (t >= 0) return { node: t, link: -1, approach: -1 };
  } else if (profile === 'defense_then_any') {
    const t = bestNode(s, row, (i) => isActiveDefense(w, i));
    if (t >= 0) return { node: t, link: -1, approach: -1 };
  } else if (profile === 'attach_defense') {
    const max = s.bal.payloads.slowloris.attachMax;
    const t = bestNode(s, row, (i) => isActiveDefense(w, i) && slowlorisOn(s, i, selfId) < max);
    if (t >= 0) return { node: t, link: -1, approach: -1 };
  }
  // "Nearest any" goes for *services*. Routers and firewalls are infrastructure (the maze itself,
  // like CoC walls): only targeted once no service is left — units still hit firewalls when blocked,
  // SYN Floods break gates, Amplifiers cut links. Border Routers go last.
  let t = bestNode(s, row, (i) => w.weight[i] > 0 && !isInfra(w, i) && w.kind[i] !== 'border');
  if (t < 0) t = bestNode(s, row, (i) => isInfra(w, i));
  if (t < 0) t = bestNode(s, row, (i) => w.kind[i] === 'border');
  return t >= 0 ? { node: t, link: -1, approach: -1 } : NO_TARGET;
}

// ---------------------------------------------------------------- geometry

export function unitXY(s: SimState, u: UnitState): [number, number] {
  const w = s.world;
  if (u.pos.at === 'node') return [w.cx[u.pos.node], w.cy[u.pos.node]];
  const { from, to, progress, link } = u.pos;
  const len = w.links[link].length;
  return [
    w.cx[from] + idiv((w.cx[to] - w.cx[from]) * progress, len),
    w.cy[from] + idiv((w.cy[to] - w.cy[from]) * progress, len),
  ];
}

// ---------------------------------------------------------------- damage

function hurtUnit(s: SimState, u: UnitState, dmg: number, by: number) {
  if (u.hp <= 0 || dmg <= 0) return;
  u.hp -= dmg;
  u.lastHitBy = by;
  s.stats.defDamage[by] += dmg;
}

function dropUnit(u: UnitState) {
  u.hp = 0;
  u.lastHitBy = DROPPED;
}

function attackNode(s: SimState, u: UnitState, node: number) {
  const p = s.bal.payloads[u.kind];
  let dmg = scaleByLevel(p.dpsTick, 1, s.bal.rules.levelDpsPct);
  if (s.world.kind[node] === 'firewall' && 'vsFirewallPct' in p) dmg = idiv(dmg * p.vsFirewallPct, 100);
  if ((s.world.kind[node] === 'hub' || s.world.kind[node] === 'dns') && 'vsHubDnsPct' in p) dmg = idiv(dmg * p.vsHubDnsPct, 100);
  if (dmg <= 0) return;
  s.nodes[node].hp -= dmg;
  s.stats.damage[u.kind] += dmg;
}

function classOf(s: SimState, u: UnitState): number {
  return CLASS_CODE[s.bal.payloads[u.kind].class];
}

function classMult(s: SimState, defense: 'firewall' | 'ids' | 'ratelimiter', u: UnitState): number {
  return s.bal.classMultPct[defense][s.bal.payloads[u.kind].class];
}

// ---------------------------------------------------------------- units

function enterLink(u: UnitState, from: number, link: number, to: number) {
  u.pos = { at: 'link', link, from, to, progress: 0 };
  u.mode = 'moving';
  u.arrived = false;
}

/** Returns true when the unit arrived at a node this tick (and should act). */
function moveAlongLink(s: SimState, u: UnitState): boolean {
  if (u.pos.at !== 'link') return false;
  const p = s.bal.payloads[u.kind];
  let speed = p.speed;
  if (u.slowedTick === s.tick - 1) speed = idiv(speed * (100 - s.bal.nodes.ratelimiter.slowPct), 100);
  const pos = u.pos;
  const len = s.world.links[pos.link].length;
  pos.progress += speed;
  if (u.kind === 'amp' && u.targetLink === pos.link && pos.progress * 2 >= len) {
    pos.progress = idiv(len, 2);
    u.mode = 'parked';
    return false;
  }
  if (pos.progress < len) return false;
  if (!s.nodes[pos.to].alive) {
    dropUnit(u);
    return false;
  }
  u.pos = { at: 'node', node: pos.to };
  u.arrived = true;
  u.mode = 'forwarding';
  u.wait = 0;
  return true;
}

function recordFwEntry(s: SimState, node: number) {
  const ns = s.nodes[node];
  const fw = s.world.fw[node]!;
  ns.fwEntries[s.tick % 10]++;
  let count = 0;
  for (let i = 0; i < 10; i++) count += ns.fwEntries[i];
  if (count > fw.throughput) {
    if (ns.fwOverloadedUntil <= s.tick) s.events.push({ t: 'fwOverload', node: s.world.ids[node] });
    ns.fwOverloadedUntil = s.tick + fw.overloadTicks;
  }
}

/** Whether a unit at firewall `node` is currently blocked from passing. */
function fwBlocks(s: SimState, u: UnitState, node: number): boolean {
  // Frag Storm evasion: ACL denies and fail-closed overloads never stop it (inspection still hurts).
  if ('evasion' in s.bal.payloads[u.kind]) return false;
  const fw = s.world.fw[node]!;
  const overloaded = s.nodes[node].fwOverloadedUntil > s.tick;
  if (overloaded) return fw.failClosed;
  return fw.deny[classOf(s, u)];
}

function reveal(s: SimState, node: number) {
  const ns = s.nodes[node];
  if (!ns.revealed) {
    ns.revealed = true;
    s.events.push({ t: 'fwReveal', node: s.world.ids[node] });
  }
}

/** The unit is at node `n` and ready to act (M0 spec §7.8). */
function act(s: SimState, u: UnitState, n: number) {
  const w = s.world;
  const profile = s.bal.payloads[u.kind].target as TargetProfile;
  const t = chooseTarget(s, profile, n, u.id);
  u.targetNode = t.node;
  u.targetLink = t.link;
  u.approach = t.approach;
  if (t.node < 0 && t.link < 0) {
    u.mode = 'holding';
    u.wait = s.bal.rules.holdRetryTicks;
    u.arrived = false;
    return;
  }
  if (t.node === n) {
    u.mode = 'attacking';
    u.arrived = false;
    attackNode(s, u, n);
    return;
  }
  if (u.arrived) {
    u.arrived = false;
    if (w.fw[n] && s.nodes[n].alive) {
      recordFwEntry(s, n);
      if (fwBlocks(s, u, n)) {
        u.mode = 'blocked';
        reveal(s, n);
        attackNode(s, u, n);
        return;
      }
      const overloaded = s.nodes[n].fwOverloadedUntil > s.tick; // fail-open: no inspection
      u.mode = 'forwarding';
      if (!overloaded) {
        const fw = w.fw[n]!;
        hurtUnit(s, u, idiv(fw.inspectDmg * classMult(s, 'firewall', u), 100), n);
        u.wait = s.bal.rules.forwardDelayTicks + fw.inspectDelay;
      } else {
        u.wait = s.bal.rules.forwardDelayTicks;
      }
      if (u.wait > 0) return;
    } else if (w.transit[n] && s.nodes[n].alive && s.bal.rules.forwardDelayTicks > 0) {
      u.mode = 'forwarding';
      u.wait = s.bal.rules.forwardDelayTicks;
      return;
    }
  }
  if (t.link >= 0 && t.approach === n) {
    const L = w.links[t.link];
    enterLink(u, n, t.link, L.a === n ? L.b : L.a);
    return;
  }
  const dest = t.node >= 0 ? t.node : t.approach;
  const hops = nextHops(s, n, dest);
  if (hops.length === 0) {
    u.mode = 'holding';
    u.wait = s.bal.rules.holdRetryTicks;
    return;
  }
  const pick = w.ecmp ? hops[s.rr[n]++ % hops.length] : hops[0];
  enterLink(u, n, pick.link, pick.node);
}

function processUnit(s: SimState, u: UnitState) {
  if (u.hp <= 0) return;
  if (u.mode === 'parked') {
    if (u.pos.at !== 'link') return;
    const L = s.world.links[u.pos.link];
    if (s.nodes[L.a].alive && s.nodes[L.b].alive) return;
    u.mode = 'moving';
    u.targetLink = -1;
  }
  if (u.mode === 'moving') {
    if (!moveAlongLink(s, u)) return;
  }
  if (u.pos.at !== 'node') return;
  const n = u.pos.node;
  switch (u.mode) {
    case 'attacking': {
      const t = u.targetNode;
      if (t >= 0 && s.nodes[t].alive && s.nodes[t].hp > 0) attackNode(s, u, t);
      else {
        u.mode = 'forwarding';
        u.wait = 0;
      }
      return;
    }
    case 'blocked': {
      if (s.nodes[n].alive && s.nodes[n].hp > 0 && fwBlocks(s, u, n)) {
        attackNode(s, u, n);
        return;
      }
      // unblocked: pass through the firewall logic again (if it still stands)
      u.arrived = s.nodes[n].alive;
      u.mode = 'forwarding';
      u.wait = 0;
      act(s, u, n);
      return;
    }
    case 'forwarding':
    case 'holding': {
      if (u.wait > 0) {
        u.wait--;
        if (u.wait > 0) return;
      }
      act(s, u, n);
      return;
    }
  }
}

// ---------------------------------------------------------------- defenses

function findUnitIndex(s: SimState, id: number): number {
  let lo = 0;
  let hi = s.units.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = s.units[mid].id;
    if (v === id) return mid;
    if (v < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

function runDefenses(s: SimState) {
  const w = s.world;
  const bal = s.bal;
  // Unit positions are computed once per tick; defenses then scan flat arrays.
  const m = s.units.length;
  const ux = new Int32Array(m);
  const uy = new Int32Array(m);
  let anySlow = false;
  for (let k = 0; k < m; k++) {
    const [x, y] = unitXY(s, s.units[k]);
    ux[k] = x;
    uy[k] = y;
    if (s.units[k].kind === 'slowloris') anySlow = true;
  }
  // Slowloris attached per node: alive, standing at its target defense, holding it open.
  const attached = anySlow ? new Int32Array(w.n) : null;
  if (attached)
    for (const u of s.units)
      if (u.kind === 'slowloris' && u.hp > 0 && u.mode === 'attacking' && u.pos.at === 'node' && u.pos.node === u.targetNode) attached[u.targetNode]++;
  const fireRatePct = bal.payloads.slowloris.fireRatePct;
  for (let i = 0; i < w.n; i++) {
    const ns = s.nodes[i];
    if (!ns.alive || ns.hp <= 0 || ns.dark) continue;
    const kind = w.kind[i];
    if (kind === 'ids') {
      const b = bal.nodes.ids;
      if (ns.cooldown > 0) ns.cooldown--;
      if (ns.cooldown > 0) continue;
      const r2 = b.range * b.range;
      let target: UnitState | undefined;
      const ci = ns.currentTarget >= 0 ? findUnitIndex(s, ns.currentTarget) : -1;
      if (ci >= 0 && s.units[ci].hp > 0 && dist2(ux[ci], uy[ci], w.cx[i], w.cy[i]) <= r2) target = s.units[ci];
      if (!target) {
        let bestD = INF * 4;
        for (let k = 0; k < m; k++) {
          if (s.units[k].hp <= 0) continue;
          const d = dist2(ux[k], uy[k], w.cx[i], w.cy[i]);
          if (d <= r2 && d < bestD) {
            bestD = d;
            target = s.units[k];
          }
        }
      }
      if (!target) {
        ns.currentTarget = -1;
        continue;
      }
      ns.currentTarget = target.id;
      const dmg = scaleByLevel(b.hitDmg, w.level[i], bal.rules.levelDpsPct);
      hurtUnit(s, target, idiv(dmg * classMult(s, 'ids', target), 100), i);
      s.events.push({ t: 'shot', from: w.ids[i], unit: target.id });
      ns.cooldown = attached && attached[i] > 0 ? idiv(b.cooldownTicks * 100, fireRatePct) : b.cooldownTicks;
    } else if (kind === 'ratelimiter') {
      const b = bal.nodes.ratelimiter;
      const r2 = b.range * b.range;
      let dmg = scaleByLevel(b.auraDpsTick, w.level[i], bal.rules.levelDpsPct);
      if (attached && attached[i] > 0) dmg = idiv(dmg * fireRatePct, 100);
      for (let k = 0; k < m; k++) {
        const u = s.units[k];
        if (u.hp <= 0) continue;
        if (dist2(ux[k], uy[k], w.cx[i], w.cy[i]) > r2) continue;
        hurtUnit(s, u, idiv(dmg * classMult(s, 'ratelimiter', u), 100), i);
        u.slowedTick = s.tick;
      }
    }
  }
}

// ---------------------------------------------------------------- per-tick phases

function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = (px - ax) * dx + (py - ay) * dy;
  if (len2 === 0 || t <= 0) return dist2(px, py, ax, ay);
  if (t >= len2) return dist2(px, py, bx, by);
  return dist2(px, py, ax + idiv(dx * t, len2), ay + idiv(dy * t, len2));
}

/** Expire Op effects whose time is up (start of the input phase). */
function expireOps(s: SimState) {
  if (s.bursts.length) {
    const keep = s.bursts.filter((b) => b.until > s.tick);
    if (keep.length !== s.bursts.length) {
      for (let k = 0; k < s.bursts.length - keep.length; k++) s.events.push({ t: 'opEnd', op: 'dnsamp' });
      s.bursts = keep;
    }
  }
  if (s.lsa.length) {
    const done = s.lsa.filter((o) => o.until <= s.tick);
    if (done.length) {
      s.lsa = s.lsa.filter((o) => o.until > s.tick);
      for (const o of done) {
        s.world.links[o.link].cost = o.base;
        s.events.push({ t: 'opEnd', op: 'lsa', link: s.world.links[o.link].id });
      }
      recomputeRouting(s);
      s.events.push({ t: 'routingChanged', links: done.map((o) => s.world.links[o.link].id) });
    }
  }
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Cast an Op (GAME_FEEL_PLAN.md "Ops"). An invalid cast is ignored and costs nothing. */
function castOp(s: SimState, inp: CastInput) {
  const w = s.world;
  const ops = s.bal.ops;
  if (!OP_KINDS.includes(inp.op) || s.opsLeft[inp.op] <= 0) return;
  if (inp.op === 'lsa') {
    const l = isInt(inp.link) ? w.linkIdx.get(inp.link) : undefined;
    if (l === undefined || !isInt(inp.cost) || !ops.lsa.costs.includes(inp.cost)) return;
    const L = w.links[l];
    if (!s.nodes[L.a].alive || !s.nodes[L.b].alive) return;
    const prev = s.lsa.find((o) => o.link === l);
    const base = prev ? prev.base : L.cost;
    s.lsa = s.lsa.filter((o) => o.link !== l);
    s.lsa.push({ link: l, cost: inp.cost, base, until: s.tick + ops.lsa.ticks });
    s.lsa.sort((p, q) => p.link - q.link);
    L.cost = inp.cost;
    recomputeRouting(s);
    s.opsLeft.lsa--;
    s.stats.opsUsed.lsa++;
    s.events.push({ t: 'cast', op: 'lsa', x: idiv(w.cx[L.a] + w.cx[L.b], 2), y: idiv(w.cy[L.a] + w.cy[L.b], 2), link: L.id, cost: inp.cost });
    s.events.push({ t: 'routingChanged', links: [L.id] });
    return;
  }
  if (!isInt(inp.x) || !isInt(inp.y)) return;
  const x = inp.x;
  const y = inp.y;
  if (inp.op === 'portscan') {
    const r2 = ops.portscan.radius * ops.portscan.radius;
    s.opsLeft.portscan--;
    s.stats.opsUsed.portscan++;
    s.events.push({ t: 'cast', op: 'portscan', x, y });
    for (let i = 0; i < w.n; i++) if (w.fw[i] && dist2(w.cx[i], w.cy[i], x, y) <= r2) reveal(s, i);
    return;
  }
  // DNS Amp Burst: needs a live DNS Server (the reflector) within range of the point.
  const b = ops.dnsamp;
  const rr2 = b.reflectorRange * b.reflectorRange;
  let reflector = false;
  for (let i = 0; i < w.n; i++)
    if (w.kind[i] === 'dns' && s.nodes[i].alive && !s.nodes[i].breached && dist2(w.cx[i], w.cy[i], x, y) <= rr2) reflector = true;
  if (!reflector) return;
  s.opsLeft.dnsamp--;
  s.stats.opsUsed.dnsamp++;
  s.events.push({ t: 'cast', op: 'dnsamp', x, y });
  const r2 = b.radius * b.radius;
  for (let i = 0; i < w.n; i++) {
    const ns = s.nodes[i];
    if (!ns.alive || ns.hp <= 0 || dist2(w.cx[i], w.cy[i], x, y) > r2) continue;
    const dmg = Math.min(ns.hp, b.damage);
    ns.hp -= b.damage;
    s.stats.opDamage += dmg;
  }
  const links: number[] = [];
  for (let l = 0; l < w.links.length; l++) {
    const L = w.links[l];
    if (segDist2(x, y, w.cx[L.a], w.cy[L.a], w.cx[L.b], w.cy[L.b]) <= r2) links.push(l);
  }
  if (links.length) s.bursts.push({ until: s.tick + b.ticks, links });
}

function applyInputs(s: SimState, inputs: Input[]) {
  if (s.ext) expireOps(s);
  for (const inp of inputs) {
    if (inp.tick !== s.tick) continue;
    if (inp.kind === 'surrender') {
      s.surrendered = true;
      continue;
    }
    if (inp.kind === 'cast') {
      castOp(s, inp);
      continue;
    }
    const b = s.world.idx.get(inp.border);
    if (b === undefined || s.world.kind[b] !== 'border' || !s.nodes[b].alive) continue;
    if (!PAYLOAD_KINDS.includes(inp.payload) || s.armyLeft[inp.payload] <= 0) continue;
    s.armyLeft[inp.payload]--;
    const p = s.bal.payloads[inp.payload];
    for (let k = 0; k < p.squad; k++) {
      const hp = scaleByLevel(p.hp, 1, s.bal.rules.levelHpPct);
      const u: UnitState = {
        id: s.nextUnitId++,
        kind: inp.payload,
        hp,
        maxHp: hp,
        pos: { at: 'node', node: b },
        mode: 'forwarding',
        wait: 0,
        arrived: false,
        targetNode: -1,
        targetLink: -1,
        approach: -1,
        slowedTick: -10,
        lastHitBy: -1,
      };
      s.units.push(u);
      s.stats.deployed[inp.payload]++;
      s.stats.deployedAny = true;
      s.events.push({ t: 'spawn', unit: u.id, kind: u.kind, border: inp.border });
    }
  }
}

function updateLinkLoads(s: SimState) {
  const w = s.world;
  for (const ls of s.links) ls.load = 0;
  for (const u of s.units) {
    if (u.hp <= 0 || u.pos.at !== 'link') continue;
    const p = s.bal.payloads[u.kind];
    if (u.mode === 'parked' && 'loadParked' in p) s.links[u.pos.link].load += p.loadParked;
    else if (u.mode === 'moving' && 'loadTraversing' in p) s.links[u.pos.link].load += p.loadTraversing;
  }
  for (const b of s.bursts) for (const l of b.links) s.links[l].load += s.bal.ops.dnsamp.load;
  for (let l = 0; l < w.links.length; l++) {
    const ls = s.links[l];
    const L = w.links[l];
    const sat = ls.load >= L.capacity;
    if (sat !== ls.saturated) {
      ls.saturated = sat;
      s.events.push(sat ? { t: 'linkSaturated', link: L.id } : { t: 'linkCleared', link: L.id });
    }
    ls.rawUp = s.nodes[L.a].alive && s.nodes[L.b].alive && !sat;
    // convergence scheduling
    if (ls.rawUp !== ls.routingUp) {
      if (ls.changeAt < 0) ls.changeAt = s.tick + s.bal.rules.convergenceTicks;
    } else {
      ls.changeAt = -1;
    }
  }
  // apply due routing changes
  const flipped: number[] = [];
  for (let l = 0; l < w.links.length; l++) {
    const ls = s.links[l];
    if (ls.changeAt >= 0 && ls.changeAt <= s.tick) {
      ls.routingUp = ls.rawUp;
      ls.changeAt = -1;
      flipped.push(w.links[l].id);
    }
  }
  if (flipped.length > 0) {
    s.upCache = null;
    recomputeRouting(s);
    s.events.push({ t: 'routingChanged', links: flipped });
  }
}

/** Reachability of every node right now, including the DNS rule (hubs go dark without an online DNS). */
function reachNow(s: SimState): boolean[] {
  const w = s.world;
  const reach = computeReach(w, upArr(s), aliveArr(s), { blocked: (v) => isFwBlocking(s, v) });
  let dnsOnline = false;
  for (let i = 0; i < w.n; i++) if (w.kind[i] === 'dns' && s.nodes[i].alive && reach[i]) dnsOnline = true;
  if (w.hasDns && !dnsOnline) for (let i = 0; i < w.n; i++) if (w.kind[i] === 'hub') reach[i] = false;
  return reach;
}

function updateReachability(s: SimState, count: boolean) {
  const w = s.world;
  const reach = reachNow(s);
  for (let i = 0; i < w.n; i++) {
    const ns = s.nodes[i];
    const r = reach[i];
    ns.reachable = r;
    if (!count || !ns.alive) continue;
    if (!r) {
      ns.unreachableTicks++;
      ns.contiguousUnreachable++;
    } else {
      ns.contiguousUnreachable = 0;
    }
    if (!ns.breached && ns.unreachableTicks >= s.bal.rules.breachTicks) {
      ns.breached = true;
      s.stats.breaches.push({ node: i, tick: s.tick });
      s.events.push({ t: 'breach', node: w.ids[i] });
    }
    if (w.kind[i] === 'ids' || w.kind[i] === 'ratelimiter') {
      const dark = ns.contiguousUnreachable >= s.bal.rules.defenseDarkAfterTicks;
      if (dark !== ns.dark) {
        ns.dark = dark;
        s.events.push({ t: 'dark', node: w.ids[i], dark });
      }
    }
  }
}

function cleanup(s: SimState) {
  const w = s.world;
  let died = false;
  for (let i = 0; i < w.n; i++) {
    const ns = s.nodes[i];
    if (ns.alive && ns.hp <= 0) {
      ns.hp = 0;
      ns.alive = false;
      s.aliveCache = null;
      died = true;
      s.events.push({ t: 'nodeDestroyed', node: w.ids[i] });
      for (const u of s.units) if (u.hp > 0 && u.pos.at === 'link' && u.pos.to === i) dropUnit(u);
    }
  }
  // Rows of newly dead sources must switch to the rubble rule.
  if (died) for (let i = 0; i < w.n; i++) if (!s.nodes[i].alive) s.rows[i] = undefined;
  const keep: UnitState[] = [];
  for (const u of s.units) {
    if (u.hp > 0) {
      keep.push(u);
      continue;
    }
    s.stats.lost[u.kind]++;
    const by = u.lastHitBy;
    if (by >= 0) s.stats.defKills[by]++;
    s.events.push({ t: 'unitDied', unit: u.id, by: by >= 0 ? w.ids[by] : 'drop' });
  }
  s.units = keep;
}

export function computeOutageBp(s: SimState): number {
  const w = s.world;
  let off = 0;
  for (let i = 0; i < w.n; i++) if (!s.nodes[i].alive || s.nodes[i].breached) off += w.weight[i];
  return w.totalWeight === 0 ? 0 : idiv(10000 * off, w.totalWeight);
}

/**
 * Whether the network is still settling with no unit on the board: a routing change is scheduled
 * (or will be next tick, e.g. a building destroyed this very tick), or an alive building that counts
 * toward the outage is cut off and its breach clock is still running. While this holds, a spent
 * army does not end the raid: the cut-off buildings get to go dark (or come back).
 */
function cutoffPending(s: SimState): boolean {
  const w = s.world;
  if (s.bursts.length || s.lsa.length) return true; // an Op is still bending the network
  for (let l = 0; l < w.links.length; l++) {
    const ls = s.links[l];
    if (ls.changeAt >= 0) return true;
    // No units means no load, so the cable's next raw state is just "both ends alive".
    if ((s.nodes[w.links[l].a].alive && s.nodes[w.links[l].b].alive) !== ls.routingUp) return true;
  }
  const reach = reachNow(s);
  for (let i = 0; i < w.n; i++) {
    const ns = s.nodes[i];
    if (ns.alive && w.weight[i] > 0 && !ns.breached && !reach[i]) return true;
  }
  return false;
}

function score(s: SimState) {
  s.outageBp = computeOutageBp(s);
  const noc = s.world.noc;
  const nocOff = noc >= 0 && (!s.nodes[noc].alive || s.nodes[noc].breached);
  const st = s.stars;
  if (!st.sev3 && s.outageBp >= 5000) {
    st.sev3 = true;
    s.events.push({ t: 'star', which: 'sev3' });
  }
  if (!st.sev2 && nocOff) {
    st.sev2 = true;
    s.events.push({ t: 'star', which: 'sev2' });
  }
  if (!st.sev1 && s.outageBp >= 10000) {
    st.sev1 = true;
    s.events.push({ t: 'star', which: 'sev1' });
  }
  st.count = (st.sev3 ? 1 : 0) + (st.sev2 ? 1 : 0) + (st.sev1 ? 1 : 0);

  let reason: EndReason | null = null;
  if (s.surrendered) reason = 'surrender';
  else if (s.outageBp >= 10000) reason = 'total';
  else if (
    s.stats.deployedAny &&
    s.units.length === 0 &&
    PAYLOAD_KINDS.every((k) => s.armyLeft[k] <= 0) &&
    !cutoffPending(s)
  )
    reason = 'exhausted';
  else if (s.tick + 1 >= s.bal.rules.raidTicks) reason = 'time';
  if (reason) {
    s.ended = true;
    s.endReason = reason;
    s.events.push({ t: 'end', reason });
  }
}

/** Advance exactly one tick. Mutates and returns `s`. */
export function step(s: SimState, inputs: Input[] = []): SimState {
  if (s.ended) return s;
  s.events = [];
  for (let i = 0; i < s.world.n; i++) if (s.world.fw[i]) s.nodes[i].fwEntries[s.tick % 10] = 0;
  applyInputs(s, inputs); // 1
  updateLinkLoads(s); // 2-4
  updateReachability(s, true); // 5
  for (const u of [...s.units]) processUnit(s, u); // 6
  runDefenses(s); // 7
  cleanup(s); // 8
  score(s); // 9
  s.tick++;
  return s;
}

// ---------------------------------------------------------------- results

export function raidResult(s: SimState): RaidResult {
  const w = s.world;
  const perDefense: RaidResult['perDefense'] = [];
  for (let i = 0; i < w.n; i++) {
    const k = w.kind[i];
    if (k === 'firewall' || k === 'ids' || k === 'ratelimiter')
      perDefense.push({ node: w.ids[i], kind: k, damageDealt: s.stats.defDamage[i], kills: s.stats.defKills[i] });
  }
  return {
    stars: { ...s.stars },
    outageBp: s.outageBp,
    endReason: s.endReason ?? 'time',
    ticks: s.tick,
    perDefense,
    perPayload: PAYLOAD_KINDS.map((kind) => ({
      kind,
      deployed: s.stats.deployed[kind],
      lost: s.stats.lost[kind],
      damageDealt: s.stats.damage[kind],
    })),
    breaches: s.stats.breaches.map((b) => ({ node: w.ids[b.node], tick: b.tick })),
    opsUsed: OP_KINDS.filter((op) => s.stats.opsUsed[op] > 0).map((op) => ({ op, used: s.stats.opsUsed[op] })),
  };
}

/** Group inputs by tick for replay playback. */
export function indexInputs(inputs: Input[]): Map<number, Input[]> {
  const m = new Map<number, Input[]>();
  for (const i of inputs) {
    const list = m.get(i.tick);
    if (list) list.push(i);
    else m.set(i.tick, [i]);
  }
  return m;
}
