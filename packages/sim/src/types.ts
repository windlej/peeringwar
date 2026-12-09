export type NodeId = number;
export type LinkId = number;
export type UnitId = number;
export type NodeKind = 'noc' | 'border' | 'router' | 'firewall' | 'ids' | 'ratelimiter' | 'hub' | 'vault' | 'dns';
export type AttackClass = 'volumetric' | 'protocol' | 'application' | 'intrusion';
export type PayloadKind = 'ping' | 'syn' | 'amp' | 'http' | 'slowloris' | 'frag';
/** Ops (spells): cast at a point or a link, limited by per-raid charges rather than housing. */
export type OpKind = 'portscan' | 'dnsamp' | 'lsa';
export type LinkTier = 'copper' | 'fiber';
export type TargetProfile = 'any' | 'firewall_then_any' | 'spof_link' | 'hub_dns_storage' | 'attach_defense' | 'defense_then_any';

export const NODE_KINDS: NodeKind[] = ['noc', 'border', 'router', 'firewall', 'ids', 'ratelimiter', 'hub', 'vault', 'dns'];
export const ATTACK_CLASSES: AttackClass[] = ['volumetric', 'protocol', 'application', 'intrusion'];
export const PAYLOAD_KINDS: PayloadKind[] = ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag'];
/** The three M0 payloads. Raids that use only these (and no Ops) hash exactly as they did in m0-sim-2. */
export const BASE_PAYLOADS: PayloadKind[] = ['ping', 'syn', 'amp'];
/** Payloads added with m0-sim-3 (Cores 4–5). */
export const EXT_PAYLOADS: PayloadKind[] = ['http', 'slowloris', 'frag'];
export const OP_KINDS: OpKind[] = ['portscan', 'dnsamp', 'lsa'];

// ---------- Authored layout (editor output, sim input) ----------
export interface Layout {
  schema: 1;
  nodes: NodeDef[];
  links: LinkDef[];
  ecmp: boolean;
}
export interface FirewallConfig {
  deny: AttackClass[];
  failMode: 'closed' | 'open';
}
export interface NodeDef {
  id: NodeId;
  kind: NodeKind;
  level: 1 | 2 | 3;
  x: number; // top-left tile
  y: number;
  firewall?: FirewallConfig;
}
export interface LinkDef {
  id: LinkId;
  a: NodeId;
  b: NodeId;
  tier: LinkTier;
  cost: number; // 1..100
}

// ---------- Raid input ----------
export interface RaidSetup {
  simVersion: string;
  balanceVersion: string;
  layout: Layout;
  army: Partial<Record<PayloadKind, number>>; // squads available
  /** Op charges available (m0-sim-3). Absent or empty: no Ops, and the raid hashes as in m0-sim-2. */
  ops?: Partial<Record<OpKind, number>>;
  seed: number; // reserved; the M0 sim uses no randomness
}
/**
 * Cast an Op. `x`/`y` (milli-tiles) for point Ops (Port Scan, DNS Amp Burst); `link` + `cost`
 * (1 or 100) for LSA Injection.
 */
export interface CastInput {
  tick: number;
  kind: 'cast';
  op: OpKind;
  x?: number;
  y?: number;
  link?: LinkId;
  cost?: number;
}
export type Input =
  | { tick: number; kind: 'deploy'; payload: PayloadKind; border: NodeId }
  | CastInput
  | { tick: number; kind: 'surrender' };

// ---------- Runtime state ----------
// NOTE: runtime state refers to nodes and links by *index* into World arrays
// (canonical order = ascending id). Events and results use *ids*.
export interface NodeState {
  hp: number;
  alive: boolean;
  reachable: boolean;
  unreachableTicks: number;
  contiguousUnreachable: number;
  breached: boolean;
  dark: boolean;
  fwEntries: Int8Array; // ring buffer of last 10 ticks (firewalls only)
  fwOverloadedUntil: number;
  revealed: boolean; // attacker has seen this firewall's ACL
  cooldown: number;
  currentTarget: UnitId; // -1 when none
}
export interface LinkState {
  load: number;
  rawUp: boolean;
  routingUp: boolean;
  changeAt: number; // -1 when no change pending
  saturated: boolean;
}
export type UnitPos =
  | { at: 'node'; node: number }
  | { at: 'link'; link: number; from: number; to: number; progress: number };
export type UnitMode = 'forwarding' | 'moving' | 'attacking' | 'blocked' | 'holding' | 'parked';
export interface UnitState {
  id: UnitId;
  kind: PayloadKind;
  hp: number;
  maxHp: number;
  pos: UnitPos;
  mode: UnitMode;
  wait: number;
  arrived: boolean; // first act after arriving at a node still pending
  targetNode: number; // index or -1
  targetLink: number; // index or -1
  approach: number; // node index we step onto targetLink from, or -1
  slowedTick: number;
  lastHitBy: number; // node index or -1
}

export type SimEvent =
  | { t: 'spawn'; unit: UnitId; kind: PayloadKind; border: NodeId }
  | { t: 'unitDied'; unit: UnitId; by: NodeId | 'drop' }
  | { t: 'nodeDestroyed'; node: NodeId }
  | { t: 'breach'; node: NodeId }
  | { t: 'linkSaturated'; link: LinkId }
  | { t: 'linkCleared'; link: LinkId }
  | { t: 'routingChanged'; links: LinkId[] }
  | { t: 'fwOverload'; node: NodeId }
  | { t: 'fwReveal'; node: NodeId }
  | { t: 'shot'; from: NodeId; unit: UnitId }
  | { t: 'dark'; node: NodeId; dark: boolean }
  | { t: 'star'; which: 'sev3' | 'sev2' | 'sev1' }
  | { t: 'cast'; op: OpKind; x: number; y: number; link?: LinkId; cost?: number }
  | { t: 'opEnd'; op: OpKind; link?: LinkId }
  | { t: 'end'; reason: EndReason };

export type EndReason = 'time' | 'total' | 'exhausted' | 'surrender';

export interface Stars {
  sev3: boolean;
  sev2: boolean;
  sev1: boolean;
  count: number;
}

export interface RaidResult {
  stars: Stars;
  outageBp: number;
  endReason: EndReason;
  ticks: number;
  perDefense: { node: NodeId; kind: NodeKind; damageDealt: number; kills: number }[];
  perPayload: { kind: PayloadKind; deployed: number; lost: number; damageDealt: number }[];
  /** Op charges used (m0-sim-3); empty when the raid had none. */
  opsUsed: { op: OpKind; used: number }[];
  breaches: { node: NodeId; tick: number }[];
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  nodes?: NodeId[];
  links?: LinkId[];
}
