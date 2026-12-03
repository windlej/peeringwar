import { describe, expect, it } from 'vitest';
import { PRESETS, m0Balance, runToEnd, type Input } from '../src';

describe('preset smoke raids', () => {
  for (const p of PRESETS) {
    it(`${p.name}: a mixed 70 Gbps raid runs to completion deterministically`, () => {
      const borders = p.layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
      const inputs: Input[] = [];
      // 4 amps + 6 ping squads + 10 SYN = 20 + 30 + 20 = 70 Gbps, spread across borders/time
      for (let i = 0; i < 4; i++) inputs.push({ tick: i * 20, kind: 'deploy', payload: 'amp', border: borders[i % borders.length] });
      for (let i = 0; i < 6; i++) inputs.push({ tick: 30 + i * 15, kind: 'deploy', payload: 'ping', border: borders[i % borders.length] });
      for (let i = 0; i < 10; i++) inputs.push({ tick: 10 + i * 25, kind: 'deploy', payload: 'syn', border: borders[(i + 1) % borders.length] });
      const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: p.layout, army: { amp: 4, ping: 6, syn: 10 }, seed: 1 };
      const a = runToEnd(setup, inputs, m0Balance);
      const b = runToEnd(setup, inputs, m0Balance);
      expect(a.hash).toBe(b.hash);
      expect(a.result.ticks).toBeGreaterThan(0);
      console.log(`${p.name.padEnd(10)} stars=${a.result.stars.count} outage=${(a.result.outageBp / 100).toFixed(1)}% end=${a.result.endReason}@${a.result.ticks}`);
    });
  }
});
