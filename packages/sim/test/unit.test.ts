import { describe, expect, it } from 'vitest';
import { INF, PRESETS, buildWorld, computeReach, computeSpofs, computeSpofsBruteForce, distRow, idiv, isqrt, m0Balance, nextHops, validateLayout } from '../src';
import { bigLayout, idx, lineBase, mk, raid } from './helpers';

describe('math', () => {
  it('isqrt matches floor(sqrt) across ranges', () => {
    for (let n = 0; n < 5000; n++) expect(isqrt(n)).toBe(Math.floor(Math.sqrt(n)));
    for (const n of [3_999_999_999, 1_936_000_000, 123_456_789, 2 ** 31]) expect(isqrt(n)).toBe(Math.floor(Math.sqrt(n)));
  });
  it('idiv truncates toward zero', () => {
    expect(idiv(7, 2)).toBe(3);
    expect(idiv(-7, 2)).toBe(-3);
    expect(idiv(300_000, 3)).toBe(100_000);
  });
});

// Diamond: B1 — R1 — {R2, R3} — R4 — NOC ; hub+dns hang off R4.
const diamond = (c2 = 10, c3 = 10) =>
  mk(
    [
      [1, 'border', 0, 10],
      [2, 'router', 6, 11],
      [3, 'router', 11, 7],
      [4, 'router', 11, 15],
      [5, 'router', 16, 11, { level: 2 }],
      [6, 'noc', 21, 10],
      [7, 'hub', 16, 15],
      [8, 'dns', 16, 7],
    ],
    [
      [10, 1, 2],
      [11, 2, 3, 'copper', c2],
      [12, 2, 4, 'copper', c3],
      [13, 3, 5],
      [14, 4, 5],
      [15, 5, 6],
      [16, 7, 5],
      [17, 8, 5],
    ],
  );

describe('routing', () => {
  it('diamond is valid', () => {
    expect(validateLayout(diamond(), m0Balance).filter((i) => i.severity === 'error')).toEqual([]);
  });
  it('ECMP exposes both equal-cost next hops; unequal costs expose one', () => {
    const s = raid(diamond(), {});
    expect(nextHops(s, idx(s, 2), idx(s, 6)).map((h) => s.world.ids[h.node])).toEqual([3, 4]);
    const t = raid(diamond(10, 30), {});
    expect(nextHops(t, idx(t, 2), idx(t, 6)).map((h) => t.world.ids[h.node])).toEqual([3]);
  });
  it('never routes through a stub node', () => {
    // HUB(4) bridges R1 and R2 physically, but stubs do not forward.
    const l = mk(
      [
        [1, 'border', 0, 10],
        [2, 'router', 6, 11],
        [3, 'noc', 12, 10],
        [4, 'hub', 6, 15],
        [5, 'router', 10, 16],
        [6, 'dns', 6, 7],
      ],
      [
        [10, 1, 2],
        [11, 2, 3],
        [12, 2, 4],
        [13, 4, 5],
        [14, 6, 2],
      ],
    );
    const w = buildWorld(l, m0Balance);
    const up = w.links.map(() => true);
    const alive = new Array(w.n).fill(true);
    const reach = computeReach(w, up, alive);
    expect(reach[w.idx.get(5)!]).toBe(false); // R2 only reachable *through* the hub
    const s = { ...raid(mk([[1, 'border', 0, 10], [2, 'router', 6, 11], [3, 'noc', 12, 10]], [[10, 1, 2], [11, 2, 3]]), {}) };
    expect(distRow(s, idx(s, 1))[idx(s, 3)]).toBe(20);
  });
  it('unreachable destinations are INF', () => {
    const s = raid(diamond(), {});
    s.links.forEach((l) => (l.routingUp = false));
    expect(nextHops(s, idx(s, 1), idx(s, 6))).toEqual([]);
    expect(INF).toBeGreaterThan(1e9);
  });
});

describe('SPOF detection', () => {
  it('flags every link of a line, none of a diamond backbone', () => {
    const w = buildWorld(lineBase(), m0Balance);
    const up = w.links.map(() => true);
    const alive = new Array(w.n).fill(true);
    expect(computeSpofs(w, up, alive).map((l) => w.links[l].id).sort()).toEqual([10, 11, 12, 13]);
    const d = buildWorld(diamond(), m0Balance);
    const spofs = computeSpofs(d, d.links.map(() => true), new Array(d.n).fill(true)).map((l) => d.links[l].id);
    expect(spofs).not.toContain(11);
    expect(spofs).not.toContain(12);
    expect(spofs).toContain(10); // B1–R1
  });
});

describe('Tarjan SPOFs match the brute-force reference', () => {
  const layouts = [...PRESETS.map((p) => p.layout), lineBase(), lineBase({ ids: true, rl: true }), bigLayout()];
  // deterministic pseudo-random link/node failures (test-only LCG)
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const [i, l] of layouts.entries()) {
    it(`layout ${i}: 40 random failure patterns`, () => {
      const w = buildWorld(l, m0Balance);
      for (let k = 0; k < 40; k++) {
        const up = w.links.map(() => rnd() > (k === 0 ? 0 : 0.15));
        const alive = w.ids.map(() => rnd() > (k === 0 ? 0 : 0.05));
        expect(computeSpofs(w, up, alive)).toEqual(computeSpofsBruteForce(w, up, alive));
      }
    });
  }
});

describe('validation', () => {
  const codes = (l: Parameters<typeof validateLayout>[0]) => validateLayout(l, m0Balance).map((i) => i.code);
  it('catches structural problems', () => {
    expect(codes(mk([[1, 'border', 0, 0]], []))).toEqual(expect.arrayContaining(['noc_count', 'unlinked']));
    expect(codes(mk([[1, 'border', 0, 0], [2, 'noc', 1, 1]], [[10, 1, 2]]))).toContain('overlap');
    expect(codes(mk([[1, 'border', 0, 0], [2, 'noc', 30, 0]], [[10, 1, 2]]))).toContain('too_long');
    expect(codes(mk([[1, 'border', 42, 0], [2, 'noc', 0, 0]], []))).toContain('out_of_bounds');
    expect(
      codes(mk([[1, 'border', 0, 10], [2, 'noc', 6, 10], [3, 'hub', 6, 15], [4, 'vault', 10, 15]], [[10, 1, 2], [11, 2, 3], [12, 3, 4]])),
    ).toEqual(expect.arrayContaining(['stub_stub', 'hub_no_dns']));
    expect(codes(mk([[1, 'border', 0, 10], [2, 'noc', 6, 10], [3, 'firewall', 12, 11, { deny: ['volumetric', 'protocol'] }]], [[10, 1, 2], [11, 2, 3]]))).toContain('acl_slots');
  });
  it('warns about SPOFs', () => {
    expect(codes(lineBase())).toEqual(['spof']);
  });
});
