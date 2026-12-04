import { describe, expect, it } from 'vitest';
import type { Layout, SimEvent } from '@peeringwar/sim';
import { rootCause, type RaidEvent } from '../src/postmortem';

const layout: Layout = {
  schema: 1,
  ecmp: true,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 0, y: 0 },
    { id: 2, kind: 'border', level: 1, x: 0, y: 0 },
    { id: 10, kind: 'router', level: 1, x: 0, y: 0 },
    { id: 31, kind: 'ids', level: 1, x: 0, y: 0 },
    { id: 40, kind: 'hub', level: 1, x: 0, y: 0 },
    { id: 41, kind: 'hub', level: 1, x: 0, y: 0 },
  ],
  links: [
    { id: 100, a: 2, b: 10, tier: 'copper', cost: 10 },
    { id: 101, a: 10, b: 41, tier: 'copper', cost: 10 },
  ],
};

const ev = (tick: number, e: SimEvent): RaidEvent => ({ tick, e });

describe('root cause', () => {
  it('names a flooded cable by its endpoints and says what went dark', () => {
    const text = rootCause([
      ev(5, { t: 'linkSaturated', link: 100 }),
      ev(20, { t: 'breach', node: 41 }),
    ], layout);

    expect(text).toEqual([
      'Your swarm flooded the cable from Border Router 2 to Router 10.',
      '1 building behind it was cut off for 10 seconds and went dark.',
    ]);
    expect(text.join(' ')).not.toContain('Cable 100');
  });

  it('blames a destroyed building for the cut-off behind it', () => {
    expect(rootCause([
      ev(10, { t: 'nodeDestroyed', node: 10 }),
      ev(20, { t: 'breach', node: 40 }),
      ev(21, { t: 'breach', node: 41 }),
    ], layout)).toEqual([
      'Router 10 was destroyed.',
      '2 buildings behind it were cut off and went dark.',
    ]);
  });

  it('reports what an IDS stopped', () => {
    const events: RaidEvent[] = [];
    for (let unit = 1; unit <= 20; unit++) events.push(ev(0, { t: 'spawn', unit, kind: 'ping', border: 2 }));
    for (let unit = 1; unit <= 7; unit++) events.push(ev(10 + unit, { t: 'unitDied', unit, by: 31 }));
    expect(rootCause(events, layout)).toEqual(['IDS Sensor 31 stopped 7 of 20 pings.']);
  });

  it('does not claim an outage when a flooded cable recovered', () => {
    expect(rootCause([
      ev(5, { t: 'linkSaturated', link: 100 }),
      ev(9, { t: 'linkCleared', link: 100 }),
    ], layout)).toEqual(['Your swarm flooded the cable from Border Router 2 to Router 10.']);
  });

  it('says nothing when nothing happened', () => {
    expect(rootCause([], layout)).toEqual([]);
  });
});
