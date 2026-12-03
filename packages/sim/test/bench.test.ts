import { describe, expect, it } from 'vitest';
import { m0Balance, runToEnd, validateLayout, type Input } from '../src';
import { bigLayout } from './helpers';


describe('performance', () => {
  it('a 150-node, 300-unit raid simulates in < 100 ms', () => {
    const bal = { ...m0Balance, rules: { ...m0Balance.rules, armyBudgetMbps: 1_000_000 } }; // stress test, not a legal army
    const layout = bigLayout();
    expect(validateLayout(layout, m0Balance).filter((i) => i.severity === "error").map((i) => i.message)).toEqual([]);
    expect(layout.nodes.length).toBe(150);
    const borders = [1000, 1009, 1090, 1099];
    const inputs: Input[] = [];
    for (let i = 0; i < 60; i++) inputs.push({ tick: i * 3, kind: 'deploy', payload: 'ping', border: borders[i % 4] });
    const setup = { simVersion: 'b', balanceVersion: m0Balance.version, layout, army: { ping: 60 }, seed: 1 };
    for (let k = 0; k < 30; k++) runToEnd(setup, inputs, bal); // warm-up (JIT)
    const times: number[] = [];
    let r = runToEnd(setup, inputs, bal);
    for (let k = 0; k < 5; k++) {
      const t0 = performance.now();
      r = runToEnd(setup, inputs, bal);
      times.push(performance.now() - t0);
    }
    const ms = times.sort((a, b) => a - b)[2]; // median
    const perRaid = (ms * m0Balance.rules.raidTicks) / r.result.ticks;
    console.log(`bench: ${r.result.ticks} ticks in ${ms.toFixed(1)} ms → ${perRaid.toFixed(1)} ms per full raid; end=${r.result.endReason}`);
    expect(perRaid).toBeLessThan(100);
  });
});
