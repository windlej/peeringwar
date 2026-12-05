# M0 Prototype — Technical Spec

**Derived from:** GDD v0.5 (§4.5, §6, §7.1–7.4, §8.2, §10.4) · **Status:** built. See §12 for where the implementation differs from this spec
**One-line goal:** a browser-only sandbox where you build a network graph, attack it with 3 payloads, and find out whether *"your routing table is your maze"* is fun and readable.

---

## 1. Success & kill criteria
M0 is done when all of these hold:
1. **Determinism:** the golden replay suite (≥ 10 scenarios) reproduces identical final-state hashes on every run, in Node and in Chrome/Firefox.
2. **Performance:** a headless 1,800-tick raid with 150 nodes and 300 units runs in **< 100 ms** on a desktop CPU. This is the M1 server budget.
3. **Playtest (§10):** at least 80% of testers can explain *why* their units took the path they did, and at least 2 distinct winning attack strategies come up across testers.

**Kill or rethink signal:** if testers find the attack phase passive ("I just watch dots") *and* changing OSPF costs isn't fun or readable for defenders, stop and revisit GDD D2/D3 before building M1.

---

## 2. Scope
| In | Out (M1+) |
|---|---|
| Graph base editor (place, link, costs, firewall config, Auto-Cable, validation) | Economy, resources, upgrades, timers, progression |
| Deterministic sim: routing, ECMP, convergence, saturation, reachability, breach, DNS rule, firewalls, 2 ranged defenses | Backend, accounts, matchmaking, Cloudflare |
| Payloads: **Ping Flood, SYN Flood, Amplifier** | Other payloads, Ops (except the free Traceroute), heroes, traps |
| Defenses: **Firewall, IDS Sensor, Rate Limiter** | DPI, WAF, Scrubbing, RTBH, Flowspec, MPLS-TE |
| Targets: NOC, Border Router, Router, Customer Hub, Credit Vault, DNS Server | Other buildings |
| Links: Copper, Fiber | DWDM, LAG |
| Route Preview, free Traceroute, hidden ACLs in attack view | Real hidden-info security (no server in M0) |
| Scoring: outage %, SEV-3/2/1 | Loot, Rep |
| Replays (save/load/scrub), 5 preset bases | Postmortem generator (stretch goal, §11) |
| Building levels 1–3 via scaling formula | Full level tables |

---

## 3. Repo & tooling
```
package.json            # pnpm workspaces
apps/client/            # Vite + React + PixiJS v8 (desktop-first)
packages/sim/           # deterministic simulation — NO DOM, NO Date, NO Math.random, NO floats in state
packages/sim/test/      # vitest unit tests + golden replays
data/balance/m0.json    # balance tables (validated with zod at load)
data/bases/*.json       # preset defender layouts
data/replays/golden/*.json
```
- TypeScript `strict`, ESLint rule banning `Math.random`, `Date`, `performance` and `Math.sqrt` inside `packages/sim`.
- Vitest for tests, Prettier for formatting. CI (GitHub Actions) runs lint, unit tests, golden replays and the perf benchmark.
- The sim exports pure functions only. The client never mutates sim state.

---

## 4. Units of measure & fixed point
All sim state is **integers**.

| Quantity | Unit | Example |
|---|---|---|
| Position / length | milli-tile (1 tile = 1000) | Map 44 tiles = 44,000 |
| Time | tick (100 ms). 1,800 ticks per raid | Convergence 2.0 s = 20 ticks |
| HP / damage | milli-HP | 40 HP = 40,000 |
| Speed | milli-tiles per tick | 3.0 tiles/s = 300 |
| Percentages | integer percent or basis points (outage) | 50% outage = 5,000 bp |
| Bandwidth / Load / Capacity | Mbps | Copper 2 Gbps = 2,000 |

Helpers in `sim/math.ts`: `idiv(a,b)` = `Math.trunc(a/b)`, `isqrt(n)` (integer Newton's method), `pct(v, p)` = `idiv(v*p, 100)`, `dist2(ax,ay,bx,by)`.
**Range rule:** every product must stay below 2^53. Keep any multiplied operands below about 10^7.

---

## 5. Balance data (`data/balance/m0.json`)
```jsonc
{
  "version": "m0.1",
  "rules": {
    "tickMs": 100, "raidTicks": 1800, "scoutTicks": 300,
    "convergenceTicks": 20, "breachTicks": 100, "defenseDarkAfterTicks": 30,
    "forwardDelayTicks": 2, "holdRetryTicks": 10,
    "levelHpPct": 12, "levelDpsPct": 10,          // per level above 1
    "armyBudgetMbps": 70000                         // M0 sandbox army size (Core-3-like)
  },
  "linkTiers": {
    "copper": { "maxLength": 6000,  "capacity": 2000,  "defaultCost": 10 },
    "fiber":  { "maxLength": 14000, "capacity": 10000, "defaultCost": 4 }
  },
  "nodes": {
    //            footprint  transit  ports(L1,L2,L3)  hp       weight
    "noc":       { "size": 4, "transit": true,  "ports": [4,5,6], "hp": 4000000, "weight": 10 },
    "border":    { "size": 3, "transit": true,  "ports": [4,4,5], "hp": 2000000, "weight": 6 },
    "router":    { "size": 2, "transit": true,  "ports": [4,5,6], "hp": 300000,  "weight": 1 },
    "firewall":  { "size": 2, "transit": true,  "ports": [4,4,4], "hp": 600000,  "weight": 2,
                   "inspectDmg": 15000, "inspectDelayTicks": 3,
                   "aclSlots": [1,2,2], "throughputPerSec": [4,5,6], "overloadTicks": 30 },
    "ids":       { "size": 2, "transit": false, "ports": [1,1,1], "hp": 400000,  "weight": 2,
                   "range": 6000, "hitDmg": 20000, "cooldownTicks": 10 },
    "ratelimiter":{ "size": 2, "transit": false, "ports": [1,1,1], "hp": 500000, "weight": 2,
                   "range": 5000, "auraDpsTick": 600, "slowPct": 40 },
    "hub":       { "size": 2, "transit": false, "ports": [1,1,1], "hp": 500000,  "weight": 3 },
    "vault":     { "size": 3, "transit": false, "ports": [1,1,1], "hp": 1200000, "weight": 4 },
    "dns":       { "size": 2, "transit": false, "ports": [1,1,1], "hp": 450000,  "weight": 4 }
  },
  "payloads": {
    "ping":  { "class": "volumetric", "housing": 1000, "squad": 5, "hp": 40000,  "dpsTick": 800,
               "speed": 300, "target": "any",            "loadTraversing": 500 },
    "syn":   { "class": "protocol",   "housing": 2000, "squad": 1, "hp": 60000,  "dpsTick": 600,
               "speed": 250, "target": "firewall_then_any", "vsFirewallPct": 500 },
    "amp":   { "class": "volumetric", "housing": 5000, "squad": 1, "hp": 400000, "dpsTick": 0,
               "speed": 150, "target": "spof_link",      "loadParked": 3000 }
  },
  "classMultPct": {               // defense → class → percent
    "firewall":    { "volumetric": 50,  "protocol": 150, "application": 100, "intrusion": 100 },
    "ids":         { "volumetric": 75,  "protocol": 100, "application": 100, "intrusion": 150 },
    "ratelimiter": { "volumetric": 200, "protocol": 150, "application": 50,  "intrusion": 25 }
  }
}
```
Stat at level L = `base × (100 + (L−1) × levelPct) / 100`, using integer division.

---

## 6. Data model (`packages/sim/src/types.ts`)
```ts
type NodeId = number; type LinkId = number; type UnitId = number;
type NodeKind = 'noc'|'border'|'router'|'firewall'|'ids'|'ratelimiter'|'hub'|'vault'|'dns';
type AttackClass = 'volumetric'|'protocol'|'application'|'intrusion';
type PayloadKind = 'ping'|'syn'|'amp';

// ---------- Authored layout (editor output, sim input) ----------
interface Layout {
  schema: 1;
  nodes: NodeDef[];          // ids unique, ascending order is canonical
  links: LinkDef[];
  ecmp: boolean;
}
interface NodeDef {
  id: NodeId; kind: NodeKind; level: 1|2|3;
  x: number; y: number;      // top-left tile (integer tiles)
  firewall?: { deny: AttackClass[]; failMode: 'closed'|'open' };
}
interface LinkDef { id: LinkId; a: NodeId; b: NodeId; tier: 'copper'|'fiber'; cost: number /*1..100*/ }

// ---------- Raid input ----------
interface RaidSetup {
  simVersion: string; balanceVersion: string;
  layout: Layout;
  army: Partial<Record<PayloadKind, number>>;   // squads available
  seed: number;                                  // reserved; M0 sim uses no randomness
}
type Input =
  | { tick: number; kind: 'deploy'; payload: PayloadKind; border: NodeId }
  | { tick: number; kind: 'surrender' };

// ---------- Runtime state ----------
interface SimState {
  tick: number;
  setup: RaidSetup;                 // immutable
  nodes: NodeState[];               // index = position in canonical order
  links: LinkState[];
  units: UnitState[];               // ascending id; dead units removed in cleanup phase
  nextUnitId: number;
  armyLeft: Partial<Record<PayloadKind, number>>;
  routing: RoutingState;
  rr: Int32Array;                   // ECMP round-robin counter per node
  ended: boolean;
  events: SimEvent[];               // events emitted THIS tick (cleared each step)
  stats: RaidStats;
}
interface NodeState {
  id: NodeId; hp: number; alive: boolean;
  reachable: boolean; unreachableTicks: number; contiguousUnreachable: number;
  breached: boolean; dark: boolean;
  fwEntries: Int8Array;             // ring buffer of 10 ticks (firewalls only)
  fwOverloadedUntil: number;
  revealed: boolean;                // attacker has seen this firewall's ACL
  cooldown: number;                 // ranged defenses
  currentTarget: UnitId | -1;
}
interface LinkState {
  id: LinkId; length: number; capacity: number; cost: number;
  load: number; rawUp: boolean; routingUp: boolean; changeAt: number | -1;
}
type UnitPos =
  | { at: 'node'; node: NodeId }
  | { at: 'link'; link: LinkId; from: NodeId; to: NodeId; progress: number };
interface UnitState {
  id: UnitId; kind: PayloadKind; hp: number; pos: UnitPos;
  mode: 'forwarding'|'moving'|'attacking'|'blocked'|'holding'|'parked';
  wait: number;                     // ticks left in forwarding/holding
  targetNode: NodeId | -1; targetLink: LinkId | -1;
  slowedTick: number;               // tick at which a rate-limiter slow applies
}
interface RoutingState {
  version: number;
  dist: Int32Array;                 // N×N all-pairs (INF = 0x3fffffff), alive sources only
  rubbleCache: Map<NodeId, Int32Array>;  // dist rows for dead sources (rubble rule §7.3)
  spofLinks: LinkId[];              // ascending
}
type SimEvent =
  | { t: 'spawn'; unit: UnitId } | { t: 'unitDied'; unit: UnitId; by: NodeId | 'drop' }
  | { t: 'nodeDestroyed'; node: NodeId } | { t: 'breach'; node: NodeId }
  | { t: 'linkSaturated'; link: LinkId } | { t: 'linkCleared'; link: LinkId }
  | { t: 'routingChanged'; links: LinkId[] }
  | { t: 'fwOverload'; node: NodeId } | { t: 'fwReveal'; node: NodeId }
  | { t: 'shot'; from: NodeId; unit: UnitId } | { t: 'dark'; node: NodeId; dark: boolean }
  | { t: 'star'; which: 'sev3'|'sev2'|'sev1' } | { t: 'end'; reason: 'time'|'total'|'exhausted'|'surrender' };
```
Public API (`packages/sim/src/index.ts`):
```ts
validateLayout(layout, balance): ValidationIssue[]
createRaid(setup, balance): SimState
step(state, inputsForThisTick: Input[]): SimState     // mutates in place and returns it; exactly 1 tick
runToEnd(setup, inputs, balance): { final: SimState; result: RaidResult; hash: string }
previewPaths(state, from: NodeId): PreviewPath[]      // Route Preview (§7.10)
traceroute(state, from: NodeId, profile): PreviewPath // free Traceroute
outageBp(state): number; stars(state): Stars; hashState(state): string
```

---

## 7. Algorithms

### 7.1 Tick pipeline (fixed order, every tick)
1. **Inputs.** Apply inputs whose `tick == state.tick`, in array order. A deploy needs `armyLeft[payload] > 0` and the border to be alive. It spawns `squad` units at the border node in `forwarding` mode with `wait = 0`.
2. **Link loads.** `load = Σ loadParked (parked amps on the link) + Σ loadTraversing (volumetric units moving on the link)`. `rawUp = endpointsAlive && load < capacity`. Emit saturated/cleared events on edges of `load ≥ capacity`.
3. **Convergence scheduling.** For each link: if `rawUp != routingUp` and `changeAt == -1`, set `changeAt = tick + convergenceTicks`. If `rawUp == routingUp`, set `changeAt = -1` (a flap inside the window cancels).
4. **Apply due routing changes.** Flip `routingUp` for links with `changeAt == tick`. If any flipped, **recompute routing** (§7.2) and SPOFs (§7.5), and emit `routingChanged`.
5. **Reachability & breach** (§7.4).
6. **Units**, ascending id (§7.6–7.8).
7. **Defenses**, ascending node id (§7.9).
8. **Cleanup.** Remove units with `hp ≤ 0` (emit `unitDied`). Nodes with `hp ≤ 0` get `alive = false`, emit `nodeDestroyed`, and any unit on a link *heading to* that node is dropped. Invalidate `rubbleCache`.
9. **Scoring & end.** Compute outage bp and emit new stars. End if `tick + 1 == raidTicks`, outage = 10,000, a surrender input arrived, or (`armyLeft` empty AND no live units AND at least one deploy happened). Then `tick++`.

### 7.2 Routing (link-state SPF)
- **Routing graph:** links with `routingUp`. Both endpoints must be alive for `rawUp`, so dead nodes drop out after convergence.
- **Transit rule:** a path may pass *through* only transit nodes (NOC, border, router, firewall). The source may be anything (stubs, and dead nodes via the rubble rule), and the destination may be anything.
- Run Dijkstra from every alive node. The binary heap is ordered by `(dist, nodeIndex)`. Expand from node `v` only if `v` is the source or `v` is transit. Costs are integers (1–100). Fill the `dist` N×N matrix.
- **Next hops (derived, never stored):** from node `u` toward `d`:
  `hops = sorted ascending by id { n : link(u,n) routingUp, n alive, (n == d || n.transit), cost(u,n) + dist[n][d] == dist[u][d] }`.
- **ECMP:** if `layout.ecmp`, choose `hops[rr[u]++ % hops.length]`. Otherwise choose `hops[0]`.
- **Fail-closed overloaded firewalls do not affect routing.** The control plane doesn't know about them, so units keep being routed into them. That's intended and it's what makes fail-closed a real choice.

### 7.3 Rubble rule (units at a destroyed node)
A unit standing on a node when that node is destroyed may leave via any link whose far end is alive, *regardless of* `routingUp`. Its distance row comes from a one-off Dijkstra from the dead source using those links for the first hop only. The row is cached in `rubbleCache` until the next routing recompute or node death.

### 7.4 Reachability, DNS, breach, darkness
- BFS from every alive `border` over `routingUp` links. Entering node `v` requires `v.alive`. Continuing *from* `v` requires `v.transit` and not (`v` is a fail-closed firewall with `fwOverloadedUntil > tick`).
- `dnsOnline = ∃ dns node alive && reachable`. If the layout contains DNS nodes and `!dnsOnline`, every hub is treated as unreachable this tick. A layout with hubs and no DNS fails validation.
- For each alive node: if unreachable, `unreachableTicks++` and `contiguousUnreachable++`. Otherwise `contiguousUnreachable = 0`. When `unreachableTicks ≥ breachTicks` and not yet breached, set `breached = true` and emit `breach`.
- Defenses (`ids`, `ratelimiter`) set `dark = contiguousUnreachable ≥ defenseDarkAfterTicks` and emit on change. Dark defenses don't act.

### 7.5 SPOF links (Amplifier targets)
After each routing recompute, for every `routingUp` link `L` in ascending id: temporarily remove `L`, BFS from alive borders (§7.4 rules, ignoring overload), and mark `L` as a SPOF if any alive node with weight > 0 that was reachable becomes unreachable. Cost is O(E·(V+E)), which is trivial at M0 sizes.

### 7.6 Target selection (at spawn and on every node arrival)
Candidates by profile:
- `any`: alive nodes with weight > 0.
- `firewall_then_any`: alive firewalls, or `any` if none are reachable.
- `spof_link`: links in `spofLinks` whose **committed load** (Σ loadParked of amps targeting or parked on it) is less than capacity. If none, all `routingUp` links with minimum capacity.

The candidate distance from the unit's node `u` is `dist[u][t]` for nodes, and `min(dist[u][a], dist[u][b])` over alive endpoints for links (the nearer endpoint becomes the *approach node*). Drop candidates with distance INF. **Prefer non-breached nodes.** If no non-breached candidate remains, fall back to breached ones. Pick the minimum `(distance, id)`.

There's no oscillation: costs are positive, and the distance to the nearest target strictly decreases with each hop.

### 7.7 Movement
- **forwarding / holding:** `wait--`. When it reaches 0, act at the current node (§7.8). Holding units with no route retry every `holdRetryTicks`.
- **moving:** `progress += speed`, minus `slowPct` if `slowedTick == tick − 1`. For an amp whose `targetLink` is this link: when `progress ≥ length/2`, set mode = `parked` (it stays until it dies or the link loses an endpoint, then it retargets). When `progress ≥ length`, the unit arrives at `to`. If `to` is dead, drop the unit. Otherwise handle arrival (§7.8).
- **Leaving a node** puts the unit at `{at:'link', from:u, to:n, progress:0}`. The rubble rule applies if `u` is dead.
- **World position for rendering and range:** `from + (to − from) × progress / length`, using integer division.

### 7.8 Node arrival & firewall logic
On arriving at (or acting at) node `u`:
1. Re-select the target (§7.6).
2. If `targetNode == u`, set mode = `attacking`.
3. If the target is a link and `u` is its approach node, move onto that link.
4. If `u` is a firewall and not the target, and this is the first act after arrival:
   - Record the entry in `fwEntries`. If entries in the last 10 ticks exceed `throughputPerSec`, set `fwOverloadedUntil = tick + overloadTicks` and emit `fwOverload`.
   - If overloaded with `failMode == 'closed'`, **or** the unit's class is in `deny` and the firewall isn't fail-open-overloaded: mode = `blocked` (it attacks the firewall), and set `revealed = true` (emit `fwReveal`).
   - Else if it's fail-open-overloaded, pass with no inspection.
   - Else inspect: the unit takes `inspectDmg × classMult`, and `wait = forwardDelayTicks + inspectDelayTicks`.
5. Otherwise, if `u` is transit and this is the first act after arrival, `wait = forwardDelayTicks`.
6. Then pick a next hop (§7.2). If there's none, mode = `holding`.
- **blocked:** each tick, deal damage to the firewall. Re-check the block condition every tick. When unblocked (overload over, or the firewall died and the rubble rule applies), resume at step 1.
- **attacking:** deal `dpsTick × (vsFirewallPct if the target is a firewall, else 100)/100` to the target each tick. When the target dies, retarget at the next act.

### 7.9 Defenses
- **IDS:** skip if dark or dead. `cooldown--`. When it reaches 0: keep the current target if it's alive and in range. Otherwise pick the in-range unit with minimum `(dist2, id)`. Deal `hitDmg × classMult`, emit `shot`, and set `cooldown = cooldownTicks`.
- **Rate Limiter:** skip if dark or dead. Every unit in range takes `auraDpsTick × classMult` and gets `slowedTick = tick` (slows don't stack).
- **Firewall:** no ranged attack. It acts through §7.8.
- Range test: `dist2(unitPos, nodeCenter) ≤ range²`.

### 7.10 Route Preview & Traceroute
`previewPaths(state, border)` replays §7.6 and §7.2 from the border for each profile (`any`, `firewall_then_any`, `spof_link`) without mutating state. It returns the node path and, where ECMP applies, every equal-cost branch (as a DAG). The client draws one colored path per profile.

`traceroute` returns the same thing for one profile and marks every firewall on the path as `revealed`. It's once per raid, during scout or attack.

### 7.11 Scoring
- `outageBp = idiv(10000 × Σ weight(offline), Σ weight(all))`, where offline means `!alive || breached`.
- SEV-3 when outageBp ≥ 5,000. SEV-2 when the NOC is offline. SEV-1 at 10,000.
- `RaidResult = { stars, outageBp, endReason, ticks, perDefense: {node, damageDealt, kills}[], perPayload: {kind, deployed, lost, damageDealt}[], breaches: {node, tick}[] }`.

---

## 8. Determinism, replays & tests
- **Rules:** integers only; iterate in ascending id; no `Map`/`Set` iteration over runtime-created keys except insertion-ordered ones built in id order; no floating point in state; no time, randomness or environment reads in `sim`.
- **Replay file:** `{ simVersion, balanceVersion, setup: RaidSetup, inputs: Input[], expectedHash }`. That's about 5–20 KB, saved to `localStorage` and exportable as JSON.
- **hashState:** FNV-1a 64-bit (via BigInt, at the end only) over a canonical integer serialization of nodes, links, units and stats.
- **Golden scenarios** (in `data/replays/golden/`):
  1. Ping squads vs IDS line
  2. SYN breaking a firewall
  3. Amp on a copper SPOF causing a hub breach after 10 s
  4. Amp killed by IDS, link recovers before breach
  5. ECMP split across two IDS zones
  6. Fail-closed overload with self-inflicted breach
  7. Fail-open swarm pass-through
  8. ACL deny-volumetric blocking pings
  9. DNS destroyed leading to all hubs breaching
  10. Border destroyed with the rubble rule
  11. Rate Limiter slow + damage stacking with IDS
  12. All borders lost
- **Unit tests:** Dijkstra with the transit rule, ECMP hop sets, convergence flap cancel, SPOF detection, reachability with a fail-closed firewall, the breach counter, target tie-breaks, `isqrt`, layout validation.
- **Invariants checked in debug builds:** HP never increases; no unit sits on a link with a dead `to` after cleanup; `routingUp` only changes on `changeAt`; `unreachableTicks` is monotonic.
- **Benchmark:** `pnpm bench` runs a 150-node, 300-unit scenario and fails CI if it takes more than 100 ms.

---

## 9. Client (desktop-first)

### 9.1 Modes
**Editor** → **Scout** (30 s, can be skipped in sandbox) → **Attack** → **Result** → **Replay**. A top bar switches between them. Preset bases and saved layouts load from a sidebar.

### 9.2 Editor
| Feature | Behavior |
|---|---|
| Grid | 44×44. Footprints snap to tiles. Overlap and out-of-bounds placements are refused with a red ghost |
| Palette | Node kinds with remaining counts (sandbox caps configurable, default Core-3-like: 3 borders, 6 routers, 4 firewalls, 2 IDS, 1 rate limiter, 4 hubs, 2 vaults, 1 DNS, 1 NOC) |
| Link tool (`L`) | Click node A, then node B. A live rubber band shows length vs tier max, and turns red if a port is full, the link is too long, or both ends are stubs. `Tab` cycles tier |
| Cost edit | Select a link, then scroll the mouse wheel or type 1–100. The cost label renders on the link midpoint |
| Firewall panel | ACL checkboxes limited to the slot count, fail-mode toggle |
| ECMP toggle | Global |
| Auto-Cable | §9.5 |
| Route Preview (`R`) | Click a border to draw a path per targeting profile, recomputed live as you edit |
| Validation | A side panel lists errors and warnings: unlinked node, port overflow, over-length link, stub–stub link, hubs without DNS, missing NOC/border, and **SPOF warnings** (links whose loss isolates weighted nodes, highlighted orange) |
| Undo/redo | `Ctrl+Z` / `Ctrl+Shift+Z` (command stack) |
| Save/load | `Ctrl+S` to localStorage. Import/export JSON |

### 9.3 Attack
- **Army bar** (budget 70 Gbps): pick squads before the raid. Hotkeys `1` Ping, `2` SYN, `3` Amp.
- Click a border to deploy the selected payload. `Shift+click` deploys 5. In sandbox, inputs are scheduled at `currentTick + 1` (M1 will use +2).
- `T`: free Traceroute (choose border, then profile).
- Sandbox only: `Space` pauses, `F` cycles 1×/2×/4× speed.
- The HUD shows the timer, outage % bar with 50% and 100% marks, SEV stars as they're earned, and remaining army.

### 9.4 Rendering (PixiJS)
| Element | Visual |
|---|---|
| Links | Width by tier. Color by `load/capacity`: green < 50%, amber < 100%, **red pulsing** when saturated. **Dashed gray** when `routingUp = false`. Animated dash flow when units are on the link |
| Nodes | Icon per kind. HP bar when damaged. **Breach ring** (arc filling with `unreachableTicks/100`, red when breached). Dark defenses desaturated. Firewall flashes on overload. Revealed ACL shown as chips |
| Units | Circle sized by housing, colored by class (Volumetric orange, Protocol yellow). Parked amps draw a "pressure" glow on their link |
| Shots | 2-frame tracer from IDS to target. Rate Limiter shows a soft aura ring while active |
| Toasts | `LINK R3–R7 SATURATED` · `HUB-2 BREACHED` · `ROUTING RECONVERGED` · `SEV-3` (with a large banner for SEV-1) |
| Interpolation | Render at 60 fps, lerping unit positions between the previous and current tick. The sim runs on a fixed 100 ms accumulator |

### 9.5 Auto-Cable (editor-only, need not be deterministic)
1. Transit nodes, sorted by angle around their centroid, form a ring. Link consecutive pairs if within Fiber range and ports allow. Otherwise skip the pair.
2. Link the NOC to its 2 nearest transit nodes not already linked.
3. Each stub links to the nearest transit node with a free port in range, preferring routers, then the NOC, then borders.
4. Leave unlinkable nodes flagged in Validation.

### 9.6 Result & replay
- **Result:** stars, outage %, end reason, per-defense and per-payload tables, and a breach timeline.
- **Replay:** scrubbable timeline (re-simulates from tick 0 to the scrub point, which is cheap), with speed controls and a "save as golden" button in dev builds.

### 9.7 Preset bases (`data/bases/`)
Each preset is designed to teach one lesson:
1. **Star**: hub and spoke, SPOF everywhere.
2. **Ring**: redundant but no mazing.
3. **Maze**: high-cost corridor past IDS, with an SLA warning on hubs.
4. **Fortress**: fail-closed firewall chokepoint.
5. **ECMP Split**: twin kill zones.

---

## 10. M0 playtest protocol
- **Testers:** 5–8, a mix of strategy gamers and network or IT people.
- **Session (~40 min):** 5 min guided intro, then attack Star / Ring / Maze, then build your own base from Auto-Cable (10 min), then a friend attacks it via a shared JSON file, then interview.
- **Instrumentation:** log every raid (replay file) plus editor actions (cost edits, ACL changes, Route Preview uses).

**Questions and pass thresholds:**
| # | Question | Pass |
|---|---|---|
| 1 | "Why did your amplifiers go to that link?" / "Why did the pings take that route?" | ≥ 80% explain it correctly |
| 2 | "Did changing a link cost do what you expected?" | ≥ 70% yes |
| 3 | Fun rating for attacking and for defending (1–5) | Each ≥ 3.5 |
| 4 | Distinct winning strategies observed | ≥ 2 |
| 5 | Did anyone find a degenerate base or attack? | Logged as a balance input, not pass/fail |

Record the results in `docs/design/STATUS.md`.

---

## 11. Task breakdown
Sizes: **S** ≈ 1 evening, **M** ≈ 2–3 evenings, **L** ≈ a week of evenings. The order respects dependencies.

| # | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| 1 | Monorepo scaffold (pnpm, TS strict, Vitest, ESLint bans, CI) | S | — | `pnpm test` passes in CI |
| 2 | `math.ts` (idiv, isqrt, pct, dist2) + balance zod schema + `m0.json` | S | 1 | Unit tests pass |
| 3 | Types + `validateLayout` (all §9.2 rules except SPOF) | M | 2 | Tests for each rule |
| 4 | Routing: Dijkstra with transit rule, next-hop derivation, ECMP | M | 3 | Golden-free unit tests |
| 5 | Reachability, DNS rule, breach, darkness, SPOF detection | M | 4 | Unit tests |
| 6 | `createRaid` / `step` skeleton with the full phase order + events | S | 5 | Empty raid runs 1,800 ticks |
| 7 | Units: spawn, targeting, movement, arrival, attacking, rubble rule, drops | L | 6 | Scenarios 1, 3, 10 |
| 8 | Link load, saturation, convergence scheduling | M | 7 | Scenarios 3, 4 |
| 9 | Firewalls: inspection, ACL, throughput, fail modes, reveal | M | 7 | Scenarios 2, 6, 7, 8 |
| 10 | IDS + Rate Limiter | S | 7 | Scenario 11 |
| 11 | Scoring, end conditions, RaidResult, hashState, `runToEnd` | S | 8–10 | Scenarios 9, 12 |
| 12 | Golden replay harness + benchmark | S | 11 | CI green, under 100 ms |
| 13 | Client shell: Vite + React + Pixi stage, camera pan/zoom, mode bar | M | 1 | Grid renders |
| 14 | Editor: place, move, delete, link tool, costs, firewall panel, undo, save/load | L | 3, 13 | Can author all presets |
| 15 | Route Preview + validation panel + SPOF highlight in the editor | M | 5, 14 | Live preview updates |
| 16 | Attack mode: army bar, deploy, fixed-step loop, interpolation, HUD, toasts | L | 11, 13 | Full raid is playable |
| 17 | Rendering polish: link load colors, saturation pulse, breach rings, tracers | M | 16 | Matches §9.4 |
| 18 | Traceroute + hidden ACLs in attack view | S | 16 | Reveal works |
| 19 | Result screen + replay scrubber + golden export | M | 16 | Replays reproduce |
| 20 | Auto-Cable + 5 preset bases | M | 14 | Presets load and are valid |
| 21 | Playtest build (static deploy to Cloudflare Pages) + logging export | S | 19, 20 | Shareable URL |
| 22 | *(Stretch)* Postmortem v0: root-cause text from breach and saturation events | M | 19 | One-paragraph report |

The critical path is 1 → 2 → 3 → 4 → 5 → 6 → 7 → (8, 9, 10) → 11 → 16 → 19 → 21. That's roughly 6–8 weeks of evenings for one developer. Tasks 13–15 can run in parallel with the sim work.

---

## 12. As-built notes (where the implementation differs from this spec)
| Area | Spec said | Built | Why |
|---|---|---|---|
| Tooling | pnpm, ESLint bans | **npm workspaces**. The purity rule is a test (`purity.test.ts`) plus a `types: []` tsconfig for `sim/src`, so `console`, timers and DOM don't typecheck there | pnpm wasn't installed. A test is a stronger guard than a lint rule |
| Golden replays | JSON files in `data/replays/golden/` | Scenario builders in `scenarios.test.ts` with **behavioral assertions** + vitest snapshot hashes | Each scenario checks *why* the outcome happens, not just that it's unchanged |
| Presets | `data/bases/*.json` | `packages/sim/src/content/presets.ts` | Typed and validated in CI |
| Targeting (§7.6) | `any` = nearest weighted node | `any` = nearest **service**. **Routers and firewalls are infrastructure** (targeted only once no service remains). **Borders last** | Playtest sweep: pings shredding 300 HP routers collapsed every base in seconds and erased the maze. Gives clear roles: Ping hits services, SYN breaks gates, Amplifier cuts links |
| Routing (§7.2) | All-pairs Dijkstra on each change | **Lazy per-source rows**. Next hops use the **destination's** row (costs and the transit rule are symmetric, so dist(o→d) = row(d)[o]) | Perf. Golden hashes are identical to the eager version |
| SPOF (§7.5) | Brute force O(E·(V+E)) | **Tarjan bridges** with a virtual super-source wired to all borders, plus single/multi-homed stubs. Brute force is kept as a test oracle (320 random failure patterns) | Perf |
| Army budget | Client-side | Also **enforced in `createRaid`** (throws over budget) | The server will need it anyway |
| `exhausted` end | — | Ends when the army is spent, all units are dead and no building is still on its cut-off clock: no alive weighted building is cut off and not yet breached, and no cable has a routing change pending (including one a building destroyed that same tick will cause). Until then the raid keeps running (and can still end `total` or `time`). `SIM_VERSION` `m0-sim-2` | First built as "ends immediately, breach clocks stop" (favored the defender). The HUD shows "cut off · 9s" countdowns, so stopping them was a lie, and waiting is always the right play, so the sim should not cut the wait short when the player has no squads left |
| Editor hotkeys | Mouse wheel edits link cost | Wheel = zoom. **`[` / `]`** edit cost (Shift ×10). `0`/Home re-fits the view | Wheel zoom is expected on desktop |
| Firewall throughput | 4/5/6 per s | **6/8/10** per s | One 5-ping squad shouldn't overload an L1 firewall on its own |

### Balance m0.2 (from automated sweeps, before human playtests)
Changes from m0.1: Ping HP 40 → **60**, DPS 8 → **16**. Rate Limiter vs Volumetric ×2 → **×1.5**.

A best-ingress, all-in attacker (4 plans × every border) gets **2★ on Ring, Maze, Fortress and ECMP Split, and 1★ on Star**. The winning plan differs per base (SYN+Ping, Amp+SYN+Ping, Ping all-in). Spread-out, unplanned attacks mostly get 0★. Star resists better than its "SPOF lesson" implies, because its defenses cluster around the NOC. Amplifiers still take 43% there. **This is a starting point for the §10 playtest, not a tuned balance.**
