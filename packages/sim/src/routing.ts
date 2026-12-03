import { INF } from './math';
import type { World } from './world';

/** Minimal binary min-heap of packed integer keys (dist * 4096 + node). */
class Heap {
  private h: number[] = [];
  get size() {
    return this.h.length;
  }
  push(k: number) {
    const h = this.h;
    h.push(k);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p] <= h[i]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  pop(): number {
    const h = this.h;
    const top = h[0];
    const last = h.pop()!;
    if (h.length > 0) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && h[l] < h[m]) m = l;
        if (r < h.length && h[r] < h[m]) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return top;
  }
}

const PACK = 4096;

/**
 * Link-state SPF from `src`. Paths may pass *through* transit nodes only; the source and
 * destination may be anything. With `rubble`, the source is a destroyed node and may leave
 * via any link whose far end is alive, regardless of routing state (M0 spec §7.3).
 */
export function dijkstra(
  w: World,
  routingUp: boolean[],
  alive: boolean[],
  src: number,
  rubble: boolean,
  out: Int32Array,
): void {
  out.fill(INF);
  out[src] = 0;
  const heap = new Heap();
  heap.push(src);
  while (heap.size > 0) {
    const key = heap.pop();
    const v = key % PACK;
    const d = (key - v) / PACK;
    if (d > out[v]) continue;
    if (v !== src && !w.transit[v]) continue;
    for (const e of w.adj[v]) {
      const up = v === src && rubble ? alive[e.o] : routingUp[e.l];
      if (!up) continue;
      const nd = d + w.links[e.l].cost;
      if (nd < out[e.o]) {
        out[e.o] = nd;
        heap.push(nd * PACK + e.o);
      }
    }
  }
}

export interface ReachOpts {
  removedLink?: number;
  blocked?: (node: number) => boolean; // node may be entered but not forwarded through
}

/** BFS from every alive border over up links (M0 spec §7.4). */
export function computeReach(w: World, routingUp: boolean[], alive: boolean[], opts: ReachOpts = {}): boolean[] {
  const reach = new Array<boolean>(w.n).fill(false);
  const queue: number[] = [];
  for (const b of w.borders) {
    if (alive[b]) {
      reach[b] = true;
      queue.push(b);
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    if (!w.transit[v]) continue;
    if (opts.blocked && opts.blocked(v)) continue;
    for (const e of w.adj[v]) {
      if (e.l === opts.removedLink || !routingUp[e.l]) continue;
      if (!alive[e.o] || reach[e.o]) continue;
      reach[e.o] = true;
      queue.push(e.o);
    }
  }
  return reach;
}

/**
 * Links whose loss would disconnect a weighted, alive node from every border (M0 spec §7.5).
 * O(V+E): Tarjan bridges on the forwarding core (alive transit nodes + a virtual source wired to
 * every alive border), plus single-homed stub links. Equivalent to `computeSpofsBruteForce`.
 */
export function computeSpofs(w: World, routingUp: boolean[], alive: boolean[]): number[] {
  const n = w.n;
  const S = n; // virtual super-source
  const disc = new Int32Array(n + 1).fill(-1);
  const low = new Int32Array(n + 1);
  const subWeight = new Float64Array(n + 1); // weight hanging off each DFS subtree (incl. single-homed stubs)
  const reach = computeReach(w, routingUp, alive);
  const isCore = (v: number) => alive[v] && w.transit[v];
  // Single-homed stubs: weight attaches to their only core neighbour; their link is a SPOF.
  const stubAttach = new Float64Array(n);
  const out: number[] = [];
  for (let v = 0; v < n; v++) {
    if (!alive[v] || w.transit[v] || !reach[v] || w.weight[v] <= 0) continue;
    let only = -1;
    let count = 0;
    for (const e of w.adj[v]) {
      if (!routingUp[e.l] || !isCore(e.o) || !reach[e.o]) continue;
      count++;
      only = e.l;
    }
    if (count === 1) {
      out.push(only);
      const L = w.links[only];
      stubAttach[L.a === v ? L.b : L.a] += w.weight[v];
    }
  }
  // Multi-homed stubs: weight is lost by a bridge only if every attachment lies in the cut subtree.
  const multiStubs: { weight: number; nbrs: number[] }[] = [];
  for (let v = 0; v < n; v++) {
    if (!alive[v] || w.transit[v] || !reach[v] || w.weight[v] <= 0) continue;
    const nbrs = w.adj[v].filter((e) => routingUp[e.l] && isCore(e.o) && reach[e.o]).map((e) => e.o);
    if (nbrs.length > 1) multiStubs.push({ weight: w.weight[v], nbrs });
  }
  let time = 0;
  const bridges: { l: number; child: number }[] = [];
  const order: number[] = []; // DFS preorder for subtree membership tests
  const tin = new Int32Array(n + 1);
  const tout = new Int32Array(n + 1);
  const dfs = (v: number, parentLink: number) => {
    disc[v] = low[v] = time++;
    tin[v] = order.length;
    order.push(v);
    subWeight[v] = v === S ? 0 : w.weight[v] + stubAttach[v];
    // Virtual S<->border edges get ids -(border+2) so they never collide with real link ids.
    let edges: { l: number; o: number }[];
    if (v === S) edges = w.borders.filter((x) => alive[x]).map((x) => ({ l: -(x + 2), o: x }));
    else if (w.kind[v] === 'border') edges = [...w.adj[v], { l: -(v + 2), o: S }];
    else edges = w.adj[v];
    for (const e of edges) {
      if (e.l === parentLink) continue;
      if (e.l >= 0 && !routingUp[e.l]) continue;
      const o = e.o;
      if (o !== S && !isCore(o)) continue;
      if (disc[o] === -1) {
        dfs(o, e.l);
        subWeight[v] += subWeight[o];
        low[v] = Math.min(low[v], low[o]);
        if (low[o] > disc[v] && e.l >= 0) bridges.push({ l: e.l, child: o });
      } else {
        low[v] = Math.min(low[v], disc[o]);
      }
    }
    tout[v] = order.length;
  };
  dfs(S, -1); // -1 is never a link id
  const inSub = (root: number, v: number) => disc[v] !== -1 && tin[v] >= tin[root] && tin[v] < tout[root];
  for (const br of bridges) {
    let weight = subWeight[br.child];
    for (const ms of multiStubs) if (ms.nbrs.every((x) => inSub(br.child, x))) weight += ms.weight;
    if (weight > 0) out.push(br.l);
  }
  return out.sort((p, q) => p - q);
}

/** Reference implementation: remove each link and re-run reachability. O(E·(V+E)). */
export function computeSpofsBruteForce(w: World, routingUp: boolean[], alive: boolean[]): number[] {
  const base = computeReach(w, routingUp, alive);
  const out: number[] = [];
  for (let l = 0; l < w.links.length; l++) {
    if (!routingUp[l]) continue;
    const r = computeReach(w, routingUp, alive, { removedLink: l });
    for (let i = 0; i < w.n; i++) {
      if (alive[i] && w.weight[i] > 0 && base[i] && !r[i]) {
        out.push(l);
        break;
      }
    }
  }
  return out;
}
