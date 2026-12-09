import { describe, expect, it } from 'vitest';
import { CAMPAIGN, createRaid, m0Balance, step, type Input, type Layout, type PayloadKind, type PreviewPath } from '@peeringwar/sim';
import {
  RaidFeedback, defenseAdvice, deniedText, failClosedText, fragPassText, slowlorisText,
  OverlapDetector, ToastGate, cableFromTo, cableLabel, cableName, clumpTicks, isEntryCable, jamText, mergeToast, nodeName, previewLine, previewTarget,
  squadPassTicks,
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

/** Play a raid tick by tick, feeding a live OverlapDetector exactly as game.ts does; return the jam toasts. */
function liveJams(layout: Layout, army: Record<string, number>, inputs: Input[], ticks = 300): { tick: number; text: string }[] {
  const s = createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout, army, seed: 1 }, m0Balance);
  const d = new OverlapDetector(layout, m0Balance);
  const out: { tick: number; text: string }[] = [];
  for (let t = 0; t < ticks && !s.ended; t++) {
    step(s, inputs.filter((i) => i.tick === s.tick));
    for (const e of s.events) {
      const hit = d.push(s.tick, e);
      if (hit) out.push({ tick: s.tick, text: jamText(layout, hit.link) });
    }
  }
  return out;
}

describe('entry-cable jam detection (B5, decision 2)', () => {
  const porch = CAMPAIGN.find((c) => c.key === 'porch')!.layout;
  const border = porch.nodes.find((n) => n.kind === 'border')!.id;
  const ping = (tick: number): Input => ({ tick, kind: 'deploy', payload: 'ping', border });

  it('measures one squad’s pass over the Porch Light entry cable with the sim', () => {
    const pass = squadPassTicks(porch, border);
    // One squad keeps copper saturated about this long (the playtest saw ticks 7–28).
    expect(pass).toBeGreaterThanOrEqual(18);
    expect(pass).toBeLessThanOrEqual(24);
    expect(pass).toBeGreaterThan(15); // why the old fixed 15-tick threshold fired on correct play
    expect(clumpTicks(pass)).toBeLessThan(10); // a Ping a second is never a clump
  });

  it('one correctly paced squad on Porch Light produces no jam toast', () => {
    expect(liveJams(porch, { ping: 4 }, [ping(10)])).toEqual([]);
  });

  it('a Ping a second (the opening) produces no jam toast, even with click jitter', () => {
    expect(liveJams(porch, { ping: 4 }, [ping(10), ping(20), ping(30), ping(40)])).toEqual([]);
    expect(liveJams(porch, { ping: 4 }, [ping(12), ping(19), ping(31), ping(38)])).toEqual([]);
  });

  it('a rush toasts "Entry cable jammed" once', () => {
    const same = liveJams(porch, { ping: 4 }, [ping(10), ping(10), ping(10), ping(10)]);
    expect(same).toEqual([{ tick: expect.any(Number), text: 'Entry cable jammed: those Pings went in together. Pace them about a second apart.' }]);
    expect(same[0].tick).toBeLessThan(15);
    const fastClicks = liveJams(porch, { ping: 4 }, [ping(10), ping(13), ping(16), ping(19)]);
    expect(fastClicks.map((j) => j.text)).toEqual(['Entry cable jammed: those Pings went in together. Pace them about a second apart.']);
  });

  it('needs the cable to actually saturate before it reports', () => {
    const d = new OverlapDetector(layout);
    const sq = (tick: number, first: number) =>
      Array.from({ length: 5 }, (_, i) => d.push(tick, { t: 'spawn', unit: first + i, kind: 'ping', border: 2 }));
    expect([...sq(0, 1), ...sq(0, 6)].filter(Boolean)).toEqual([]);
    expect(d.push(1, { t: 'linkSaturated', link: 100 })).toEqual({ link: 100, border: 2, tick: 0 });
    expect(d.push(2, { t: 'linkSaturated', link: 100 })).toBeNull(); // once per episode
  });

  it('words the entry cable jam per the design decision', () => {
    expect(jamText(layout, 100)).toBe('Entry cable jammed: those Pings went in together. Pace them about a second apart.');
    expect(jamText(layout, 101)).toBe('NOC–Router 3 cable jammed: wait for it to clear.');
  });
});

describe('cableLabel', () => {
  it('names the Border Router end first, with an arrow', () => {
    expect(cableLabel(layout, 100)).toBe('Border Router 2 → Router 3');
    expect(cableLabel(layout, 101)).toBe('NOC → Router 3');
    expect(cableFromTo(layout, 100)).toBe('the cable from Border Router 2 to Router 3');
    expect(cableLabel(layout, 999)).toBe('a cable');
  });
  it('puts the border first even when it is the b end', () => {
    const l: Layout = { ...layout, links: [{ id: 7, a: 3, b: 2, tier: 'copper', cost: 10 }] };
    expect(cableLabel(l, 7)).toBe('Border Router 2 → Router 3');
  });
});

describe('failure toasts that explain why', () => {
  const closed = CAMPAIGN.find((c) => c.key === 'closed')!.layout;
  it('a denied squad names the gate, the class and the fix the army has', () => {
    expect(deniedText(closed, 20, 'volumetric', 'ping', ['ping', 'syn'])).toBe('Firewall 20 denies Volumetric: send a SYN first');
    expect(deniedText(closed, 20, 'protocol', 'syn', ['syn', 'frag'])).toBe('Firewall 20 denies Protocol: a Frag Storm walks through it');
    expect(deniedText(closed, 20, 'volumetric', 'ping', ['ping'])).toBe('Firewall 20 denies Volumetric: your Pings attack the gate instead. Try another Border Router');
  });
  it('a swamped fail-closed gate says pacing is the fix (or Frag)', () => {
    expect(failClosedText(closed, 20, ['ping'])).toBe('Firewall 20 is swamped and fails closed: nothing passes until it recovers. Send squads further apart.');
    expect(failClosedText(closed, 20, ['ping', 'frag'])).toMatch(/Frag Storms still walk through\.$/);
  });
  it('Slowloris and Frag Storm say what they just did', () => {
    const bump = CAMPAIGN.find((c) => c.key === 'bump')!.layout;
    expect(slowlorisText(bump, 30, 'ids')).toBe('Slowloris attached to IDS Sensor 30: its fire rate is down 60%');
    expect(slowlorisText(bump, 32, 'ratelimiter')).toBe('Slowloris attached to Rate Limiter 32: its aura does 60% less damage');
    expect(fragPassText(bump, 20, 'deny')).toBe('Frag Storm walked through Firewall 20: its rules deny Protocol, and Frags ignore them');
  });
  it('defense milestones add what to do about it', () => {
    expect(defenseAdvice('ratelimiter', 'ping', ['ping'])).toBe(' Go around it, or go big: send squads closer together.');
    expect(defenseAdvice('ratelimiter', 'ping', ['ping', 'http'])).toBe(' HTTP Floods take half damage from it.');
    expect(defenseAdvice('ids', 'ping', ['ping', 'slowloris'])).toBe(' A Slowloris holds it open so it fires 60% slower.');
    expect(defenseAdvice('ids', 'ping', ['ping'])).toBe('');
  });

  const play = (key: string, payload: PayloadKind, border: number, n: number) => {
    const net = CAMPAIGN.find((c) => c.key === key)!;
    const s = createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army: { [payload]: n }, seed: 1 }, m0Balance);
    const fb = new RaidFeedback(net.layout);
    const out: string[] = [];
    for (let t = 0; t < 600 && !s.ended; t++) {
      step(s, t < n ? [{ tick: t, kind: 'deploy', payload, border }] : []);
      for (const f of fb.scan(s, ['ping', 'syn', payload])) out.push(f.text);
    }
    return out;
  };
  it('reads real raids: Pings denied then a swamped gate, each said once', () => {
    expect(play('closed', 'ping', 2, 3)).toEqual([
      'Firewall 20 denies Volumetric: send a SYN first',
      'Firewall 20 is swamped and fails closed: nothing passes until it recovers. Send squads further apart.',
    ]);
  });
  it('reads real raids: a Slowloris attaching, a Frag Storm through a Protocol-deny gate', () => {
    expect(play('watch', 'slowloris', 2, 1)).toEqual(['Slowloris attached to IDS Sensor 30: its fire rate is down 60%']);
    expect(play('hidden', 'frag', 2, 1)).toEqual(['Frag Storm walked through Firewall 20: its rules deny Protocol, and Frags ignore them']);
  });
});
