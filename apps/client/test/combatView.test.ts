import { describe, expect, it } from 'vitest';
import { CAMPAIGN, createRaid, m0Balance, runToEnd, step, type Input, type PayloadKind, type SimState } from '@peeringwar/sim';
import { LEGEND, atRisk, cableArrow, defenseTally, linkLoad, nodeStatus, starLines, starProgress } from '../src/combatView';

const porch = CAMPAIGN.find((c) => c.key === 'porch')!.layout;
const raid = (ping: number) => createRaid({ simVersion: 't', balanceVersion: m0Balance.version, layout: porch, army: { ping }, seed: 1 }, m0Balance);
const deploy = (tick: number, n = 1): Input[] => Array.from({ length: n }, () => ({ tick, kind: 'deploy', payload: 'ping', border: 2 }));
const idx = (s: SimState, id: number) => s.world.ids.indexOf(id);
const linkIdx = (s: SimState, a: number, b: number) =>
  s.world.links.findIndex((l) => { const x = s.world.ids[l.a]; const y = s.world.ids[l.b]; return (x === a && y === b) || (x === b && y === a); });

/** Keeps the Border Router 2 → Router 10 cable jammed: a fresh squad every second (the full 14-squad budget). */
function sustainedJam(ticks: number) {
  const s = raid(14);
  for (let t = 0; t < ticks && !s.ended; t++) step(s, t % 10 === 0 && t < 140 ? deploy(s.tick) : []);
  return s;
}

describe('linkLoad', () => {
  it('reports load ratio and the routing-drop countdown on a jammed cable', () => {
    const s = raid(4);
    const entry = linkIdx(s, 2, 10);
    expect(linkLoad(s, entry)).toMatchObject({ ratio: 0, saturated: false, routingDown: false, dead: false, secsUntilDown: null });
    step(s, deploy(0, 4));
    while (!s.links[entry].saturated) step(s, []);
    const ll = linkLoad(s, entry);
    expect(ll.ratio).toBeGreaterThanOrEqual(1);
    expect(ll.saturated).toBe(true);
    // Routing drops after 20 ticks (2 s) of sustained saturation.
    expect(ll.secsUntilDown).toBe(2);
    while (s.links[entry].routingUp) step(s, []);
    const down = linkLoad(s, entry);
    expect(down.routingDown).toBe(true);
    expect(down.dead).toBe(false);
    expect(down.secsUntilDown).toBeNull();
  });

  it('tells a destroyed end (dead) apart from a routing drop', () => {
    const s = raid(1);
    const entry = linkIdx(s, 2, 10);
    step(s, []);
    s.nodes[idx(s, 10)].hp = 0; // test-only: knock Router 10 out
    step(s, []);
    const ll = linkLoad(s, entry);
    expect(ll.dead).toBe(true);
    expect(ll.routingDown).toBe(false);
    expect(nodeStatus(s, idx(s, 10)).status).toBe('destroyed');
  });
});

describe('nodeStatus', () => {
  it('counts down the cut-off clock while a building is cut, and reads lit again on reconnection', () => {
    const s = raid(4);
    const r10 = idx(s, 10);
    step(s, deploy(0, 4));
    while (s.nodes[r10].reachable) step(s, []);
    step(s, []);
    const first = nodeStatus(s, r10);
    expect(first.status).toBe('cut');
    expect(first.secsLeft).toBe(Math.ceil((100 - s.nodes[r10].unreachableTicks) / 10));
    for (let i = 0; i < 12; i++) step(s, []);
    const later = nodeStatus(s, r10);
    if (later.status === 'cut') expect(later.secsLeft).toBeLessThan(first.secsLeft);
    while (!s.nodes[r10].reachable) step(s, []);
    const back = nodeStatus(s, r10);
    // Clock used but not reset (cumulative); the building is lit, not "cut".
    expect(back.status).toBe('lit');
    expect(back.clock).toBeGreaterThan(0);
    expect(back.clock).toBeLessThan(1);
    expect(back.secsLeft).toBeLessThan(10);
  });

  it('a building cut off for 10 s total is dark (breached), not destroyed', () => {
    const s = sustainedJam(160);
    const r10 = idx(s, 10);
    expect(s.nodes[r10].alive).toBe(true);
    expect(nodeStatus(s, r10).status).toBe('dark');
    // Squads stuck at the jammed border wreck it: that one is destroyed, not breached.
    expect(nodeStatus(s, idx(s, 2)).status).toBe('destroyed');
  });
});

describe('starProgress', () => {
  it('a full jam on Porch Light cuts everything but the Border Router: under 100% until it is destroyed', () => {
    const s = raid(4);
    step(s, deploy(0, 4));
    // Entry cable routed down: every building behind it is cut off.
    while (s.nodes[idx(s, 10)].reachable) step(s, []);
    step(s, []);
    const p = starProgress(s);
    expect(nodeStatus(s, idx(s, 2)).status).toBe('lit');
    expect(p.half.ifCutGoDark).toBeGreaterThanOrEqual(50);
    expect(p.half.ifCutGoDark).toBeLessThan(100);
    expect(p.all.bordersLeft).toBe(1);
    const all = starLines(p).find((l) => l.key === 'all')!;
    expect(all.detail).toBe('needs every Border Router destroyed (1 left)');
  });

  it('all dark is met only once the Border Router is destroyed', () => {
    const s = sustainedJam(160);
    const p = starProgress(s);
    expect(s.outageBp).toBe(10000);
    expect(p.all.bordersLeft).toBe(0);
    expect(p.all.met && p.half.met && p.noc.met).toBe(true);
    expect(starLines(p).every((l) => l.met && l.detail === '')).toBe(true);
  });

  it('shows 50%-outage progress as "48% / 50%" style before the star, with the reason', () => {
    const s = raid(1);
    step(s, []);
    const lines = starLines(starProgress(s));
    expect(lines[0]).toMatchObject({ label: '50% outage', detail: '0% / 50%', met: false, why: 'not yet: 0% of the 50% weighted outage needed' });
  });
});

describe('atRisk', () => {
  it('lists the jammed cable with its countdown, then cut buildings soonest first', () => {
    const s = raid(4);
    step(s, deploy(0, 4));
    while (!s.links[linkIdx(s, 2, 10)].saturated) step(s, []);
    const jam = atRisk(s, porch).find((r) => r.tone === 'jam')!;
    expect(jam.name).toBe('Border Router 2 → Router 10');
    expect(jam.state).toBe('jammed, routing drops in 2s');
    while (s.nodes[idx(s, 10)].reachable) step(s, []);
    step(s, []);
    const items = atRisk(s, porch);
    const r10 = items.find((r) => r.name === 'Router 10')!;
    expect(r10.state).toMatch(/^cut off · \d+s$/);
    const cutSecs = items.filter((r) => r.tone === 'cut').map((r) => r.urgency);
    expect(cutSecs).toEqual([...cutSecs].sort((a, b) => a - b));
  });

  it('names cables by their endpoints', () => {
    expect(cableArrow(porch, 100)).toBe('Border Router 2 → Router 10');
  });
});

it('legend copy matches the contract', () => {
  expect(LEGEND.map((l) => l.text)).toEqual([
    "Blue ring on a building — cut-off clock. Fills while the building can't reach a Border Router. Full (10 s total) = dark. Time adds up; it doesn't reset.",
    'Bright pulsing cable — jammed: more traffic than it can carry. Routing drops after 2 s jammed.',
    'Dashed cable — down: jammed long enough, or one end destroyed.',
    'Dark building — cut off for 10 s total. Dark with ✕ — destroyed.',
    'Dotted coloured line (scouting) — the path to a payload’s first target (its nearest building), not its whole route.',
    'Dashed blue ring (scouting) — would be cut off when the "jams first" cable jams.',
    'Numbered badges (scouting) — route order from the previewed door: 1 = first target (nearest building), "end" = final destination.',
    'Small bar on a cable — how full it is. Full and blue = jammed.',
    'Faint amber circle — a Rate Limiter’s aura or an IDS Sensor’s range: squads inside are slowed and/or shot.',
    'Lock — not unlocked yet; earn stars and credits.',
  ]);
});

/** Plays a campaign network to the end with these inputs; returns the final sim state. */
function playOut(key: string, army: Partial<Record<PayloadKind, number>>, inputs: Input[]) {
  const net = CAMPAIGN.find((c) => c.key === key)!;
  const setup = { simVersion: 't', balanceVersion: m0Balance.version, layout: net.layout, army, seed: 1 };
  return { layout: net.layout, ...runToEnd(setup, inputs, m0Balance) };
}

describe('defenseTally', () => {
  it('ECMP Split, opening army with Pings into Border Router 4 one a second: Rate Limiter 32 tops the list', () => {
    const inputs: Input[] = [
      ...Array.from({ length: 3 }, (): Input => ({ tick: 0, kind: 'deploy', payload: 'syn', border: 2 })),
      ...Array.from({ length: 10 }, (_, i): Input => ({ tick: i * 10, kind: 'deploy', payload: 'ping', border: 4 })),
    ];
    const { final: state, layout } = playOut('ecmp', { ping: 10, syn: 3 }, inputs);
    const tally = defenseTally(state, layout);
    expect(tally.length).toBeGreaterThan(0);
    expect(tally[0]).toMatchObject({ id: 32, name: 'Rate Limiter 32', note: 'aura: hurts everything within range' });
    expect(tally.every((d) => d.kills > 0)).toBe(true);
    expect(tally.map((d) => d.kills)).toEqual([...tally.map((d) => d.kills)].sort((a, b) => b - a));
  });

  it('is empty before any defense has a kill, and an IDS Sensor reads "one target at a time"', () => {
    const s = raid(1);
    step(s, []);
    expect(defenseTally(s, porch)).toEqual([]);
    const doors = CAMPAIGN.find((c) => c.key === 'doors')!.layout;
    const sensor = doors.nodes.find((n) => n.kind === 'ids')!;
    const { final: state } = playOut('doors', { ping: 4 }, Array.from({ length: 4 }, (_, i): Input => ({ tick: i * 10, kind: 'deploy', payload: 'ping', border: 3 })));
    const d = defenseTally(state, doors).find((x) => x.id === sensor.id)!;
    expect(d.kills).toBeGreaterThan(0);
    expect(d.note).toBe('one target at a time');
  });
});

describe('starProgress: standing Border Routers', () => {
  it('Maze 2★ run: `all.standing` lists the alive borders and the "all dark" line names them', () => {
    const inputs: Input[] = [
      ...Array.from({ length: 4 }, (): Input => ({ tick: 0, kind: 'deploy', payload: 'amp', border: 3 })),
      ...Array.from({ length: 6 }, (_, i): Input => ({ tick: i * 10, kind: 'deploy', payload: 'ping', border: 4 })),
    ];
    const { final: state, layout, result } = playOut('maze', { ping: 6, amp: 4 }, inputs);
    expect(result.stars.count).toBe(2);
    const alive = layout.nodes
      .filter((n) => n.kind === 'border')
      .map((n) => n.id)
      .filter((id) => state.nodes[state.world.ids.indexOf(id)].alive)
      .sort((a, b) => a - b);
    const p = starProgress(state);
    expect(alive.length).toBeGreaterThan(0);
    expect(p.all.standing).toEqual(alive);
    expect(p.all.bordersLeft).toBe(alive.length);
    const all = starLines(p).find((l) => l.key === 'all')!;
    expect(all.why).toBe(`not yet: needs every Border Router destroyed; still standing: ${alive.map((id) => `Border Router ${id}`).join(', ')}`);
  });
});
