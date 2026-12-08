import { z } from 'zod';
import m0Raw from '../../../data/balance/m0.json';

const triple = z.tuple([z.number().int(), z.number().int(), z.number().int()]);
const int = z.number().int();

const nodeBase = z.object({
  size: int.min(1),
  transit: z.boolean(),
  ports: triple,
  hp: int.positive(),
  weight: int.nonnegative(),
});

const classMult = z.object({ volumetric: int, protocol: int, application: int, intrusion: int });

export const BalanceSchema = z.object({
  version: z.string(),
  rules: z.object({
    tickMs: int,
    raidTicks: int.positive(),
    scoutTicks: int,
    convergenceTicks: int.nonnegative(),
    breachTicks: int.positive(),
    defenseDarkAfterTicks: int.nonnegative(),
    forwardDelayTicks: int.nonnegative(),
    holdRetryTicks: int.positive(),
    levelHpPct: int,
    levelDpsPct: int,
    armyBudgetMbps: int.positive(),
    mapTiles: int.positive(),
    /** Most Op charges one raid may carry (m0-sim-3). */
    opSlots: int.nonnegative(),
  }),
  linkTiers: z.object({
    copper: z.object({ maxLength: int, capacity: int.positive(), defaultCost: int }),
    fiber: z.object({ maxLength: int, capacity: int.positive(), defaultCost: int }),
  }),
  nodes: z.object({
    noc: nodeBase,
    border: nodeBase,
    router: nodeBase,
    firewall: nodeBase.extend({
      inspectDmg: int,
      inspectDelayTicks: int,
      aclSlots: triple,
      throughputPerSec: triple,
      overloadTicks: int.positive(),
    }),
    ids: nodeBase.extend({ range: int, hitDmg: int, cooldownTicks: int.positive() }),
    ratelimiter: nodeBase.extend({ range: int, auraDpsTick: int, slowPct: int }),
    hub: nodeBase,
    vault: nodeBase,
    dns: nodeBase,
  }),
  payloads: z.object({
    ping: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('any'), loadTraversing: int,
    }),
    syn: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('firewall_then_any'), vsFirewallPct: int,
    }),
    amp: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('spof_link'), loadParked: int,
    }),
    // m0-sim-3 (Cores 4–5). None of these carry a cable load: only Volumetric payloads do.
    http: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('hub_dns_storage'), vsHubDnsPct: int,
    }),
    slowloris: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('attach_defense'), attachMax: int.positive(), fireRatePct: int.positive(),
    }),
    frag: z.object({
      class: z.enum(['volumetric', 'protocol', 'application', 'intrusion']),
      housing: int, squad: int.positive(), hp: int.positive(), dpsTick: int, speed: int.positive(),
      target: z.literal('defense_then_any'), evasion: z.literal(true),
    }),
  }),
  ops: z.object({
    portscan: z.object({ radius: int.positive() }),
    dnsamp: z.object({ radius: int.positive(), reflectorRange: int.positive(), damage: int.nonnegative(), load: int.nonnegative(), ticks: int.positive() }),
    lsa: z.object({ ticks: int.positive(), costs: z.array(int.min(1).max(100)).min(1) }),
  }),
  classMultPct: z.object({ firewall: classMult, ids: classMult, ratelimiter: classMult }),
});

export type Balance = z.infer<typeof BalanceSchema>;

export function loadBalance(raw: unknown): Balance {
  return BalanceSchema.parse(raw);
}

/** The M0 balance tables (data/balance/m0.json), validated at import. */
export const m0Balance: Balance = loadBalance(m0Raw);
