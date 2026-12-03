import type { SimState } from './sim';

const MODE: Record<string, number> = { forwarding: 1, moving: 2, attacking: 3, blocked: 4, holding: 5, parked: 6 };
const KIND: Record<string, number> = { ping: 1, syn: 2, amp: 3 };

/** Canonical integer serialization of the outcome-relevant state. */
export function serializeState(s: SimState): number[] {
  const out: number[] = [s.tick, s.nextUnitId, s.outageBp, s.stars.count, s.routingVersion];
  for (const n of s.nodes)
    out.push(n.hp, n.alive ? 1 : 0, n.unreachableTicks, n.breached ? 1 : 0, n.fwOverloadedUntil, n.cooldown, n.currentTarget);
  for (const l of s.links) out.push(l.load, l.rawUp ? 1 : 0, l.routingUp ? 1 : 0, l.changeAt);
  for (const u of s.units) {
    out.push(u.id, KIND[u.kind], u.hp, MODE[u.mode], u.wait, u.targetNode, u.targetLink, u.approach);
    if (u.pos.at === 'node') out.push(0, u.pos.node);
    else out.push(1, u.pos.link, u.pos.from, u.pos.to, u.pos.progress);
  }
  for (const k of ['ping', 'syn', 'amp'] as const)
    out.push(s.armyLeft[k], s.stats.deployed[k], s.stats.lost[k], s.stats.damage[k]);
  for (let i = 0; i < s.world.n; i++) out.push(s.stats.defDamage[i], s.stats.defKills[i]);
  return out;
}

/** FNV-1a 64-bit over the canonical serialization (little-endian 32-bit words). */
export function hashState(s: SimState): string {
  const PRIME = 0x100000001b3n;
  const MASK = 0xffffffffffffffffn;
  let h = 0xcbf29ce484222325n;
  for (const v of serializeState(s)) {
    const word = v >>> 0; // two's complement for negatives
    for (let b = 0; b < 4; b++) {
      h ^= BigInt((word >>> (b * 8)) & 0xff);
      h = (h * PRIME) & MASK;
    }
  }
  return h.toString(16).padStart(16, '0');
}
