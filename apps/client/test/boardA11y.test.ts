import { describe, expect, it } from 'vitest';
import type { Layout, ValidationIssue } from '@peeringwar/sim';
import { boardSummary, borderList } from '../src/ui/BoardA11y';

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
