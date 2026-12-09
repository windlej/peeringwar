import { SIM_VERSION, m0Balance, runToEnd, validateLayout, type Input, type Layout, type PayloadKind, type ValidationIssue } from '@peeringwar/sim';
import { coreDef, type CoreLevel, type OvernightRaid } from './progress';
import { nodeName } from './raidToasts';

/** "the cable from Border Router 2 to Router 10", the canonical cable name (clarity pass decision 3). */
function cableFromTo(layout: Layout, id: number): string {
  const l = layout.links.find((x) => x.id === id);
  return l ? `the cable from ${nodeName(layout, l.a)} to ${nodeName(layout, l.b)}` : 'a cable';
}
import type { ReplayFile } from './storage';

/**
 * Overnight raids: "Ghost ASNs" (GDD D16) attack your saved network while you're away, using
 * tactics from your current chapter. They run through the same deterministic sim, so each one
 * is a real replay. In M1 the server replaces these scripts with real players' async raids.
 */

interface Tactic {
  key: string;
  minCore: CoreLevel;
  describe: (dir: string, dir2: string) => string;
  plan: (budget: number, b: number, b2: number) => { army: Partial<Record<PayloadKind, number>>; inputs: Input[] };
}

const pingSquads = (mbps: number) => Math.max(1, Math.floor(mbps / 5000));
const deploy = (tick: number, payload: PayloadKind, border: number): Input => ({ tick, kind: 'deploy', payload, border });

const TACTICS: Tactic[] = [
  {
    key: 'swarm', minCore: 1,
    describe: (d) => `Ping swarm, ${d} border`,
    plan: (B, b) => {
      const n = pingSquads(B);
      return { army: { ping: n }, inputs: Array.from({ length: n }, () => deploy(0, 'ping', b)) };
    },
  },
  {
    key: 'paced', minCore: 1,
    describe: (d) => `Paced Pings, ${d} border`,
    plan: (B, b) => {
      const n = pingSquads(B);
      return { army: { ping: n }, inputs: Array.from({ length: n }, (_, i) => deploy(i * 10, 'ping', b)) };
    },
  },
  {
    key: 'pincer', minCore: 1,
    describe: (d, d2) => `Pings from ${d} and ${d2}`,
    plan: (B, b, b2) => {
      const n = pingSquads(B);
      return { army: { ping: n }, inputs: Array.from({ length: n }, (_, i) => deploy(i * 20, 'ping', i % 2 ? b2 : b)) };
    },
  },
  {
    key: 'knock', minCore: 2,
    describe: (d) => `SYN, then Pings, ${d} border`,
    plan: (B, b) => {
      const syn = 5;
      const n = pingSquads(B - syn * 2000);
      return { army: { syn, ping: n }, inputs: [...Array.from({ length: syn }, () => deploy(0, 'syn', b)), ...Array.from({ length: n }, (_, i) => deploy(40 + i * 10, 'ping', b))] };
    },
  },
  {
    key: 'cut', minCore: 3,
    describe: (d) => `Amplifiers, then Pings, ${d} border`,
    plan: (B, b) => {
      const amp = 2;
      const n = pingSquads(B - amp * 5000);
      return { army: { amp, ping: n }, inputs: [...Array.from({ length: amp }, () => deploy(0, 'amp', b)), ...Array.from({ length: n }, (_, i) => deploy(30 + i * 10, 'ping', b))] };
    },
  },
  // Core 4–5 Ghost ASNs bring the new tools (m0-sim-3). Payloads only: Ops need a human's aim.
  {
    key: 'http', minCore: 4,
    describe: (d) => `HTTP Floods for the Hubs, ${d} border`,
    plan: (B, b) => {
      const n = Math.max(1, Math.floor(B / 6000));
      return { army: { http: n }, inputs: Array.from({ length: n }, (_, i) => deploy(i * 10, 'http', b)) };
    },
  },
  {
    key: 'hold', minCore: 4,
    describe: (d) => `Slowloris on the sensors, then Pings, ${d} border`,
    plan: (B, b) => {
      const slow = 2;
      const n = pingSquads(B - slow * 3000);
      return { army: { slowloris: slow, ping: n }, inputs: [...Array.from({ length: slow }, () => deploy(0, 'slowloris', b)), ...Array.from({ length: n }, (_, i) => deploy(60 + i * 10, 'ping', b))] };
    },
  },
  {
    key: 'frag', minCore: 5,
    describe: (d) => `Frag Storms through the gates, then Pings, ${d} border`,
    plan: (B, b) => {
      const frag = 4;
      const n = pingSquads(B - frag * 4000);
      return { army: { frag, ping: n }, inputs: [...Array.from({ length: frag }, () => deploy(0, 'frag', b)), ...Array.from({ length: n }, (_, i) => deploy(40 + i * 10, 'ping', b))] };
    },
  },
];

/** "west"/"north"/… for a border, relative to the NOC. */
export function direction(layout: Layout, borderId: number): string {
  const noc = layout.nodes.find((n) => n.kind === 'noc');
  const b = layout.nodes.find((n) => n.id === borderId)!;
  if (!noc) return 'a';
  const dx = b.x - noc.x;
  const dy = b.y - noc.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : dy < 0 ? 'north' : 'south';
}

/** Small deterministic PRNG so one visit's raids don't depend on Math.random. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** A raid's shape: which tactic, through which border(s). `key` identifies it for de-duplication. */
export interface RaidPick { tactic: string; border: number; border2: number; key: string }

/** Tactic keys a Core can use against a network with `borders` Border Routers. */
export function tacticKeys(core: CoreLevel, borders: number): string[] {
  return TACTICS.filter((t) => t.minCore <= core && (t.key !== 'pincer' || borders > 1)).map((t) => t.key);
}

/**
 * Choose a tactic and border deterministically from `seed`, avoiding the shapes in `avoid`
 * (earlier raids of the same night, and the last one you saw). It first looks for a raid that
 * differs in both tactic and border from every avoided one, then one that differs at all, so
 * two raids in one night are never clones when the network gives it any room.
 */
export function pickRaid(tactics: string[], borders: number[], seed: number, avoid: RaidPick[] = []): RaidPick {
  const R = rng(seed);
  const t0 = Math.floor(R() * tactics.length);
  const b0 = Math.floor(R() * borders.length);
  const all: RaidPick[] = [];
  for (let dt = 0; dt < tactics.length; dt++) {
    for (let db = 0; db < borders.length; db++) {
      const tactic = tactics[(t0 + dt) % tactics.length];
      const bi = (b0 + db + dt) % borders.length; // walk borders alongside tactics
      const border = borders[bi];
      const border2 = borders.length > 1 ? borders[(bi + 1) % borders.length] : border;
      all.push({ tactic, border, border2, key: `${tactic}@${border}` });
    }
  }
  return (
    all.find((c) => avoid.every((a) => a.tactic !== c.tactic && a.border !== c.border)) ??
    all.find((c) => avoid.every((a) => a.key !== c.key)) ??
    all[0]
  );
}

/**
 * When each of `n` raids happened during an absence from `from` to `now`: spread evenly across
 * the window (oldest first), nudged by up to a fifth of a slot from `seed` so nights don't look
 * machine-ruled. Deterministic; never in the future, never before `from`.
 */
export function overnightStamps(from: number, now: number, n: number, seed = 1): number[] {
  const span = Math.max(0, now - from);
  const slot = span / (n + 1);
  const R = rng(seed);
  return Array.from({ length: n }, (_, i) => Math.round(from + slot * (i + 1) + (R() - 0.5) * 0.4 * slot));
}

/** The worst outage among `raids`, in whole percent (0 if none went dark). */
export function worstOutagePct(raids: Pick<OvernightRaid, 'outageBp'>[]): number {
  return Math.round(raids.reduce((m, r) => Math.max(m, r.outageBp), 0) / 100);
}

export interface FixTarget { type: 'node' | 'link'; id: number; message: string }

/**
 * "Fix my network": the one building or cable worth looking at first, or null when the editor
 * would have nothing to show (e.g. before Core 3 weak cables are hidden, so pointing at one
 * would promise a diagnosis the Checks panel can't back up).
 *
 * Errors come first. Then visible warnings, preferring the ones that touch what the raid
 * actually broke (`breached` node ids) and, for weak cables, the ones feeding a Hub or the NOC.
 */
export function fixTarget(
  layout: Layout,
  issues: ValidationIssue[],
  opts: { spofVisible: boolean; breached?: number[] },
): FixTarget | null {
  const breached = new Set(opts.breached ?? []);
  const kindOf = (id: number) => layout.nodes.find((n) => n.id === id)?.kind;
  const linkOf = (id: number) => layout.links.find((l) => l.id === id);
  const error = issues.find((i) => i.severity === 'error' && (i.nodes?.length || i.links?.length));
  if (error) {
    return error.links?.length
      ? { type: 'link', id: error.links[0], message: error.message }
      : { type: 'node', id: error.nodes![0], message: error.message };
  }
  const visible = issues.filter((i) => i.severity === 'warning' && (opts.spofVisible || i.code !== 'spof'));
  let best: { score: number; t: FixTarget } | null = null;
  for (const i of visible) {
    for (const id of i.links ?? []) {
      const l = linkOf(id);
      if (!l) continue;
      const ends = [l.a, l.b];
      const score =
        (ends.some((e) => breached.has(e)) ? 4 : 0) +
        (ends.some((e) => kindOf(e) === 'hub' || kindOf(e) === 'noc') ? 2 : 0);
      const message = i.code === 'spof'
        ? `Weak cable: ${cableFromTo(layout, id)} has no backup, so one Amplifier cuts everything behind it. Add a second path around it.`
        : i.message;
      if (!best || score > best.score) best = { score, t: { type: 'link', id, message } };
    }
    for (const id of i.nodes ?? []) {
      const score = breached.has(id) ? 4 : 0;
      if (!best || score > best.score) best = { score, t: { type: 'node', id, message: i.message } };
    }
  }
  return best?.t ?? null;
}

export function overnightRaid(
  layout: Layout, core: CoreLevel, seed: number, at: number, avoid: RaidPick[] = [],
): OvernightRaid | null {
  if (validateLayout(layout, m0Balance).some((i) => i.severity === 'error')) return null;
  const borders = layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
  if (!borders.length) return null;
  const pick = pickRaid(tacticKeys(core, borders.length), borders, seed, avoid);
  const tactic = TACTICS.find((t) => t.key === pick.tactic)!;
  const b = pick.border;
  const b2 = pick.border2;
  const R = rng(seed ^ 0x9e3779b9);
  // Ghosts bring about 80% of your own Core's army: a fair fight, not a wipe.
  const budget = Math.floor((coreDef(core).armyMbps * 0.8) / 1000) * 1000;
  const { army, inputs } = tactic.plan(budget, b, b2);
  const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: JSON.parse(JSON.stringify(layout)), army, seed: 1 };
  const { result } = runToEnd(setup, inputs, m0Balance);
  const attacker = `AS${64512 + Math.floor(R() * 1000)}`;
  const replay: ReplayFile = {
    kind: 'peeringwar-replay',
    simVersion: SIM_VERSION,
    balanceVersion: m0Balance.version,
    setup,
    inputs,
    ticks: result.ticks,
    savedAt: new Date(at).toISOString(),
    summary: `${attacker}: ${result.stars.count}★ ${(result.outageBp / 100).toFixed(0)}% on your network`,
  };
  return {
    id: `${at}-${seed}`,
    at,
    attacker,
    tactic: tactic.describe(direction(layout, b), direction(layout, b2)),
    stars: result.stars.count,
    outageBp: result.outageBp,
    // Holding the line pays a small uptime bonus.
    credits: result.stars.count === 0 ? 40 * core : 0,
    seen: false,
    replay,
  };
}

/** Recover a stored raid's shape (tactic + borders) so the next one can avoid repeating it. */
export function pickOf(raid: Pick<OvernightRaid, 'tactic' | 'replay'>): RaidPick | null {
  const layout = raid.replay.setup.layout;
  const first = raid.replay.inputs.find((i) => i.kind === 'deploy');
  const b = first && 'border' in first ? first.border : undefined;
  if (b == null || !layout.nodes.some((n) => n.id === b)) return null;
  const borders = layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
  for (const t of TACTICS) {
    for (const b2 of borders) {
      if (t.describe(direction(layout, b), direction(layout, b2)) === raid.tactic) {
        return { tactic: t.key, border: b, border2: b2, key: `${t.key}@${b}` };
      }
    }
  }
  return null;
}

/** How many ghosts visited since `last` (1 after 20 minutes away, 2 after 3 hours). */
export function overnightCount(last: number, now: number): number {
  const away = now - last;
  if (away < 20 * 60_000) return 0;
  return away >= 3 * 3_600_000 ? 2 : 1;
}
