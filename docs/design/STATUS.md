# PEERING WAR — Design Status

**Current version:** GDD v0.5 + Progression (M0.5) · **Project type:** hobby, no monetization, desktop-first
**Next step:** run the M0 playtest (spec §10) on the progression build

## Phase checklist
| Phase | Status | Where |
|---|---|---|
| 0 – Framing | ✅ Done | GDD §1 |
| 1 – Core systems | ✅ Done | GDD §3–7 |
| 2 – Networking mechanics | ✅ Done | GDD §8 |
| 3 – Full GDD | ✅ v0.5 | `GDD.md` |
| 4 – Iteration loop | ✅ 3 passes + owner decisions | `ITERATIONS.md` |
| Build/Spec: M0 prototype spec | ✅ Done | `../specs/M0-prototype.md` |
| **M0 build** | ✅ Tasks 1–20 done · 21 partial (static build works but isn't deployed yet; no editor-action logging) · 22 (postmortem stretch goal) not started | `packages/sim`, `apps/client`. As-built notes in spec §12 |
| **M0.5 progression + "Lights on" look** | ✅ Core 1–5, the Map (15 networks), Home, Overnight raids, landing page | `docs/design/PROGRESSION.md` |
| Build/Spec: M1 (backend, DO APIs, economy sim) | ⏳ After M0 fun test | — |

## System status
| System | Confidence | Notes |
|---|---|---|
| Base-as-graph + routing-driven movement | Medium-High | Identity-defining. **The M0 fun test decides it** |
| Offline/breach rule | High | One rule covers isolation, DNS and RTBH |
| Economy & transit capacity | Medium | Formulas consistent. Curves need the economy sim (M1) |
| Payload/defense roster | Medium | Counter matrix complete. Numbers are placeholders |
| Protocol research | High | Every item passes the Concept Test |
| Multiplayer rules (shields, matchmaking, Traceback) | High | Close to proven CoC patterns |
| Peering/IXPs/Wars | Medium | Lower priority for a hobby-sized population (R12) |
| Heroes | Low-Medium | Thinnest system, on the cut list (R13) |
| Tech architecture | Medium-High | M1 load test still needed |

## Decision log
| ID | Decision | Why |
|---|---|---|
| D1 | Name **Peering War**. "Null Route" is the RTBH ability | Owner-confirmed (Q4) |
| D2 | **Base is a node/link graph** | Owner-confirmed (Q1). Makes routing, capacity, redundancy and SPOFs real mechanics |
| D3 | **Units follow the defender's routing table** | Makes OSPF/TE the defender's maze |
| D4 | Offline = destroyed OR ≥ 10 s cumulative unreachable | One rule. Requires sustained effort. Teaches redundancy |
| D5 | 4 attack classes + Encrypted modifier | Grounded in the OSI stack, readable counters |
| D6 | Stars = SEV-3/2/1 | Instantly readable |
| D7 | Transit-capacity-capped income + peering bonus | Real ISP economics. Cooperation pays |
| D8 | SLA latency tax | Caps mazing using a real tradeoff |
| D9 | Server-authoritative streamed raids in pooled RaidHost DOs | Hidden info stays secret. Cost control |
| D10 | Launch with Core 1–10 | Scope |
| D11 | Cut Power, TTL, Port Scanner unit, Credential Stuffer | Redundant or degenerate |
| D12 | Private ASNs, no real vendor or malware names, abstract mechanics | Legal and ethical guardrails |
| D13 | **Desktop-first** (mouse + keyboard, ≥ 1280×720) | Owner (Q2) |
| D14 | **No monetization.** Dark Fiber removed. Engineers unlock at Core 4/7/9. Timers ~40% shorter | Owner (Q3) |
| D15 | Real-time PvP after launch | Owner (Q5) |
| D16 | Ghost ASNs + Friendly Challenge are first-class | Hobby-sized population (R12) |
| D17 | **M0 is client-only** (no backend). Same sim package later runs server-side | Prove fun before infrastructure |
| D18 | M0 sim is deterministic and integer-only, with no RNG needed | Golden replays from day one. RNG slot reserved |
| D19 | **Routers and firewalls are infrastructure**: general units target services first | Without this, swarms destroyed routers and the maze vanished within seconds (automated sweep, M0) |
| D20 | Balance m0.2: Ping 60 HP / 16 DPS, Rate Limiter ×1.5 vs Volumetric | Planned attacks get 1–2★ on presets, unplanned ones 0★. Starting point for playtests |
| D21 | **Progression gates live in the client.** Core 1–5 caps, payloads, tools and army (20/35/50/60/70 Gbps); the sim is the same for every Core | Owner asked for a CoC-style climb. Keeps golden replays valid |
| D22 | **The Map: 15 networks, 3 per Core**, with star requirements 5/6/4/5 set from a brute-force solver | Lessons must match what the sim actually rewards (PROGRESSION §3.1) |
| D23 | **Overnight Ghost ASN raids** on your saved network, as real replays | Async-multiplayer groundwork. M1 swaps the scripts for real players |
| D24 | **Visual direction "Lights on"**: your network is light, attackers are cold light, offline goes dark. Host Grotesk, night navy + amber glow | Owner's design prompt (`design-prompt.md`), made specific to the subject |
| D25 | DNS at Core 1, Traceroute at Core 2 (GDD said 3 and 1) | The sim requires DNS for Hubs. There are no hidden rules before Core 2 |

## Open questions
None blocking. Questions that M0 playtests must answer (they're not for the owner):
- Is "routing is the maze" readable and fun? (kill test in the M0 spec §10)
- Is 10 s the right breach threshold? Is 2.0 s convergence too punishing?
- Does Auto-Cable produce bases that are fun to attack?

## Next actions
1. Run the M0 playtest protocol (spec §10) and record the results here. Deploy `apps/client/dist` to Cloudflare Pages for remote testers.
2. Before playtests: editor-action logging export (rest of task 21). Optional: postmortem v0 (task 22), a scout-timer toggle for sandbox play.
3. If M0 passes: write the M1 spec (PlayerDO / RaidHostDO / MatchPoolDO APIs, economy sim, Core 1–5 content).
4. Editor keyboard placement (A1 remainder): a keyboard cursor or DOM equivalent to place, select, move, link and delete buildings in the editor. Tab now moves focus and raids have a keyboard Border Router list, but building a network still needs a pointer.
