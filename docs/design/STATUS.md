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
| **Game feel** (R2) | ✅ Per-attack effects + sound, army bar, live raid feedback, result reveal, Map/Reveal/Home juice · HTTP Flood, Slowloris, Frag Storm, 3 Ops (`m0-sim-3`) · 3 bonus networks | `GAME_FEEL_PLAN.md`, `GAME_FEEL_LOG.md` (branch `feat/game-feel`) |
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
| D24 | **Visual direction "Lights on"**: your network is light, attackers are cold light, offline goes dark. Host Grotesk, night navy + amber glow | Owner's design prompt, made specific to the subject |
| D25 | DNS at Core 1, Traceroute at Core 2 (GDD said 3 and 1) | The sim requires DNS for Hubs. There are no hidden rules before Core 2 |
| D26 | **Ops are inputs with per-raid charges** (`RaidSetup.ops`, at most `rules.opSlots` = 3). An invalid cast is ignored and free. Unused Ops never hold a raid open; an active Op effect does | Same shape as deploys (a refused deploy is free too). A raid shouldn't run to the clock because a scan wasn't used |
| D27 | **`m0-sim-3` hashes old raids byte-for-byte**: an extension block is appended only when a setup uses a new payload or an Op. `m0-sim-2` replays are labelled "earlier version, plays the same" | Golden replays stay valid; players' saved replays keep working without a scary warning |
| D28 | **Slowloris** attaches to IDS Sensors and Rate Limiters only; −60% doesn't stack; at most 2 per defense (the second is a backup); with nothing to hold it walks to a service and does nothing | Firewalls have no fire rate. Stacking to −84% would make two Slowloris a hard counter to any defense |
| D29 | **Frag Storm** hunts IDS Sensors and Rate Limiters; firewalls are gates it walks through (still inspected, still counted for throughput) | "Defenses" in the GDD; a Frag Storm that attacks gates would just be a second SYN Flood |
| D30 | **LSA Injection** applies and reverts instantly (no convergence delay); recasting a cable restarts its 12 s | The Op *is* the routing update, and the route must visibly redraw when you cast |
| D31 | **HTTP Flood squads of 3** (6 Gbps a squad) | The GDD gives no squad size. A swarm alternative to Ping that doesn't load cables |
| D32 | **HTTP Flood HP 70 → 105** (×1.5, the factor D20 gave Ping); DPS stays at 14 | At GDD HP it couldn't take one Hub cluster under two Rate Limiters at any pacing (solver, PROGRESSION §3.2) |
| D33 | **DNS Amp Burst**: the reflector is any alive, unbreached DNS Server within 3 tiles; the burst hits every alive building within 3 tiles (the reflector too); cables count by their segment's distance | Keeps the brainstorm's "bounce off their DNS" idea; integer-only geometry |
| D34 | **Port Scan only reveals** (gate rules and fail modes within 7 tiles) and is always valid | It's information; Traceroute already works this way |
| D35 | **Slowloris at Core 4** (GDD 5), **LSA Injection at Core 5** (GDD 7) | This build stops at Core 5, and each Core should bring something new to attack with |
| D36 | **Bonus networks** (Busy Signal, Blind Spot, Detour) live in `BONUS`, pay credits at their Core's rate, and never count toward a Core upgrade | Teach the new tools without making the climb harder; the 15 pinned plans are untouched |
| D37 | **First 3★ ever pays a one-time ₵150 bonus** | About one Core 2 network's first-time stars: a moment, not an economy lever |
| D38 | **Core 4–5 Ghost ASNs** bring HTTP Floods, Slowloris + Pings, or Frag Storms + Pings; no Ops | Overnight raids should use the tools of your chapter; Ops need a human's aim |
| D39 | **Raid labels never overlap**: placed by importance, routers last; one that fits nowhere hides until hovered | Dense networks (the bonus networks, Backbone) were unreadable |
| D40 | **Visual effects come from sim events only** (one-way `fxBus`), seeded per unit id + tick, reset on every session and seek | Replays must look the same every time; the sim must stay pure |

## Open questions
None blocking. Questions that M0 playtests must answer (they're not for the owner):
- Is "routing is the maze" readable and fun? (kill test in the M0 spec §10)
- Is 10 s the right breach threshold? Is 2.0 s convergence too punishing?
- Does Auto-Cable produce bases that are fun to attack?

## Next actions
1. Run the M0 playtest protocol (spec §10) and record the results here. Deploy `apps/client/dist` to Cloudflare Pages for remote testers.
2. Before playtests: editor-action logging export (rest of task 21). Optional: postmortem v0 (task 22), a scout-timer toggle for sandbox play.
3. If M0 passes: write the M1 spec (PlayerDO / RaidHostDO / MatchPoolDO APIs, economy sim, Core 1–5 content).
4. Game feel: playtest the bonus networks with humans (are the HTTP pacing window and the LSA recast learnable?); measure fps on a real GPU (`window.__pw.stage.fxStats`); a lesson where Frag Storm and DNS Amp Burst are decisive; compact the bottom raid HUD for 200% zoom. See `GAME_FEEL_LOG.md` "Next to tune".
5. Editor keyboard placement (A1 remainder): a keyboard cursor or DOM equivalent to place, select, move, link and delete buildings in the editor. Tab now moves focus and raids have a keyboard Border Router list, but building a network still needs a pointer.
6. Left from the December playtest rounds (check each on the current build first; the full reports are in git at `95376b9` under `playtest/` and `reports/`):
   - The Home network is still a small diagram. The home camera caps zoom at 2.4 and keeps a 440 px left margin (`renderer.ts`). At 1280×720 Home's left column clips and the Map scrolls under the top chips.
   - Owner decision: ECMP Split, Ring and Fortress can reach 3★ if the last Ping squads go into the dead-end doors. Leave their known openings at 2★, or rewrite them.
   - Help may still be taller than a 1280×720 window, which hides "Got it".
   - A quick second Escape after closing a dialog also triggers the screen behind it. Raid toasts stay up over the result.
   - Two overnight raids can end with the same outcome. The Map logo opens the landing page, not Home. The editor's default framing hides the lot edge.
   - Mobile layouts and the editor at 200% zoom stay out of scope (D13).
   - Playtest issue numbers in code comments (A1–D10, e.g. "B7") are not the decision numbers above: see `git show 95376b9:playtest/ISSUES.md`.
