import { describe, expect, it } from 'vitest';
import type { Layout, PreviewPath } from '@peeringwar/sim';
import {
  JAM_TICKS, JamTracker, ToastGate, cableName, isEntryCable, jamText, mergeToast, nodeName, previewLine, previewTarget,
} from '../src/raidToasts';

const layout: Layout = {
  schema: 1,
  ecmp: true,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 0, y: 0 },
    { id: 2, kind: 'border', level: 1, x: 0, y: 0 },
    { id: 3, kind: 'router', level: 1, x: 0, y: 0 },
    { id: 21, kind: 'firewall', level: 1, x: 0, y: 0, firewall: { deny: [], failMode: 'open' } },
  ],
  links: [
    { id: 100, a: 2, b: 3, tier: 'copper', cost: 10 },
    { id: 101, a: 1, b: 3, tier: 'copper', cost: 10 },
  ],
};

const path = (over: Partial<PreviewPath>): PreviewPath => ({ profile: 'any', edges: [], targetNodes: [], targetLinks: [], firewalls: [], ...over });

describe('names', () => {
  it('names buildings without ids for the single NOC', () => {
    expect(nodeName(layout, 1)).toBe('NOC');
    expect(nodeName(layout, 3)).toBe('Router 3');
    expect(nodeName(layout, 21)).toBe('Firewall 21');
  });
  it('names cables by their endpoints, not their internal id', () => {
    expect(cableName(layout, 101)).toBe('NOC–Router 3 cable');
    expect(cableName(layout, 100)).toBe('Border Router 2–Router 3 cable');
    expect(cableName(layout, 999)).toBe('a cable');
    expect(cableName(layout, 101)).not.toContain('101');
  });
  it('knows the entry cable', () => {
    expect(isEntryCable(layout, 100)).toBe(true);
    expect(isEntryCable(layout, 101)).toBe(false);
  });
});

describe('route preview legend', () => {
  it('labels the NOC as the Ping target', () => {
    expect(previewLine(layout, path({ targetNodes: [1] }))).toBe('Ping → NOC');
  });
  it('labels cable and empty targets', () => {
    expect(previewLine(layout, path({ profile: 'spof_link', targetLinks: [101] }))).toBe('Amp → NOC–Router 3 cable');
    expect(previewTarget(layout, path({}))).toBe('no target');
    expect(previewLine(layout, path({ profile: 'firewall_then_any', targetNodes: [21] }))).toBe('SYN → Firewall 21');
  });
});

describe('toast dedupe and debounce', () => {
  it('refreshes an identical toast instead of stacking it', () => {
    let list = mergeToast([], { id: 1, text: 'A', tone: 'info', at: 0 });
    list = mergeToast(list, { id: 2, text: 'B', tone: 'info', at: 10 });
    list = mergeToast(list, { id: 3, text: 'A', tone: 'info', at: 20 });
    expect(list.map((t) => t.text)).toEqual(['B', 'A']);
    expect(list[1].at).toBe(20);
  });
  it('caps the list', () => {
    let list: { id: number; text: string; tone: string; at: number }[] = [];
    for (let i = 0; i < 10; i++) list = mergeToast(list, { id: i, text: `t${i}`, tone: 'info', at: i }, 6);
    expect(list).toHaveLength(6);
    expect(list[0].text).toBe('t4');
  });
  it('debounces per key within the window', () => {
    const g = new ToastGate(3000);
    expect(g.allow('routing', 0)).toBe(true);
    expect(g.allow('routing', 1000)).toBe(false);
    expect(g.allow('jam100', 1000)).toBe(true);
    expect(g.allow('routing', 3000)).toBe(true);
  });
});

describe('sustained jam detection', () => {
  it('stays silent for a brief saturation (one squad on copper)', () => {
    const j = new JamTracker();
    j.saturated(100, 10);
    expect(j.due(10 + JAM_TICKS - 1)).toEqual([]);
    j.cleared(100);
    expect(j.due(100)).toEqual([]);
  });
  it('reports a saturation lasting 15 ticks once per episode', () => {
    const j = new JamTracker();
    j.saturated(100, 10);
    j.saturated(100, 12); // repeated event does not restart the clock
    expect(j.due(25)).toEqual([100]);
    expect(j.due(40)).toEqual([]);
    j.cleared(100);
    j.saturated(100, 50);
    expect(j.due(64)).toEqual([]);
    expect(j.due(65)).toEqual([100]);
  });
  it('words the entry cable jam per the design decision', () => {
    expect(jamText(layout, 100)).toBe('Entry cable jammed: wait for it to clear.');
    expect(jamText(layout, 101)).toBe('NOC–Router 3 cable jammed: wait for it to clear.');
  });
});
