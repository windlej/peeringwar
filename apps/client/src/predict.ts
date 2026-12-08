/**
 * Scout truth: what a payload sent into one Border Router will actually do, measured by running the
 * real (deterministic) sim on this layout, never by hand-derived rules. Given the same inputs, the
 * live raid plays out exactly like the prediction, so every sentence built here is a fact about a
 * concrete plan ("one squad", "your 4 squads, one a second"), not a guess.
 *
 * Pure (no game state, no DOM): unit-tested in apps/client/test/predict.test.ts.
 */
import { PREVIEW_PROFILES, chooseTarget, computeOutageBp, createRaid, destroyForPreview, m0Balance, previewChain, previewProfile, step } from '@peeringwar/sim';
import type { Balance, Input, Layout, NodeKind, PayloadKind, SimState } from '@peeringwar/sim';
import { PAYLOAD_PROFILE, cableFromTo, cableLabel, nodeName, previewTarget } from './raidToasts';

/** Same names as game.ts PAYLOAD_NAME (kept here so this module stays free of game state). */
export const PAYLOAD_TITLE: Record<PayloadKind, string> = { ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier', http: 'HTTP Flood', slowloris: 'Slowloris', frag: 'Frag Storm' };

export interface FloodOpts {
  payload?: PayloadKind;
  /** Squads sent into this border (default 1: one click). */
  squads?: number;
  /** Ticks between squads (default 10: one squad a second). 0 = all at once. */
  gap?: number;
  bal?: Balance;
}

export interface FloodPrediction {
  border: number;
  /** Where the payload heads first, as the Route Preview names it: "NOC", "Customer Hub 40". */
  target: string;
  /** Cables whose routing dropped because they were jammed (both ends still standing), in order. */
  jamLinks: number[];
  /** `cableLabel` of each jam link: "Border Router 2 → Router 10". */
  jamCables: string[];
  /** Buildings cut off (can't reach a Border Router) the moment the first jam drops routing. */
  cutNodes: number[];
  cutNames: string[];
  /** Whole-percent outage when this plan has played out (raid end). */
  pctDark: number;
  /** True when this plan never jams a cable long enough to drop routing. */
  noJam: boolean;
  stars: { half: boolean; noc: boolean; all: boolean };
  /** Seconds from the first squad until the first building goes dark (cut off 10 s or destroyed); null if none. */
  secondsToDark: number | null;
  // ---- extras (beyond the shared contract)
  payload: PayloadKind;
  squads: number;
  gap: number;
  /** How long the first jam kept routing down, in seconds (null when noJam). */
  jamSeconds: number | null;
  /** Every building dark at the end of the plan (cut off 10 s or destroyed), in the order it went dark. */
  darkNodes: number[];
  darkNames: string[];
  /** Defenses that killed units in this plan (kills > 0), most kills first, then by id (final sim state). */
  defenseKills: { node: number; kills: number }[];
  /** Units (not squads) this plan deployed: squads × the payload's squad size. */
  unitsSent: number;
}

const DEFENSES: NodeKind[] = ['firewall', 'ids', 'ratelimiter'];

/** True when the layout has any defense (firewall, IDS sensor, Rate Limiter). */
export function hasDefenses(layout: Layout): boolean {
  return layout.nodes.some((n) => DEFENSES.includes(n.kind));
}

export function borderIds(layout: Layout): number[] {
  return layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id).sort((a, b) => a - b);
}

const memo = new WeakMap<Layout, Map<string, FloodPrediction>>();

/**
 * Run the real sim: `squads` squads of `payload` into `border`, the first at tick 0 and one every
 * `gap` ticks after, nothing else, until the raid ends. Memoized per (layout, border, payload, squads, gap).
 */
export function predictFlood(layout: Layout, border: number, opts: FloodOpts = {}): FloodPrediction {
  const payload = opts.payload ?? 'ping';
  const squads = Math.max(1, Math.floor(opts.squads ?? 1));
  const gap = Math.max(0, Math.floor(opts.gap ?? 10));
  const bal = opts.bal ?? m0Balance;
  const key = `${border}|${payload}|${squads}|${gap}|${bal.version}`;
  let byKey = memo.get(layout);
  if (!byKey) memo.set(layout, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const p = run(layout, border, payload, squads, gap, bal);
  byKey.set(key, p);
  return p;
}

function run(layout: Layout, border: number, payload: PayloadKind, squads: number, gap: number, bal: Balance): FloodPrediction {
  const out: FloodPrediction = {
    border, target: 'no target', jamLinks: [], jamCables: [], cutNodes: [], cutNames: [], pctDark: 0, noJam: true,
    stars: { half: false, noc: false, all: false }, secondsToDark: null,
    payload, squads, gap, jamSeconds: null, darkNodes: [], darkNames: [], defenseKills: [], unitsSent: 0,
  };
  let s: SimState;
  try {
    s = createRaid({ simVersion: 'predict', balanceVersion: bal.version, layout, army: { [payload]: squads }, seed: 1 }, bal);
  } catch {
    return out; // a layout (or army) the sim refuses: nothing to predict
  }
  const profile = PAYLOAD_PROFILE[payload];
  if (PREVIEW_PROFILES.includes(profile)) out.target = previewTarget(layout, previewProfile(s, border, profile));

  const w = s.world;
  const inputs = new Map<number, Input[]>();
  for (let k = 0; k < squads; k++) {
    const t = k * gap;
    inputs.set(t, [...(inputs.get(t) ?? []), { tick: t, kind: 'deploy', payload, border }]);
  }
  let firstJam = -1; // link index
  let jamDown = -1;
  let jamUp = -1;
  const darkAt = new Map<number, number>(); // node id -> tick it went dark
  while (!s.ended) {
    const t = s.tick;
    const before = s.nodes.map((n) => n.reachable);
    step(s, inputs.get(t) ?? []);
    for (const e of s.events) {
      if (e.t === 'routingChanged') {
        for (const id of e.links) {
          const li = w.links.findIndex((l) => l.id === id);
          if (li < 0) continue;
          const L = w.links[li];
          const ls = s.links[li];
          if (!ls.routingUp && s.nodes[L.a].alive && s.nodes[L.b].alive) {
            // Down with both ends standing: the cable is jammed (saturated), not cut by rubble.
            if (!out.jamLinks.includes(id)) out.jamLinks.push(id);
            if (firstJam < 0) {
              firstJam = li;
              jamDown = t;
              out.cutNodes = cutOff(s, layout, L.a, L.b, before);
            }
          }
        }
      } else if ((e.t === 'breach' || e.t === 'nodeDestroyed') && !darkAt.has(e.node)) {
        darkAt.set(e.node, t);
      }
    }
    // The first jam ends when routing comes back, or when an end is destroyed (then it is rubble, not a jam).
    if (firstJam >= 0 && jamUp < 0 && t > jamDown) {
      const L = w.links[firstJam];
      if (s.links[firstJam].routingUp || !s.nodes[L.a].alive || !s.nodes[L.b].alive) jamUp = t;
    }
  }
  out.noJam = out.jamLinks.length === 0;
  out.jamCables = out.jamLinks.map((id) => cableLabel(layout, id));
  out.cutNames = out.cutNodes.map((id) => nodeName(layout, id));
  if (firstJam >= 0) out.jamSeconds = ((jamUp >= 0 ? jamUp : s.tick) - jamDown) * bal.rules.tickMs / 1000;
  out.darkNodes = [...darkAt.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([id]) => id);
  out.darkNames = out.darkNodes.map((id) => nodeName(layout, id));
  if (out.darkNodes.length) out.secondsToDark = Math.round(((darkAt.get(out.darkNodes[0])! + 1) * bal.rules.tickMs) / 100) / 10;
  out.pctDark = Math.round(computeOutageBp(s) / 100);
  out.stars = { half: s.stars.sev3, noc: s.stars.sev2, all: s.stars.sev1 };
  out.unitsSent = s.stats.deployed[payload];
  const kills: { node: number; kills: number }[] = [];
  for (let i = 0; i < w.n; i++) if (s.stats.defKills[i] > 0) kills.push({ node: w.ids[i], kills: s.stats.defKills[i] });
  out.defenseKills = kills.sort((a, b) => b.kills - a.kills || a.node - b.node);
  return out;
}

/**
 * "Rate Limiter 32 stops ≈27 of 50 Ping Floods, IDS Sensor 31 ≈9." or "No defense touches this plan."
 * `max` caps how many defenses are named.
 */
export function lossesText(layout: Layout, p: FloodPrediction, max = 3): string {
  if (!p.defenseKills.length) return 'No defense touches this plan.';
  const unit = p.payload === 'ping' ? 'Pings' : `${PAYLOAD_TITLE[p.payload]}s`;
  const shown = p.defenseKills.slice(0, max);
  const parts = shown.map((d, i) => (i === 0 ? `${nodeName(layout, d.node)} stops ≈${d.kills} of ${p.unitsSent} ${unit}` : `${nodeName(layout, d.node)} ≈${d.kills}`));
  const more = p.defenseKills.length - shown.length;
  return `Losses in this plan: ${parts.join(', ')}${more > 0 ? `, and ${plural(more, 'more defense')}` : ''}.`;
}

// ------------------------------------------------------------ ECMP split

export interface EcmpSplit {
  /** The first building on the door's route with more than one equal-cost next hop. */
  at: number;
  /** The next hops it splits between (ascending id). */
  via: number[];
  /** The target squads are heading for when they split (id). */
  toward: number;
  /** Which step of the route chain that target is (0 = the first target). */
  step: number;
}

const splitMemo = new WeakMap<Layout, Map<string, EcmpSplit | null>>();

/**
 * Where a swarm from `border` splits across equal-cost paths: the first node on the Route Preview
 * path (sim.previewProfile, the real forwarding rule) with more than one outgoing edge. The path to
 * the first target is checked first; if it never forks, each later target of the route chain is
 * checked in turn (earlier targets marked destroyed, exactly like sim.previewChain). Null when the
 * layout has ECMP off or no route from this door ever forks.
 */
export function ecmpSplit(layout: Layout, border: number, payload: PayloadKind = 'ping', bal: Balance = m0Balance): EcmpSplit | null {
  const key = `${border}|${payload}|${bal.version}`;
  let byKey = splitMemo.get(layout);
  if (!byKey) splitMemo.set(layout, (byKey = new Map()));
  if (byKey.has(key)) return byKey.get(key)!;
  let out: EcmpSplit | null = null;
  try {
    const c = createRaid({ simVersion: 'split', balanceVersion: bal.version, layout, army: { [payload]: 1 }, seed: 1 }, bal);
    const profile = PAYLOAD_PROFILE[payload];
    const start = c.world.idx.get(border);
    if (layout.ecmp && start !== undefined && PREVIEW_PROFILES.includes(profile)) {
      for (let k = 0; k < 64 && !out; k++) {
        const t = chooseTarget(c, profile, start, -1);
        if (t.node < 0 && t.link < 0) break;
        const path = previewProfile(c, border, profile);
        const outs = new Map<number, number[]>(); // insertion order = BFS order from the border
        for (const e of path.edges) {
          let list = outs.get(e.from);
          if (!list) outs.set(e.from, (list = []));
          if (!list.includes(e.to)) list.push(e.to);
        }
        for (const [from, to] of outs) {
          if (to.length > 1) {
            const toward = t.node >= 0 ? c.world.ids[t.node] : path.targetNodes[0] ?? from;
            out = { at: from, via: [...to].sort((x, y) => x - y), toward, step: k };
            break;
          }
        }
        // Link targets (Amplifiers) and the door itself end the chain, as in sim.previewChain.
        if (out || t.node < 0 || t.node === start) break;
        destroyForPreview(c, t.node);
      }
    }
  } catch {
    /* a layout the sim refuses: no split */
  }
  byKey.set(key, out);
  return out;
}

/**
 * "Splits at Router 10: half via Router 12, half via Router 13." When the fork is on the way to a
 * later target: "On the way to Rate Limiter 32, splits at Router 15: half via Router 10, half via Router 11."
 */
export function splitText(layout: Layout, sp: EcmpSplit): string {
  const share = sp.via.length === 2 ? 'half' : sp.via.length === 3 ? 'a third' : sp.via.length === 4 ? 'a quarter' : `1/${sp.via.length}`;
  const ways = sp.via.map((id) => `${share} via ${nodeName(layout, id)}`).join(', ');
  return sp.step === 0
    ? `Splits at ${nodeName(layout, sp.at)}: ${ways}.`
    : `On the way to ${nodeName(layout, sp.toward)}, splits at ${nodeName(layout, sp.at)}: ${ways}.`;
}

/**
 * Buildings alive but unable to reach a Border Router right now and able to a tick ago (the sim's
 * own reachability, DNS rule included). Ordered by hops from the jammed cable's ends, then by id, so the building
 * right behind the cable comes first.
 */
function cutOff(s: SimState, layout: Layout, a: number, b: number, before: boolean[]): number[] {
  const w = s.world;
  const ids: number[] = [];
  // Only what this jam newly cut off: buildings already cut off (behind rubble) are not its doing.
  for (let i = 0; i < w.n; i++) if (s.nodes[i].alive && !s.nodes[i].reachable && before[i]) ids.push(w.ids[i]);
  const hops = new Map<number, number>([[w.ids[a], 0], [w.ids[b], 0]]);
  const queue = [w.ids[a], w.ids[b]];
  for (let q = 0; q < queue.length; q++) {
    const u = queue[q];
    for (const l of layout.links) {
      const o = l.a === u ? l.b : l.b === u ? l.a : null;
      if (o === null || hops.has(o)) continue;
      hops.set(o, hops.get(u)! + 1);
      queue.push(o);
    }
  }
  const h = (id: number) => hops.get(id) ?? 1e9;
  return ids.sort((x, y) => h(x) - h(y) || x - y);
}

/** One prediction per Border Router (ascending id), same options for each. */
export function compareBorders(layout: Layout, opts: FloodOpts = {}): FloodPrediction[] {
  return borderIds(layout).map((b) => predictFlood(layout, b, opts));
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const secs = (x: number) => (x < 10 ? `${Math.round(x * 10) / 10}` : `${Math.round(x)}`).replace(/\.0$/, '');

/** "Router 10, NOC and Customer Hub 40" (at most `max` names, then "and 2 more"). */
export function listNames(names: string[], max = 5): string {
  if (names.length <= max) return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}

function who(p: FloodPrediction): string {
  const name = PAYLOAD_TITLE[p.payload];
  if (p.squads === 1) return p.payload === 'ping' ? `One ${name} squad` : `One ${name}`;
  return `${plural(p.squads, p.payload === 'ping' ? `${name} squad` : name)}${p.gap === 0 ? ' at once' : p.gap === 10 ? ', one a second,' : `, one every ${secs(p.gap / 10)} s,`}`;
}

/**
 * The jam, in one or two sentences, e.g. "One Ping Flood squad jams the cable from Border Router 2
 * to Router 10 for about 2 seconds, cutting off 5 buildings: Router 10, NOC, Customer Hub 40,
 * DNS Server 60 and Customer Hub 41. A building goes dark after 10 seconds cut off in total."
 * When the plan never drops a cable's routing, it says so instead.
 */
export function scoutSentence(layout: Layout, p: FloodPrediction, bal: Balance = m0Balance): string {
  const breachS = secs((bal.rules.breachTicks * bal.rules.tickMs) / 1000);
  if (p.noJam) return `${who(p)} ${p.squads === 1 ? 'doesn’t' : 'don’t'} jam any cable long enough to drop its routing.`;
  const verb = p.squads === 1 ? 'jams' : 'jam';
  const dur = p.jamSeconds !== null ? ` for about ${secs(Math.round(p.jamSeconds))} second${Math.round(p.jamSeconds) === 1 ? '' : 's'}` : '';
  const first = `${who(p)} ${verb} ${cableFromTo(layout, p.jamLinks[0])}${dur}`;
  const cut = p.cutNames.length
    ? `, cutting off ${plural(p.cutNames.length, 'building')}: ${listNames(p.cutNames)}.`
    : ', but no building is cut off by it.';
  return `${first}${cut} A building goes dark after ${breachS} seconds cut off in total.`;
}

/** "★ 50% outage · ★ NOC dark" or "no stars". */
export function starText(p: FloodPrediction): string {
  const got = [p.stars.half && '★ 50% outage', p.stars.noc && '★ NOC dark', p.stars.all && '★ all dark'].filter(Boolean);
  return got.length ? got.join(' · ') : 'no stars';
}

/** "≈78% outage → ★ 50% outage · ★ NOC dark" (outage is the weighted % the stars use). */
export function outcomeText(p: FloodPrediction): string {
  return `≈${p.pctDark}% outage → ${starText(p)}`;
}

// ------------------------------------------------------------ route chain (first target → final destination)

/**
 * Where a door leads, not just its first hop. `first` is the nearest service (what the dotted Route
 * Preview line points at); `final` is the door's final destination: the NOC when squads from this
 * door can reach it at all, otherwise the last service they can reach. `chain` is every service in
 * the order squads pick them if each one falls (sim.previewChain: the real targeting rule).
 */
export interface DoorRoute {
  border: number;
  payload: PayloadKind;
  /** Services in target order (ids). Empty when the payload does not target buildings (Amplifiers). */
  chain: number[];
  first: number | null;
  final: number | null;
  reachesNoc: boolean;
  /** True when the layout has a NOC at all. */
  hasNoc: boolean;
  /** Firewalls squads pass through to get there (rules stay hidden), in order met. */
  firewalls: number[];
}

const routeMemo = new WeakMap<Layout, Map<string, DoorRoute>>();

export function doorRoute(layout: Layout, border: number, payload: PayloadKind = 'ping', bal: Balance = m0Balance): DoorRoute {
  const key = `${border}|${payload}|${bal.version}`;
  let byKey = routeMemo.get(layout);
  if (!byKey) routeMemo.set(layout, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const noc = layout.nodes.find((n) => n.kind === 'noc')?.id ?? null;
  const out: DoorRoute = { border, payload, chain: [], first: null, final: null, reachesNoc: false, hasNoc: noc !== null, firewalls: [] };
  try {
    const s = createRaid({ simVersion: 'route', balanceVersion: bal.version, layout, army: { [payload]: 1 }, seed: 1 }, bal);
    const steps = previewChain(s, border, PAYLOAD_PROFILE[payload]);
    for (const st of steps) {
      for (const f of st.via) if (!out.firewalls.includes(f)) out.firewalls.push(f);
      if (st.tier === 'service') out.chain.push(st.node);
    }
  } catch {
    /* a layout the sim refuses: no route */
  }
  out.first = out.chain[0] ?? null;
  out.reachesNoc = noc !== null && out.chain.includes(noc);
  out.final = out.reachesNoc ? noc : (out.chain[out.chain.length - 1] ?? null);
  byKey.set(key, out);
  return out;
}

/** "Customer Hub 40 → DNS Server 61 → NOC" (the services between first and final, capped). */
export function routeChainText(layout: Layout, r: DoorRoute, max = 4): string {
  if (!r.chain.length) return 'no building target';
  const end = r.final !== null ? r.chain.indexOf(r.final) : r.chain.length - 1;
  const upto = r.chain.slice(0, end + 1);
  const names = upto.map((id) => nodeName(layout, id));
  if (names.length <= max) return names.join(' → ');
  return `${names.slice(0, max - 1).join(' → ')} → … → ${names[names.length - 1]}`;
}

/**
 * One line for a door: "Final destination: NOC" or "Never reaches the NOC: ends at IDS Sensor 30".
 * The same words the hint's door claims are checked against (apps/client/test/doorRoutes.test.ts).
 */
export function finalText(layout: Layout, r: DoorRoute): string {
  if (r.final === null) return 'No building to target from here';
  if (r.reachesNoc) return 'Final destination: NOC';
  if (!r.hasNoc) return `Final destination: ${nodeName(layout, r.final)}`;
  return `Never reaches the NOC: ends at ${nodeName(layout, r.final)}`;
}
