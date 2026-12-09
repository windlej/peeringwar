import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, m0Balance } from '@peeringwar/sim';
import { capacitySent, opCards, opForKey, opHint, outagePops, payCards, payloadForKey, recommendedKinds } from '../src/armyBar';

describe('army bar cards', () => {
  const army = { ping: 4, amp: 2, frag: 1 };
  const left = { ping: 3, syn: 0, amp: 0, http: 0, slowloris: 0, frag: 1 };
  const cards = payCards(army, (k) => left[k]);

  it('one card per payload in the army, in army-bar order, with number hotkeys', () => {
    expect(cards.map((c) => [c.kind, c.left, c.total, c.gbps, c.hotkey, c.empty])).toEqual([
      ['ping', 3, 4, 5, '1', false],
      ['amp', 0, 2, 5, '2', true],
      ['frag', 1, 1, 4, '3', false],
    ]);
  });

  it('number keys pick cards in order; other keys pick nothing', () => {
    expect(payloadForKey('2', cards)).toBe('amp');
    expect(payloadForKey('3', cards)).toBe('frag');
    expect(payloadForKey('4', cards)).toBeNull();
    expect(payloadForKey('q', cards)).toBeNull();
  });

  it('never shows a negative count (a queued send can briefly overdraw)', () => {
    expect(payCards({ ping: 1 }, () => -1)[0]).toMatchObject({ left: 0, empty: true });
  });

  it('measures what has been sent against the whole army, in Gbps', () => {
    // ping 1 of 4 sent (5 Gbps), amp 2 of 2 (10 Gbps), frag 0 of 1: 15 of 34.
    expect(capacitySent(army, (k) => left[k])).toEqual({ sent: 15, cap: 34, text: '15 of 34 Gbps sent' });
    expect(capacitySent({ http: 3 }, () => 3).text).toBe('0 of 18 Gbps sent');
  });
});

describe('Ops row', () => {
  const ops = opCards({ lsa: 1, portscan: 2 }, (o) => (o === 'portscan' ? 1 : 0));
  it('one card per Op the raid carries, Q/W/E in Op order', () => {
    expect(ops.map((c) => [c.op, c.left, c.hotkey, c.empty])).toEqual([
      ['portscan', 1, 'Q', false],
      ['lsa', 0, 'W', true],
    ]);
    expect(opForKey('q', ops)).toBe('portscan');
    expect(opForKey('W', ops)).toBe('lsa');
    expect(opForKey('e', ops)).toBeNull();
    expect(opCards(undefined, () => 0)).toEqual([]);
  });

  it('says what to click while an Op is armed', () => {
    expect(opHint('dnsamp')).toBe('Click within 3 tiles of a DNS Server: everything within 3 tiles of the click takes the burst. Esc cancels.');
    expect(opHint('lsa', 1)).toBe('Click a cable; cost 1 draws traffic onto it, 100 pushes it off (now 1). Esc cancels.');
    expect(opHint('portscan')).toMatch(/^Click anywhere on the board/);
  });
});

describe('recommendedKinds', () => {
  it('marks what the known opening uses, its Ops, and what the network teaches', () => {
    expect([...recommendedKinds({ opening: { army: { ping: 6, syn: 3, amp: 0 }, ops: { portscan: 1 }, text: '', stars: 2 }, teaches: ['http'] })])
      .toEqual(['ping', 'syn', 'portscan', 'http']);
    expect(recommendedKinds(null).size).toBe(0);
    expect([...recommendedKinds(CAMPAIGN.find((c) => c.key === 'porch'))]).toEqual(['ping']);
  });
});

describe('outagePops', () => {
  const net = CAMPAIGN.find((c) => c.key === 'porch')!;
  const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 1 }, seed: 1 }, m0Balance);
  const w = s.world;
  const share = (id: number) => Math.round((100 * w.weight[w.idx.get(id)!]) / w.totalWeight);

  it('pops each weighted building’s share once, when it goes dark or is destroyed', () => {
    const popped = new Set<number>();
    expect(outagePops([{ t: 'breach', node: 40 }, { t: 'linkSaturated', link: 100 }], s, popped)).toEqual([{ node: 40, pct: share(40) }]);
    // Destroyed after going dark: already counted.
    expect(outagePops([{ t: 'nodeDestroyed', node: 40 }, { t: 'nodeDestroyed', node: 1 }], s, popped)).toEqual([{ node: 1, pct: share(1) }]);
  });

  it('skips buildings that carry no weight', () => {
    const zero = w.ids.find((_, i) => w.weight[i] === 0);
    if (zero !== undefined) expect(outagePops([{ t: 'breach', node: zero }], s, new Set())).toEqual([]);
    expect(outagePops([{ t: 'breach', node: 999 }], s, new Set())).toEqual([]);
  });
});

describe('nextWithSquads (auto-select when an attack runs out)', () => {
  it('moves to the next card with squads, wrapping, and stays put when nothing is left', async () => {
    const { nextWithSquads } = await import('../src/armyBar');
    expect(nextWithSquads('ping', (k) => k === 'amp' || k === 'syn')).toBe('syn');
    expect(nextWithSquads('frag', (k) => k === 'ping')).toBe('ping');
    expect(nextWithSquads('http', () => false)).toBe('http');
  });
});
