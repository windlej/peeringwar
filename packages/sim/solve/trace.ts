import { BAL } from './lib';
import { createRaid, step, type Input, type Layout, type OpKind, type PayloadKind } from '../src';
/** Print a compact event trace of one plan. */
export function trace(layout: Layout, army: Partial<Record<PayloadKind, number>>, inputs: Input[], ops?: Partial<Record<OpKind, number>>) {
  const s = createRaid({ simVersion: 's', balanceVersion: BAL.cur.version, layout, army, ops, seed: 1 }, BAL.cur);
  const lines: string[] = [];
  const kills = new Map<string, number>();
  while (!s.ended) {
    const t = s.tick;
    step(s, inputs.filter((i) => i.tick === t));
    for (const e of s.events) {
      if (e.t === 'unitDied') { const k = String(e.by); kills.set(k, (kills.get(k) ?? 0) + 1); continue; }
      if (e.t === 'shot' || e.t === 'spawn' || e.t === 'linkSaturated' || e.t === 'linkCleared') continue;
      lines.push(`${t} ${JSON.stringify(e)}`);
    }
  }
  lines.push(`end tick ${s.tick} stars ${s.stars.count} outage ${s.outageBp} kills ${JSON.stringify([...kills])} dmg ${JSON.stringify(s.stats.damage)}`);
  return lines.join('\n');
}
