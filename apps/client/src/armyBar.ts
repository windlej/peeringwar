/**
 * The in-raid army bar's model (CoC-style cards for each payload, the Ops row, hotkeys, the
 * capacity sent, "Recommended" tags) and the outage pops. Pure: no DOM, no game singleton, so
 * apps/client/test/armyBar.test.ts pins every number and sentence the bar shows.
 */
import { PAYLOAD_KINDS, m0Balance, type CampaignNetwork, type OpKind, type PayloadKind, type SimEvent, type SimState } from '@peeringwar/sim';
import { OP_ORDER, PAYLOAD_ORDER, squadGbps } from './payloads';

export type AttackKind = PayloadKind | OpKind;
type ArmyLike = Partial<Record<PayloadKind, number>>;
/** Housing of one squad, Mbps. */
const BAL_HOUSING = (k: PayloadKind) => m0Balance.payloads[k].housing * m0Balance.payloads[k].squad;

export interface PayCard {
  kind: PayloadKind;
  /** Squads still to send (never below 0). */
  left: number;
  /** Squads the raid started with. */
  total: number;
  /** Housing of one squad, Gbps ("5 Gbps"). */
  gbps: number;
  /** "1".."9", or null past the ninth card. */
  hotkey: string | null;
  empty: boolean;
}

/** One card per payload in the army, in PAYLOAD_ORDER; number keys 1–9 pick them in this order. */
export function payCards(army: ArmyLike, leftOf: (k: PayloadKind) => number): PayCard[] {
  return PAYLOAD_ORDER.filter((k) => (army[k] ?? 0) > 0).map((kind, i) => {
    const left = Math.max(0, leftOf(kind));
    return { kind, left, total: army[kind] ?? 0, gbps: squadGbps(kind), hotkey: i < 9 ? String(i + 1) : null, empty: left <= 0 };
  });
}

/** The payload a number key picks among `cards`, or null. */
export function payloadForKey(key: string, cards: readonly Pick<PayCard, 'kind' | 'hotkey'>[]): PayloadKind | null {
  return cards.find((c) => c.hotkey === key)?.kind ?? null;
}

/** Gbps already sent and the raid's whole army, as the bar's meter shows it ("15 of 40 Gbps sent"). */
export function capacitySent(army: ArmyLike, leftOf: (k: PayloadKind) => number): { sent: number; cap: number; text: string } {
  let sent = 0;
  let cap = 0;
  for (const k of PAYLOAD_ORDER) {
    const total = army[k] ?? 0;
    if (total <= 0) continue;
    const per = BAL_HOUSING(k);
    cap += total * per;
    sent += Math.min(total, Math.max(0, total - leftOf(k))) * per;
  }
  const g = (mbps: number) => Math.round(mbps / 100) / 10;
  return { sent: g(sent), cap: g(cap), text: `${g(sent)} of ${g(cap)} Gbps sent` };
}

export const OP_KEYS = ['q', 'w', 'e'] as const;

export interface OpCard {
  op: OpKind;
  left: number;
  total: number;
  /** "Q", "W", "E". */
  hotkey: string | null;
  empty: boolean;
}

/** One card per Op charge type the raid carries, in OP_ORDER; Q/W/E arm the 1st/2nd/3rd. */
export function opCards(ops: Partial<Record<OpKind, number>> | undefined, leftOf: (o: OpKind) => number): OpCard[] {
  return OP_ORDER.filter((o) => (ops?.[o] ?? 0) > 0).map((op, i) => {
    const left = Math.max(0, leftOf(op));
    return { op, left, total: ops?.[op] ?? 0, hotkey: i < OP_KEYS.length ? OP_KEYS[i].toUpperCase() : null, empty: left <= 0 };
  });
}

/** The Op a Q/W/E key arms among `cards`, or null. */
export function opForKey(key: string, cards: readonly Pick<OpCard, 'op' | 'hotkey'>[]): OpKind | null {
  return cards.find((c) => c.hotkey !== null && c.hotkey.toLowerCase() === key.toLowerCase())?.op ?? null;
}

/** The one-line "what to click" hint while an Op is armed. */
export function opHint(op: OpKind, lsaCost: 1 | 100 = 100): string {
  switch (op) {
    case 'portscan': return 'Click anywhere on the board: every gate within 7 tiles shows its rules. Esc cancels.';
    case 'dnsamp': return 'Click within 3 tiles of a DNS Server: everything within 3 tiles of the click takes the burst. Esc cancels.';
    case 'lsa': return `Click a cable; cost 1 draws traffic onto it, 100 pushes it off (now ${lsaCost}). Esc cancels.`;
  }
}

/**
 * Kinds the Map network's known opening uses (and the network teaches): these cards carry a
 * "Recommended" tag, with the opening's one line in the tooltip.
 */
export function recommendedKinds(net: Pick<CampaignNetwork, 'opening' | 'teaches'> | null | undefined): Set<AttackKind> {
  const out = new Set<AttackKind>();
  if (!net) return out;
  for (const [k, n] of Object.entries(net.opening?.army ?? {})) if ((n ?? 0) > 0) out.add(k as PayloadKind);
  for (const [k, n] of Object.entries(net.opening?.ops ?? {})) if ((n ?? 0) > 0) out.add(k as OpKind);
  for (const k of net.teaches ?? []) out.add(k);
  return out;
}

export interface OutagePop {
  /** Building id. */
  node: number;
  /** Its share of the outage total, whole percent (at least 1). */
  pct: number;
}

/**
 * "+N%" pops for this tick: each weighted building that just went dark (cut off) or was destroyed,
 * once per building (`popped` remembers; a dark building later destroyed doesn't pop twice).
 */
export function outagePops(events: readonly SimEvent[], sim: Pick<SimState, 'world'>, popped: Set<number>): OutagePop[] {
  const w = sim.world;
  const out: OutagePop[] = [];
  for (const e of events) {
    if (e.t !== 'breach' && e.t !== 'nodeDestroyed') continue;
    if (popped.has(e.node)) continue;
    const i = w.idx.get(e.node);
    if (i === undefined || w.weight[i] <= 0 || w.totalWeight <= 0) continue;
    popped.add(e.node);
    out.push({ node: e.node, pct: Math.max(1, Math.round((100 * w.weight[i]) / w.totalWeight)) });
  }
  return out;
}

/** Which star an event lights: index into the HUD's star pills (50%, NOC, all dark). */
export const STAR_INDEX: Record<'sev3' | 'sev2' | 'sev1', number> = { sev3: 0, sev2: 1, sev1: 2 };

/** The next payload after `from` (wrapping, PAYLOAD_KINDS order) that `has` squads; `from` if none does. */
export function nextWithSquads(from: PayloadKind, has: (k: PayloadKind) => boolean): PayloadKind {
  const i = PAYLOAD_KINDS.indexOf(from);
  for (let step = 1; step < PAYLOAD_KINDS.length; step++) {
    const k = PAYLOAD_KINDS[(i + step) % PAYLOAD_KINDS.length];
    if (has(k)) return k;
  }
  return from;
}
