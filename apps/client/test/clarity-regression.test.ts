/**
 * QA regression coverage for the UI clarity pass (independent of the implementers' own tests).
 *
 * 1. Star counts: Home and The Map read the same numbers from the same profile.
 * 2. Scout / result copy truth: what predict.ts tells the player before a raid equals what the real
 *    sim does when that plan is played (stars, % dark, first jammed cable, buildings cut off).
 * 3. Deploy flow words (raidControls.ts): phase banner, button labels, 0-left state.
 *
 * Tests marked `it.fails` pin KNOWN BUGS found in QA: they pass while the bug exists and start
 * failing once it is fixed (then flip them to `it`).
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, m0Balance, runToEnd, step, type Input, type Layout, type PayloadKind, type SimState } from '@peeringwar/sim';
import { compareBorders, hasDefenses, outcomeText, predictFlood, scoutSentence, starText } from '../src/predict';
import { borderAction, payloadLabel, phaseBanner, squadsLeft, ATTACK_TOAST, type BannerState } from '../src/raidControls';
import { cableLabel } from '../src/raidToasts';

type Progress = typeof import('../src/progress');
type Copy = typeof import('../src/progressCopy');
type FirstRun = typeof import('../src/firstRun');
type PM = typeof import('../src/postmortem');
let P: Progress;
let C: Copy;
let F: FirstRun;
let PMod: PM;

beforeAll(async () => {
  // progress.ts reads location.search at module scope (SANDBOX flag); no DOM in this env.
  vi.stubGlobal('location', { search: '' });
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  });
  P = await import('../src/progress');
  C = await import('../src/progressCopy');
  F = await import('../src/firstRun');
  PMod = await import('../src/postmortem');
});

const net = (key: string) => CAMPAIGN.find((c) => c.key === key)!;
const CORE1 = CAMPAIGN.filter((c) => c.core === 1);

// ------------------------------------------------------------------ helpers: profiles
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
type Prof = import('../src/progress').Profile;
function profile(core: 1 | 2 | 3 | 4 | 5, best: Record<string, number>, credits = 0): Prof {
  return {
    v: 1, core, credits, asn: 64512, best, home: { schema: 1, ecmp: false, nodes: [], links: [] }, overnight: [],
    lastOvernightAt: 0, raidsPlayed: Object.keys(best).length, revealed: core, revenue: { pending: 0, at: 0 },
  } as unknown as Prof;
}
function randomProfiles(n: number): Prof[] {
  const r = rng(42);
  const out: Prof[] = [];
  for (let i = 0; i < n; i++) {
    const core = (1 + Math.floor(r() * 5)) as 1 | 2 | 3 | 4 | 5;
    const best: Record<string, number> = {};
    for (const c of CAMPAIGN) if (c.core <= core && r() < 0.8) best[c.key] = Math.floor(r() * 4);
    out.push(profile(core, best, Math.floor(r() * 2000)));
  }
  return out;
}

/** What Home.tsx renders for the progress block (Home.tsx: pips `i < have` over `need` slots, then chapterProgress text). */
function homeView(p: Prof) {
  const have = P.chapterStars(p, p.core);
  const need = P.starsToAdvance(p.core);
  const pipsOn = Array.from({ length: need }, (_, i) => i < have).filter(Boolean).length;
  const block = P.upgradeBlock(p);
  return { pipsOn, need, text: C.chapterProgress(p, p.core).text, moreToGo: block?.kind === 'stars' ? block.need : 0, aria: `${Math.min(have, need)} of ${need} stars needed for Core ${p.core + 1}` };
}
/** What MapScreen.tsx renders for chapter `c` (progressCopy.chapterMeta, the real function). */
const mapMeta = (p: Prof, c: 1 | 2 | 3 | 4 | 5): string => C.chapterMeta(p, c);

// ------------------------------------------------------------------ 1. star counts
describe('star counts: Home and The Map agree', () => {
  it('Home progress text, pips and the Map chapter line show the same number for the current Core', () => {
    for (const p of randomProfiles(300)) {
      if (p.core === 5) continue;
      const h = homeView(p);
      const cp = C.chapterProgress(p, p.core);
      expect(h.pipsOn).toBe(cp.have);
      expect(h.need).toBe(cp.need);
      expect(h.aria.startsWith(`${cp.have} of ${cp.need} stars`)).toBe(true);
      // The Map shows the same gate text as Home, after the separately labelled chapter tally.
      expect(mapMeta(p, p.core)).toContain(h.text);
      expect(mapMeta(p, p.core).startsWith(cp.earnedText)).toBe(true);
      // "N more ★ to go" on Home equals "N more to go" on the Map.
      if (!cp.done) expect(mapMeta(p, p.core)).toContain(`· ${h.moreToGo} more to go`);
      else expect(h.moreToGo).toBe(0);
    }
  });

  it('every star count says which it is: "needed for Core N" (the gate) or "earned in <chapter>" (out of 3 per network)', () => {
    for (const p of randomProfiles(300)) {
      for (const c of [1, 2, 3, 4] as const) {
        const cp = C.chapterProgress(p, c);
        expect(cp.text).not.toMatch(/of 9/);
        expect(cp.text).toMatch(new RegExp(`^\\d+ of ${P.starsToAdvance(c)}★ needed for Core ${c + 1}$`));
        expect(cp.earnedText).toMatch(new RegExp(`^\\d+ of ${3 * P.chapter(c).length}★ earned in `));
        // Every "of N" on the Map line is labelled: either "earned in" or "needed for".
        for (const m of mapMeta(p, c).matchAll(/\d+ of \d+★ (\w+)/g)) expect(['earned', 'needed']).toContain(m[1]);
      }
    }
  });

  it('top bar total equals the sum of the stars shown on every Map card', () => {
    for (const p of randomProfiles(200)) {
      const cards = CAMPAIGN.reduce((s, c) => s + (p.best[c.key] ?? 0), 0);
      expect(P.totalStars(p)).toBe(cards);
      expect(C.totalStarsLabel(P.totalStars(p)).text).toBe(`${cards} total`);
    }
  });

  it('Core gate copy and income copy', () => {
    expect(C.coreGateText(profile(1, {}))).toBe('Core 2 unlocks at 5★ + ₵250');
    expect(C.coreGateText(profile(5, {}))).toBe('');
    expect(C.incomeLabel(32, 150).text).toBe('+₵32/h · holds ₵150');
    expect(C.incomeLabel(32, 150).text).not.toMatch(/\/h of/);
  });

  it('repeat payout copy matches what game.award() pays', () => {
    // game.award(): fresh * per + floor(repeats * per * 15 / 100)
    const award = (core: 1 | 2 | 3 | 4 | 5, stars: number, prev: number) => {
      const per = P.coreDef(core).starCredits;
      const fresh = Math.max(0, stars - prev);
      return fresh * per + Math.floor(((stars - fresh) * per * P.REPEAT_STAR_PCT) / 100);
    };
    for (const core of [1, 2, 3, 4, 5] as const) {
      for (let prev = 0; prev <= 3; prev++) for (let s = 0; s <= 3; s++) expect(C.clearPayout(core, s, prev)).toBe(award(core, s, prev));
    }
    expect(C.repeatPayout(1, 3)).toBe(27);
    expect(C.payoutHint(1, 3)).toBe('Replay pays ₵9 per star');
  });

  it('Home next action: one primary, attack until stars + credits are in hand', () => {
    expect(F.nextAction(profile(1, {})).label).toBe('Attack: Porch Light');
    expect(F.nextAction(profile(1, { porch: 3 })).label).toBe('Attack: Two Doors');
    expect(F.nextAction(profile(1, { porch: 3, doors: 2 }, 100)).kind).toBe('attack');
    expect(F.nextAction(profile(1, { porch: 3, doors: 2 }, 250)).label).toBe('Upgrade to Core 2');
  });

  it('squads vs units read the same in the army dialog, HUD and result', () => {
    expect(C.squadsLabel('ping', 4)).toBe('4 squads (20 Pings)');
    expect(squadsLeft('ping', 4, C.squadSize('ping'))).toBe('4 squads left (20 Pings)');
    expect(C.unitsToSquads('ping', 20)).toBe(4);
    expect(C.fmtImpact(4952 * 1000)).toBe("4,952 damage (1.2× the NOC's health)");
  });
});

// ------------------------------------------------------------------ 2. scout truth (real sim)
interface RealRun { s: SimState; firstDownLink: number | null; cutAtFirstDown: number[]; darkIds: number[] }

/** Play `inputs` on `layout` tick by tick, recording the first cable whose routing dropped with both ends alive. */
function realRun(layout: Layout, inputs: Input[], army: Partial<Record<PayloadKind, number>>): RealRun {
  const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army, seed: 1 }, m0Balance);
  const byTick = new Map<number, Input[]>();
  for (const i of inputs) byTick.set(i.tick, [...(byTick.get(i.tick) ?? []), i]);
  let firstDownLink: number | null = null;
  let cutAtFirstDown: number[] = [];
  const darkIds: number[] = [];
  while (!s.ended) {
    const before = s.nodes.map((n) => n.reachable);
    step(s, byTick.get(s.tick) ?? []);
    for (const e of s.events) {
      if (e.t === 'routingChanged' && firstDownLink === null) {
        for (const id of e.links) {
          const li = s.world.links.findIndex((l) => l.id === id);
          const L = s.world.links[li];
          if (!s.links[li].routingUp && s.nodes[L.a].alive && s.nodes[L.b].alive) {
            firstDownLink = id;
            cutAtFirstDown = s.world.ids.filter((_, i) => s.nodes[i].alive && !s.nodes[i].reachable && before[i]);
            break;
          }
        }
      }
      if ((e.t === 'breach' || e.t === 'nodeDestroyed') && !darkIds.includes(e.node)) darkIds.push(e.node);
    }
  }
  return { s, firstDownLink, cutAtFirstDown, darkIds };
}
const plan = (border: number, squads: number, gap: number): Input[] =>
  Array.from({ length: squads }, (_, k) => ({ tick: k * gap, kind: 'deploy' as const, payload: 'ping' as const, border }));

describe('scout copy is true: predictions equal real runs (every Core 1 door)', () => {
  for (const c of CORE1) {
    const layout = c.layout;
    for (const p1 of compareBorders(layout, { squads: 1 })) {
      const b = p1.border;
      it(`${c.name} · Border Router ${b}: "your 4 squads here, one a second" equals runToEnd (stars, % dark)`, () => {
        const pred = predictFlood(layout, b, { squads: 4, gap: 10 });
        const { result } = runToEnd({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army: { ping: 4 }, seed: 1 }, plan(b, 4, 10), m0Balance);
        expect(pred.pctDark).toBe(Math.round(result.outageBp / 100));
        expect(pred.stars).toEqual({ half: result.stars.sev3, noc: result.stars.sev2, all: result.stars.sev1 });
        expect(outcomeText(pred)).toBe(`≈${Math.round(result.outageBp / 100)}% outage → ${starText(pred)}`);
      });
      it(`${c.name} · Border Router ${b}: the cable the scout says jams first is the first routing drop in a real run`, () => {
        const real1 = realRun(layout, plan(b, 1, 10), { ping: 1 });
        const real4 = realRun(layout, plan(b, 4, 10), { ping: 4 });
        if (p1.noJam) {
          expect(real1.firstDownLink).toBeNull();
          return;
        }
        expect(real1.firstDownLink).toBe(p1.jamLinks[0]);
        // The panel names the one-squad jam; the 4-squad plan it recommends jams the same cable first.
        expect(real4.firstDownLink).toBe(p1.jamLinks[0]);
        // "cutting off N buildings: …" names exactly what lost its route at that moment.
        expect([...real1.cutAtFirstDown].sort((x, y) => x - y)).toEqual([...p1.cutNodes].sort((x, y) => x - y));
        expect(scoutSentence(layout, p1)).toContain(cableLabel(layout, p1.jamLinks[0]).replace(' → ', ' to ').replace(/^/, 'the cable from '));
      });
      it(`${c.name} · Border Router ${b}: "Goes dark" names exactly what goes dark in the real 4-squad run`, () => {
        const pred = predictFlood(layout, b, { squads: 4, gap: 10 });
        const real4 = realRun(layout, plan(b, 4, 10), { ping: 4 });
        expect([...pred.darkNodes].sort((x, y) => x - y)).toEqual([...real4.darkIds].sort((x, y) => x - y));
      });
    }
  }

  it('Porch Light default opening (4 squads into Border Router 2, one a second): scout says 100%, 3★ and the BR2 → Router 10 jam; the real opening agrees', () => {
    const porch = net('porch');
    expect(porch.opening!.army).toEqual({ ping: 4 });
    const one = predictFlood(porch.layout, 2);
    const four = predictFlood(porch.layout, 2, { squads: 4, gap: 10 });
    expect(one.jamCables[0]).toBe('Border Router 2 → Router 10');
    expect(one.cutNames).toEqual(['Router 10', 'NOC', 'Customer Hub 40', 'DNS Server 60', 'Customer Hub 41']);
    expect(outcomeText(four)).toBe('≈100% outage → ★ 50% outage · ★ NOC dark · ★ all dark');
    const r = realRun(porch.layout, plan(2, 4, 10), { ping: 4 });
    expect(r.firstDownLink).toBe(100);
    expect(r.s.stars.count).toBe(3);
    expect(r.s.outageBp).toBe(10000);
    expect(hasDefenses(porch.layout)).toBe(false);
  });

  it('Porch Light outcome (stars, %) holds at human pacing: 1.0–1.3 s between squads', () => {
    const pred = predictFlood(net('porch').layout, 2, { squads: 4, gap: 10 });
    for (const gap of [10, 11, 12, 13]) {
      const r = realRun(net('porch').layout, plan(2, 4, gap), { ping: 4 });
      expect(Math.round(r.s.outageBp / 100)).toBe(pred.pctDark);
      expect(r.s.stars.count).toBe(3);
      expect(r.firstDownLink).toBe(pred.jamLinks[0]);
    }
  });

  // KNOWN BUG (QA, medium): the scout's "Goes dark: NOC, Customer Hub 41, Border Router 2 … (first after 23 s)"
  // is only true at exactly 10 ticks between squads. At 1.1 s (what a human clicking "one a second"
  // actually does) Border Router 2 is destroyed first, at ~15 s.
  it.fails('KNOWN BUG: Porch Light "Goes dark" order and first-dark time hold at 1.1 s pacing', () => {
    const pred = predictFlood(net('porch').layout, 2, { squads: 4, gap: 10 });
    const r = realRun(net('porch').layout, plan(2, 4, 11), { ping: 4 });
    expect(r.darkIds[0]).toBe(pred.darkNodes[0]);
  });

  it('Two Doors compares both doors, with different first targets; the real opening jams the left door cable first', () => {
    const doors = net('doors');
    const both = compareBorders(doors.layout, { squads: 1 });
    expect(both.map((p) => p.border)).toEqual([2, 3]);
    expect(both[0].target).toBe('Customer Hub 40');
    expect(both[1].target).toBe('Customer Hub 41');
    expect(hasDefenses(doors.layout)).toBe(true);
    // Real opening: left, left, right, right, one a second.
    const inputs: Input[] = [2, 2, 3, 3].map((b, k) => ({ tick: k * 10, kind: 'deploy', payload: 'ping', border: b }));
    const r = realRun(doors.layout, inputs, { ping: 4 });
    expect(r.firstDownLink).toBe(both[0].jamLinks[0]);
  });

  it('Night Watch real opening jams a cable the scout names for one of its doors', () => {
    const watch = net('watch');
    const named = compareBorders(watch.layout, { squads: 1 }).flatMap((p) => p.jamLinks);
    // Real opening: two west about 3 s apart, then two north about 3 s apart.
    const inputs: Input[] = [2, 2, 3, 3].map((b, k) => ({ tick: k * 30, kind: 'deploy', payload: 'ping', border: b }));
    const r = realRun(watch.layout, inputs, { ping: 4 });
    expect(r.firstDownLink).not.toBeNull();
    expect(named).toContain(r.firstDownLink);
  });

  // KNOWN BUG (QA, medium): on the Porch Light default opening the result says "NOC was destroyed.
  // 4 buildings behind it were cut off and went dark." Only Customer Hub 41 hangs off the NOC; Router 10,
  // Customer Hub 40 and DNS Server 60 went dark because Border Router 2 (the only way in) was destroyed,
  // which the result never mentions.
  it.fails('KNOWN BUG: Porch Light result cause names Border Router 2 being destroyed', () => {
    const layout = net('porch').layout;
    const setup = { simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army: { ping: 4 }, seed: 1 };
    const inputs = plan(2, 4, 10);
    const { result } = runToEnd(setup, inputs, m0Balance);
    const pm = PMod.postmortem(PMod.raidEvents(setup, inputs), layout, { stars: result.stars, outageBp: result.outageBp, defenses: result.perDefense });
    expect(pm.cause.join(' ')).toContain('Border Router 2');
  });
});

// ------------------------------------------------------------------ 3. deploy flow words
describe('deploy flow words (raidControls)', () => {
  const base: BannerState = { phase: 'attack', replay: false, paused: false, tracing: false, autoStartIn: '0:30', totalLeft: 4, selectedLeft: 4, selectedName: 'Ping Flood' };
  it('scout banner says nothing is sent and names the auto-start', () => {
    const b = phaseBanner({ ...base, phase: 'scout' });
    expect(b.tone).toBe('scout');
    expect(b.text).toMatch(/^Scouting — nothing is sent yet/);
    expect(b.text).toContain('0:30');
  });
  it('attack banner and toast document Shift+click; "Start now" is gone', () => {
    expect(phaseBanner(base).text).toMatch(/^Attack started/);
    expect(phaseBanner(base).text).toContain('Shift+click sends five');
    expect(ATTACK_TOAST).toContain('Shift+click sends five');
    for (const s of [phaseBanner(base).text, ATTACK_TOAST, phaseBanner({ ...base, phase: 'scout' }).text]) expect(s).not.toMatch(/Start now/);
  });
  it('0 squads left is explicit in banner, payload button and border button', () => {
    expect(phaseBanner({ ...base, totalLeft: 0, selectedLeft: 0 }).text).toMatch(/^0 squads left/);
    expect(phaseBanner({ ...base, totalLeft: 0, selectedLeft: 0, paused: true }).tone).toBe('spent');
    expect(payloadLabel('Ping Flood', 'ping', 0, 5)).toBe('Ping Flood — 0 squads left');
    expect(borderAction('attack', false, 'Border Router 2', 0)).toBe('Border Router 2 · no squads left');
  });
  it('border button label tracks the phase', () => {
    expect(borderAction('scout', false, 'Border Router 2')).toBe('Preview Border Router 2');
    expect(borderAction('attack', false, 'Border Router 2', 3)).toBe('Send squad from Border Router 2');
    expect(borderAction('attack', true, 'Border Router 2', 3)).toBe('Trace from Border Router 2');
  });
  it('the other payload is suggested when the selected one is spent but squads remain', () => {
    expect(phaseBanner({ ...base, totalLeft: 2, selectedLeft: 0 }).text).toMatch(/^No Ping Flood squads left — pick another payload/);
  });
});
