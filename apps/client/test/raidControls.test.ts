import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, m0Balance, raidResult, runToEnd, step, type Input, type SimState } from '@peeringwar/sim';
import {
  ATTACK_TOAST, abandonCopy, borderAction, borderTag, deadEndText, defenseMilestone, defenseToastText, noWayIn, noWayInText, payloadLabel, wouldHold,
  phaseBanner, roveRadio, squadsLeft, tracerouteText, type AbandonFacts, type BannerState,
} from '../src/raidControls';

const base: BannerState = {
  phase: 'attack', replay: false, paused: false, tracing: false,
  autoStartIn: '0:24', totalLeft: 4, selectedLeft: 4, selectedName: 'Ping Flood',
};

describe('squadsLeft / payloadLabel', () => {
  it('counts squads and the Pings inside them', () => {
    expect(squadsLeft('ping', 4, 5)).toBe('4 squads left (20 Pings)');
    expect(squadsLeft('ping', 1, 5)).toBe('1 squad left (5 Pings)');
    expect(payloadLabel('Ping Flood', 'ping', 4, 5)).toBe('Ping Flood — 4 squads left (20 Pings)');
  });
  it('drops the unit count for one-unit squads and for zero', () => {
    expect(squadsLeft('syn', 3, 1)).toBe('3 squads left');
    expect(squadsLeft('ping', 0, 5)).toBe('0 squads left');
    expect(squadsLeft('amp', -1, 1)).toBe('0 squads left');
  });
});

describe('borderAction', () => {
  it('reads as a deploy control in attack and a preview control in scout', () => {
    expect(borderAction('attack', false, 'Border Router 2')).toBe('Send squad from Border Router 2');
    expect(borderAction('scout', false, 'Border Router 2')).toBe('Preview Border Router 2');
    expect(borderAction('attack', true, 'Border Router 2')).toBe('Trace from Border Router 2');
    expect(borderAction('attack', false, 'Border Router 2', 0)).toBe('Border Router 2 · no squads left');
  });
});

describe('phaseBanner', () => {
  it('scouting says nothing is sent and when the attack auto-starts', () => {
    expect(phaseBanner({ ...base, phase: 'scout' })).toEqual({
      tone: 'scout',
      text: 'Scouting — nothing is sent yet. Click a Border Router to preview. Attack auto-starts in 0:24.',
    });
  });
  it('attack with squads left says how to send one', () => {
    expect(phaseBanner(base).text).toBe('Attack started — click a Border Router (or Tab to its button) to send a squad. Shift+click sends five.');
    expect(phaseBanner(base).tone).toBe('go');
  });
  it('attack with no squads left says the army is spent and how the raid ends', () => {
    const b = phaseBanner({ ...base, totalLeft: 0, selectedLeft: 0 });
    expect(b.tone).toBe('spent');
    expect(b.text).toMatch(/^0 squads left — watch the network/);
    // Spent wins over pause: there is nothing left to do but watch.
    expect(phaseBanner({ ...base, totalLeft: 0, selectedLeft: 0, paused: true }).tone).toBe('spent');
  });
  it('points to another payload when only the selected one is spent', () => {
    expect(phaseBanner({ ...base, selectedLeft: 0, totalLeft: 2 }).text).toMatch(/^No Ping Flood squads left — pick another payload/);
  });
  it('names the number keys for the army bar cards there are', () => {
    expect(phaseBanner({ ...base, selectedLeft: 0, totalLeft: 2 }).text).toBe('No Ping Flood squads left — pick another payload (keys 1–3) to keep sending.');
    expect(phaseBanner({ ...base, selectedLeft: 0, totalLeft: 2, payloadKeys: 5 }).text).toBe('No Ping Flood squads left — pick another payload (keys 1–5) to keep sending.');
    expect(phaseBanner({ ...base, selectedLeft: 0, totalLeft: 2, payloadKeys: 1 }).text).toBe('No Ping Flood squads left — pick another payload to keep sending.');
  });
  it('covers pause, traceroute and replay', () => {
    expect(phaseBanner({ ...base, paused: true }).text).toMatch(/^Paused/);
    expect(phaseBanner({ ...base, tracing: true }).text).toMatch(/^Traceroute armed/);
    expect(phaseBanner({ ...base, replay: true }).text).toBe('Replaying a recorded raid.');
  });
  it('the begin-attack toast agrees with the banner', () => {
    expect(ATTACK_TOAST).toMatch(/^Attack started — click a Border Router/);
  });
});

describe('roveRadio', () => {
  const opts = ['ping', 'syn', 'amp'] as const;
  const all = () => true;
  it('moves forward and back with wrap', () => {
    expect(roveRadio(opts, all, 'ping', 'ArrowRight')).toBe('syn');
    expect(roveRadio(opts, all, 'amp', 'ArrowDown')).toBe('ping');
    expect(roveRadio(opts, all, 'ping', 'ArrowLeft')).toBe('amp');
    expect(roveRadio(opts, all, 'syn', 'ArrowUp')).toBe('ping');
  });
  it('skips disabled options and ignores other keys', () => {
    expect(roveRadio(opts, (o) => o !== 'syn', 'ping', 'ArrowRight')).toBe('amp');
    expect(roveRadio(opts, (o) => o === 'ping', 'ping', 'ArrowRight')).toBeNull();
    expect(roveRadio(opts, all, 'ping', 'Enter')).toBeNull();
  });
});

describe('abandonCopy (G5)', () => {
  const f: AbandonFacts = { why: 'end', stars: 2, outagePct: 87.4, cutCount: 0, cutSecsMax: 0, ifCutGoDarkPct: 87.4 };
  const all = (c: ReturnType<typeof abandonCopy>) => `${c.title} ${c.body} ${c.confirmLabel}`;
  it('never calls ending a raid a loss', () => {
    for (const why of ['back', 'end'] as const) {
      for (const stars of [0, 1, 3]) {
        for (const cutCount of [0, 3]) expect(all(abandonCopy({ ...f, why, stars, cutCount, cutSecsMax: 7 }))).not.toMatch(/loss/i);
      }
    }
  });
  it('states the stars and outage kept', () => {
    const c = abandonCopy(f);
    expect(c.body).toMatch(/^You keep what you’ve done: 2★ and 87% outage\./);
    expect(c.confirmLabel).toBe('End raid and keep result');
    expect(abandonCopy({ ...f, why: 'back' }).confirmLabel).toBe('Leave and keep result');
  });
  it('says a 0-star ending pays nothing', () => {
    expect(abandonCopy({ ...f, stars: 0, outagePct: 12 }).body).toMatch(/^No stars yet, so it pays nothing/);
  });
  it('warns about buildings still on their cut-off clock', () => {
    const c = abandonCopy({ ...f, cutCount: 3, cutSecsMax: 6.2, ifCutGoDarkPct: 100 });
    expect(c.body).toContain('3 buildings are cut off and go dark within 7 s (≈100% if you wait). Ending now, they don’t count.');
    expect(abandonCopy({ ...f, cutCount: 1, cutSecsMax: 2, ifCutGoDarkPct: 91 }).body).toContain('1 building is cut off and goes dark within 2 s');
    expect(abandonCopy(f).body).not.toMatch(/cut off/);
  });
});

/** Two Fronts on the real sim: Pings into each door until Firewalls 20 and 21 (the only buildings behind them) fall. */
function frontsRun(stopWhen: (s: SimState) => boolean): SimState {
  const net = CAMPAIGN.find((c) => c.key === 'fronts')!;
  const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 12, syn: 3 }, seed: 1 }, m0Balance);
  const plan: Input[] = [];
  for (let k = 0; k < 3; k++) plan.push({ tick: 10 + k, kind: 'deploy', payload: 'syn', border: 3 });
  for (let k = 0; k < 12; k++) plan.push({ tick: 10 + k * 10, kind: 'deploy', payload: 'ping', border: k % 2 ? 3 : 2 });
  while (!s.ended && !stopWhen(s)) step(s, plan.filter((i) => i.tick === s.tick));
  return s;
}

describe('noWayIn (G9)', () => {
  const net = CAMPAIGN.find((c) => c.key === 'fronts')!;
  it('is false for both doors at raid start', () => {
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 12 }, seed: 1 }, m0Balance);
    expect(noWayIn(s, 2)).toBe(false);
    expect(noWayIn(s, 3)).toBe(false);
    expect(borderTag(s, 2)).toBeNull();
  });
  it('is true for both doors once Firewalls 20 and 21 are destroyed, and says which one fell', () => {
    const fw = (s: SimState, id: number) => s.nodes[s.world.idx.get(id)!].alive;
    const s = frontsRun((x) => !fw(x, 20) && !fw(x, 21));
    expect(fw(s, 20) || fw(s, 21)).toBe(false);
    expect(noWayIn(s, 2)).toBe(true);
    expect(noWayIn(s, 3)).toBe(true);
    expect(borderTag(s, 2)).toBe('dead end');
    expect(noWayInText(net.layout, s, 2)).toMatch(/^No way in from Border Router 2: Firewall 20 behind it is destroyed\./);
    expect(noWayInText(net.layout, s, 3)).toContain('Firewall 21');
  });
  it('wouldHold (F1): an Amplifier holds at the dead-end door, a Ping or SYN squad attacks the door itself', () => {
    const fw = (s: SimState, id: number) => s.nodes[s.world.idx.get(id)!].alive;
    const s = frontsRun((x) => !fw(x, 20) && !fw(x, 21));
    for (const b of [2, 3]) {
      expect(wouldHold(s, b, 'amp')).toBe(true);
      expect(wouldHold(s, b, 'ping')).toBe(false);
      expect(wouldHold(s, b, 'syn')).toBe(false);
    }
    expect(noWayInText(net.layout, s, 2, 'amp')).toBe(
      'No way in from Border Router 2: Firewall 20 behind it is destroyed. Amplifiers sent there would sit at the door; pick another Border Router.');
    expect(deadEndText(net.layout, 3, 'ping')).toBe('Nothing is left behind Border Router 3: a Ping squad sent here attacks the door itself.');
    expect(deadEndText(net.layout, 3, 'ping')).not.toMatch(/sit at the door/);
    expect(deadEndText(net.layout, 3, 'syn')).toBe(
      'Nothing is left behind Border Router 3: a SYN Flood sent here only scratches the door; send a Ping squad to take it down.');
    expect(deadEndText(net.layout, 3, 'syn')).toMatch(/Ping squad/);
  });
  it('wouldHold is false at a door that still has a way in, whatever the payload', () => {
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 12 }, seed: 1 }, m0Balance);
    for (const k of ['amp', 'ping', 'syn'] as const) expect(wouldHold(s, 2, k)).toBe(false);
  });
  it('is false while an entry cable is merely jammed', () => {
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 12 }, seed: 1 }, m0Balance);
    const entry = s.world.adj[s.world.idx.get(2)!][0].l;
    const burst: Input[] = Array.from({ length: 8 }, () => ({ tick: 0, kind: 'deploy' as const, payload: 'ping' as const, border: 2 }));
    let jammed = false;
    for (let t = 0; t < 60 && !jammed; t++) {
      step(s, t === 0 ? burst : []);
      if (!s.links[entry].rawUp || !s.links[entry].routingUp) {
        jammed = true;
        expect(noWayIn(s, 2)).toBe(false);
      }
    }
    expect(jammed).toBe(true);
  });
  it('tags a destroyed border as destroyed', () => {
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 12 }, seed: 1 }, m0Balance);
    s.nodes[s.world.idx.get(2)!].alive = false;
    expect(borderTag(s, 2)).toBe('destroyed');
    expect(noWayIn(s, 2)).toBe(false);
  });
});

describe('dead-end doors on ECMP Split (F1 acceptance)', () => {
  it('opening army plus one Ping squad into each dead-end door ends total with 3★', () => {
    const net = CAMPAIGN.find((c) => c.key === 'ecmp')!;
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: net.opening!.army, seed: 1 }, m0Balance);
    // Opening: 3 SYN Floods into Border Router 2 at once, then 8 of the 10 Pings into Border Router 4, one a second.
    const plan: Input[] = [];
    for (let k = 0; k < 3; k++) plan.push({ tick: 0, kind: 'deploy', payload: 'syn', border: 2 });
    for (let k = 0; k < 8; k++) plan.push({ tick: k * 10, kind: 'deploy', payload: 'ping', border: 4 });
    const borders = s.world.ids.filter((_, i) => s.world.kind[i] === 'border');
    const sentTo = new Set<number>();
    const inputs: Input[] = [];
    while (!s.ended) {
      const now = plan.filter((i) => i.tick === s.tick);
      if (s.tick >= 300) {
        for (const b of borders) {
          if (sentTo.has(b) || !noWayIn(s, b) || s.armyLeft.ping <= 0) continue;
          // The game would send it: a Ping is never refused at a dead end.
          expect(wouldHold(s, b, 'ping')).toBe(false);
          expect(wouldHold(s, b, 'amp')).toBe(true);
          sentTo.add(b);
          now.push({ tick: s.tick, kind: 'deploy', payload: 'ping', border: b });
        }
      }
      inputs.push(...now);
      step(s, now);
    }
    expect(sentTo.size).toBeGreaterThan(0);
    expect(raidResult(s).endReason).toBe('total');
    expect(raidResult(s).stars.count).toBe(3);
    // Asking wouldHold mid-raid must not change the outcome: a clean replay of the same inputs agrees.
    const result = runToEnd({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: net.opening!.army, seed: 1 }, inputs, m0Balance).result;
    expect(result.endReason).toBe('total');
    expect(result.stars.count).toBe(3);
  });
});

describe('tracerouteText (CONF-005)', () => {
  const hidden = CAMPAIGN.find((c) => c.key === 'hidden')!.layout;
  it('on Hidden Rules names one firewall that blocks Pings and one that lets them through', () => {
    const t = tracerouteText(hidden, 'any', [20, 21]);
    expect(t).toMatch(/^Traceroute \(Ping path\): /);
    expect(t).toContain('Firewall 20 lets Pings through');
    expect(t).toContain('Firewall 21 blocks Pings');
    expect(t).toMatch(/fails closed when swamped/);
  });
  it('follows the traced payload class and handles a path with no firewall', () => {
    expect(tracerouteText(hidden, 'firewall_then_any', [20])).toMatch(/^Traceroute \(SYN path\): Firewall 20 blocks SYNs/);
    expect(tracerouteText(hidden, 'any', [])).toBe('Traceroute (Ping path): no firewalls on this path.');
  });
  it('says when a gate fails open', () => {
    const fo = CAMPAIGN.find((c) => c.key === 'failopen')!.layout;
    expect(tracerouteText(fo, 'any', [21])).toContain('Firewall 21 blocks Pings (they attack it instead) · fails open when swamped');
  });
});

describe('defense milestones (BUG-014)', () => {
  it('fires at 5, 15 and 30 kills only when crossed', () => {
    expect(defenseMilestone(0, 4)).toBeNull();
    expect(defenseMilestone(4, 5)).toBe(5);
    expect(defenseMilestone(5, 6)).toBeNull();
    expect(defenseMilestone(14, 15)).toBe(15);
    expect(defenseMilestone(29, 31)).toBe(30);
    expect(defenseMilestone(3, 16)).toBe(15);
    expect(defenseMilestone(30, 60)).toBeNull();
  });
  it('words the toast by defense kind', () => {
    const bump = CAMPAIGN.find((c) => c.key === 'bump')!.layout;
    expect(defenseToastText(bump, 32, 15, 'Pings')).toBe('Rate Limiter 32 has stopped 15 Pings: its aura grinds everything that passes close');
    expect(defenseToastText(bump, 30, 5, 'Pings')).toBe('IDS Sensor 30 has shot down 5 Pings');
  });
});
