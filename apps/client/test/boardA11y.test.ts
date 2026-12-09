import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, m0Balance, type Layout, type ValidationIssue } from '@peeringwar/sim';
import { boardSummary, borderList, stressedCables } from '../src/ui/BoardA11y';
import { cableName } from '../src/raidToasts';
import { borderAction, borderTag } from '../src/raidControls';

const layout: Layout = {
  schema: 1,
  ecmp: true,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
    { id: 7, kind: 'border', level: 1, x: 38, y: 20 },
    { id: 2, kind: 'border', level: 1, x: 3, y: 20 },
    { id: 9, kind: 'border', level: 1, x: 20, y: 2 },
    { id: 3, kind: 'router', level: 1, x: 12, y: 20 },
  ],
  links: [
    { id: 100, a: 2, b: 3, tier: 'copper', cost: 10 },
    { id: 101, a: 1, b: 3, tier: 'copper', cost: 10 },
  ],
};

const spof: ValidationIssue = { severity: 'warning', code: 'spof', message: '', links: [100, 101] };
const err: ValidationIssue = { severity: 'error', code: 'unreachable', message: '', nodes: [7] };

describe('boardSummary', () => {
  it('counts buildings by kind and cables', () => {
    expect(boardSummary(layout, [], null)).toBe('Your network: 5 buildings (1 NOC, 3 Border Routers, 1 Router), 2 cables.');
  });
  it('mentions weak cables and problems', () => {
    expect(boardSummary(layout, [spof, err], null, 'Network being edited')).toBe(
      'Network being edited: 5 buildings (1 NOC, 3 Border Routers, 1 Router), 2 cables. 2 weak cables have no backup path. 1 problem to fix.',
    );
  });
  it('uses singular for one weak cable and reports raid darkness', () => {
    const one: ValidationIssue = { ...spof, links: [100] };
    expect(boardSummary(layout, [one], { dark: 2, pct: 41.6 }, 'Defending network')).toBe(
      'Defending network: 5 buildings (1 NOC, 3 Border Routers, 1 Router), 2 cables. 2 of 5 dark, 42% of the network dark. 1 weak cable has no backup path.',
    );
  });
  it('handles an empty lot', () => {
    expect(boardSummary({ schema: 1, ecmp: true, nodes: [], links: [] }, [], null)).toBe('Your network: 0 buildings, 0 cables.');
  });
});

describe('borderList', () => {
  it('lists Border Routers left to right with toast-matching names and a side', () => {
    expect(borderList(layout)).toEqual([
      { id: 2, name: 'Border Router 2', side: 'left' },
      { id: 9, name: 'Border Router 9', side: 'top' },
      { id: 7, name: 'Border Router 7', side: 'right' },
    ]);
  });
  it('is empty without borders', () => {
    expect(borderList({ ...layout, nodes: layout.nodes.filter((n) => n.kind !== 'border') })).toEqual([]);
  });
});

describe('border buttons', () => {
  it('label each border as a deploy control in attack and a preview control in scout', () => {
    const names = borderList(layout).map((b) => b.name);
    expect(names.map((n) => borderAction('attack', false, n))).toEqual([
      'Send squad from Border Router 2', 'Send squad from Border Router 9', 'Send squad from Border Router 7',
    ]);
    expect(borderAction('scout', false, names[0])).toBe('Preview Border Router 2');
  });
});

describe('border status tag', () => {
  const fronts = CAMPAIGN.find((c) => c.key === 'fronts')!.layout;
  const raid = () => createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: fronts, army: { ping: 1 }, seed: 1 }, m0Balance);
  it('shows nothing for a standing border with a way in', () => {
    expect(borderTag(raid(), 2)).toBeNull();
  });
  it('says "destroyed" (never "offline") for a fallen Border Router', () => {
    const s = raid();
    s.nodes[s.world.idx.get(2)!].alive = false;
    expect(borderTag(s, 2)).toBe('destroyed');
  });
  it('says "dead end" when everything cabled to a standing border is destroyed', () => {
    const s = raid();
    s.nodes[s.world.idx.get(20)!].alive = false;
    expect(borderTag(s, 2)).toBe('dead end');
    expect(borderTag(s, 3)).toBeNull();
  });
});

describe('cables under stress (keyboard/ARIA board list)', () => {
  const porch = CAMPAIGN.find((c) => c.key === 'porch')!.layout;
  const raid = () => createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: porch, army: { ping: 1 }, seed: 1 }, m0Balance);
  it('is empty on a quiet network', () => {
    expect(stressedCables(raid(), porch)).toEqual([]);
  });
  it('says jammed (with the seconds until routing drops it), down, or busy; most urgent first', () => {
    const s = raid();
    const cap = s.world.links[0].capacity;
    s.links[0] = { load: cap * 1.2, saturated: true, routingUp: true, rawUp: false, changeAt: s.tick + 15 };
    s.links[1] = { load: cap * 0.6, saturated: false, routingUp: true, rawUp: true, changeAt: -1 };
    s.links[2] = { load: 0, saturated: false, routingUp: false, rawUp: true, changeAt: s.tick + 8 };
    const id = (l: number) => s.world.links[l].id;
    expect(stressedCables(s, porch)).toEqual([
      { id: id(0), text: `${cableName(porch, id(0))}: jammed, drops in 2s` },
      { id: id(2), text: `${cableName(porch, id(2))}: down, back in 1s` },
      { id: id(1), text: `${cableName(porch, id(1))}: busy, 60% full` },
    ]);
  });
  it('leaves out cables whose end is destroyed (gone for good)', () => {
    const s = raid();
    s.links[0] = { load: 99999, saturated: true, routingUp: true, rawUp: false, changeAt: s.tick + 15 };
    s.nodes[s.world.links[0].a].alive = false;
    expect(stressedCables(s, porch).map((c) => c.id)).not.toContain(s.world.links[0].id);
  });
});
