import { it } from 'vitest';
import { BONUS, type Input, type Layout, type PayloadKind } from '../src';
import { jitterRate, plans, solve, type Rnd } from './lib';

// Reproduces the bonus-network numbers in docs/design/PROGRESSION.md §3.2 (brute force over army mix,
// borders, delay and pacing, plus the human-jitter replays). Not part of `npm test`:
//   npx vitest run -c packages/sim/solve/vitest.solve.config.ts
const net = (k: string): Layout => BONUS.find((b) => b.key === k)!.layout;
const paced = (n: number, gap: number, doors: number[], payload: PayloadKind, pre: Input[] = []) => (r: Rnd): Input[] => {
  const o: Input[] = [...pre];
  let t = r(10, 30);
  for (let i = 0; i < n; i++) { o.push({ tick: t, kind: 'deploy', payload, border: doors[i % doors.length] }); t += gap + r(-5, 5); }
  return o;
};

it('Busy Signal (Core 4, 60 Gbps): HTTP Floods vs everything else', () => {
  const l = net('busy');
  const old = solve(l, plans({ budget: 60000, borders: [2, 4], main: ['ping'], support: { syn: [0, 2, 4], amp: [0, 2, 4] }, delays: [0, 30, 60], gaps: [10, 15, 20, 30] }));
  console.log(`busy: best without HTTP/Slowloris over ${old.n} plans: ${old.best[0].stars}★ ${old.best[0].outage / 100}% (${old.best[0].label}); stars histogram ${old.dist}`);
  const slow = solve(l, plans({ budget: 60000, borders: [2, 4], main: ['ping'], support: { slowloris: [2, 4, 6], amp: [0, 2] }, delays: [0, 40, 80], gaps: [10, 20] }));
  console.log(`busy: best Slowloris + Pings over ${slow.n} plans: ${slow.best[0].stars}★ ${slow.best[0].outage / 100}%`);
  for (const g of [40, 45, 50, 55, 60]) console.log(`busy: 10 HTTP alternating, one every ${g / 10} s: ${jitterRate(l, { http: 10 }, paced(10, g, [2, 4], 'http'), 2).ok}% reach 2★`);
});

it('Blind Spot (Core 4): the same HTTP plan through each door', () => {
  const l = net('blind');
  // The openings-test model: the scan lands 1–3 s in, the first squad 1–3 s after it, then one a second.
  const text = (d: number) => (r: Rnd): Input[] => {
    const o: Input[] = [];
    let t = r(10, 30);
    o.push({ tick: t, kind: 'cast', op: 'portscan', x: 15500 + r(-1000, 1000), y: 18500 + r(-1000, 1000) });
    t += r(10, 30);
    for (let i = 0; i < 10; i++) { o.push({ tick: t, kind: 'deploy', payload: 'http', border: d }); t += 10 + r(-5, 5); }
    return o;
  };
  for (const seed of [1, 2, 3]) console.log(`blind seed ${seed}: 10 HTTP one a second, doors W/N/E: ${[2, 3, 4].map((d) => jitterRate(l, { http: 10 }, text(d), 2, { portscan: 1 }, seed).ok).join('% / ')}% reach 2★`);
  const pings = solve(l, plans({ budget: 60000, borders: [2, 3, 4], main: ['ping'], support: { syn: [0, 2, 4], amp: [0, 2] }, delays: [0, 30], gaps: [10, 20, 30] }));
  console.log(`blind: best Ping/SYN/Amp plan over ${pings.n} plans: ${pings.best[0].stars}★ ${pings.best[0].outage / 100}% (${pings.best[0].label})`);
});

it('Detour (Core 5, 70 Gbps): LSA Injection and Frag Storm', () => {
  const l = net('detour');
  const human = (frag: number, lsa: number) => (r: Rnd): Input[] => {
    const o: Input[] = [];
    const t0 = r(10, 30);
    let cast = t0;
    for (let k = 0; k < lsa; k++) { o.push({ tick: cast, kind: 'cast', op: 'lsa', link: 101, cost: 100 }); cast += 120 + r(5, 20); }
    let t = t0 + r(5, 15);
    for (let i = 0; i < frag; i++) { o.push({ tick: t, kind: 'deploy', payload: 'frag', border: 2 }); t += r(2, 8); }
    for (let i = 0; i < 14 - frag; i++) { o.push({ tick: t, kind: 'deploy', payload: 'ping', border: 2 }); t += 10 + r(-5, 5); }
    return o;
  };
  for (const [frag, lsa] of [[2, 2], [0, 2], [0, 3], [2, 0], [0, 0], [4, 0]]) {
    const army = { ping: 14 - frag, ...(frag ? { frag } : {}) };
    console.log(`detour: ${frag} Frag + ${14 - frag} Ping, ${lsa} LSA: ${jitterRate(l, army, human(frag, lsa), 2, lsa ? { lsa } : undefined).ok}% reach 2★`);
  }
  const noLsa = solve(l, plans({ budget: 70000, borders: [2], main: ['ping', 'http'], support: { frag: [0, 2, 4, 6], syn: [0, 2] }, delays: [0, 30], gaps: [10, 20] }));
  console.log(`detour: best plan with no Ops over ${noLsa.n} plans: ${noLsa.best[0].stars}★ ${noLsa.best[0].outage / 100}% (${noLsa.best[0].label})`);
});
