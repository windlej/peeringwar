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
  }),
  classMultPct: z.object({ firewall: classMult, ids: classMult, ratelimiter: classMult }),
});

export type Balance = z.infer<typeof BalanceSchema>;

export function loadBalance(raw: unknown): Balance {
  return BalanceSchema.parse(raw);
}

/** The M0 balance tables (data/balance/m0.json), validated at import. */
export const m0Balance: Balance = loadBalance(m0Raw);
