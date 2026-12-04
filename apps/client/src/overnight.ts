import { SIM_VERSION, m0Balance, runToEnd, validateLayout, type Input, type Layout, type PayloadKind } from '@peeringwar/sim';
import { coreDef, type CoreLevel, type OvernightRaid } from './progress';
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

export function overnightRaid(layout: Layout, core: CoreLevel, seed: number, at: number): OvernightRaid | null {
  if (validateLayout(layout, m0Balance).some((i) => i.severity === 'error')) return null;
  const borders = layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
  if (!borders.length) return null;
  const R = rng(seed);
  const tactics = TACTICS.filter((t) => t.minCore <= core && (t.key !== 'pincer' || borders.length > 1));
  const tactic = tactics[Math.floor(R() * tactics.length)];
  const b = borders[Math.floor(R() * borders.length)];
  const others = borders.filter((x) => x !== b);
  const b2 = others.length ? others[Math.floor(R() * others.length)] : b;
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

/** How many ghosts visited since `last` (1 after 20 minutes away, 2 after 3 hours). */
export function overnightCount(last: number, now: number): number {
  const away = now - last;
  if (away < 20 * 60_000) return 0;
  return away >= 3 * 3_600_000 ? 2 : 1;
}
