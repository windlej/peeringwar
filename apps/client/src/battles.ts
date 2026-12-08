import {
  createRaid, indexInputs, m0Balance, raidResult, step,
  type Input, type Layout, type NodeKind, type OpKind, type PayloadKind, type RaidResult,
} from '@peeringwar/sim';
import { direction } from './overnight';
import { fmtDamage } from './postmortem';
import { squadsLabel } from './progressCopy';
import { nodeName } from './raidToasts';
import type { ReplayFile } from './storage';

/**
 * The battle log: every raid you fought (your attacks, test attacks, and Ghost ASN raids on you),
 * kept with its replay so the whole fight can be rebuilt. Each record carries a short read of the
 * attacker's play style, so you can spot patterns ("they always rush the west border").
 */

export type BattleRole = 'attack' | 'defense' | 'test';

export interface BattleRecord {
  id: string;
  at: number;
  role: BattleRole;
  /** Who you fought: a Map network ("4. Two Doors") or a Ghost ASN ("AS64831"). */
  opponent: string;
  title: string;
  stars: number;
  /** Which star conditions were met (records before this field existed lack it; see battleStars). */
  starSet?: { sev3: boolean; sev2: boolean; sev1: boolean };
  outageBp: number;
  endReason: RaidResult['endReason'];
  ticks: number;
  credits?: number;
  tactic?: string; // scripted tactic name, for Ghost raids
  style: StyleRead;
  /** The defense with the most kills, and what went dark first. */
  topDefense: { kind: NodeKind; id: number; kills: number; damage?: number } | null;
  firstDark: { kind: NodeKind; id: number; tick: number } | null;
  replay: ReplayFile;
}

export interface StyleRead {
  tags: string[];
  fronts: string[]; // border directions used, most-used first
  firstPayload: PayloadKind | null;
  firstDeployTick: number | null;
  squads: number;
  /** Squads that were brought but never sent. */
  reserve: number;
  mix: Partial<Record<PayloadKind, number>>;
}

const KEY = 'pw.battles.v1';
const MAX = 40;

export function loadBattles(): BattleRecord[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

function store(all: BattleRecord[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full: keep the newest half and try again; the log is a nice-to-have.
    try {
      localStorage.setItem(KEY, JSON.stringify(all.slice(0, Math.floor(all.length / 2))));
    } catch {
      /* give up quietly */
    }
  }
}

export function clearBattles() {
  localStorage.removeItem(KEY);
}

/** Re-run a replay to the end (a whole raid simulates in well under 100 ms). */
function rerun(replay: ReplayFile) {
  const s = createRaid(replay.setup, m0Balance);
  const byTick = indexInputs(replay.inputs);
  const events: { tick: number; e: (typeof s.events)[number] }[] = [];
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    for (const e of s.events) if (e.t !== 'shot' && e.t !== 'spawn') events.push({ tick: s.tick, e });
  }
  return { s, result: raidResult(s), events };
}

export function recordBattle(b: {
  id: string; at: number; role: BattleRole; opponent: string; title: string; replay: ReplayFile; credits?: number; tactic?: string;
}) {
  const { s, result } = rerun(b.replay);
  const kindOf = (id: number) => s.world.kind[s.world.idx.get(id)!];
  const top = [...result.perDefense].sort((x, y) => y.kills - x.kills || y.damageDealt - x.damageDealt)[0];
  const first = result.breaches[0];
  const rec: BattleRecord = {
    ...b,
    stars: result.stars.count,
    starSet: { sev3: result.stars.sev3, sev2: result.stars.sev2, sev1: result.stars.sev1 },
    outageBp: result.outageBp,
    endReason: result.endReason,
    ticks: result.ticks,
    style: readStyle(b.replay.setup.layout, b.replay.inputs, b.replay.setup.army),
    topDefense: top && top.kills > 0 ? { kind: top.kind, id: top.node, kills: top.kills, damage: top.damageDealt } : null,
    firstDark: first ? { kind: kindOf(first.node), id: first.node, tick: first.tick } : null,
  };
  store([rec, ...loadBattles().filter((x) => x.id !== rec.id)].slice(0, MAX));
}

/**
 * The star conditions a record met. Old records only kept a count: three or none is exact;
 * otherwise "50% outage" is inferred from the final outage and the rest is the NOC star.
 */
export function battleStars(rec: Pick<BattleRecord, 'stars' | 'starSet' | 'outageBp'>): { sev3: boolean; sev2: boolean; sev1: boolean } {
  if (rec.starSet) return rec.starSet;
  const n = rec.stars;
  if (n >= 3) return { sev3: true, sev2: true, sev1: true };
  if (n <= 0) return { sev3: false, sev2: false, sev1: false };
  if (n === 2) return { sev3: true, sev2: true, sev1: false };
  const half = rec.outageBp >= 5000;
  return { sev3: half, sev2: !half, sev1: false };
}

/** Name the play style from the inputs alone: tempo, fronts, opener, mix, reserve. */
export function readStyle(layout: Layout, inputs: Input[], army: Partial<Record<PayloadKind, number>>): StyleRead {
  const deploys = inputs.filter((i): i is Extract<Input, { kind: 'deploy' }> => i.kind === 'deploy');
  const brought = Object.values(army).reduce((a, b) => a + (b ?? 0), 0);
  const mix: Partial<Record<PayloadKind, number>> = {};
  const perFront = new Map<string, number>();
  for (const d of deploys) {
    mix[d.payload] = (mix[d.payload] ?? 0) + 1;
    const dir = direction(layout, d.border);
    perFront.set(dir, (perFront.get(dir) ?? 0) + 1);
  }
  const fronts = [...perFront.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d);
  const tags: string[] = [];
  if (deploys.length === 0) return { tags: ['No attack'], fronts, firstPayload: null, firstDeployTick: null, squads: 0, reserve: brought, mix };

  const t0 = deploys[0].tick;
  const span = deploys[deploys.length - 1].tick - t0;
  // A rush is a dump, not just a fast start: most of the army lands within a couple of seconds,
  // or several squads hit one tick at the same border. Alternating borders every few seconds is
  // a paced plan even when the first squad goes in early.
  const inFirst2s = deploys.filter((d) => d.tick - t0 <= 20).length / deploys.length;
  const perTickBorder = new Map<string, number>();
  for (const d of deploys) {
    const key = `${d.tick}:${d.border}`;
    perTickBorder.set(key, (perTickBorder.get(key) ?? 0) + 1);
  }
  const bunch = Math.max(...perTickBorder.values());
  if (inFirst2s >= 0.6 || bunch >= 3) tags.push('Rush');
  else if (span >= 100) tags.push('Paced waves');
  else tags.push('Steady');

  const borders = layout.nodes.filter((n) => n.kind === 'border').length;
  if (fronts.length === 1) tags.push(`Single front (${fronts[0]})`);
  else if (fronts.length >= borders && borders > 1) tags.push('Every border');
  else tags.push(`${fronts.length} fronts`);

  const firstPayload = deploys[0].payload;
  const casts = inputs.filter((i): i is Extract<Input, { kind: 'cast' }> => i.kind === 'cast');
  // Scanning counts as "first" when the Port Scan went out before (or with) the first squad.
  if (casts.some((c) => c.op === 'portscan' && c.tick <= t0)) tags.push('Scanned first');
  if (firstPayload === 'syn') tags.push('Gate-breaker opener');
  if (firstPayload === 'amp') tags.push('Cable-cut opener');
  if (mix.slowloris) tags.push('Slowloris hold');
  if (mix.frag) tags.push('Frag through the gates');
  if (mix.http) tags.push('HTTP straight for the Hubs');
  if (casts.some((c) => c.op === 'dnsamp')) tags.push('DNS Amp Burst');
  if (casts.some((c) => c.op === 'lsa')) tags.push('LSA reroute');
  if (Object.keys(mix).length > 1) tags.push('Mixed army');
  if (t0 >= 150) tags.push('Slow start');
  const reserve = Math.max(0, brought - deploys.length);
  if (brought > 0 && reserve / brought >= 0.3) tags.push('Held back');

  return { tags, fronts, firstPayload, firstDeployTick: t0, squads: deploys.length, reserve, mix };
}

const PAYLOAD_ORDER: PayloadKind[] = ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag'];
const OP_ORDER: OpKind[] = ['portscan', 'dnsamp', 'lsa'];

/**
 * Every attack and Op a raid used, payloads then Ops in army-bar order: the payloads actually
 * sent and the Ops actually cast. A replay with no inputs at all (nothing recorded) falls back to
 * the army it brought, so an icon row never claims an attack that wasn't there.
 */
export function attacksUsed(replay: Pick<ReplayFile, 'setup' | 'inputs'>): (PayloadKind | OpKind)[] {
  const sent = new Set<PayloadKind | OpKind>();
  for (const i of replay.inputs) {
    if (i.kind === 'deploy') sent.add(i.payload);
    else if (i.kind === 'cast') sent.add(i.op);
  }
  if (!replay.inputs.length) for (const [k, n] of Object.entries(replay.setup.army)) if ((n ?? 0) > 0) sent.add(k as PayloadKind);
  return [...PAYLOAD_ORDER, ...OP_ORDER].filter((k) => sent.has(k));
}

/** "Ping Flood, Slowloris and Port Scan": what `attacksUsed` found, in words. */
export function attacksUsedText(kinds: (PayloadKind | OpKind)[]): string {
  const names = kinds.map((k) => (k in PAY ? PAY[k as PayloadKind] : OP[k as OpKind]));
  if (names.length <= 1) return names[0] ?? 'nothing';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// ------------------------------------------------------------ timeline
export interface TimelineEntry {
  tick: number;
  tone: 'attack' | 'hit' | 'defense' | 'star' | 'info';
  text: string;
}

const PAY: Record<PayloadKind, string> = { ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier', http: 'HTTP Flood', slowloris: 'Slowloris', frag: 'Frag Storm' };
const OP: Record<OpKind, string> = { portscan: 'Port Scan', dnsamp: 'DNS Amp Burst', lsa: 'LSA Injection' };
const KIND: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};

/** Rebuild what happened, in order. Deploys at the same border within 2 s are grouped into one line. */
export function battleTimeline(rec: BattleRecord): TimelineEntry[] {
  const { events, result } = rerun(rec.replay);
  const layout = rec.replay.setup.layout;
  const name = (id: number) => nodeName(layout, id);
  const cable = (id: number) => {
    const l = layout.links.find((x) => x.id === id);
    return l ? `the cable from ${name(l.a)} to ${name(l.b)}` : 'a cable';
  };
  const Cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const out: TimelineEntry[] = [];

  let group: { tick: number; payload: PayloadKind; border: number; n: number; last: number } | null = null;
  const flush = () => {
    if (!group) return;
    out.push({
      tick: group.tick, tone: 'attack',
      text: `${PAY[group.payload]}: ${squadsLabel(group.payload, group.n)} in at ${name(group.border)} (${direction(layout, group.border)})`,
    });
    group = null;
  };
  for (const i of rec.replay.inputs) {
    if (i.kind === 'surrender') {
      flush();
      out.push({ tick: i.tick, tone: 'info', text: 'Attacker called it off' });
      continue;
    }
    if (i.kind === 'cast') {
      flush();
      const where = i.op === 'lsa' && i.link !== undefined ? ` on ${cable(i.link)}, cost ${i.cost}` : '';
      out.push({ tick: i.tick, tone: 'attack', text: `Op: ${OP[i.op]}${where}` });
      continue;
    }
    if (group && group.payload === i.payload && group.border === i.border && i.tick - group.last <= 20) {
      group.n++;
      group.last = i.tick;
    } else {
      flush();
      group = { tick: i.tick, payload: i.payload, border: i.border, n: 1, last: i.tick };
    }
  }
  flush();

  const deaths = new Map<number, number>(); // kills per defense, summarized at the end
  for (const { tick, e } of events) {
    switch (e.t) {
      case 'unitDied':
        if (e.by !== 'drop') deaths.set(e.by, (deaths.get(e.by) ?? 0) + 1);
        break;
      case 'breach':
        out.push({ tick, tone: 'hit', text: `${name(e.node)} cut off: went dark` });
        break;
      case 'nodeDestroyed':
        out.push({ tick, tone: 'hit', text: `${name(e.node)} destroyed` });
        break;
      case 'linkSaturated':
        out.push({ tick, tone: 'hit', text: `${Cap(cable(e.link))} jammed` });
        break;
      case 'linkCleared':
        out.push({ tick, tone: 'defense', text: `${Cap(cable(e.link))} cleared` });
        break;
      case 'routingChanged':
        out.push({ tick, tone: 'info', text: `Routing changed around ${e.links.length} cable${e.links.length > 1 ? 's' : ''}` });
        break;
      case 'fwOverload':
        out.push({ tick, tone: 'hit', text: `${name(e.node)} swamped` });
        break;
      case 'fwReveal':
        out.push({ tick, tone: 'defense', text: `${name(e.node)} rule exposed` });
        break;
      case 'star':
        out.push({ tick, tone: 'star', text: e.which === 'sev1' ? '★ Everything dark' : e.which === 'sev2' ? '★ The NOC went dark' : '★ 50% outage reached' });
        break;
      case 'end':
        out.push({ tick, tone: 'info', text: `Raid over: ${END[e.reason] ?? e.reason}` });
        break;
    }
  }
  const dmg = new Map(result.perDefense.map((d) => [d.node, d.damageDealt]));
  const killers = [...deaths.entries()].sort((a, b) => b[1] - a[1] || (dmg.get(b[0]) ?? 0) - (dmg.get(a[0]) ?? 0)).slice(0, 3);
  if (killers.length) {
    const dealt = (id: number) => (dmg.get(id) ? `, ${fmtDamage(dmg.get(id)!)} damage` : '');
    out.push({ tick: rec.ticks, tone: 'defense', text: `Top defenses: ${killers.map(([id, k]) => `${name(id)} (${k} kill${k > 1 ? 's' : ''}${dealt(id)})`).join(', ')}` });
  }
  return out.sort((a, b) => a.tick - b.tick);
}

const END: Record<string, string> = { time: 'time ran out', total: 'everything went dark', exhausted: 'the army was spent', surrender: 'called off' };

// ------------------------------------------------------------ patterns across many battles
export interface Tendencies {
  count: number;
  avgStars: number;
  heldPct: number; // share of battles with zero stars
  topTags: { tag: string; n: number }[];
  topFront: { dir: string; pct: number } | null;
  firstDarkKind: { kind: NodeKind; n: number } | null;
  topDefenseKind: { kind: NodeKind; kills: number } | null;
}

export function tendencies(list: BattleRecord[]): Tendencies | null {
  if (!list.length) return null;
  const tagN = new Map<string, number>();
  const frontN = new Map<string, number>();
  const darkN = new Map<NodeKind, number>();
  const defN = new Map<NodeKind, number>();
  let fronts = 0;
  for (const b of list) {
    for (const t of b.style.tags) {
      const key = t.startsWith('Single front') ? 'Single front' : t;
      tagN.set(key, (tagN.get(key) ?? 0) + 1);
    }
    if (b.style.fronts[0]) {
      frontN.set(b.style.fronts[0], (frontN.get(b.style.fronts[0]) ?? 0) + 1);
      fronts++;
    }
    if (b.firstDark) darkN.set(b.firstDark.kind, (darkN.get(b.firstDark.kind) ?? 0) + 1);
    if (b.topDefense) defN.set(b.topDefense.kind, (defN.get(b.topDefense.kind) ?? 0) + b.topDefense.kills);
  }
  const best = <K,>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  const f = best(frontN);
  const d = best(darkN);
  const k = best(defN);
  return {
    count: list.length,
    avgStars: list.reduce((s, b) => s + b.stars, 0) / list.length,
    heldPct: Math.round((100 * list.filter((b) => b.stars === 0).length) / list.length),
    topTags: [...tagN.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag, n]) => ({ tag, n })),
    topFront: f ? { dir: f[0], pct: Math.round((100 * f[1]) / fronts) } : null,
    firstDarkKind: d ? { kind: d[0], n: d[1] } : null,
    topDefenseKind: k ? { kind: k[0], kills: k[1] } : null,
  };
}

export { KIND as BATTLE_KIND_NAME };

/** A recorded building's canonical name ("NOC", "Router 10"), matching raidToasts.nodeName. */
export const battleNodeName = (kind: NodeKind, id: number) => (kind === 'noc' ? 'NOC' : `${KIND[kind]} ${id}`);
