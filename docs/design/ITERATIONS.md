# PEERING WAR — Iteration Log

This log records how the design reached GDD v0.4. Each pass scores the current version, lists the critiques in priority order, and records what changed. The GDD contains only the latest version. Read this file to see *why* things are the way they are.

**Scoring rubric (1–5):** **Coherence** (do the systems reinforce each other?), **Fun** (are the decisions interesting and the moments memorable?), **Complexity** (5 = right-sized, 1 = overwhelming), **Feasibility** (can a small team build it on the edge stack?).

---

## v0.1: First full draft (snapshot of what changed later)
Key v0.1 choices that later passes revised:
- **Five resources**, including **Power**: substations powered buildings in a radius, and destroying one browned out nearby defenses.
- **Flooded links stayed down permanently** for the rest of the raid. Any isolated node counted as offline immediately.
- A **TTL mechanic**: units lost 1 TTL per hop and died at 0.
- **No limit on mazing**: OSPF costs were free to set.
- **Every knob was available from Core 1** (ACLs, costs, fail modes).
- **Client-side simulation with server re-validation** of the input log.
- 13 payloads, including a *Port Scanner* unit and a *Credential Stuffer* unit that flipped routers.
- Clan-Castle-style **defensive donations** of attack payloads.
- Core 1–12 at launch. 1 Border Router at Core 1–2.

**Scores:** Coherence 3 · Fun 3 · Complexity 2 · Feasibility 3

---

## Pass 1 (v0.1 → v0.2)
### Critique (prioritized)
1. **Isolation cheese (severity: high).** Permanent link cuts and instant isolation meant one Amplifier on one bridge link could SEV-1 a beginner base in seconds. That's degenerate offense and a miserable defense.
2. **Degenerate mazing.** With free OSPF costs and the TTL kill, a defender could build a long chain that killed every unit through TTL expiry without a single defense firing.
3. **Hidden information leaks.** Client-side sim needs the full defender state, so traps, ACLs and TE policies would be readable by a modified client. That breaks the core "scout and deduce" layer.
4. **Onboarding overload.** ACLs, OSPF costs, fail modes and BGP were all available in the first hour.
5. **Power duplicated isolation.** Brownouts were a second "cut the supply" mechanic with different rules. Two rules for one fantasy is a readability tax.

### Changes made
- **Sustained-saturation model:** a link is down only *while* flood Load ≥ capacity, and comes back when the flooders die. Added the **10 s cumulative breach rule**: isolation must be sustained to count. This turns link-cutting into "protect your flooders," a real tactical layer. *(§4.5, §6.7)*
- **Cut TTL.** Added the **SLA latency tax** on Customer Hub paths, so mazing now has an economic cost that mirrors the real performance vs security tradeoff. *(§3.8)*
- **Switched to a server-authoritative, streamed raid** in a DO, with a redacted client snapshot. *(§10.3)*
- **Progressive disclosure schedule** plus an **Auto preset** for every knob. *(§5.6)*
- **Cut Power.** Folded its fantasy into link isolation and DNS dependency.

**Scores after pass:** Coherence 4 · Fun 3.5 · Complexity 3 · Feasibility 3.5

---

## Pass 2 (v0.2 → v0.3)
### Critique (prioritized)
1. **No counter matrix.** Auditing showed the Exfiltrator had only one counter (TLS Inspection, Core 5), and Ping Flood had no cheap early counter.
2. **Payload role overlap.** Port Scanner (unit) and Port Scan (Op) duplicated each other. Credential Stuffer and LSA Injection both rewrote routing. Slowloris and Rate Limiter both slowed things down, from opposite sides, which was confusing.
3. **Peering exploit.** Bilateral peering income could be farmed with alt accounts. There was no tie between peering and network size.
4. **DNS was a hard SPOF at Core 3.** Killing the only DNS instantly took every Hub offline, which repeated the cheese problem.
5. **Ambiguous isolated-defense behavior.** Did isolated defenses keep firing? v0.2 didn't say.
6. **Readability gap.** Attackers couldn't predict where units would go, because the defender's routing determines movement.
7. **Defensive donations were thematically muddy.** Donated *attack* traffic was defending a base.

### Changes made
- Added the **counter matrix** with a "≥ 2 counters per payload" rule. Added *ACL deny Encrypted*, *Honeypot tagging* and *GHOST* as Exfiltrator counters. Added *Sinkhole* and *Rate Limiter* as the Ping Flood answers. *(§6.9)*
- **Trimmed to 8 + 3 payloads**, each with a unique role (swarm, gate breaker, link breaker, econ raider, defense hunter, disabler, splash, thief, plus ZD heavy hitters). Port Scanner became the Op only. Credential Stuffer was merged into LSA Injection. Slowloris was redefined as *attaching to a defense* (it reduces fire rate), so it no longer overlaps with slow auras. *(§7.2)*
- **Settlement-free ±2 Core rule** with paid peering outside it. Capped peer bonus at +20%, added device heuristics, and made peers unable to raid each other. *(§7.9)*
- DNS now follows the **same 10 s breach rule**. Added a 2nd DNS at Core 5 and Anycast at Core 9. *(§4.5)*
- **Unified OFFLINE rule:** destroyed or breached. Isolated defenses go dark after 3 s (management-plane loss), and automation requires the NOC. *(§4.5)*
- Added **Route Preview** ("show ip route") and **Postmortems**. Defensive donations were replaced by the **IXP Port Shared Mitigation aura**, and donated payloads are now offense-only. *(§6.3, §7.9, §7.12)*

**Scores after pass:** Coherence 4.5 · Fun 3.5 · Complexity 3.5 · Feasibility 3.5

---

## Pass 3 (v0.3 → v0.4)
### Critique (prioritized)
1. **Little attacker agency early.** Units follow the defender's routing, and with 1 Border at Core 1–2 the attacker had *no* meaningful choice until Core 4 (Ops).
2. **Single Border at Core 1–2 meant one target to total outage.** The isolation rule makes killing the only Border isolate everything.
3. **Scope.** Twelve Core levels plus wars plus heroes at launch is too much for a small team.
4. **Launch liquidity.** An async PvP game with a thin player pool shows empty search results.
5. **RaidHost cost.** One DO per raid bills wall-clock duration for every 3.5-minute raid.
6. **Economy math wasn't checked.** The §3.2 income formula didn't reproduce the §3.10 table.
7. **Online/defender experience.** It wasn't specified what a defender sees if they log in mid-raid.

### Changes made
- **2 Border Routers from Core 1** give an ingress choice from the first raid. Added **one free Traceroute per raid** to reveal one path's traps and ACLs, which also teaches the scouting habit. *(§5.1, §7.1)*
- **Launch is Core 1–10.** Core 11–12, Live Ops mode and On-Call intervention are post-launch. Defined the **M0–M4 milestones** with exit criteria, and M0 must prove "routing is the maze" is fun before more systems are built. *(§11.2)*
- Added **Ghost ASNs** (NPC bases) to matchmaking. *(§7.8)*
- Added **RaidHost pooling** (about 50 raids per DO) plus a load-test exit criterion in M1. *(§10.2, §10.7)*
- **Re-derived the Credits economy** (1,250 ₵/Gbps/h, Hub and Border capacity values) so that Core 1 ≈ 600 ₵/h and Core 10 ≈ 55k ₵/h hold, with social play worth about +30% passive income. *(§3.2)*
- Defenders can **spectate their own defense live** (no editing). Specified online protection and idle timeouts. *(§7.6)*

**Scores after pass:** Coherence 4.5 · Fun 4 (needs playtest) · Complexity 3.5 · Feasibility 4

---

## Why stop at v0.4
The remaining weaknesses can't be fixed on paper:
- **Is graph tower defense as juicy as a grid?** This needs a prototype (M0).
- **Is the concept density right for non-engineers?** This needs playtests against the R1 kill test.
- **Are the balance numbers right?** This needs the economy sim and Simulation Range bot sweeps.

More paper iterations would mostly add scope. The next useful step is the M0 prototype.

---

## v0.4 → v0.5: Owner decisions applied
| Question | Decision | GDD impact |
|---|---|---|
| Q1 Base model | **Graph** | No change (already the design) |
| Q2 Platform | **Desktop-first** | §10.1 desktop input spec. R6 resolved. Mobile is post-launch |
| Q3 Monetization | **None (hobby)** | Dark Fiber removed. Engineers unlock at Core 4/7/9. Paid pass → free Season Track. Timers ~40% shorter. Time-to-max 6–8 months |
| Q4 Name | **Peering War** | No change |
| Q5 Real-time PvP | **After launch** | No change (already in §11.3) |

Follow-on changes from "hobby project":
- **R12 (small population):** Ghost ASNs are now a first-class content pillar. Added **Friendly Challenge**. The game must be fun solo against NPCs first.
- **R13 (solo-dev bandwidth):** each milestone must be playable on its own, with an explicit cut list.
- A hobby hosting budget target was added to §10.7.
