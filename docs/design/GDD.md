# PEERING WAR — Game Design Document

**Version:** 0.5 (v0.4 after 3 critique → improve passes, plus the owner's decisions on Q1–Q5; see `ITERATIONS.md`, `STATUS.md`)
**Project type:** hobby project with no monetization. Desktop browser first.
**Status:** Design complete enough for prototype (M0) and vertical slice (M1). All numbers are first-pass balance targets that live in data tables and will be tuned with playtests and an economy sim.
**Companion docs:** `STATUS.md` (design status, decision log, open questions), `ITERATIONS.md` (critique history).

---

## 1. Vision & Pillars

### 1.1 Name & pitch
**PEERING WAR**: *Grow your own autonomous system from a two-router home lab into a global backbone. Defend it with real routing, firewalls and DDoS mitigation, then take rivals offline with floods, route hijacks and exploits.*

- **Why this name over "NULL ROUTE":** *peering* is the game's core social relationship. Peering with other players grows your economy, and peers can also be the people you go to war with. "Null Route" stays in the game as the late-game defensive ability (RTBH). It's a better ability name than a game name.
- **Player identity:** every player *is* an Autonomous System and is shown with an ASN from the private ranges (e.g. `AS64731`), never a real one.

### 1.2 Core pillars
1. **The protocol is the weapon.** Every networking concept in the game must pass the *Concept Test*. It needs (a) a player verb, (b) a counter, and (c) a visible on-screen effect. If a concept is only flavor text, it's cut.
2. **Topology is your defense.** There are no walls, only paths. Attack traffic follows *your* routing table, so your OSPF costs are your maze, your redundancy is your armor, and every single point of failure is a target.
3. **Readable chaos.** Every flow is visible. Every outcome can be explained: the attacker previews routes before deploying, and the defender gets an incident postmortem afterwards.
4. **Three minutes or three months.** A raid fits a coffee break. Growing your Core spans months.
5. **Peering is power (and politics).** Your income grows by interconnecting with other players. Alliances are Internet Exchanges, and wars are fought between them.

### 1.3 Target player fantasy
*"I'm the lead engineer of a scrappy ISP that grows into a Tier-1 backbone. I design the network, I keep it up during the attack, and when I'm ready I can knock a rival off the internet with a plan only someone who understands networks would come up with."*

Two audiences, one game:
- **Strategy players** (CoC/TD fans): they never need real networking knowledge. Every concept is taught in-game with Auto presets.
- **Network engineers / IT people**: real concepts behave close enough to reality that their expertise gives a real edge. Expect word-of-mouth from this group.

### 1.4 Session design
| Session | Length | What happens |
|---|---|---|
| Check-in | 1–3 min | Collect, queue upgrades (Engineers), request donations, read the defense postmortem |
| Raid session | 5–15 min | 2–4 raids (30 s scout + 90 s attack each) |
| War turn | 10–20 min | 1–2 deliberate war attacks with scouting and spectating IXP-mates |
| Base engineering | 10–30 min (optional) | Redesign topology, tune OSPF costs and ACLs, test against replays |
| Long arc | months | Core 1 → 10 in ~6–8 months for an engaged player at launch |

### 1.5 Win/loss & progression philosophy
- **Nothing is ever permanently destroyed.** Raids steal a capped share of resources and move Reputation. All buildings and links come back online instantly after a raid (the "post-incident restore").
- **Losing teaches.** Every defense produces a postmortem with a root cause and recommendations, so a loss reads as a lesson rather than a punishment.
- **The Core gates everything.** Building counts, max levels, payloads, ops and protocol research are all capped by Core level. Rushing the Core is allowed but punished through matchmaking (Network Weight, §5.5).
- **Knowledge is an advantage, never a requirement.** Every configurable system has an *Auto* preset that's competitive up to roughly mid-league. Hand-tuning wins at the top.

---

## 2. Core Loop

```
          ┌──────────── PRODUCE ────────────┐
          │ Customer Hubs → Credits          │
          │ Compute Clusters → Compute       │
          │ SOC + raids → Zero-Days          │
          └──────────────┬──────────────────┘
                         ▼
 ┌─ BUILD/UPGRADE ─┐   SPEND   ┌─ COMPILE ARMY ─┐
 │ Engineers work  │◄─────────►│ Payloads + Ops │
 │ change windows  │           └───────┬────────┘
 └───────┬─────────┘                   ▼
         ▼                      ┌──── RAID ────┐
   ┌─ DEFEND ─┐                 │ scout 30 s   │
   │ async AI │                 │ attack 90 s  │
   │ runs your│                 │ loot + Rep   │
   │ config   │                 └──────┬───────┘
   └────┬─────┘                        ▼
        ▼                     ┌─ SOCIAL LAYER ─┐
  POSTMORTEM → redesign       │ peer, donate,  │
  topology/ACL/costs          │ IXP wars       │
                              └────────────────┘
```

- **Minute loop:** scout → preview routes → deploy in waves → react with Ops → result.
- **Session loop:** collect → upgrade → raid ×N → spend loot.
- **Day loop:** 3 daily Shift tasks, donations, a war attack, shield management.
- **Week loop:** a weekly event (§9), IXP war cycle, research completions.
- **Season loop (4 weeks):** league reset, Season Track (free cosmetics), Exchange League (alliance league).

---

## 3. Resources & Economy

### 3.1 Resource table
| Resource | Role (CoC analog) | Generated by | Spent on | Stored in | Raidable |
|---|---|---|---|---|---|
| **Credits (₵)** | Gold | Customer Hubs (limited by transit capacity), raids, wars | Buildings, defenses, links, matchmaking search | Credit Vaults | Yes |
| **Compute (CU)** | Elixir | Compute Clusters, raids, wars | Payloads, payload/op research, offense buildings, protocol research | Compute Pools | Yes |
| **Zero-Days (ZD)** | Dark Elixir (Core 7+) | SOC trickle, raids, wars | Zero-Day payloads, heroes, late research | Zero-Day Cache | Yes (capped) |
| **Reputation (Rep)** | Trophies | Winning raids/defenses | — (matchmaking, league, loot bonus) | — | Transfers on raid |
| **Engineers** | Builders | 2 at start, +1 at Core 4, 7 and 9 (max 5) | Concurrent upgrades ("change windows") | — | — |
| **Transit Capacity (Gbps)** | *(new)* | Border Routers, IXP route server, bilateral peers | Not spent. Caps Credit income | — | — |

*Decision: Power was cut as a fifth resource (see ITERATIONS pass 1). Link isolation already gives us "cut the supply line" gameplay without a separate system.*

### 3.2 Credits: the ISP business model
Each Customer Hub generates **Demand** (Gbps of subscriber traffic). Your network can only bill traffic it can carry to the internet:

```
Served      = min(Σ Hub Demand, Transit Capacity)
Credits/h   = Served × 1,250 ₵/Gbps/h × SLA multiplier (per hub, §3.8) × League bonus
Transit Cap = Σ Border transit capacity × (1 + 0.10 if in an IXP + 0.04 × active bilateral peers [max 5])
```

- **Tuning rule:** at every Core level, max Hub Demand ≈ **1.3×** base Border capacity. A solo player runs at about 77% utilization. A fully social player (IXP plus 5 peers, +30%) reaches 100%. **Being social is worth about +30% passive income**: big enough to matter, small enough that solo play still works.
- Hubs also need an online **DNS Server** to produce (§4.5). Outside raids, this is a layout-validity check.
- The UI shows a big **utilization meter** on the NOC, which makes "buy more capacity or peer up" an obvious decision.
- **Abstraction note:** subscriber traffic is an economic quantity only. It is *not* simulated as Load on internal links (only attack traffic is). Example check: Core 1 has 2 Hubs × 0.33 Gbps = 0.66 Gbps demand and 2 Borders × 0.25 Gbps = 0.5 Gbps capacity (ratio 1.3), so 0.5 × 1,250 ≈ 600 ₵/h. Core 10 has 8 Hubs × 5.5 = 44 Gbps demand, fully served when social, so ≈ 55k ₵/h.

### 3.3 Compute
Compute Clusters produce CU at a flat rate per level, with no capacity gating. Compute is the *offense and research* currency, so separating it from Credits stops defense spending from starving offense (the same reason CoC splits gold and elixir).

### 3.4 Zero-Days
- They unlock at Core 7 with the SOC, which produces 2/h at SOC L1 and 30/h at L6.
- About 60% of Zero-Day income should come from raids and wars, so they reward active PvP.
- Raid loot is 5% of the defender's cache, capped at 2,000 per raid.

### 3.5 No monetization (decided)
- This is a hobby project: **no premium currency, no store, no paid pass.** (The v0.4 "Dark Fiber" currency was removed.)
- Timers exist only for **pacing and anticipation**. They're roughly 40% shorter than v0.4 (§3.10), and there are no speedups.
- Engineers unlock for free at Core milestones (§3.1). Cosmetics are earned through achievements, the Season Track and wars.

### 3.6 Engineers (change windows)
- Each upgrade occupies one Engineer for its duration.
- **A building under upgrade is in a maintenance window.** It's offline for defense (defenses don't fire, storages still hold loot) and is shown with an orange "MAINT" tag in scouting. This is the real-world tension of change management.
- Links and routers under upgrade keep forwarding (hitless upgrade). Players are allowed some mercy here.

### 3.7 Storage, loot & protection
| Loot source | Lootable share | Notes |
|---|---|---|
| Storage contents | 16% (Core 1–6), 12% (Core 7–8), 10% (Core 9–10) | Per-storage cap = 25% of that storage's max capacity |
| Producer buffers (uncollected) | 50% | Encourages logging in to collect |
| NOC built-in storage | 4% | NOC holds a small protected reserve of every resource |
| Zero-Day Cache | 5% | Cap 2,000 per raid |

- **Loot is awarded proportionally to damage dealt** to the storage or producer, so a partial hit gives partial loot.
- **Core-difference modifier** (attacker Core − defender Core): 0 → 100%, +1 → 90%, +2 → 50%, +3 → 25%, +4 or more → 5%.
- **League win bonus:** a flat bonus per league tier for a raid of SEV-3 or better (Copper 2k ₵/CU up to Root 400k ₵/CU + 2k ZD).

### 3.8 SLA latency tax (the anti-maze rule)
Customers hate latency. For each Customer Hub:
```
pathCost = OSPF cost of the hub's best path to the nearest Border Router
SLA mult = 1.0                                   if pathCost ≤ 40
         = max(0.6, 1 − 0.01 × (pathCost − 40))  otherwise
```
Link costs are symmetric, so the maze an attacker walks toward your Hubs is the same path your customers' traffic uses. **Defending Hubs with long mazes costs real income.** Storages and the NOC have no SLA, so hiding vaults deep is free, much like CoC's core-storage design. The base editor shows each Hub's SLA multiplier live.

### 3.9 Economy bottlenecks by stage
| Stage | Primary bottleneck | Player solution |
|---|---|---|
| Core 1–3 | Engineer time | Short upgrades, frequent check-ins |
| Core 4–6 | Credits (defense costs rise steeply) | Raiding plus first peering and an IXP |
| Core 7–8 | Transit Capacity and Zero-Days | Border upgrades, 5 peers, war participation |
| Core 9–10 | Engineer time again (multi-day upgrades) | Engineers #4–5 (Core 7 and 9), Patch Tuesday events, research planning |

### 3.10 Progression economy table (launch content)
| Core | Upgrade cost (₵) | Upgrade time | Passive ₵/h (maxed) | Typical raid loot (₵ + CU each) | Max storage (₵) |
|---|---|---|---|---|---|
| 1 | — | — | 600 | 2k | 3k |
| 2 | 1,000 | 5 min | 1,500 | 6k | 10k |
| 3 | 4,000 | 30 min | 3,000 | 15k | 30k |
| 4 | 25,000 | 2 h | 6,000 | 40k | 120k |
| 5 | 150,000 | 8 h | 10,000 | 90k | 400k |
| 6 | 500,000 | 16 h | 16,000 | 160k | 900k |
| 7 | 1.2M | 1 d | 24,000 | 280k | 1.8M |
| 8 | 2.5M | 2 d | 32,000 | 450k | 3M |
| 9 | 4M | 3 d | 42,000 | 650k | 4.5M |
| 10 | 6M | 4 d | 55,000 | 900k | 6M |

Target split for an engaged player at Core 7 and above: about **35% passive, 55% raids, 10% wars and events.**

---

## 4. Buildings & Infrastructure

### 4.1 The base is a graph
- **Map:** a 44×44 tile field. Each building is a **node** with a footprint (2×2 standard, 3×3 large, 4×4 NOC).
- **Links** are cables the player draws between node **ports**. A link's length is measured in tiles and limited by its tier. Links never block placement, and crossing is cosmetic.
- **Ports** limit connectivity, so a full mesh is impossible by design.
- **Transit-capable nodes** forward traffic: Routers, Border Routers, Firewalls, the NOC and Scrubbing Centers. **Stub nodes** (everything else) terminate traffic and never forward it.
- **Dual-homing:** stub nodes have 1 port at L1–4 and 2 ports from L5. Dual-homing a building onto two routers protects it from single link cuts.
- **Validity:** every building must be linked into the graph to function. An unlinked building produces nothing and shows a red cable icon. An **Auto-Cable** button builds a sensible ring-plus-spurs layout for new players.

### 4.2 Link tiers
| Tier | Unlock | Max length | Capacity | Default OSPF cost | Cost to lay |
|---|---|---|---|---|---|
| Copper | Core 1 | 6 tiles | 2 Gbps | 10 | 50 ₵/tile |
| Fiber | Core 3 | 14 tiles | 10 Gbps | 4 | 400 ₵/tile |
| DWDM | Core 8 | 30 tiles | 40 Gbps | 1 | 5,000 ₵/tile |

Research **LAG** (Core 5) gives +50% capacity on all links (Link Aggregation). Player-set OSPF costs are integers from 1 to 100 (Core 3+).

### 4.3 Building catalog
**Core & control**
| Building | Unlock | Type | Role |
|---|---|---|---|
| **NOC (Core)** | 1 | Transit, 4×4, 4–8 ports | Town Hall. Very high HP and worth a star. Required for automated defenses (Null Route, Flowspec). Holds a small protected reserve. |
| **Border Router** | 1 | Transit, 3×3, 4 internal ports + 1 external | An **ingress point** for attackers and an **anchor of reachability** (§4.5). Provides Transit Capacity (0.25 Gbps at L1 → 5.6 Gbps at max). |
| **Router** | 1 | Transit, 2×2, 4→12 ports | The building block of topology. Per-link OSPF cost config. Cheap, low HP. |
| **Lab** | 2 | Stub | Payload, Op and Protocol research (§5.3). |
| **IXP Port** | 3 | Stub | Alliance building: donations, route-server bonus, Shared Mitigation aura on defense (§7.9). |
| **DNS Server** | 3 | Stub | Customer Hubs depend on it (§4.5). Max 1 (C3), 2 (C5), 3 (C9, Anycast). |
| **SOC** | 7 | Stub, 3×3 | Generates Zero-Days and houses heroes (Operators). |

**Economy**
| Building | Unlock | Role |
|---|---|---|
| **Customer Hub** | 1 | Generates Demand (0.25 Gbps at L1 → 5.5 Gbps at max), turned into Credits. Holds an uncollected buffer. |
| **Compute Cluster** | 1 | Generates Compute (150/h at L1 → 3,000/h at L10). |
| **Credit Vault / Compute Pool** | 1 | Storage. |
| **Zero-Day Cache** | 7 | Storage. |

**Offense production**
| Building | Unlock | Role |
|---|---|---|
| **Payload Compiler** | 1 | Trains payloads (barracks). Count 1 → 2 (C4) → 3 (C7, ZD compiler). |
| **Staging Server** | 1 | Army capacity, measured in Gbps of attack capacity (§5.1). |
| **Exploit Workshop** | 4 | Crafts Ops (spells). Op capacity 2 (C4) → 11 (C10). |

**Defenses and traps:** see §6.5–6.6.

### 4.4 Service weight (what an "outage" means)
Outage % is weighted by service importance, not building count:

| Weight | Buildings |
|---|---|
| 10 | NOC |
| 6 | Border Router |
| 4 | Storages, DNS Server, SOC |
| 3 | Customer Hub |
| 2 | Compute Cluster, all defenses, Lab, Compiler, Staging, Workshop, IXP Port |
| 1 | Router |
| 0 | Links, traps, decor |

`Outage % = Σ weight(offline nodes) / Σ weight(all nodes)`

### 4.5 Offline: the one rule
> **A node is OFFLINE if it is destroyed, or if it has accumulated ≥ 10 s of being *unreachable* (an "SLA breach"). Once breached, it counts as offline for scoring for the rest of the raid.**

- **Unreachable** means there's no path over *up* links from the node to any live Border Router (computed every tick by BFS).
- **Customer Hubs** also count as unreachable while *no* DNS Server is online ("it's always DNS").
- **Isolated defenses** lose their management plane. They keep firing for 3 s, then go dark until reconnected.
- **Automated defenses** (Null Route, Flowspec) require the NOC to be online.
- The breach clock is cumulative and never resets, so it can't be scumbed by link flapping. The UI shows a draining timer ring on threatened nodes.

*Why: one unified rule makes redundancy, SPOFs, DNS dependency and the "flood the link" strategy all fall out of the same mechanic. The 10-second requirement means isolation has to be sustained, so a one-off cable cut isn't a cheap win (see ITERATIONS pass 1).*

---

## 5. Progression

### 5.1 Core levels (launch: 1–10; 11–12 are post-launch)
| Core | Title | Key unlocks | Borders | Routers | Army (Gbps) |
|---|---|---|---|---|---|
| 1 | Home Lab | NOC, Router, Border ×2, Hub, Compute, storages, Compiler, Staging, Firewall, IDS · **Ping Flood** · Copper · free Traceroute | 2 | 3 | 20 |
| 2 | SOHO | Lab, Honeypot, ACL editing (presets) · **SYN Flood** · research: uRPF | 2 | 4 | 30 |
| 3 | Small ISP | Fiber, DNS Server, IXP Port (alliances + peering), DPI Engine · **Amplifier** · research: Traffic Engineering I (OSPF costs + ECMP), SYN Cookies | 3 | 6 | 70 |
| 4 | Regional ISP | Exploit Workshop (Port Scan, Zero-Day Exploit), Rate Limiter, Tarpit, 2nd Compiler, 3rd Engineer · **HTTP Flood** · research: BFD | 3 | 8 | 100 |
| 5 | Metro Carrier | WAF, dual-homing, fail-open/closed toggle, 2nd DNS · **Frag Storm, Slowloris** · Op: DNS Amp Burst · research: TLS Inspection, LAG | 4 | 10 | 135 |
| 6 | Tier-3 Carrier | Scrubbing Center, RPKI Validator · **Worm** · Op: BGP Hijack · research: RPKI | 4 | 12 | 165 |
| 7 | Tier-2 Carrier | 4th Engineer, SOC, Zero-Day Cache, Sinkhole, hero **ROOT**, ZD Compiler · **Exfiltrator** · Op: LSA Injection · research: OSPF Auth + CoPP | 5 | 14 | 200 |
| 8 | National Carrier | DWDM, Null Route Controller, hero **GHOST** · **Ransomware** (ZD) · Op: Obfuscation · research: BGP Communities, RTBH | 5 | 16 | 220 |
| 9 | Tier-1 | 5th Engineer, Flowspec Controller, 3rd DNS (Anycast) · **Botnet** (ZD) · research: Flowspec, Anycast | 6 | 18 | 240 |
| 10 | Global Backbone | Path Computation Element (MPLS-TE) · **APT** (ZD) · Op: Burst · research: MPLS-TE | 6 | 20 | 260 |
| 11* | Hyperscaler | Segment Routing, 3rd hero, IPv6 dual-stack (see §11.3) | 6 | 22 | 280 |
| 12* | Internet Core | Prestige track, cosmetics | 6 | 24 | 300 |

### 5.2 Building counts by Core (launch)
| Building \ Core | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Customer Hub | 2 | 3 | 4 | 5 | 6 | 6 | 7 | 7 | 8 | 8 |
| Compute Cluster | 1 | 2 | 3 | 4 | 5 | 6 | 6 | 7 | 7 | 8 |
| Vault / Pool (each) | 1 | 1 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 |
| Firewall | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 10 |
| IDS Sensor | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 | 6 |
| DPI Engine | – | – | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 |
| Rate Limiter | – | – | – | 1 | 1 | 2 | 2 | 2 | 3 | 3 |
| WAF | – | – | – | – | 1 | 1 | 2 | 2 | 3 | 3 |
| Scrubbing Center | – | – | – | – | – | 1 | 1 | 1 | 2 | 2 |
| Honeypot | – | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 |
| Tarpit | – | – | – | 1 | 2 | 2 | 3 | 3 | 4 | 4 |
| Sinkhole | – | – | – | – | – | – | 1 | 2 | 2 | 3 |

**Max levels:** every building has `maxLevelByCore[]` in data. Rule of thumb: defenses gain +1–2 levels per Core and economy buildings +1. Stat scaling defaults to **HP +12% per level and DPS +10% per level**, with exceptions noted per building.

### 5.3 Lab research tracks
1. **Payload research.** Levels for each payload (+10% HP and DPS per level, some get special unlocks). Costs Compute, or Zero-Days for ZD payloads.
2. **Op research.** Levels for each Op (radius, duration, magnitude).
3. **Protocol Tech (defensive).** This is what makes the game unique: real protocols as global upgrades.

| Protocol Tech | Core | Levels | Effect |
|---|---|---|---|
| uRPF | 2 | 3 | Spoofed units (Amplifier, Botnet minis, DNS Amp) lose 10/18/25% max HP on ingress |
| Traffic Engineering I | 3 | 1 | Unlocks per-link OSPF cost editing and the ECMP toggle |
| SYN Cookies | 3 | 3 | SYN Flood bonus vs Firewalls ×5 → ×4/×3/×2 |
| BFD | 4 | 3 | Convergence delay 2.0 s → 1.5/1.0/0.5 s |
| TLS Inspection | 5 | 3 | IDS/DPI can target Encrypted units at 50/75/100% damage, but DPI fire rate drops 15% (tradeoff) |
| LAG | 5 | 2 | Link capacity +25/+50% |
| RPKI | 6 | 3 | RPKI Validator radius 8/10/12 |
| OSPF Auth + CoPP | 7 | 3 | LSA Injection duration −33/−50/−66%. The NOC's links are immune at L3 |
| BGP Communities | 8 | 2 | Inbound TE: set Border weights for BGP-distributed units. L2 adds a "scrub" community that forces Volumetric units entering a tagged Border through a Scrubbing Center first |
| RTBH | 8 | 3 | Null Route Controller charges 1/2/3 |
| Flowspec | 9 | 3 | Flowspec filter strength and duration |
| Anycast | 9 | 1 | 3rd DNS. Hubs stay up while *any* DNS lives (already true), and each DNS gets +30% HP |
| MPLS-TE | 10 | 3 | 1/2/3 explicit TE policies (§8.2) |

**Offense Tech** (a small symmetric arms race):
| Tech | Core | Effect |
|---|---|---|
| Reflection Tuning | 6 | Amplifier link Load +15/+30% |
| Polymorphism | 9 | Flowspec filters affect your units 25/50% less |

### 5.4 Upgrade time curve
- Building upgrades run from 1 min (L1→2) to about 4 days (max level at Core 10).
- Core upgrades are listed in §3.10.
- **Target time-to-max at launch content:** about 6–8 months for an engaged player. With no monetization, timers are pacing only and never friction to sell around. This will be validated by a headless economy sim (M1 deliverable).

### 5.5 Network Weight (anti-rush)
`NetworkWeight = Σ(upgrade cost of every building and research level owned) + offense multiplier`. Matchmaking uses Rep first, then filters by Weight within ±20%. A rushed Core with weak defenses gets matched by its Weight (fair to attackers) but loots at its Core level (the rusher gets punished, not the attackers).

### 5.6 Progressive disclosure (onboarding)
| Core | New knob exposed | Auto preset |
|---|---|---|
| 1 | Placement + Auto-Cable | Ring + spurs |
| 2 | ACL rules (choose from 4 presets) | "Block the common stuff" |
| 3 | OSPF costs, ECMP, **Route Preview** | Cost by link tier |
| 5 | Fail-open/closed, dual-homing | Fail-closed on inner firewalls, open on edge |
| 8 | BGP communities / Border weights | Equal weights |
| 10 | MPLS-TE policies | None (optional power tool) |

Each new knob comes with a 60-second interactive **Lab Track** mission (§7.11) that teaches it using the real term and a plain-language explanation.

---

## 6. Combat & Defense

### 6.1 Simulation model
- **Server-authoritative and deterministic:** 10 ticks/s, 900 ticks per 90 s raid. Integer fixed-point math only, a seeded PRNG, and stable iteration order (by entity id).
- Units exist **on the graph**: either at a node or at a fractional position along a link. Movement speed is in tiles/s along link length. Passing through a transit node takes 0.2 s (forwarding delay).
- **Defense range** is a radius in tiles from the node center. It covers any unit on a link segment or node inside that radius.
- The routing table is recomputed (Dijkstra, ≤ 150 nodes) only on topology change. Units do **destination-based next-hop lookups**, which is how real forwarding works.

### 6.2 Attack classes (damage types)
Every payload belongs to one class, grounded in where it hits the stack:

| Class | Real-world basis | Hard counters |
|---|---|---|
| **Volumetric** (L3) | Floods, amplification, botnets | Scrubbing Center, Rate Limiter, uRPF, capacity/LAG, Null Route |
| **Protocol** (L4) | SYN floods, fragmentation | Firewall + SYN Cookies, Rate Limiter, IDS |
| **Application** (L7) | HTTP floods, slow-request attacks | WAF, DPI |
| **Intrusion** | Exploits, worms, exfiltration | IDS, DPI, segmentation (Firewalls), Honeypots, Sinkhole |
| *Encrypted* (modifier) | TLS-wrapped traffic | Invisible to IDS/DPI unless TLS Inspection. Firewall ACL "deny Encrypted" |

**Defense effectiveness multipliers:**
| Defense \ Class | Volumetric | Protocol | Application | Intrusion |
|---|---|---|---|---|
| Firewall (inspection) | ×0.5 | ×1.5 | ×1.0 | ×1.0 |
| IDS Sensor | ×0.75 | ×1.0 | ×1.0 | ×1.5 |
| DPI Engine | ×0.5 | ×1.0 | ×1.5 | ×1.25 |
| Rate Limiter (aura dmg) | ×2.0 | ×1.5 | ×0.5 | ×0.25 |
| WAF | ×0.25 | ×0.5 | ×2.0 | ×0.75 |
| Scrubbing Center | ×3.0 | ×0.5 | ×0 | ×0 |

### 6.3 The central rule: attack traffic follows the defender's routing
1. The attacker deploys a payload at an **ingress** (a live Border Router), or via an Op that creates one (BGP Hijack).
2. On spawn and on reaching each node, the unit selects the **valid target with the lowest path cost** from its position, using the *defender's* OSPF costs. Ties are broken by node id.
3. It moves along the defender's **shortest path**. With **ECMP** (equal-cost multipath), units round-robin across equal next hops per node.
4. If a link on its path goes down, the unit **holds** at its current node for the **convergence delay** (2.0 s, lowered by BFD), then follows the new routes.

> Your routing table *is* your maze. Raise costs to drag attackers past your IDS line, use ECMP to split a swarm across two kill zones, but remember the SLA tax (§3.8) on your Hubs' paths.

**Route Preview** (a "show ip route" overlay) is available in the base editor and during scouting. Tap an ingress to see the predicted path to the nearest target of each targeting type. Attackers see OSPF costs, because topology is visible (LSAs are flooded). **They don't see** ACL rules, traps, MPLS-TE policies, BGP communities or fail modes unless they're revealed.

### 6.4 Firewalls: gates, not walls
- Firewalls are **transit nodes**. Traffic routed through them is inspected: each permitted unit takes the inspection hit (15 dmg at L1) and a 0.3 s delay.
- **ACL rule slots (TCAM):** 1 at L1 → 6 at L10. Each slot is `DENY <Volumetric | Protocol | Application | Intrusion | Encrypted>`. A denied unit stops at the firewall and attacks it until it's destroyed. If the firewall dies, its links go down, causing reconvergence.
- **Throughput:** 4 units/s at L1 → 12 units/s at L10. Exceeding it for 1 s **overloads** the firewall for 3 s:
  - **Fail-Closed:** drops *everything*. All units stop and attack it, *and* nodes whose only path to a Border goes through it count as unreachable (the breach clock runs). It's safer against intrusions but risks self-inflicted outage.
  - **Fail-Open:** passes everything with no inspection or ACL. It keeps you online but lets the swarm through.
- Since firewalls are limited (2–10), placement plus routing decides which flows they see. *Segmentation:* Worm lateral-movement damage never crosses a firewall.

### 6.5 Defense catalog (L1 stats)
| Defense | Core | Footprint | HP | Range | Damage | Behavior |
|---|---|---|---|---|---|---|
| **Firewall** | 1 | 2×2 transit, 4 ports | 600 | inline | 15/unit inspection | ACL slots, throughput, fail mode (§6.4) |
| **IDS Sensor** | 1 | 2×2 stub | 400 | 6 | 20 DPS single-target, 1 hit/s | All-rounder. Can't see Encrypted |
| **DPI Engine** | 3 | 2×2 stub | 700 | 4 | 60 per hit, 0.5 hits/s | Heavy single-target. Can't see Encrypted |
| **Rate Limiter** | 4 | 2×2 stub | 500 | 5 | 6 DPS aura (all units in range) | All units in range −40% speed (policing) |
| **WAF** | 5 | 2×2 stub | 600 | 5 | 35 per hit, 1/s, 1.5-tile splash | L7 specialist |
| **Scrubbing Center** | 6 | 3×3 transit, 6 ports | 1,800 | 6 | 25 DPS aura (Volumetric only) | Volumetric units *traversing* it lose 40% max HP once |
| **RPKI Validator** | 6 | 2×2 stub | 500 | 8 (passive) | — | BGP Hijacks targeting nodes in range are rejected (ROV invalid) |
| **Null Route Controller** | 8 | 2×2 stub | 800 | 8 (protects) | — | **NULL ROUTE (RTBH):** see below |
| **Flowspec Controller** | 9 | 2×2 stub | 800 | global | — | Adaptive filters: see below |
| **Path Computation Element** | 10 | 2×2 stub | 900 | — | — | Enables MPLS-TE policies. If destroyed, TE policies collapse to OSPF after convergence |

**NULL ROUTE (RTBH)** is the signature defense. When attacking payloads with total housing ≥ 25 Gbps (L1) are *targeting or attacking* one protected node, the controller blackholes that node for 8 s. **Every unit targeting or at that node is dropped (destroyed).** The node itself counts as unreachable for those 8 s, which counts toward its 10 s breach clock. It has 1–3 charges (RTBH research) and requires the NOC to be online.
*Design intent:* you sacrifice availability to kill the attack, exactly the real-world tradeoff. A node blackholed twice is breached.

**Flowspec** reacts once defenses have killed 6 units of the same payload type. For 12 s, that type takes +50% damage from all defenses and moves 30% slower across the whole base. It has a 20 s cooldown per type and requires the NOC to be online.

### 6.6 Traps (hidden until triggered or scanned)
| Trap | Core | Placed on | Effect |
|---|---|---|---|
| **Honeypot** | 2 | Map (stub, linked) | Shows as a Customer Hub when scouting. Economy-targeting units go for it. On the first hit it **tags** every unit within 3 tiles: tagged units take +25% damage for the rest of the raid. It has 1,200 HP and service weight 0 |
| **Tarpit** | 4 | A link | The first 6 Gbps of units to cross are held for 4 s |
| **Sinkhole** | 7 | A transit node | When ≥ 5 units are within 2 tiles, deals 400 AoE once |

### 6.7 Link flooding, convergence & isolation
- A link's **Load** is the sum of the Load stat of Volumetric units *on* it. Amplifiers park on a link. Ping Floods and Botnet minis add Load only while traversing.
- **Load ≥ Capacity → the link is Saturated.** After the convergence delay it's treated as **down** for routing and reachability. When Load drops below capacity (flooders killed), it comes back up after the convergence delay.
- This is the whole DDoS fantasy: **you don't need to destroy a building to take it offline.** Flood the links around it for 10 s and it's breached. The defender's answer is to kill the flooders, add capacity, build redundancy, or route floods into scrubbing.
- **Amplifier targeting:** the nearest **bridge link** (a single point of failure, i.e. a cut-edge whose removal disconnects service weight) by path cost. If no bridge exists, the nearest lowest-capacity link. Players learn "SPOF" by being punished for it.

### 6.8 Heroes ("Operators")
They defend at home and can join attacks. They're upgraded with Zero-Days and need resting time after use (CoC-style regen).

| Hero | Core | Stats (L1) | Passive (home defense) | Active ability (on attack) |
|---|---|---|---|---|
| **ROOT** (the network architect) | 7 | HP 1,500, DPS 40, speed 2.0 | Patrols links within 8 tiles of the NOC. **Hot Standby:** once per raid, clears all flood Load from one saturated link for 6 s | **Change Freeze:** defenses within 5 tiles lose target lock and pause 3 s |
| **GHOST** (the red teamer) | 8 | HP 900, DPS 70, speed 3.0 | Stealth sentry near storages. Ambushes the first Intrusion unit it sees | **Pivot:** teleports to any node within 3 hops of its position |

### 6.9 Defense counter matrix (verified: every payload has ≥ 2 counters)
| Payload | Primary counters | Secondary |
|---|---|---|
| Ping Flood | Rate Limiter, Sinkhole | WAF splash, IDS, ECMP split into kill zones |
| SYN Flood | SYN Cookies, IDS | Rate Limiter |
| Amplifier | Scrubbing, uRPF, redundancy | Rate Limiter, ROOT Hot Standby |
| HTTP Flood | WAF, DPI | Honeypot decoy |
| Frag Storm | IDS, DPI (no ACL bypass vs aura/ranged) | Tarpit |
| Slowloris | WAF, DPI (from out of range) | Overlapping coverage |
| Worm | Firewall segmentation, IDS | Sinkhole |
| Exfiltrator | TLS Inspection, ACL deny Encrypted | Honeypot tag, GHOST |
| Ransomware | DPI, IDS concentration near storage | Null Route |
| Botnet | BGP Communities + Scrubbing, Null Route | Rate Limiter, uRPF |
| APT | Flowspec (after reveal), DPI | Honeypot tag |

---

## 7. Offense & Multiplayer

### 7.1 Raid structure
1. **Search:** costs 50 × Core² ₵. Shows a scouting snapshot. Skip as many times as you like (each skip costs a search fee).
2. **Scout (30 s, timer starts on entry):** topology, building types and levels, OSPF costs, MAINT tags. Includes Route Preview and **one free Traceroute** per raid, which reveals every hidden trap and ACL on one ingress→target path. That gives attackers agency from Core 1.
3. **Attack (90 s):** deploy payloads at live Border Routers, cast Ops, trigger hero abilities. It ends at the time limit, at 100% outage, or when every unit is dead and nothing is left to deploy.
4. **Result:** SEV rating, outage %, loot, Rep, replay link.

### 7.2 Payload roster (launch: 8 standard + 3 Zero-Day)
Housing is in Gbps of attack capacity. Load applies to Volumetric units only.

| Payload | Core | Class | Housing | HP | DPS | Speed | Targets | Special |
|---|---|---|---|---|---|---|---|---|
| **Ping Flood** | 1 | Volumetric | 1 | 40 | 8 | 3.0 | Nearest **service** | Load 0.5 while traversing. Deployed in squads of 5. Routers and firewalls are infrastructure: general units only target them once no services remain (M0 finding) |
| **SYN Flood** | 2 | Protocol | 2 | 60 | 6 | 2.5 | Firewalls first | ×5 dmg vs Firewalls (state-table exhaustion). The "gate breaker" |
| **Amplifier** | 3 | Volumetric, spoofed | 5 | 400 | 0 | 1.5 | SPOF / weakest links | Parks on the link with Load 3. The "link breaker" |
| **HTTP Flood** | 4 | Application | 2 | 70 | 14 | 2.5 | Hubs, DNS, storages | ×2 vs Hubs and DNS |
| **Frag Storm** | 5 | Protocol | 4 | 180 | 20 | 3.0 | Defenses | **Evasion:** ignores ACL denies and fail-closed blocking |
| **Slowloris** | 5 | Application | 3 | 220 | 0 | 1.2 | Nearest defense | Attaches: target defense fire rate −60% (max 2 attached) |
| **Worm** | 6 | Intrusion | 6 | 150 | 30 | 2.0 | Nearest any | **Lateral movement:** 40% of each hit splashes to directly linked nodes, but never across a Firewall |
| **Exfiltrator** | 7 | Intrusion, Encrypted | 4 | 120 | 25 | 2.2 | Storages | Loot ×1.5 from storages it damages |
| **Ransomware** (ZD) | 8 | Intrusion | 15 | 900 | 60 | 1.8 | Storages, then NOC | Destroying a storage gives +25% bonus loot from it |
| **Botnet** (ZD) | 9 | Volumetric, spoofed | 20 | 25 × 80 | 25 × 4 | 3.0 | Nearest any | Deployed to "the Internet". Its 25 minis arrive across Borders per the **defender's** BGP weights. Load 1 each |
| **APT** (ZD) | 10 | Intrusion | 25 | 1,500 | 50 | 1.6 | NOC, then highest weight | **Dwell:** invisible to defenses until its first attack |

### 7.3 Ops (spells), crafted in the Exploit Workshop
| Op | Core | Slots | Effect (L1) | Counter |
|---|---|---|---|---|
| **Port Scan** | 4 | 1 | Reveals traps, ACLs and fail modes in a 7-tile radius | — |
| **Zero-Day Exploit** | 4 | 2 | Disables defenses in a 3-tile radius for 5 s | Spread-out defenses |
| **DNS Amp Burst** | 5 | 2 | 300 dmg to nodes in a 3-tile radius, +4 Gbps Load on links in radius for 6 s | uRPF (−damage), LAG |
| **BGP Hijack** | 6 | 2 | Pick a Hub, DNS or storage node: it becomes an **ingress** for 15 s | RPKI Validator coverage (Op fails, slots consumed) |
| **LSA Injection** | 7 | 2 | Pick a link: set its cost to 1 or 100 for 12 s (reroute the maze) | OSPF Auth + CoPP |
| **Obfuscation** | 8 | 1 | Units in a 3-tile radius are "masked" for 8 s: ACLs can't deny them, DPI can't target them | Flowspec, IDS |
| **Burst** | 10 | 2 | +30% speed and DPS in a 4-tile radius for 8 s | Rate Limiter (still slows) |

> **As built (game-feel pass, `m0-sim-3`):** HTTP Flood, Slowloris and Frag Storm, plus Port Scan, DNS Amp Burst and LSA Injection, are in the M0.5 client. Differences from the tables above: Slowloris unlocks at Core 4 and LSA Injection at Core 5 (D35); HTTP Flood comes in squads of 3 with 105 HP (D31, D32); Slowloris's −60% doesn't stack (D28); Frag Storm hunts IDS Sensors and Rate Limiters (D29); LSA applies without a convergence delay (D30); Ops are charges per raid (Core 4: 1, Core 5: 3) rather than crafted in an Exploit Workshop. Exact rules: `GAME_FEEL_PLAN.md`.

### 7.4 Scoring: Severity levels (stars)
| Stars | SEV | Condition |
|---|---|---|
| ★ | **SEV-3** | Outage ≥ 50% |
| ★ | **SEV-2** | NOC offline (destroyed or breached) |
| ★ | **SEV-1** | Outage 100% |

Stars are independent, as in CoC. "SEV-1" on the result screen is the 3-star moment and gets a full-screen incident banner.

### 7.5 Reputation
- **Offered Rep** = clamp(30 + (defenderRep − attackerRep)/12, 5, 59).
- The attacker gains `offered × stars/3`, rounded up, and the defender loses the same amount. At 0 stars, the attacker loses `offered/2` and the defender gains it.

**Leagues:**
| League | Rep |
|---|---|
| Copper | 0–799 |
| Fiber | 800–1,399 |
| Lambda | 1,400–1,999 |
| Backbone | 2,000–2,599 |
| Transit | 2,600–3,199 |
| Tier 1 | 3,200–3,999 |
| Root | 4,000+ |

There's a monthly soft reset of everyone above 3,200 toward 3,200.

### 7.6 Shields, guard, online protection
- **Upstream Protection (shield)** after a defense: outage ≥ 30% → 12 h, ≥ 60% → 14 h, ≥ 90% → 16 h.
- **Starting a raid while shielded removes 3 h** of remaining shield. It's a strategic resource, but you're never locked out of playing.
- **Grace (guard):** for 2 h after a shield ends, you can't be matched.
- **Online protection:** you can't be matched while active, or until 3 min after your last input. Idle sessions are forced offline after 15 min.
- **Under attack:** the defender can log in and **spectate their own defense live**, but can't edit.

### 7.7 Traceback (revenge)
For 24 h after being raided, you can launch one **Traceback** raid against that attacker. You see them regardless of matchmaking band (within ±2 Core), and you get +25% loot. It **doesn't** bypass shields.

### 7.8 Matchmaking
- `MatchPool` shards are keyed by (Core level, 100-Rep bucket). The search widens over time: ±100 Rep, then ±200, then ±1 Core.
- Eligible bases: not shielded, not in grace, not online, not under attack, not raided by this attacker in the last 2 h.
- **Ghost ASNs** (NPC bases) fill empty pools from hand-authored and procedurally mutated layouts per Core. They give 60% loot and ±0 Rep. **With a hobby-sized population, most searches may land on Ghost ASNs**, so they're a first-class content pillar: varied, hand-tuned, and refreshed from anonymized real player layouts.

### 7.9 Peering & IXPs (the social layer)
**IXP = alliance** (up to 50 members, unlocked at Core 3 via the IXP Port).
- **Route Server bonus:** members get +10% Transit Capacity automatically (multilateral peering).
- **Donations:** members donate payloads into your IXP Port (capacity 10 Gbps at L1 → 50 Gbps at L8). Donated payloads are used **in your attacks** and you deploy them like your own. Donating earns IXP XP and achievement progress.
- **Shared Mitigation (defense):** the IXP Port has an aura dealing 10 DPS (IXP level 1) → 40 DPS (IXP level 10) to Volumetric units within 6 tiles.
- IXP levels 1–10 come from war wins and donations. Perks include donation capacity, donated-payload level boost, and the route-server bonus growing to +15%.
- Chat, raid spectating (live) and replay sharing.

**Bilateral peering** (between any two players, including across IXPs):
- Up to 1 peer (C3) → 5 peers (C8). Both sides agree. Each active peer gives +4% Transit Capacity to both.
- **Settlement-free rule:** peers must be within ±2 Core. Outside that gap the larger network demands *paid peering*, where the smaller party pays 2% of its credit income to the larger. This is the real-world ratio dynamic, and it also blocks alt-account farming.
- **Peers can't raid each other.** De-peering has a 24 h cooldown before either side can attack or re-peer.
- During an IXP war, bilateral peerings between the two warring IXPs are **suspended** (the "de-peering event"), which is a deliberate source of drama.
- Anti-abuse: one peering per device fingerprint pair, and peering income is capped at the +20% total.

### 7.10 Peering Wars (alliance wars)
- IXP vs IXP, 5v5 up to 50v50 in steps of 5. **24 h prep** (set your *war configuration*, a separate saved layout) and **24 h battle**.
- Each member gets 2 attacks. The score is total stars, with total outage % as the tiebreak. Opponents are matched by summed Network Weight.
- Rewards: War Loot (all three resources) per star earned, IXP XP, and a cosmetic war banner for a win.
- **Exchange League** (monthly, 7 rounds): a ranked alliance league with medal rewards (post-launch, M4+).

### 7.11 Single-player
- **Lab Tracks** campaign: about 60 NPC networks in three tracks (Associate, Professional, Expert). Each teaches one concept (e.g. "This network has a SPOF, find it"). It's the tutorial spine, gives one-time loot and works offline-friendly.
- **Simulation Range:** attack your own base or any replayed opponent layout with a test army, for free and with no rewards. It's the defender's testing tool.
- **Friendly Challenge:** attack any friend's or IXP-mate's current base on demand, with no loot or Rep. It keeps a small community playing together.

### 7.12 Replays, spectating, postmortems
- Every raid produces a replay: snapshot + seed + input log, about 10–30 KB.
- **Postmortem** (after each defense) is an auto-generated incident report with a timeline, a **root cause** ("Link R3–R7 was a single point of failure; 3 Amplifiers saturated it at 0:42; 6 nodes breached at 0:52 → SEV-2"), and top 3 recommendations linking straight to the editor. *This is the main teaching tool and the main reason a loss doesn't feel bad.*

---

## 8. Networking Mechanics Mapping

### 8.1 Master table
Tier: **C** = core (Core 1–4), **A** = advanced (5–7), **L** = late (8–10), **F** = future.

| Concept | In-game mechanic | User | Counter | Unlock | Tier |
|---|---|---|---|---|---|
| Links, capacity, utilization | Links have Gbps capacity. Flood Load ≥ capacity → saturated → down | Both | Bigger tiers, LAG, redundancy | 1 | C |
| Destination-based forwarding | Units look up next hop toward their target in the defender's table | System | — | 1 | C |
| OSPF / link-state shortest path | Player-set link costs define paths: the maze | Defender | LSA Injection, flooding links | 3 | C |
| ECMP | Equal-cost paths split units round-robin | Defender | — | 3 | C |
| Convergence / BFD | Units hold for the delay after topology change. BFD shortens it | Both | — | 1 / 4 | C |
| Redundancy, SPOF, dual-homing | Breach-on-isolation rule. Amplifiers hunt bridges | Both | Rings, dual-homed stubs | 1 / 5 | C |
| Firewall ACLs / TCAM | Class-deny rule slots limited by level | Defender | Frag Storm, Obfuscation | 2 | C |
| Stateful inspection & SYN | SYN Flood ×5 vs Firewalls. SYN Cookies reduce | Both | SYN Cookies | 2–3 | C |
| Spoofing / uRPF | Spoofed units lose HP at ingress | Defender | — | 2 | C |
| Rate limiting / policing | Rate Limiter aura slow + damage | Defender | Burst | 4 | C |
| Honeypots / deception | Decoy Hub + tagging | Defender | Port Scan, Traceroute | 2 | C |
| DNS dependency | Hubs down when no DNS online | Attacker | Multiple DNS, Anycast | 3 | C |
| Inbound/outbound transit economics | Transit Capacity caps income | Economy | Peering | 1 | C |
| Peering / IXPs / route servers | Alliances, capacity bonuses, ratio rule | Social | De-peering | 3 | C |
| Fail-open vs fail-closed | Firewall overload behavior | Defender | Swarm sizing | 5 | A |
| L7 attacks / WAF | Application class, WAF ×2 | Both | — | 4–5 | A |
| Encryption / TLS inspection | Encrypted units invisible to IDS/DPI. TLS Inspection has a DPI throughput cost | Both | — | 5–7 | A |
| Link aggregation (LAG) | +capacity research | Defender | More amplifiers | 5 | A |
| DDoS scrubbing | Scrubbing Center transit + aura | Defender | Route around it | 6 | A |
| BGP hijack / RPKI ROV | Hijack creates an interior ingress. RPKI radius blocks | Both | RPKI | 6 | A |
| Lateral movement / segmentation | Worm splash stops at Firewalls | Both | Firewall placement | 6 | A |
| OSPF LSA injection / auth / CoPP | Temporarily rewrite one link cost | Attacker | OSPF Auth + CoPP | 7 | A |
| BGP communities / inbound TE / prepending | Border weights for Botnet arrival, "scrub" tag | Defender | BGP Hijack | 8 | L |
| RTBH (null route) | Sacrifice node availability to drop all flows to it | Defender | Spread targeting, kill the NOC | 8 | L |
| BGP Flowspec | Adaptive per-type filters | Defender | Polymorphism, mixed armies | 9 | L |
| Anycast | 3rd DNS, +HP | Defender | Wide flooding | 9 | L |
| MPLS-TE / explicit paths | Class-specific forced paths (below) | Defender | Kill the PCE, Obfuscation | 10 | L |
| APT dwell time | Invisible until first strike | Attacker | Honeypot tag, Flowspec | 10 | L |
| Segment Routing | Per-ingress steering, cheaper TE | Defender | — | 11 | F |
| IPv6 dual-stack | Second address family: ACLs per family, v6 ingress bypasses v4-only rules | Both | Dual-stack ACLs | 11 | F |
| BGP route leaks | IXP-war Op: misroute an enemy's peer traffic | Attacker | Peer-lock filter | — | F |

### 8.2 Deep dives (gameplay functions)
**OSPF (Core 3).** Each link has a symmetric cost. The defender's routing table is the shortest-path tree toward every node. Attack units follow it, so raising a cost reroutes them, at the price of the SLA tax if a Hub's path gets longer. Route Preview makes the consequence visible before saving. *Counter-play:* attackers flood links (forcing reconvergence onto worse paths for the defender) or inject LSAs.

**BGP (Core 6–8).** BGP shows up in three places:
1. **Hijack (attacker):** announcing your prefix more specifically makes an interior node an ingress, bypassing the perimeter. **RPKI** (route origin validation) protects the nodes in its radius.
2. **Inbound TE (defender, Communities research):** BGP-distributed attacks (Botnet) arrive across Borders per the defender's weights, so the defender can funnel floods into the Border next to the Scrubbing Center. The "scrub" community forces Volumetric entries there through scrubbing.
3. **Peering:** BGP sessions between players are the economic and social layer.

**MPLS-TE (Core 10).** Each TE policy reads `(ingress Border, payload class) → explicit node path` (up to 8 hops; it must be a valid connected path). Matching units ignore OSPF and follow the tunnel, so you get *class-specific mazes*: Volumetric into scrubbing, Intrusion past the DPI cluster. The policies depend on the **Path Computation Element**. If it's destroyed, tunnels collapse back to OSPF after convergence. Obfuscated units don't match class policies.

**Firewalls (Core 1+).** These are gates with limited TCAM (rule slots), throughput limits and a fail mode. They're also the segmentation boundary against Worms. Their placement relative to routing determines what they inspect.

**DDoS & mitigation (Core 1–9).** The volumetric game is capacity versus Load. Mitigation is layered: uRPF (edge), Rate Limiter (aura), LAG/capacity, Scrubbing (transit), BGP Communities (steering), Null Route (sacrifice), Flowspec (adaptive). That's seven distinct real techniques, each a different verb.

**Traffic engineering (Core 3+).** OSPF costs, then ECMP, then BGP communities, then MPLS-TE. Each step gives more precise control over attack paths. This is the defender's skill ceiling.

### 8.3 Realism guardrails
- Mechanics are **abstractions**. The game never shows real commands, tooling or exploit procedures. The Codex ("Packet Academy") explains concepts at a conceptual level and **leans defensive**: why it works, how operators defend.
- Only private-range ASNs. No real company, vendor or malware names.
- Simplifications are on purpose: symmetric link costs, class-based ACLs instead of 5-tuples, and a single area with no OSPF areas. Every simplification is listed in the Codex as "In the real world…" footnotes, which engineer players enjoy.

---

## 9. Meta Progression & Retention Hooks
| Hook | Cadence | Details |
|---|---|---|
| **Shift tasks** | Daily | 3 tasks ("Win 2 raids using SYN Flood", "Donate 20 Gbps"). Pay resources and Season Track XP |
| **Season Track** | 4-week season | 30 free tiers. Cosmetics: rack skins, cable colors, NOC wall screens, unit trails |
| **Leagues** | Season | League bonus loot. End-of-season resources and a badge by peak league |
| **Weekly events** | Weekly, rotating | *Patch Tuesday* (research −20% time) · *Black Friday Surge* (Hub Demand +50% for 48 h, so transit capacity and peering matter more) · *Zero-Day Week* (ZD loot +50%) · *Route Leak Weekend* (raid modifier: random LSA chaos on all bases) |
| **IXP progression** | Ongoing | IXP levels, war league medals, perks |
| **Achievements** | Permanent | "It's Always DNS" (breach 100 DNS servers), "Five Nines" (50 defenses with < 10% outage), "Full Table" (unlock every payload). Pay resources and cosmetics |
| **Codex / Packet Academy** | Permanent | Entries unlock on first contact with a concept. Collection completion rewards |
| **Postmortem score** | Per defense | An "MTTR" (mean time to recover) badge for redesign after a SEV. Fixing a postmortem recommendation pays a small Credit bonus |
| **Identity** | Permanent | ASN vanity numbers (cosmetic), network map profile, layout sharing links |
| **Comeback** | On return | "Change backlog" bonus: after 3+ days away, the next 3 upgrades are 50% faster |

---

## 10. Technical Architecture (high level)

### 10.1 Stack decisions
| Layer | Choice | Why |
|---|---|---|
| Client | TypeScript, Vite, **PixiJS v8** (WebGL canvas) for the base and battle, **React** for HUD and menus. **Desktop-first:** mouse and keyboard, hotkeys, ≥ 1280×720. Mobile browsers aren't a target before launch | A graph rendered in 2D WebGL handles hundreds of animated flows cheaply. React has the widest ecosystem |
| Shared | `packages/sim` (pure-TS deterministic sim), `packages/shared` (types, zod schemas, balance-table loader) | One sim used by server (authority), client (replays, Simulation Range, Route Preview) and CI |
| Hosting | **Cloudflare Pages** (client), **Workers** (API), **Durable Objects with SQLite storage** (stateful actors) | Fits the hard constraint, and DO's single-writer model matches per-player state exactly |
| Data | **D1** (leaderboards, player directory, IXP search), **R2** (replays, layout snapshots), **KV** (versioned balance config, static content), **Queues** (postmortem generation, notifications, analytics fan-out), **Analytics Engine** (telemetry) | |
| Realtime | DO WebSockets with **hibernation** for chat and presence. Live raid stream from RaidHost DOs | |

### 10.2 Durable Object topology
| DO | Key | Responsibility |
|---|---|---|
| `PlayerDO` | playerId | Authoritative state: resources, buildings, links, configs, research, timers, shield/lock. **Lazy time evaluation:** production and upgrade completion are computed on read from timestamps, so there are no per-player ticks. Alarms only for push notifications |
| `RaidHostDO` | pooled shard (e.g. `raidhost-{0..N}`) | Runs up to about 50 concurrent raids per instance at 10 Hz and streams state to attacker and spectators. *Pooling raids per DO amortizes duration billing* (one DO wall-clock covers many raids) |
| `MatchPoolDO` | (Core, Rep bucket) | Candidate lists with eligibility timestamps. PlayerDOs push availability changes |
| `IxpDO` | ixpId | Membership, chat (hibernated WebSockets), donations, peering registry, war registration |
| `WarDO` | warId | Matchup, war-config snapshots, attack ledger, scoring |

### 10.3 Raid flow
1. Client → Worker `POST /raid/search` → `MatchPoolDO` picks a defender → defender `PlayerDO.tryLock(raidId, ttl=240s)`.
2. The Worker builds a **defender snapshot** (layout + configVersion) and assigns a `RaidHostDO`. The client gets a **redacted** snapshot (no ACLs, traps, TE or communities) and opens a WebSocket to the RaidHost.
3. **Scout 30 s → attack 90 s.** The client sends inputs `{tick, action}`. The server schedules each input at `max(requestedTick, currentTick + 2)` (a 200 ms input lead). The server streams delta-compressed entity state at 10 Hz (≤ 300 entities ≈ 2–3 KB/tick before compression) and reveal events.
4. On disconnect the raid continues server-side (already-deployed units play out), and the client can reconnect within the window.
5. At the end, the RaidHost commits results **idempotently by raidId** to the attacker `PlayerDO` (loot, Rep) and the defender `PlayerDO` (losses, shield, unlock). It writes the replay to R2 and enqueues postmortem and analytics work.

*Why server-streamed instead of client-sim + server validation:* hidden information (traps, ACLs, TE) can't be sent to the client without leaking it. Server streaming is the only clean anti-cheat for hidden info, and the sim is cheap.

### 10.4 Deterministic sim requirements
- Integer or fixed-point math only. No `Math.random`, `Date`, floats in state, or unordered iteration.
- Seeded PRNG (e.g. PCG32) per raid.
- All balance numbers come from the versioned config, and the snapshot pins `configVersion`.
- **Golden replay tests in CI:** a corpus of recorded raids must reproduce byte-identical final state on every sim change, unless the config version changes.

### 10.5 Time-based economy
Every PlayerDO mutation runs `settle(now)` first, which advances production (capped by storage), completes upgrades and expires shields from stored timestamps. Clients render projected values locally from the same formulas.

### 10.6 Anti-cheat summary
- The server is authoritative for every economic mutation and every raid outcome.
- Clients never receive hidden defender data before it's revealed.
- Rate limits per endpoint. Peering and donation abuse heuristics (device and IP clustering) run in Queues consumers.

### 10.7 Cost envelope (order-of-magnitude, verify against current Cloudflare pricing)
- The main variable cost is RaidHost wall-clock duration. Pooling around 50 raids per DO makes per-raid duration cost negligible relative to request costs.
- Chat uses hibernation, so idle sockets cost almost nothing.
- PlayerDO storage per player is about 20–50 KB.
- **Hobby budget target:** run at small scale on Cloudflare's base paid Workers plan. Plan limits and pricing change, so verify before M1.
- **Action:** M1 includes a load test (10k simulated concurrent raids) to confirm CPU per tick and costs.

### 10.8 Proposed repo layout
```
apps/client      # Vite + React + Pixi
apps/worker      # Workers + DO classes
packages/sim     # deterministic simulation, routing, combat
packages/shared  # types, schemas, balance loader
data/balance     # versioned balance tables (JSON/TS)
tools/econ-sim   # headless economy/progression simulator
docs/design      # this GDD
```

---

## 11. Open Risks & Future Expansion

### 11.1 Risk register
| # | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R1 | **Too complex for strategy players** | H | H | Progressive disclosure, Auto presets on everything, Route Preview, postmortems, Lab Tracks. Kill test: by Core 3, 80% of testers can say why their units went where they did |
| R2 | **Graph TD less "juicy" than CoC's grid** | M | H | Invest in VFX: flows as glowing packets, saturated links pulsing red, Null Route "blackhole" moment, SEV banners. M0 prototype must prove the fun before more systems are built |
| R3 | **Degenerate mazing** via OSPF costs | M | M | SLA tax, cost cap 100, flooding forces reconvergence, LSA Injection. Telemetry on average attack path length |
| R4 | **Isolation cheese** (cheap 3-stars by cutting one link) | M | H | 10 s cumulative breach, sustained-flood requirement, 2 Borders from Core 1, dual-homing at Core 5, Auto-Cable builds rings |
| R5 | **Matchmaking liquidity** at launch | H | H | Ghost ASNs, wide search widening |
| R6 | **Mobile browser UX** for graph editing | — | — | Resolved: desktop-first. Mobile is out of scope until after launch |
| R7 | **Raid streaming latency** in a deployment-timing game | L | M | 200 ms input lead, deployment isn't twitch-based, reconnect window |
| R8 | **DO cost overrun** | L | M | RaidHost pooling, hibernation, load test in M1 |
| R9 | **Real-world harm perception** ("teaches hacking") | L | M | Abstractions only, defensive-leaning Codex, no real names (§8.3) |
| R10 | **Balance surface area** (11 payloads × 10 defenses × 7 Ops × protocols) | H | M | Data-driven tables, Simulation Range bots for automated matchup sweeps, telemetry KPIs (Appendix B) |
| R11 | **Peering and alt abuse** | M | M | ±2 Core rule, capped bonus, device heuristics |
| R12 | **Small, hobby-sized population** (thin matchmaking, quiet IXPs) | H | H | Ghost ASNs as a content pillar, Friendly Challenges, Lab Tracks, Simulation Range. The game must be fun solo-against-NPCs first |
| R13 | **Solo developer bandwidth** | H | M | Milestones gated on fun. Each milestone is playable on its own. Cut list: heroes, wars and Core 9–10 move later if needed |

### 11.2 Scope & milestones
| Milestone | Scope | Exit criteria |
|---|---|---|
| **M0 Prototype** | `sim` package, graph base editor, offline raid vs a static base: 3 payloads (Ping, SYN, Amplifier), 3 defenses (Firewall, IDS, Rate Limiter), OSPF costs, Route Preview | "Routing is the maze" is fun in playtests. Golden replay determinism |
| **M1 Vertical slice** | Core 1–5, 6 payloads, 6 defenses + Honeypot/Tarpit, 3 Ops, PlayerDO economy, RaidHost streaming, matchmaking + Ghost ASNs, postmortem v1, economy sim | D1 retention proxy in closed test. Raid CPU/cost load test passes |
| **M2 Social alpha** | IXPs, chat, donations, bilateral peering, Traceback, shields, leagues, Shift tasks | 30% of testers in an IXP by day 3 |
| **M3 Beta** | Core 6–8, heroes, Peering Wars, events, Season Track, Codex | 3-star rate per Core within 10–25% |
| **M4 Launch** | Core 9–10, Flowspec/MPLS-TE, anti-abuse, telemetry dashboards | Stability, economy pacing validated |

### 11.3 Future expansion
- **Core 11–12:** Segment Routing, a third hero, **IPv6 dual-stack** (a second address family with separate ACLs, where v6 ingress bypasses v4-only rules, a real and famous gap).
- **Live Ops mode:** real-time 1v1 "Red vs Blue". A 5-minute match where one player attacks live while the other defends live with NOC actions (pull a cable, trigger RTBH, change a cost). This builds on the RaidHost infrastructure.
- **On-Call defender intervention** in async raids. This is a deliberately deferred experiment because of fairness concerns.
- **Exchange League** expansions, IXP-war-only Ops (BGP Route Leak), seasonal "Internet Events" (e.g. a submarine cable cut that removes one Border for everyone for a weekend).
- **Educational edition:** Lab Tracks as a standalone networking course mode for schools and bootcamps.

---

## Appendix A: Glossary (player-facing names → real concept)
| Term | Meaning |
|---|---|
| ASN | Your player identity (Autonomous System Number) |
| Breach | A node unreachable ≥ 10 s cumulative. Counts as offline |
| Border Router | Ingress point and reachability anchor |
| Convergence | Delay while routing recomputes after a topology change |
| ECMP | Equal-cost multipath: traffic splits evenly |
| Load / Saturation | Flood traffic on a link vs its capacity |
| RTBH / Null Route | Blackhole a destination to drop the attack (and the service) |
| SEV-3/2/1 | Raid star ratings |
| SPOF | Single point of failure (a bridge link) |
| TCAM | Hardware rule memory: limits firewall ACL slots |

## Appendix B: Telemetry & balance KPIs
- 3-star (SEV-1) rate per Core and league: target 10–25%. 0-star rate target < 20%.
- Win rate and usage share per payload and Op per Core: flag usage > 40% or < 5%.
- Defense contribution: damage dealt and kills per defense type per raid.
- Average attack path length (hops, cost) and Hub SLA multiplier distribution (maze-degeneracy watch).
- Time-to-Core-N cohort curves vs targets (§3.10).
- Peering adoption, IXP membership by day 3/7/30, donation volume.
- Postmortem recommendation follow-through rate (teaching efficacy).
