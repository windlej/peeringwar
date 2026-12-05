import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, SIM_VERSION, m0Balance, type Input, type Layout } from '@peeringwar/sim';

let readStyle: typeof import('../src/battles')['readStyle'];
let battleStars: typeof import('../src/battles')['battleStars'];
let battleTimeline: typeof import('../src/battles')['battleTimeline'];

beforeAll(async () => {
  // progress.ts reads location.search at module scope; battles pulls it in via overnight.ts.
  vi.stubGlobal('location', { search: '' });
  ({ readStyle, battleStars, battleTimeline } = await import('../src/battles'));
});

describe('battleStars', () => {
  it('uses the recorded star conditions', () => {
    expect(battleStars({ stars: 1, outageBp: 4810, starSet: { sev3: false, sev2: true, sev1: false } }))
      .toEqual({ sev3: false, sev2: true, sev1: false });
  });

  it('infers conditions for old records that only kept a count', () => {
    expect(battleStars({ stars: 1, outageBp: 4810 })).toEqual({ sev3: false, sev2: true, sev1: false });
    expect(battleStars({ stars: 1, outageBp: 6000 })).toEqual({ sev3: true, sev2: false, sev1: false });
    expect(battleStars({ stars: 2, outageBp: 7000 })).toEqual({ sev3: true, sev2: true, sev1: false });
    expect(battleStars({ stars: 0, outageBp: 0 })).toEqual({ sev3: false, sev2: false, sev1: false });
    expect(battleStars({ stars: 3, outageBp: 10000 })).toEqual({ sev3: true, sev2: true, sev1: true });
  });
});

const layout: Layout = {
  schema: 1,
  ecmp: false,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
    { id: 2, kind: 'border', level: 1, x: 7, y: 21 },
    { id: 3, kind: 'border', level: 1, x: 34, y: 21 },
  ],
  links: [],
};

const deploy = (tick: number, border: number): Input => ({ tick, kind: 'deploy', payload: 'ping', border });
const tagsFor = (inputs: Input[]) => readStyle(layout, inputs, { ping: inputs.length }).tags;

describe('readStyle rush classifier', () => {
  it('tags an all-at-once dump as a Rush', () => {
    const tags = tagsFor(Array.from({ length: 8 }, () => deploy(0, 2)));
    expect(tags).toContain('Rush');
  });

  it('tags most of the army landing within 2s as a Rush', () => {
    const tags = tagsFor([0, 0, 0, 0, 20, 20, 20, 20].map((t) => deploy(t, 2)));
    expect(tags).toContain('Rush');
  });

  it('tags several squads on the same tick and border as a Rush', () => {
    const tags = tagsFor([0, 100, 200, 300, 300, 300].map((t) => deploy(t, 2)));
    expect(tags).toContain('Rush');
  });

  it('does not tag a paced multi-border plan as a Rush', () => {
    const inputs = Array.from({ length: 8 }, (_, i) => deploy(i * 20, i % 2 ? 3 : 2));
    const tags = tagsFor(inputs);
    expect(tags).not.toContain('Rush');
    expect(tags).toContain('Paced waves');
  });

  it('does not tag an evenly spread opening as a Rush', () => {
    const inputs = Array.from({ length: 8 }, (_, i) => deploy(i * 20, 2));
    expect(tagsFor(inputs)).not.toContain('Rush');
  });
});

describe('battleTimeline wording', () => {
  it('counts squads with their units, names the NOC canonically, and never shows cable ids', () => {
    const net = CAMPAIGN.find((c) => c.key === 'porch')!;
    const border = net.layout.nodes.find((n) => n.kind === 'border')!.id;
    const inputs: Input[] = Array.from({ length: 4 }, (_, i) => ({ tick: i * 5, kind: 'deploy', payload: 'ping', border }));
    const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 4 }, seed: 0 };
    const rec = {
      id: 'x', at: 0, role: 'attack', opponent: 'Porch Light', title: 'Porch Light', stars: 0, outageBp: 0, endReason: 'time',
      ticks: 900, style: readStyle(net.layout, inputs, { ping: 4 }), topDefense: null, firstDark: null,
      replay: { kind: 'peeringwar-replay', simVersion: SIM_VERSION, balanceVersion: m0Balance.version, setup, inputs, ticks: 900, savedAt: '', summary: '' },
    } as unknown as Parameters<typeof battleTimeline>[0];
    const text = battleTimeline(rec).map((e) => e.text).join('\n');
    expect(text).toContain('Ping Flood: 4 squads (20 Pings) in at Border Router');
    expect(text).not.toMatch(/\d+× /);
    expect(text).not.toMatch(/Cable \d+/);
    expect(text).not.toContain('NOC 1');
  });
});
