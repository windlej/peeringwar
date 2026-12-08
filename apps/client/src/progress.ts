import { CAMPAIGN, CHAPTER_STARS_TO_ADVANCE, m0Balance, type Layout, type NodeKind, type OpKind, type PayloadKind } from '@peeringwar/sim';
import type { ReplayFile } from './storage';

/**
 * Progression (docs/design/PROGRESSION.md): five Core levels gate building caps, payloads,
 * editor knobs and army size. All of it is client-side; the sim stays the same for every Core.
 */
export type CoreLevel = 1 | 2 | 3 | 4 | 5;

export interface Features {
  acl: boolean; // edit firewall rules
  traceroute: boolean;
  fiber: boolean;
  costs: boolean; // edit OSPF link costs (and see them)
  preview: boolean; // Route Preview in the editor
  ecmp: boolean;
  failMode: boolean;
}

export interface CoreDef {
  level: CoreLevel;
  title: string;
  armyMbps: number;
  payloads: PayloadKind[];
  /** Ops (spells) this Core can carry, and how many charges fit in one raid (GAME_FEEL_PLAN.md). */
  ops: OpKind[];
  opSlots: number;
  caps: Record<NodeKind, number>;
  maxLevel: 1 | 2 | 3;
  features: Features;
  /** Credits for each star earned for the first time on this chapter's networks. */
  starCredits: number;
  /** Credits to climb *to* this Core (0 for Core 1). */
  upgradeCost: number;
  /** What this Core adds, shown on Home ("Next") and on the reveal screen. */
  unlocks: { name: string; what: string; icon: Icon; attack?: PayloadKind | OpKind }[];
}
export type Icon = 'payload' | 'cable' | 'route' | 'building' | 'rule' | 'level' | 'gate';

/** Army size in Ping squads (5 Pings each), for copy: players count squads, never Gbps. */
const pingSquads = (mbps: number) => Math.floor(mbps / (m0Balance.payloads.ping.housing * m0Balance.payloads.ping.squad));

const NONE: Features = { acl: false, traceroute: false, fiber: false, costs: false, preview: false, ecmp: false, failMode: false };

export const CORES: CoreDef[] = [
  {
    level: 1, title: 'Home Lab', armyMbps: 20000, payloads: ['ping'], ops: [], opSlots: 0, maxLevel: 1, starCredits: 60, upgradeCost: 0,
    caps: { noc: 1, border: 2, router: 3, firewall: 1, ids: 1, ratelimiter: 0, hub: 2, vault: 0, dns: 1 },
    features: NONE,
    unlocks: [
      { name: 'Ping Flood', what: 'Heads for the nearest service and jams thin cables on the way.', icon: 'payload', attack: 'ping' },
      { name: 'Copper cables', what: 'Short, thin links', icon: 'cable' },
      { name: 'Auto-Cable', what: 'Wires your buildings for you', icon: 'route' },
    ],
  },
  {
    level: 2, title: 'SOHO', armyMbps: 35000, payloads: ['ping', 'syn'], ops: [], opSlots: 0, maxLevel: 2, starCredits: 120, upgradeCost: 250,
    caps: { noc: 1, border: 2, router: 4, firewall: 2, ids: 2, ratelimiter: 0, hub: 3, vault: 1, dns: 1 },
    features: { ...NONE, acl: true, traceroute: true },
    unlocks: [
      { name: 'SYN Flood', what: 'Breaks firewalls five times faster', icon: 'payload', attack: 'syn' },
      { name: 'Firewall rules', what: 'Choose what each gate blocks', icon: 'rule' },
      { name: 'Traceroute', what: 'Reveal hidden rules on one path', icon: 'route' },
      { name: 'Level 2 buildings', what: 'More health and damage', icon: 'level' },
    ],
  },
  {
    level: 3, title: 'Small ISP', armyMbps: 50000, payloads: ['ping', 'syn', 'amp'], ops: [], opSlots: 0, maxLevel: 2, starCredits: 200, upgradeCost: 600,
    caps: { noc: 1, border: 3, router: 6, firewall: 3, ids: 2, ratelimiter: 0, hub: 4, vault: 2, dns: 1 },
    features: { ...NONE, acl: true, traceroute: true, fiber: true, costs: true, preview: true, ecmp: true },
    unlocks: [
      { name: 'Amplifier', what: 'Parks on a cable with no backup and floods it', icon: 'payload', attack: 'amp' },
      { name: 'Fiber links', what: 'Longer, faster, cheaper to route over', icon: 'cable' },
      { name: 'Link costs + Route Preview', what: 'Bend where attackers walk', icon: 'route' },
      { name: 'Third Border Router', what: 'One more way in, for them and for you', icon: 'building' },
    ],
  },
  {
    level: 4, title: 'Regional ISP', armyMbps: 60000, payloads: ['ping', 'syn', 'amp', 'http', 'slowloris'], ops: ['portscan'], opSlots: 1, maxLevel: 3, starCredits: 300, upgradeCost: 1000,
    caps: { noc: 1, border: 3, router: 6, firewall: 4, ids: 2, ratelimiter: 1, hub: 4, vault: 2, dns: 1 },
    features: { ...NONE, acl: true, traceroute: true, fiber: true, costs: true, preview: true, ecmp: true },
    unlocks: [
      { name: 'HTTP Flood', what: 'Goes straight for Hubs and DNS, and shrugs off Rate Limiters', icon: 'payload', attack: 'http' },
      { name: 'Slowloris', what: 'Holds a sensor open so it fires 60% slower', icon: 'payload', attack: 'slowloris' },
      { name: 'Port Scan (Op)', what: 'Reveals the rules on every gate in an area', icon: 'route', attack: 'portscan' },
      { name: 'Rate Limiter', what: 'An aura that slows and grinds traffic', icon: 'building' },
      { name: 'Level 3 buildings', what: 'Firewalls get a second rule slot', icon: 'level' },
      { name: 'Bigger army', what: `Room for ${pingSquads(60000)} Ping squads (was ${pingSquads(50000)})`, icon: 'payload' },
    ],
  },
  {
    level: 5, title: 'Metro Carrier', armyMbps: 70000, payloads: ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag'], ops: ['portscan', 'dnsamp', 'lsa'], opSlots: 3, maxLevel: 3, starCredits: 400, upgradeCost: 1500,
    caps: { noc: 1, border: 3, router: 6, firewall: 4, ids: 2, ratelimiter: 1, hub: 4, vault: 2, dns: 1 },
    features: { acl: true, traceroute: true, fiber: true, costs: true, preview: true, ecmp: true, failMode: true },
    unlocks: [
      { name: 'Frag Storm', what: 'Walks through firewalls to hunt the defenses', icon: 'payload', attack: 'frag' },
      { name: 'DNS Amp Burst (Op)', what: 'Reflects off their DNS: damage and jammed cables nearby', icon: 'route', attack: 'dnsamp' },
      { name: 'LSA Injection (Op)', what: 'Rewrites one cable’s cost for 12 s', icon: 'route', attack: 'lsa' },
      { name: 'Fail open or closed', what: 'Decide what a swamped gate does', icon: 'gate' },
      { name: 'Full army', what: `Room for ${pingSquads(70000)} Ping squads, the most there is`, icon: 'payload' },
    ],
  },
];

/** `?sandbox`: the old M0 build, with every tool and preset unlocked. */
export const SANDBOX = new URLSearchParams(location.search).has('sandbox');
export const SANDBOX_CORE: CoreDef = { ...CORES[4], title: 'Sandbox', starCredits: 0 };

export const coreDef = (c: CoreLevel) => CORES[c - 1];
export const BUILDING_LEVEL_COST: Record<2 | 3, number> = { 2: 100, 3: 250 };
/** Replaying a network: stars you already had pay this share of their first-time price. */
export const REPEAT_STAR_PCT = 15;
/**
 * One-time bonus the first time a player ever 3-stars any network (D39). About one Core 2 network's
 * worth of first-time stars: a moment, not an economy lever.
 */
export const FIRST_THREE_STAR_BONUS = 150;

// ------------------------------------------------------------ economy
/** Credits to place a building. The NOC comes with the network. */
export const BUILD_COST: Record<NodeKind, number> = {
  noc: 0, border: 80, router: 30, firewall: 60, ids: 60, ratelimiter: 120, hub: 50, vault: 80, dns: 50,
};
/** Selling (deleting) a building returns this share of what it cost, levels included. */
export const SELL_REFUND_PCT = 50;
/**
 * Uptime revenue per hour at level 1: customers pay for hubs, and every piece of kit you run
 * earns a little transit/peering money. Each level above 1 adds half again.
 */
export const INCOME_PER_HOUR: Record<NodeKind, number> = {
  noc: 6, border: 4, router: 2, firewall: 3, ids: 2, ratelimiter: 3, hub: 10, vault: 0, dns: 4,
};
/** Uncollected revenue tops out here: the NOC holds a little, each Credit Vault holds much more. */
export const BASE_STORAGE = 150;
export const VAULT_STORAGE_PER_LEVEL = 250;

const levelMult = (level: number) => 1 + (level - 1) * 0.5;
export const buildingIncome = (kind: NodeKind, level: number) => Math.round(INCOME_PER_HOUR[kind] * levelMult(level));
/** What a building has cost so far: placement plus every level bought. */
export const buildingValue = (kind: NodeKind, level: number) =>
  BUILD_COST[kind] + (level >= 2 ? BUILDING_LEVEL_COST[2] : 0) + (level >= 3 ? BUILDING_LEVEL_COST[3] : 0);
export const sellValue = (kind: NodeKind, level: number) => Math.floor((buildingValue(kind, level) * SELL_REFUND_PCT) / 100);

export function incomePerHour(layout: Layout): number {
  return layout.nodes.reduce((s, n) => s + buildingIncome(n.kind, n.level), 0);
}
export function storageCap(layout: Layout): number {
  return layout.nodes.reduce((s, n) => s + (n.kind === 'vault' ? VAULT_STORAGE_PER_LEVEL * n.level : 0), BASE_STORAGE);
}

export interface OvernightRaid {
  id: string;
  at: number;
  attacker: string;
  tactic: string;
  stars: number;
  outageBp: number;
  credits: number;
  seen: boolean;
  replay: ReplayFile;
}

export interface Profile {
  v: 1;
  core: CoreLevel;
  credits: number;
  asn: number;
  best: Record<string, number>; // campaign key -> best stars
  home: Layout;
  overnight: OvernightRaid[];
  lastOvernightAt: number;
  raidsPlayed: number;
  revealed: number; // highest Core whose reveal screen was shown
  /** Uptime revenue waiting to be collected on Home, and when it was last brought up to date. */
  revenue: { pending: number; at: number };
}

/** Starting money: enough for a firewall and a router before the first raid. */
export const STARTING_CREDITS = 150;

const KEY = 'pw.profile.v1';

/** A Core 1 starter: NOC, two borders, two routers, a hub and its DNS. Valid, with weak spots to fix. */
export function starterHome(): Layout {
  return {
    schema: 1,
    ecmp: false,
    nodes: [
      { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
      { id: 2, kind: 'border', level: 1, x: 7, y: 21 },
      { id: 3, kind: 'border', level: 1, x: 34, y: 21 },
      { id: 10, kind: 'router', level: 1, x: 14, y: 21 },
      { id: 11, kind: 'router', level: 1, x: 28, y: 21 },
      { id: 40, kind: 'hub', level: 1, x: 14, y: 14 },
      { id: 60, kind: 'dns', level: 1, x: 28, y: 14 },
    ],
    links: [
      { id: 100, a: 2, b: 10, tier: 'copper', cost: 10 },
      { id: 101, a: 10, b: 1, tier: 'copper', cost: 10 },
      { id: 102, a: 10, b: 40, tier: 'copper', cost: 10 },
      { id: 103, a: 3, b: 11, tier: 'copper', cost: 10 },
      { id: 104, a: 11, b: 1, tier: 'copper', cost: 10 },
      { id: 105, a: 11, b: 60, tier: 'copper', cost: 10 },
    ],
  };
}

export function newProfile(): Profile {
  return {
    v: 1,
    core: 1,
    credits: STARTING_CREDITS,
    asn: 64512 + Math.floor(Math.random() * 1000),
    best: {},
    home: starterHome(),
    overnight: [],
    lastOvernightAt: Date.now(),
    raidsPlayed: 0,
    revealed: 1,
    revenue: { pending: 0, at: Date.now() },
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const fin = (x: unknown, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const clampInt = (x: unknown, lo: number, hi: number, fallback: number) =>
  Math.min(hi, Math.max(lo, Math.floor(fin(x, fallback))));

/**
 * Coerce a parsed save into a playable Profile: clamps every number to its legal range, replaces
 * malformed parts with fresh defaults and drops unknown keys. Returns null when `raw` isn't a
 * v1 profile object at all. Pure apart from `Date.now()` / `Math.random()` for missing fields.
 */
export function sanitizeProfile(raw: unknown): Profile | null {
  if (!isObj(raw) || raw.v !== 1) return null;
  const now = Date.now();
  const best: Record<string, number> = {};
  if (isObj(raw.best)) for (const [k, v] of Object.entries(raw.best)) best[k] = clampInt(v, 0, 3, 0);
  const home = raw.home;
  const homeOk = isObj(home) && Array.isArray(home.nodes) && Array.isArray(home.links);
  const rv = isObj(raw.revenue) ? raw.revenue : {};
  return {
    v: 1,
    core: clampInt(raw.core, 1, 5, 1) as CoreLevel,
    credits: Math.max(0, fin(raw.credits, STARTING_CREDITS)),
    asn: clampInt(raw.asn, 0, 4294967295, 64512 + Math.floor(Math.random() * 1000)),
    best,
    home: homeOk ? (home as unknown as Layout) : starterHome(),
    overnight: Array.isArray(raw.overnight) ? (raw.overnight.filter(isObj) as unknown as OvernightRaid[]) : [],
    lastOvernightAt: fin(raw.lastOvernightAt, now),
    raidsPlayed: clampInt(raw.raidsPlayed, 0, Number.MAX_SAFE_INTEGER, 0),
    revealed: clampInt(raw.revealed, 1, 5, 1),
    revenue: { pending: Math.max(0, fin(rv.pending, 0)), at: fin(rv.at, now) }, // older saves had none
  };
}

/** Set when loadProfile found an unreadable save and moved it aside; read once by the UI. */
let unreadableSave = false;
export const takeSaveNotice = () => {
  const n = unreadableSave;
  unreadableSave = false;
  return n;
};

/**
 * Copy the save at `key` to `<key>.corrupt-<timestamp>` (never overwriting an existing backup).
 * Returns the backup key, or null if there was nothing to keep or storage refused.
 */
export function backupSave(key = KEY): string | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    let backup = `${key}.corrupt-${Date.now()}`;
    for (let i = 1; localStorage.getItem(backup) !== null; i++) backup = `${key}.corrupt-${Date.now()}-${i}`;
    localStorage.setItem(backup, raw);
    return backup;
  } catch {
    return null;
  }
}

export function loadProfile(): Profile | null {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  const p = sanitizeProfile(parsed);
  if (p) return p;
  // Unreadable: keep a copy before the game writes a fresh profile over it, then clear the key so
  // later loads in this session don't back it up again.
  if (backupSave(KEY)) {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
  unreadableSave = true;
  return null;
}

/** Back up the current save, then clear it (the error screen's "Reset save"). */
export function resetSave() {
  backupSave(KEY);
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage full (replays are the big part): drop the oldest overnight raids and retry once.
    p.overnight = p.overnight.slice(0, 2);
    localStorage.setItem(KEY, JSON.stringify(p));
  }
}

export const chapter = (core: CoreLevel) => CAMPAIGN.filter((c) => c.core === core);
export const chapterStars = (p: Profile, core: CoreLevel) => chapter(core).reduce((s, c) => s + (p.best[c.key] ?? 0), 0);
export const starsToAdvance = (core: CoreLevel) => (core < 5 ? CHAPTER_STARS_TO_ADVANCE[core as 1 | 2 | 3 | 4] : 0);
export const totalStars = (p: Profile) => Object.values(p.best).reduce((a, b) => a + b, 0);

export type UpgradeBlock = { kind: 'max' } | { kind: 'stars'; need: number } | { kind: 'credits'; need: number } | null;
export function upgradeBlock(p: Profile): UpgradeBlock {
  if (p.core >= 5) return { kind: 'max' };
  const need = starsToAdvance(p.core) - chapterStars(p, p.core);
  if (need > 0) return { kind: 'stars', need };
  const cost = coreDef((p.core + 1) as CoreLevel).upgradeCost;
  if (p.credits < cost) return { kind: 'credits', need: cost - p.credits };
  return null;
}

/** The next unplayed or unfinished network the player can attack. */
export function nextNetwork(p: Profile) {
  const open = CAMPAIGN.filter((c) => c.core <= p.core);
  return open.find((c) => !p.best[c.key]) ?? open.find((c) => (p.best[c.key] ?? 0) < 3) ?? open[open.length - 1];
}
