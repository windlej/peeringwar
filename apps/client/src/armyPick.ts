import { armyHousing, m0Balance, type CampaignNetwork, type OpKind, type PayloadKind } from '@peeringwar/sim';
import type { CoreDef } from './progress';

// Pure army-builder rules (no DOM, no game singleton), so they can be unit tested:
// which army the builder opens with, how many squads fit, and why a "More …" button is disabled.

export type Army = Record<PayloadKind, number>;
type CoreLike = Pick<CoreDef, 'level' | 'armyMbps' | 'payloads'>;

const BAL = m0Balance;
const KINDS: PayloadKind[] = ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag'];
const NAME: Record<PayloadKind, string> = { ping: 'Ping', syn: 'SYN Flood', amp: 'Amplifier', http: 'HTTP Flood', slowloris: 'Slowloris', frag: 'Frag Storm' };
const PLURAL: Record<PayloadKind, string> = { ping: 'Pings', syn: 'SYN Floods', amp: 'Amplifiers', http: 'HTTP Floods', slowloris: 'Slowloris', frag: 'Frag Storms' };
const emptyArmy = (): Army => ({ ping: 0, syn: 0, amp: 0, http: 0, slowloris: 0, frag: 0 });

/** Attack capacity one squad of `kind` takes. */
export function squadCost(kind: PayloadKind): number {
  return BAL.payloads[kind].housing * BAL.payloads[kind].squad;
}

/** Most squads of `kind` that fit in `budget` when nothing else is in the army. */
export function maxSquads(kind: PayloadKind, budget: number): number {
  return Math.floor(budget / squadCost(kind));
}

/** "Ping squad(s)" for multi-unit squads, "Amplifier(s)" for one-unit squads. */
function squadNoun(kind: PayloadKind, n: number): string {
  if (BAL.payloads[kind].squad > 1) return `${NAME[kind]} squad${n === 1 ? '' : 's'}`;
  return n === 1 ? NAME[kind] : PLURAL[kind];
}

/** The network's known opening, if this Core can field it (payloads unlocked, fits the budget). */
export function suggestedArmy(net: CampaignNetwork | null | undefined, core: CoreLike): Army | null {
  if (!net?.opening) return null;
  const a: Army = emptyArmy();
  for (const [k, n] of Object.entries(net.opening.army) as [PayloadKind, number][]) {
    if (!n) continue;
    if (!core.payloads.includes(k)) return null;
    a[k] = n;
  }
  const h = armyHousing(a, BAL);
  return h > 0 && h <= core.armyMbps ? a : null;
}

/**
 * The army the builder opens with. A campaign network with a known opening this Core can field always
 * starts from that opening, whatever army was used last (the carried-over army was the playtest's
 * "8-squad cap"). Otherwise the saved army, trimmed to unlocked payloads, if it fits and isn't empty;
 * otherwise as many Pings as fit.
 */
export function initialArmy({ net, core, saved }: { net?: CampaignNetwork | null; core: CoreLike; saved: unknown }): Army {
  const sug = suggestedArmy(net, core);
  if (sug) return { ...sug };
  const a: Army = emptyArmy();
  if (saved && typeof saved === 'object') {
    for (const k of core.payloads) {
      const n = (saved as Partial<Record<PayloadKind, unknown>>)[k];
      a[k] = typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
    }
    const h = armyHousing(a, BAL);
    if (h > 0 && h <= core.armyMbps) return a;
  }
  return { ...emptyArmy(), ping: core.payloads.includes('ping') ? maxSquads('ping', core.armyMbps) : 0 };
}

/**
 * Why "More {kind}" is disabled, or null when another squad fits. Names the smallest single change that
 * makes room ("remove 1 Amplifier"), or the Core's limit when the army holds nothing else.
 */
export function addBlockedReason(army: Partial<Army>, kind: PayloadKind, core: CoreLike): string | null {
  if (!core.payloads.includes(kind)) return `${PLURAL[kind]} aren't unlocked at Core ${core.level}.`;
  const cost = squadCost(kind);
  const used = armyHousing(army, BAL);
  const over = used + cost - core.armyMbps;
  if (over <= 0) return null;
  const another = `another ${squadNoun(kind, 1)}`;
  let best: { k: PayloadKind; n: number } | null = null;
  for (const k of KINDS) {
    if (k === kind) continue;
    const have = army[k] ?? 0;
    if (have <= 0) continue;
    const n = Math.ceil(over / squadCost(k));
    if (n <= have && (!best || n < best.n)) best = { k, n };
  }
  if (best) return `Capacity full: remove ${best.n} ${squadNoun(best.k, best.n)} to fit ${another}.`;
  const max = maxSquads(kind, core.armyMbps);
  const others = KINDS.some((k) => k !== kind && (army[k] ?? 0) > 0);
  if (!others || (army[kind] ?? 0) >= max) return `Core ${core.level} fits at most ${max} ${squadNoun(kind, max)}.`;
  return `Capacity full: remove other squads to fit ${another}.`;
}

// ------------------------------------------------------------ Ops (Cores 4–5)

export type Ops = Record<OpKind, number>;
type CoreOps = Pick<CoreDef, 'level' | 'ops' | 'opSlots'>;
const OP_KINDS: OpKind[] = ['portscan', 'dnsamp', 'lsa'];
const OP_NAME: Record<OpKind, string> = { portscan: 'Port Scan', dnsamp: 'DNS Amp Burst', lsa: 'LSA Injection' };
export const emptyOps = (): Ops => ({ portscan: 0, dnsamp: 0, lsa: 0 });

/** Op charges in `ops`, all kinds together (what the Core's Op slots limit). */
export function opsTotal(ops: Partial<Ops> | null | undefined): number {
  return OP_KINDS.reduce((n, k) => n + (ops?.[k] ?? 0), 0);
}

/**
 * The known opening's Ops, if this Core can field them (each unlocked, within the slots). An
 * opening without Ops suggests none (so "Use suggested army" clears them); no opening gives null.
 */
export function suggestedOps(net: CampaignNetwork | null | undefined, core: CoreOps): Ops | null {
  if (!net?.opening) return null;
  const o = emptyOps();
  for (const [k, n] of Object.entries(net.opening.ops ?? {}) as [OpKind, number][]) {
    if (!n) continue;
    if (!core.ops.includes(k)) return null;
    o[k] = n;
  }
  return opsTotal(o) <= core.opSlots ? o : null;
}

/**
 * The Ops the builder opens with: the known opening's when the builder opens on its army (see
 * `initialArmy`), otherwise the saved Ops trimmed to what this Core has, if they fit; otherwise none.
 */
export function initialOps({ net, core, saved }: { net?: CampaignNetwork | null; core: CoreLike & CoreOps; saved: unknown }): Ops {
  if (suggestedArmy(net, core)) {
    const sug = suggestedOps(net, core);
    if (sug) return sug;
  }
  const o = emptyOps();
  if (saved && typeof saved === 'object') {
    for (const k of core.ops) {
      const n = (saved as Partial<Record<OpKind, unknown>>)[k];
      o[k] = typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
    }
    if (opsTotal(o) <= core.opSlots) return o;
  }
  return emptyOps();
}

/** Why "More {op}" is disabled, or null when another charge fits. */
export function addOpBlockedReason(ops: Partial<Ops>, op: OpKind, core: CoreOps): string | null {
  if (!core.ops.includes(op)) return `${OP_NAME[op]} isn't unlocked at Core ${core.level}.`;
  if (opsTotal(ops) < core.opSlots) return null;
  return core.opSlots === 1
    ? `Your 1 Op slot is used: remove an Op to take a ${OP_NAME[op]}.`
    : `All ${core.opSlots} Op slots are used: remove one to take a ${OP_NAME[op]}.`;
}

/** "HTTP Flood and Slowloris unlock at Core 4." for the next Core that adds attacks, or null at the top. */
export function nextUnlockText(core: Pick<CoreDef, 'level' | 'payloads'>, cores: readonly Pick<CoreDef, 'level' | 'payloads'>[]): string | null {
  for (const c of [...cores].sort((a, b) => a.level - b.level)) {
    if (c.level <= core.level) continue;
    const fresh = c.payloads.filter((k) => !core.payloads.includes(k)).map((k) => NAME[k]);
    if (fresh.length === 0) continue;
    const names = fresh.length === 1 ? fresh[0] : `${fresh.slice(0, -1).join(', ')} and ${fresh[fresh.length - 1]}`;
    return `${names} unlock${fresh.length === 1 ? 's' : ''} at Core ${c.level}.`;
  }
  return null;
}
