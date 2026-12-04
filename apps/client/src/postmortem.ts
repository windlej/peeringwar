import {
  createRaid,
  indexInputs,
  m0Balance,
  step,
  type Input,
  type Layout,
  type NodeKind,
  type PayloadKind,
  type RaidSetup,
  type SimEvent,
} from '@peeringwar/sim';

/** A sim event, stamped with the tick it happened on. */
export interface RaidEvent {
  tick: number;
  e: SimEvent;
}

const KIND: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};
const PAY_NOUN: Record<PayloadKind, string> = { ping: 'pings', syn: 'SYN floods', amp: 'amplifiers' };

function nodeName(layout: Layout, id: number): string {
  const n = layout.nodes.find((x) => x.id === id);
  return n ? `${KIND[n.kind]} ${n.id}` : `building ${id}`;
}
function cableName(layout: Layout, id: number): string {
  const l = layout.links.find((x) => x.id === id);
  return l ? `the cable from ${nodeName(layout, l.a)} to ${nodeName(layout, l.b)}` : `cable ${id}`;
}

/** Re-run a raid deterministically and collect every event with its tick. */
export function raidEvents(setup: RaidSetup, inputs: Input[]): RaidEvent[] {
  const s = createRaid(setup, m0Balance);
  const byTick = indexInputs(inputs);
  const out: RaidEvent[] = [];
  while (!s.ended) {
    step(s, byTick.get(s.tick) ?? []);
    for (const e of s.events) out.push({ tick: s.tick, e });
  }
  return out;
}

/**
 * One or two plain sentences explaining why the raid ended the way it did.
 * Deliberately small and deterministic: it reads only the recorded sim events.
 */
export function rootCause(events: RaidEvent[], layout: Layout): string[] {
  let firstFlood: { kind: 'flood'; tick: number; link: number } | null = null;
  let floodAtBreach: { kind: 'flood'; tick: number; link: number } | null = null;
  let firstBroken: { kind: 'broken'; tick: number; node: number } | null = null;
  const breaches: number[] = [];
  const activeFloods = new Map<number, number>();

  for (const { tick, e } of events) {
    if (e.t === 'linkSaturated') {
      if (!firstFlood) firstFlood = { kind: 'flood', tick, link: e.link };
      activeFloods.set(e.link, tick);
    } else if (e.t === 'linkCleared') {
      activeFloods.delete(e.link);
    } else if (e.t === 'breach') {
      breaches.push(tick);
      if (!floodAtBreach && activeFloods.size > 0) {
        const [link, at] = [...activeFloods.entries()].sort((a, b) => a[1] - b[1])[0];
        floodAtBreach = { kind: 'flood', tick: at, link };
      }
    } else if (e.t === 'nodeDestroyed' && !firstBroken) {
      firstBroken = { kind: 'broken', tick, node: e.node };
    }
  }

  // Prefer the flood that was still active when the first building went dark; otherwise
  // the first building destroyed; otherwise the first overloaded cable.
  const brokenFirst = firstBroken && (!breaches.length || firstBroken.tick <= breaches[0]);
  const cause = floodAtBreach ?? (brokenFirst ? firstBroken : firstFlood);
  const cutOff = cause ? breaches.filter((t) => t >= cause.tick).length : breaches.length;
  const secs = Math.round((m0Balance.rules.breachTicks * m0Balance.rules.tickMs) / 1000);
  const lines: string[] = [];

  if (cause?.kind === 'broken') {
    lines.push(`${nodeName(layout, cause.node)} was destroyed.`);
    if (cutOff > 0) {
      lines.push(`${cutOff} building${cutOff === 1 ? '' : 's'} behind it ${cutOff === 1 ? 'was' : 'were'} cut off and went dark.`);
    }
  } else if (cause) {
    lines.push(`Your swarm flooded ${cableName(layout, cause.link)}.`);
    if (cutOff > 0) {
      lines.push(`${cutOff} building${cutOff === 1 ? '' : 's'} behind it ${cutOff === 1 ? 'was' : 'were'} cut off for ${secs} seconds and went dark.`);
    }
  } else if (breaches.length > 0) {
    lines.push(`${breaches.length} building${breaches.length === 1 ? '' : 's'} ${breaches.length === 1 ? 'was' : 'were'} cut off for ${secs} seconds and went dark.`);
  }

  // If there is room, say what the defenses stopped. The example only fires for IDS kills.
  if (lines.length < 2) {
    const stopped = idsStopped(events, layout);
    if (stopped) lines.push(stopped);
  }
  return lines;
}

/** "IDS Sensor 31 stopped 7 of 20 pings." for the IDS with the most kills, if any. */
function idsStopped(events: RaidEvent[], layout: Layout): string | null {
  const spawned: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0 };
  const kindOf = new Map<number, PayloadKind>();
  const kills = new Map<number, Map<PayloadKind, number>>();

  for (const { e } of events) {
    if (e.t === 'spawn') {
      kindOf.set(e.unit, e.kind);
      spawned[e.kind]++;
    } else if (e.t === 'unitDied' && e.by !== 'drop') {
      const kind = kindOf.get(e.unit);
      const node = layout.nodes.find((n) => n.id === e.by);
      if (!kind || node?.kind !== 'ids') continue;
      const byKind = kills.get(e.by) ?? new Map<PayloadKind, number>();
      byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
      kills.set(e.by, byKind);
    }
  }

  let top: { node: number; byKind: Map<PayloadKind, number>; n: number } | null = null;
  for (const [node, byKind] of kills) {
    const n = [...byKind.values()].reduce((a, b) => a + b, 0);
    if (!top || n > top.n || (n === top.n && node < top.node)) top = { node, byKind, n };
  }
  if (!top) return null;

  const kinds = [...top.byKind.entries()].sort((a, b) => b[1] - a[1]);
  const [kind, n] = kinds[0];
  const oneKind = kinds.length === 1;
  const total = oneKind ? spawned[kind] : Object.values(spawned).reduce((a, b) => a + b, 0);
  return `${nodeName(layout, top.node)} stopped ${n} of ${total} ${oneKind ? PAY_NOUN[kind] : 'attackers'}.`;
}
