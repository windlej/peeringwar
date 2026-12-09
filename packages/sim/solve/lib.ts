import { m0Balance, runToEnd, validateLayout, type AttackClass, type Input, type Layout, type LinkTier, type NodeDef, type NodeKind, type OpKind, type PayloadKind } from '../src';

const SIZE: Record<NodeKind, number> = { noc: 4, border: 3, router: 2, firewall: 2, ids: 2, ratelimiter: 2, hub: 2, vault: 3, dns: 2 };
type Opt = { level?: 1 | 2 | 3; deny?: AttackClass[]; failMode?: 'open' | 'closed' };
export type N = [id: number, kind: NodeKind, cx: number, cy: number, opt?: Opt];
export type L = [a: number, b: number, tier?: LinkTier, cost?: number];
export function place(nodes: N[], links: L[], ecmp = false): Layout {
  const defs: NodeDef[] = nodes.map(([id, kind, cx, cy, o]) => ({
    id, kind, level: o?.level ?? 1, x: Math.round(cx - SIZE[kind] / 2), y: Math.round(cy - SIZE[kind] / 2),
    ...(kind === 'firewall' ? { firewall: { deny: o?.deny ?? [], failMode: o?.failMode ?? 'closed' } } : {}),
  }));
  return { schema: 1, ecmp, nodes: defs, links: links.map(([a, b, tier, cost], i) => ({ id: 100 + i, a, b, tier: tier ?? 'copper', cost: cost ?? (tier === 'fiber' ? 4 : 10) })) };
}
export const errors = (l: Layout) => validateLayout(l, m0Balance).filter((i) => i.severity === 'error').map((i) => i.message);

export interface Plan { army: Partial<Record<PayloadKind, number>>; ops?: Partial<Record<OpKind, number>>; inputs: Input[]; label: string }
export const BAL = { cur: m0Balance };
export function play(layout: Layout, p: Plan) {
  const setup = { simVersion: 's', balanceVersion: m0Balance.version, layout, army: p.army, ops: p.ops, seed: 1 };
  return runToEnd(setup, [...p.inputs].sort((a, b) => a.tick - b.tick), BAL.cur).result;
}
export function withPayload(k: string, patch: Record<string, number>) {
  const b = structuredClone(m0Balance) as typeof m0Balance;
  Object.assign((b.payloads as Record<string, object>)[k], patch);
  return b;
}
const H: Record<PayloadKind, number> = { ping: 5000, syn: 2000, amp: 5000, http: 6000, slowloris: 3000, frag: 4000 };
export const housing = (a: Partial<Record<PayloadKind, number>>) => Object.entries(a).reduce((s, [k, n]) => s + H[k as PayloadKind] * (n ?? 0), 0);

/** Plans: support kinds first (burst), then a main stream. */
export function* plans(opts: {
  budget: number; borders: number[]; main: PayloadKind[]; support: Partial<Record<PayloadKind, number[]>>;
  delays?: number[]; gaps?: number[]; casts?: { label: string; ops: Partial<Record<OpKind, number>>; inputs: Input[] }[];
}): Generator<Plan> {
  const supKinds = Object.keys(opts.support) as PayloadKind[];
  const combos: Partial<Record<PayloadKind, number>>[] = [{}];
  for (const k of supKinds) {
    const next: Partial<Record<PayloadKind, number>>[] = [];
    for (const c of combos) for (const n of opts.support[k]!) next.push(n ? { ...c, [k]: n } : c);
    combos.splice(0, combos.length, ...next);
  }
  const patterns: number[][] = [...opts.borders.map((b) => [b])];
  for (let i = 0; i < opts.borders.length; i++) for (let j = i + 1; j < opts.borders.length; j++) patterns.push([opts.borders[i], opts.borders[j]]);
  const casts = opts.casts ?? [{ label: '', ops: {}, inputs: [] }];
  for (const cast of casts)
  for (const sup of combos) {
    const used = housing(sup);
    if (used > opts.budget) continue;
    for (const m of opts.main) {
      const n = Math.floor((opts.budget - used) / H[m]);
      if (n <= 0 && used === 0) continue;
      for (const sb of opts.borders) {
        if (!Object.keys(sup).length && sb !== opts.borders[0]) continue;
        for (const pat of patterns) for (const d of opts.delays ?? [0, 40]) for (const g of opts.gaps ?? [10, 20]) {
          const inputs: Input[] = [...cast.inputs];
          let t = 10;
          for (const k of supKinds) for (let i = 0; i < (sup[k] ?? 0); i++) { inputs.push({ tick: t, kind: 'deploy', payload: k, border: sb }); t += 3; }
          t += d;
          for (let i = 0; i < n; i++) inputs.push({ tick: t + i * g, kind: 'deploy', payload: m, border: pat[i % pat.length] });
          const army = { ...sup, [m]: (sup[m] ?? 0) + n };
          yield { army, ops: cast.ops, inputs, label: `${cast.label}${JSON.stringify(sup)} sup@${sb} then ${n} ${m} @${pat.join('/')} d${d} g${g}` };
        }
      }
    }
  }
}

export function solve(layout: Layout, gen: Iterable<Plan>, top = 5) {
  const rows: { stars: number; outage: number; label: string; plan: Plan }[] = [];
  let n = 0;
  for (const p of gen) {
    n++;
    const r = play(layout, p);
    rows.push({ stars: r.stars.count, outage: r.outageBp, label: p.label, plan: p });
  }
  rows.sort((a, b) => b.stars - a.stars || b.outage - a.outage);
  return { n, best: rows.slice(0, top), dist: [0, 1, 2, 3].map((s) => rows.filter((r) => r.stars === s).length), rows };
}

/** Two streams: `a` (n1, gap g1, cycling doors d1) from tick 10, then `b` (fills the budget) after `delay`. */
export function* twoStreams(o: { budget: number; a: PayloadKind; b: PayloadKind; n1: number[]; g1: number[]; g2: number[]; delays: number[]; doors: number[][]; pre?: Partial<Record<PayloadKind, number[]>>; preDoor?: number[]; casts?: { label: string; ops: Partial<Record<OpKind, number>>; inputs: Input[] }[] }): Generator<Plan> {
  const pres: Partial<Record<PayloadKind, number>>[] = [{}];
  for (const k of Object.keys(o.pre ?? {}) as PayloadKind[]) {
    const nx: Partial<Record<PayloadKind, number>>[] = [];
    for (const c of pres) for (const n of o.pre![k]!) nx.push(n ? { ...c, [k]: n } : c);
    pres.splice(0, pres.length, ...nx);
  }
  for (const cast of o.casts ?? [{ label: '', ops: {}, inputs: [] }])
  for (const pre of pres) for (const pd of o.preDoor ?? [o.doors[0][0]])
  for (const n1 of o.n1) for (const g1 of o.g1) for (const g2 of o.g2) for (const delay of o.delays) for (const d1 of o.doors) for (const d2 of o.doors) {
    const used = housing(pre) + housing({ [o.a]: n1 });
    if (used > o.budget) continue;
    const n2 = Math.floor((o.budget - used) / housing({ [o.b]: 1 }));
    const inputs: Input[] = [...cast.inputs];
    let t = 10;
    for (const k of Object.keys(pre) as PayloadKind[]) for (let i = 0; i < pre[k]!; i++) { inputs.push({ tick: t, kind: 'deploy', payload: k, border: pd }); t += 3; }
    for (let i = 0; i < n1; i++) { inputs.push({ tick: t, kind: 'deploy', payload: o.a, border: d1[i % d1.length] }); t += g1; }
    t += delay;
    for (let i = 0; i < n2; i++) inputs.push({ tick: t + i * g2, kind: 'deploy', payload: o.b, border: d2[i % d2.length] });
    const army: Partial<Record<PayloadKind, number>> = { ...pre };
    army[o.a] = (army[o.a] ?? 0) + n1;
    if (n2 > 0) army[o.b] = (army[o.b] ?? 0) + n2;
    yield { army, ops: cast.ops, inputs, label: `${cast.label}${JSON.stringify(pre)}@${pd} ${n1} ${o.a} @${d1.join('/')} g${g1} +${delay} ${n2} ${o.b} @${d2.join('/')} g${g2}` };
  }
}

/** mulberry32, the openings test's jitter PRNG. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return (lo: number, hi: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return lo + Math.floor(u * (hi - lo + 1));
  };
}
export type Rnd = ReturnType<typeof rng>;
/** Share of 100 jittered runs reaching `stars`. */
export function jitterRate(layout: Layout, army: Partial<Record<PayloadKind, number>>, make: (r: Rnd) => Input[], stars: number, ops?: Partial<Record<OpKind, number>>, seed = 1) {
  const r = rng(seed);
  let ok = 0;
  const hist = [0, 0, 0, 0];
  for (let i = 0; i < 100; i++) {
    const res = play(layout, { army, ops, inputs: make(r), label: '' });
    hist[res.stars.count]++;
    if (res.stars.count >= stars) ok++;
  }
  return { ok, hist };
}
