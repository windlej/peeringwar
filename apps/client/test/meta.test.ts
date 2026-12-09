import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, SIM_VERSION, m0Balance, type CampaignNetwork, type Input, type Layout, type RaidSetup } from '@peeringwar/sim';
import {
  CREDITS_MS, FIRST_STAR_MS, OUTAGE_MS, STAR_GAP_MS, countUp, newStarFlags, revealAt, revealCues, revealPlan,
} from '../src/resultReveal';
import { attackerEffect, opEffect, opStats, slowlorisEffect, slowlorisHolds, type RaidEvent } from '../src/postmortem';
import { hopsFromBorders, pingRoute, thumbLoop, thumbOpts, THUMB_CALM } from '../src/mapThumb';
import { requestNetwork, takeRequestedNetwork } from '../src/mapFocus';

type BT = typeof import('../src/battles');
type PC = typeof import('../src/progressCopy');
let bt: BT;
let pc: PC;

beforeAll(async () => {
  // progress.ts reads location.search at module scope.
  vi.stubGlobal('location', { search: '' });
  bt = await import('../src/battles');
  pc = await import('../src/progressCopy');
});

// ------------------------------------------------------------ result reveal timing
describe('result reveal', () => {
  it('lights stars one by one, ~350 ms apart, skipping dark slots', () => {
    const plan = revealPlan([true, false, true]);
    expect(plan.starAt).toEqual([FIRST_STAR_MS, -1, FIRST_STAR_MS + STAR_GAP_MS]);
    expect(plan.outageAt).toBeGreaterThan(plan.starAt[2]);
    expect(plan.creditsAt).toBe(plan.outageAt + OUTAGE_MS);
  });

  it('counts the outage, then the credits, and ends with exact finals', () => {
    const plan = revealPlan([true, true, true], { credits: true });
    const finals = { outageBp: 10000, credits: 360 };
    const mid = revealAt(plan, plan.outageAt + OUTAGE_MS / 2, finals);
    expect(mid.outageBp).toBeGreaterThan(0);
    expect(mid.outageBp).toBeLessThan(10000);
    expect(mid.credits).toBe(0);
    const end = revealAt(plan, Infinity, finals);
    expect(end).toEqual({ shown: [true, true, true], outageBp: 10000, credits: 360, celebrate: false, done: true });
    expect(plan.doneAt).toBe(plan.creditsAt + CREDITS_MS);
  });

  it('countUp is monotonic, starts at 0 and lands on the value', () => {
    let last = -1;
    for (let t = 0; t <= 1200; t += 50) {
      const v = countUp(777, t, 100, 1000);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    expect(countUp(777, 100, 100, 1000)).toBe(0);
    expect(countUp(777, 1100, 100, 1000)).toBe(777);
  });

  it('marks only stars beyond the previous best as new, in slot order', () => {
    expect(newStarFlags([true, true, false], 0)).toEqual([true, true, false]);
    expect(newStarFlags([true, true, true], 1)).toEqual([false, true, true]);
    expect(newStarFlags([false, true, true], 1)).toEqual([false, false, true]);
    expect(newStarFlags([true, true, true], 3)).toEqual([false, false, false]);
  });

  it('cues a star sound per star, the collect, then the first-3★ fanfare last', () => {
    const plan = revealPlan([true, true, true], { credits: true, celebrate: true });
    const cues = revealCues(plan).map((c) => c.cue);
    expect(cues).toEqual(['star', 'star', 'star', 'collect', 'fanfare']);
    expect(revealAt(plan, plan.celebrateAt, { outageBp: 1, credits: 1 }).celebrate).toBe(true);
    expect(revealCues(revealPlan([false, false, false])).length).toBe(0);
  });
});

// ------------------------------------------------------------ play-style tags and attacks used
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

describe('battle log: new attacks and Ops', () => {
  it('tags Slowloris, Frag Storm, HTTP Flood and each Op', () => {
    const inputs: Input[] = [
      { tick: 0, kind: 'cast', op: 'portscan', x: 1000, y: 1000 },
      { tick: 5, kind: 'deploy', payload: 'slowloris', border: 2 },
      { tick: 30, kind: 'deploy', payload: 'frag', border: 2 },
      { tick: 60, kind: 'deploy', payload: 'http', border: 3 },
      { tick: 90, kind: 'cast', op: 'dnsamp', x: 1000, y: 1000 },
      { tick: 120, kind: 'cast', op: 'lsa', link: 100, cost: 1 },
    ];
    const tags = bt.readStyle(layout, inputs, { slowloris: 1, frag: 1, http: 1 }).tags;
    for (const t of ['Scanned first', 'Slowloris hold', 'Frag through the gates', 'HTTP straight for the Hubs', 'DNS Amp Burst', 'LSA reroute', 'Mixed army']) {
      expect(tags).toContain(t);
    }
  });

  it('only calls it "Scanned first" when the scan went out before the first squad', () => {
    const inputs: Input[] = [
      { tick: 0, kind: 'deploy', payload: 'ping', border: 2 },
      { tick: 40, kind: 'cast', op: 'portscan', x: 0, y: 0 },
    ];
    expect(bt.readStyle(layout, inputs, { ping: 1 }).tags).not.toContain('Scanned first');
  });

  it('keeps the old tags for an M0 raid', () => {
    const inputs: Input[] = [{ tick: 0, kind: 'deploy', payload: 'syn', border: 2 }, { tick: 50, kind: 'deploy', payload: 'ping', border: 2 }];
    const tags = bt.readStyle(layout, inputs, { syn: 1, ping: 1 }).tags;
    expect(tags).toContain('Gate-breaker opener');
    expect(tags.some((t) => /Slowloris|Frag|HTTP|Scanned|LSA|DNS/.test(t))).toBe(false);
  });

  it('lists the attacks a raid used, payloads then Ops, in army-bar order', () => {
    const setup = { army: { ping: 3, http: 2, frag: 1 } } as unknown as RaidSetup;
    const inputs: Input[] = [
      { tick: 0, kind: 'cast', op: 'lsa', link: 100, cost: 1 },
      { tick: 1, kind: 'deploy', payload: 'http', border: 2 },
      { tick: 2, kind: 'deploy', payload: 'ping', border: 2 },
    ];
    expect(bt.attacksUsed({ setup, inputs })).toEqual(['ping', 'http', 'lsa']);
    // Nothing recorded: fall back to the army brought.
    expect(bt.attacksUsed({ setup, inputs: [] })).toEqual(['ping', 'http', 'frag']);
    expect(bt.attacksUsedText(['ping', 'http', 'lsa'])).toBe('Ping Flood, HTTP Flood and LSA Injection');
    expect(bt.attacksUsedText(['slowloris'])).toBe('Slowloris');
  });
});

// ------------------------------------------------------------ attacker effects
describe('attacker effects for Slowloris and Ops', () => {
  const doors = CAMPAIGN.find((c) => c.key === 'doors')!;

  it('measures how long Slowloris held the sensor open, in a real raid', () => {
    // Two Doors: the right door (3) leads to the level-2 IDS 30 on its spur.
    // Two of them: the sensor shoots the first on the way in, the second is the backup.
    const setup: RaidSetup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: doors.layout, army: { slowloris: 2 }, seed: 1 };
    const send: Input = { tick: 0, kind: 'deploy', payload: 'slowloris', border: 3 };
    const holds = slowlorisHolds(setup, [send, send]);
    expect(holds.length).toBeGreaterThan(0);
    expect(holds[0].node).toBe(30);
    expect(holds[0].ticks).toBeGreaterThan(0);
    expect(attackerEffect('slowloris', 0, 0, { holds, layout: doors.layout })).toMatch(/^held IDS Sensor 30 open for \d+ s$/);
    // No defenses on Porch Light: it walks to a service and holds nothing.
    const porch = CAMPAIGN.find((c) => c.key === 'porch')!;
    const none = slowlorisHolds({ ...setup, layout: porch.layout }, [{ ...send, border: 2 }]);
    expect(none).toEqual([]);
  });

  it('words Slowloris holds and keeps the old cells unchanged', () => {
    expect(slowlorisEffect(doors.layout, [])).toBe('held no defenses open');
    expect(slowlorisEffect(doors.layout, [{ node: 30, ticks: 140 }, { node: 31, ticks: 80 }])).toBe('held 2 defenses open (22 s in all)');
    expect(attackerEffect('amp', 0, 2)).toBe('cut 2 cables');
    expect(attackerEffect('slowloris', 0, 0)).toBe('0 damage');
    expect(attackerEffect('http', 1364400, 0)).toBe('1,364 damage');
  });

  it('counts what each Op did from the cast tick', () => {
    const events: RaidEvent[] = [
      { tick: 10, e: { t: 'cast', op: 'portscan', x: 0, y: 0 } },
      { tick: 10, e: { t: 'fwReveal', node: 20 } },
      { tick: 10, e: { t: 'fwReveal', node: 21 } },
      { tick: 12, e: { t: 'fwReveal', node: 22 } }, // a Traceroute later: not the scan's
      { tick: 30, e: { t: 'cast', op: 'dnsamp', x: 0, y: 0 } },
      { tick: 30, e: { t: 'nodeDestroyed', node: 40 } },
      { tick: 50, e: { t: 'cast', op: 'dnsamp', x: 0, y: 0 } },
      { tick: 70, e: { t: 'cast', op: 'lsa', x: 0, y: 0, link: 100, cost: 1 } },
    ];
    const st = opStats(events);
    expect(opEffect('portscan', st.portscan)).toBe('revealed 2 gates');
    expect(opEffect('dnsamp', st.dnsamp)).toBe('2 bursts · destroyed 1 building');
    expect(opEffect('lsa', st.lsa)).toBe('rewrote 1 cable’s cost');
    expect(opEffect('portscan', opStats([]).portscan)).toBe('revealed no gates');
  });
});

// ------------------------------------------------------------ Map thumbnails
describe('Map thumbnails', () => {
  const porch = CAMPAIGN.find((c) => c.key === 'porch')!;

  it('walks the real Ping route from a door', () => {
    const route = pingRoute(porch.layout, 2);
    expect(route[0]).toBe(2);
    expect(route.length).toBeGreaterThan(1);
    expect(new Set(route).size).toBe(route.length);
  });

  it('counts hops from the nearest door', () => {
    const hops = hopsFromBorders(porch.layout);
    expect(hops.get(2)).toBe(0);
    expect(hops.get(10)).toBe(1);
    expect(hops.get(1)).toBe(2);
    expect(hops.get(41)).toBe(3);
  });

  it('loops every building: back on early, out nearest the doors first, all before the calm', () => {
    for (const net of CAMPAIGN) {
      const loop = thumbLoop(net.layout);
      expect(loop.nodes.map((n) => n.id).sort()).toEqual(net.layout.nodes.map((n) => n.id).sort());
      for (const n of loop.nodes) {
        expect(n.on).toBeLessThan(n.off);
        expect(n.off).toBeLessThanOrEqual(THUMB_CALM[0]);
      }
    }
    const loop = thumbLoop(porch.layout);
    const off = (id: number) => loop.nodes.find((n) => n.id === id)!.off;
    expect(off(2)).toBeLessThan(off(1));
  });

  it('builds a dark picture when locked and a raid with every loop node dark in the still', () => {
    expect([...thumbOpts('porch', porch.layout, 'locked', 1).dark!].length).toBe(porch.layout.nodes.length);
    const raid = thumbOpts('porch', porch.layout, 'raid', 1);
    expect(raid.attacks!.length).toBeGreaterThan(0);
    for (const n of raid.loop!.nodes) expect(raid.dark!.has(n.id)).toBe(true);
    expect(thumbOpts('porch', porch.layout, 'lit', 1).dark).toBeUndefined();
  });
});

// ------------------------------------------------------------ bonus networks and the reveal
describe('bonus networks and Core reveal copy', () => {
  const bonus = (key: string, core: 4 | 5, teaches: CampaignNetwork['teaches']): CampaignNetwork =>
    ({ ...CAMPAIGN[0], key, core, bonus: true, teaches });

  it('says bonus stars don’t open the next Core', () => {
    expect(pc.bonusNote(4)).toBe('Bonus networks: stars pay credits but don’t count toward Core 5.');
    expect(pc.bonusNote(5)).toMatch(/don’t count toward a Core upgrade/);
  });

  it('sends an attack to the bonus network that teaches it, everything else to the first chapter network', () => {
    const list = [bonus('busy', 4, ['http']), bonus('blind', 4, ['slowloris', 'portscan']), bonus('detour', 5, ['lsa'])];
    expect(pc.unlockLesson({ attack: 'http' }, 4, list).key).toBe('busy');
    expect(pc.unlockLesson({ attack: 'portscan' }, 4, list).key).toBe('blind');
    expect(pc.unlockLesson({ attack: 'lsa' }, 5, list).key).toBe('detour');
    expect(pc.unlockLesson({ attack: 'frag' }, 5, list).key).toBe('fortress');
    expect(pc.unlockLesson({}, 4, list).key).toBe('bump');
    expect(pc.unlockLesson({ attack: 'syn' }, 2, []).key).toBe('closed');
  });

  it('hands the Map a network to open exactly once', () => {
    requestNetwork('bump');
    expect(takeRequestedNetwork()).toBe('bump');
    expect(takeRequestedNetwork()).toBeNull();
  });
});
