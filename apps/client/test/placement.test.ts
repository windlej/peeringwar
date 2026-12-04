import { describe, expect, it } from 'vitest';
import { m0Balance, type Layout, type NodeKind } from '@peeringwar/sim';
import { isOnlyNoc, makeRefusalGate, placementRefusal, type PlaceRules } from '../src/placement';

const layout: Layout = {
  schema: 1,
  ecmp: true,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
    { id: 2, kind: 'border', level: 1, x: 3, y: 20 },
    { id: 5, kind: 'router', level: 1, x: 10, y: 10 },
  ],
  links: [],
};
const size = (k: NodeKind) => m0Balance.nodes[k].size;
const rules: PlaceRules = { mapTiles: m0Balance.rules.mapTiles, size, name: (k) => k.toUpperCase() };
const MAP = m0Balance.rules.mapTiles;

describe('placementRefusal', () => {
  it('accepts a free spot inside the lot', () => {
    expect(placementRefusal(layout, 'router', 30, 5, rules)).toBeNull();
  });
  it('names the NOC when the footprint overlaps it', () => {
    expect(placementRefusal(layout, 'router', 20, 20, rules)).toBe('Overlaps the NOC');
    const s = size('noc');
    expect(placementRefusal(layout, 'router', 20 + s - 1, 20, rules)).toBe('Overlaps the NOC');
  });
  it('names other buildings by kind and id', () => {
    expect(placementRefusal(layout, 'router', 10, 10, rules)).toBe('Overlaps ROUTER 5');
  });
  it('refuses footprints past any edge of the lot', () => {
    const s = size('router');
    expect(placementRefusal(layout, 'router', -1, 5, rules)).toBe('Outside the lot');
    expect(placementRefusal(layout, 'router', 5, -1, rules)).toBe('Outside the lot');
    expect(placementRefusal(layout, 'router', MAP - s + 1, 5, rules)).toBe('Outside the lot');
    expect(placementRefusal(layout, 'router', MAP - s, MAP - s, rules)).toBeNull();
  });
  it('ignores the node being moved', () => {
    expect(placementRefusal(layout, 'router', 10, 10, { ...rules, ignoreId: 5 })).toBeNull();
  });
  it('checks the Core cap before geometry', () => {
    expect(placementRefusal(layout, 'router', -5, -5, { ...rules, cap: 1 })).toBe('ROUTER limit reached (1 at this Core)');
    expect(placementRefusal(layout, 'dns', 30, 5, { ...rules, cap: 0 })).toBe('DNS unlocks at a higher Core');
    expect(placementRefusal(layout, 'router', 30, 5, { ...rules, cap: 2 })).toBeNull();
  });
  it('checks credits last', () => {
    expect(placementRefusal(layout, 'router', 30, 5, { ...rules, cost: 80, credits: 50 })).toBe('Needs ₵80');
    expect(placementRefusal(layout, 'router', 20, 20, { ...rules, cost: 80, credits: 50 })).toBe('Overlaps the NOC');
    expect(placementRefusal(layout, 'router', 30, 5, { ...rules, cost: 80, credits: 80 })).toBeNull();
  });
});

describe('isOnlyNoc', () => {
  it('is true only for the single NOC', () => {
    expect(isOnlyNoc(layout, 1)).toBe(true);
    expect(isOnlyNoc(layout, 2)).toBe(false);
    const two: Layout = { ...layout, nodes: [...layout.nodes, { id: 9, kind: 'noc', level: 1, x: 30, y: 30 }] };
    expect(isOnlyNoc(two, 1)).toBe(false);
  });
});

describe('makeRefusalGate', () => {
  it('shows a repeated reason once per window, and new reasons straight away', () => {
    const gate = makeRefusalGate(1500);
    expect(gate('Overlaps the NOC', 0)).toBe(true);
    expect(gate('Overlaps the NOC', 200)).toBe(false);
    expect(gate('Overlaps the NOC', 1400)).toBe(false);
    expect(gate('Outside the lot', 1450)).toBe(true);
    expect(gate('Overlaps the NOC', 1500)).toBe(true);
    expect(gate('Overlaps the NOC', 3100)).toBe(true);
  });
});
