# Peering War: Progression Restructure (proposal)

**Status:** approved and built (M0.5) · **Applies to:** the M0 client, before M1 multiplayer
**Goal:** replace the "everything unlocked" sandbox with a Clash of Clans-style climb. Small networks first, one new idea at a time, and a home base that later becomes the target of async attacks.

Everything here uses the existing sim (`packages/sim`) unchanged. Gating lives in the client, so golden tests stay valid.

---

## 1. The loop

| Clash of Clans | Peering War | Notes |
|---|---|---|
| Town Hall level | **Core level** (1–5 in this build) | Gates building caps, payloads, editor knobs and army size |
| Your village | **Home**: your network, live | One saved layout, always the one that gets attacked |
| Goblin map (single player) | **The Map**: 15 NPC networks, 3 per Core | Each network teaches exactly one idea (GDD §7.11 Lab Tracks) |
| Stars | Stars (SEV-3/2/1) | Same rule as the sim today |
| Gold / elixir | **Credits** only, for now | Earned from first-time stars, overnight holds and uptime revenue (every building earns per hour, Hubs most; capped by NOC + Credit Vault storage, collected on Home). Spent on buildings (placement cost), building levels and Core upgrades. Selling refunds 50% |
| Gold mines / storages | **Uptime revenue + Credit Vaults** | Rates in `apps/client/src/progress.ts`. Nothing earns while the layout has errors |
| Defense log | **Overnight** + **Battle log** | NPC "Ghost ASNs" (D16) raid your saved layout. Later these become real players' async raids. The Battle log keeps every raid with a rebuilt timeline and play-style tags |
| Global chat / news | **Global attack log** on Home | Simulated feed (seeded by wall-clock time) until M1's real event stream |
| Async PvP | M1: real attackers replace the Ghost ASNs | The same slot and replay format |
| Live PvP | After launch (D15) | Unchanged |

**Climbing a Core:** earn enough stars in your current chapter (5 / 6 / 4 / 5 for Cores 1→2 / 2→3 / 3→4 / 4→5: see §3.1), then pay Credits (250 / 600 / 1,000 / 1,500). The Core upgrade plays a short reveal screen ("Core 3 online") listing what's new. Each new knob opens with a one-network lesson that uses it.

## 2. Cores

Army is in Gbps of housing: a Ping squad costs 5, a SYN 2, an Amplifier 5. The sim's ceiling stays at 70.

| Core | Title | New for attacking | New for defending | Caps (BR / R / FW / IDS / RL / Hub / Vault / DNS) | Max level | Army |
|---|---|---|---|---|---|---|
| 1 | Home Lab | Ping Flood | Place, copper links, Auto-Cable | 2 / 3 / 1 / 1 / 0 / 2 / 0 / 1 | L1 | 20 |
| 2 | SOHO | SYN Flood, Traceroute | Firewall rules (1 slot), Vault | 2 / 4 / 2 / 2 / 0 / 3 / 1 / 1 | L2 | 35 |
| 3 | Small ISP | Amplifier | Fiber, link costs, Route Preview, ECMP, 3rd border | 3 / 6 / 3 / 2 / 0 / 4 / 2 / 1 | L2 | 50 |
| 4 | Regional ISP | 2× speed, replays | Rate Limiter, L3 buildings | 3 / 6 / 4 / 2 / 1 / 4 / 2 / 1 | L3 | 60 |
| 5 | Metro Carrier | — | Fail-open/closed toggle | 3 / 6 / 4 / 2 / 1 / 4 / 2 / 1 (today's sandbox) | L3 | 70 |

Deviations from GDD §5.1, and why:
- **DNS at Core 1.** The sim requires a DNS Server whenever Hubs exist (`hub_no_dns`).
- **Traceroute at Core 2.** There are no hidden firewall rules to reveal before then.
- **Fail-closed is fixed** below Core 5. The toggle arrives with its own lesson.

## 3. The Map (campaign)

| # | Core | Network | The one idea |
|---|---|---|---|
| 1 | 1 | Porch Light | Click a border to send traffic. Pace your squads: a swarm jams its own copper cable |
| 2 | 1 | Two Doors | Where you enter decides where you go. The left door reaches the NOC; the right is a sensor-guarded dead end |
| 3 | 1 | Night Watch | An IDS can only shoot one thing at a time: come from two sides |
| 4 | 2 | Closed Door | Break the only gate and everything behind it goes dark |
| 5 | 2 | Knock First | SYN opens the gate, then the Pings pour in |
| 6 | 2 | Hidden Rules | Two firewalls with unknown rules. Traceroute shows the open one |
| 7 | 3 | Star | Single points of failure: Amplifiers cut cables, not buildings |
| 8 | 3 | Ring | Redundancy shrugs off a cut cable |
| 9 | 3 | Maze | Link costs drag your traffic past the sensors |
| 10 | 4 | Speed Bump | Rate Limiter aura: go around, or go big |
| 11 | 4 | ECMP Split | Equal-cost paths split a swarm in two |
| 12 | 4 | Two Fronts | Split your army so no defense sees all of it |
| 13 | 5 | Fortress | Fail-closed gates cut off what's behind them |
| 14 | 5 | Fail Open | Overload a fail-open gate and walk through |
| 15 | 5 | Backbone | Final exam: everything at once |

Networks 7, 8, 9, 11 and 13 are the existing presets. The rest are new layouts in `packages/sim/src/content/campaign.ts`.

### 3.1 Tuning from data (as built)
A brute-force solver tried every army mix, border, delay and pacing (about 80,000 simulated raids) on each network at its chapter's budget. Findings that changed the plan:
- **Pacing beats swarming on copper.** A full Ping swarm saturates its own entry cable. On Porch Light a paced plan gets 3★ where an all-at-once plan gets 1★.
- **Two Doors makes the door choice structural.** The left border reaches the NOC; the right one only reaches a sensor-guarded customer edge, so all-right tops out at 0★ while a paced all-left raid gets 2★. Splitting two squads each way reaches 3★. The right-hand sensor sits on an expensive spur, which keeps units from targeting it first, so it fires (3–6 kills) on every raid. Both single-door results are flat for gaps of 1.5–5 s between squads; only the 3★ split remains timing-sensitive.
- **Blocked Pings kill single gates.** A firewall has 600k HP, and Pings deal 50% damage to it. A blocked swarm destroys a lone gate in about 2 seconds, and if that gate is the only path in, everything behind it breaches. So Closed Door teaches "break the only gate" rather than "rules stop Pings". Making rules matter more is a balance question for the playtest (STATUS D20).
- **Best reachable stars:** Core 1: 3/3/3 · Core 2: 3/3/3 · Core 3: 2/2/2 · Core 4: 3/2/3 · Core 5: 2/3/2. Star requirements are set below these (5/6/4/5) so a good player doesn't need perfect play.
- `packages/sim/test/campaign.test.ts` pins one winning plan per network. If a sim or balance change makes a network harder than its chapter assumes, that test fails. It also checks that each network's `opening.army` equals its pinned army and that `opening.stars` equals the plan's star count.
- **Why the 2★ networks stop at 2★.** "Everything dark" needs every Border Router destroyed (a standing border is never cut off). Squads go for Border Routers last, and on Star, Ring, Maze, ECMP Split, Fortress and Backbone the unused door is unreachable once its neighbours fall, so the survivors at the 2★ plateau are standing Border Routers (weight 6 each). That plateau belongs to the *known openings*, not the rules. A standing Border Router whose neighbours are all destroyed is a **dead end** (its button tag reads "dead end"). A Ping squad sent into it finds nothing behind it, so it attacks the door itself and takes it down; a SYN Flood attacks the door too but barely scratches it (about 6 health points a second against a door of about 2,000, so it cannot destroy it within a 90 s raid), and its door button's tooltip says so ("Nothing is left behind Border Router 3: a SYN Flood sent here only scratches the door; send a Ping squad to take it down."); only Amplifiers would hold there, and the game refuses to send them ("No way in from Border Router 2: Firewall 20 behind it is destroyed. Amplifiers sent there would sit at the door; pick another Border Router."). So on ECMP Split, Ring and Fortress, 3★ is reachable with the opening armies unchanged by holding a Ping squad back and sending it straight into each dead-end door once everything behind it has fallen; Star, Maze and Backbone were not shown to change (Backbone's last standing Border Router 3 is not a dead end). The player is told: the army builder labels the opening "Known opening (reaches 2★)" and the live star panel names the Border Routers still standing. When a standing door is a dead end, the result's "Try next" points at it ("Try next: everything dark needs every Border Router destroyed, and Border Router 3 is still standing with nothing left behind it. Keep a Ping squad back and send it straight into Border Router 3: it attacks the door itself."). Otherwise it names the standing Border Routers and, where the opening reaches 2★, adds "The known opening for this network tops out at 2★." Whether to rewrite those three openings to 3★ is an open owner decision; a rules change (e.g. counting a Border Router with no alive neighbour as dark) is no longer needed to make 3★ possible there.

#### Known openings, played by a human
Every network has a **known opening** (`opening` in `campaign.ts`): the pinned army, a timing a human can follow, and `stars` (2 or 3), the star count both the pinned plan and the text reliably reach. The army builder opens with it on every Map network, whatever army the player used last. `packages/sim/test/openings.test.ts` replays each text literally with human jitter (first click 1–3 s after the attack starts, "at once" bursts 0.2–0.8 s apart, "one a second" ±0.5 s) and requires ≥ 90% of 100 runs to reach `stars` (Star ≥ 80%). Measured share of 100 replays reaching the stated stars (seed 1, `m0-sim-2`):

| # | Network | Stars | Reaches them |
|---|---|---|---|
| 1 | Porch Light | 3 | 95% |
| 2 | Two Doors | 3 | 100% |
| 3 | Night Watch | 3 | 100% |
| 4 | Closed Door | 3 | 100% |
| 5 | Knock First | 3 | 100% (was 73%) |
| 6 | Hidden Rules | 3 | 100% (was 59%) |
| 7 | Star | 2 | 97% |
| 8 | Ring | 2 | 100% |
| 9 | Maze | 2 | 100% |
| 10 | Speed Bump | 3 | 100% |
| 11 | ECMP Split | 2 | 100% |
| 12 | Two Fronts | 3 | 100% |
| 13 | Fortress | 2 | 100% (was 45%; 27–41% across 5 seeds) |
| 14 | Fail Open | 3 | 100% |
| 15 | Backbone | 2 | 100% |

Rewrites after the Levels 3–15 playtest (`openings.test.ts` keeps checks showing why the old timings failed):
- **Knock First** was 73% 3★ and its army had no SYN Flood although the hint said "SYN first". Now 1 SYN Flood into the west border, then the 6 Pings alternating west and north **one every 3 seconds** (100%). The wait after the SYN doesn't matter; Ping spacing of 2 s or less is hit and miss.
- **Hidden Rules** was 59% 3★ at one squad every 4 seconds. Now alternating west and east **one every 5 seconds** (100%).
- **Fortress** was 45% 2★ (55% 0★; 27–41% across seeds 1–5): bimodal, and sensitive to how long the player waits after the SYN burst. Now "Send the 2 SYN Floods into the east Border Router 3, then the 13 Pings alternating the west Border Router 2 and the north Border Router 4, one a second." (army 13 Pings + 2 SYN Floods): 100% 2★ on each of seeds 1–5, and it holds for any wait of 0–10 s after the SYN Floods and any Ping spacing of 1–4 s. No lower threshold or layout/balance fallback is needed.
- **Star, Ring, ECMP Split** now say why "at once" is safe (SYN Floods and Amplifiers are single units that don't load a cable; only Ping squads do) and give the Ping pacing limit: one a second, no slower than one every 1.5 seconds. A Rate Limiter is the top killer from every door there (Rate Limiter 32 on ECMP Split), and at ≥ 2 s between Pings the squads arrive one by one and it grinds them down (2★ → 0★).
- **Two Fronts**: the hint now agrees with the opening (alternate the borders, one squad a second). Both that and pairs reach 3★; only the copy disagreed.

#### End of raid: no "exhausted" while a clock is running (`m0-sim-2`)
The raid used to end `exhausted` as soon as the army was spent and no unit was alive, even with buildings cut off and counting down (the HUD showed "cut off · 9s" clocks that never resolved). Now `exhausted` also requires that no alive weighted building is cut off and not yet dark, and no cable has a pending routing change; otherwise the raid runs on until everything is dark (`total`) or time runs out. `SIM_VERSION` went to `m0-sim-2` because old replays could end at a different tick. Pinned campaign plans can only gain outage from this. Ending a raid by hand (surrender) is still scored normally and pays its stars; the confirm says what is kept and warns about buildings still on their clock, which don't count.

## 4. Home and Overnight (async groundwork)

- **Home** shows your saved network full-screen. It has: Core level and progress, the next Core's unlocks, Credits and stars, **Attack** (opens the Map) and **Edit network**.
- **Overnight:** after 20 minutes away, 1 Ghost ASN raids your saved layout (2 after 3 hours). Ghosts bring 80% of your Core's army, and holding pays a small uptime bonus (40 credits × Core). Nothing raids you before your first Map win. A "Simulate a night" link on Home runs one on demand for playtesting. Each uses a scripted input list drawn from the tactics of your current chapter (e.g. "SYN then Pings from the east"). This runs through the same deterministic sim, so every raid is a real replay you can watch. Raids that beat you suggest what to fix.
- In M1 the server swaps the scripts for real players' raids. The client UI does not change.

## 5. Flow

`Landing → Home ⇄ Map → Raid → Result (stars, Credits) → Home` · `Home → Editor → Home` · `Core upgrade → Reveal → lesson network`

The old sandbox (all presets, every tool) stays available behind `?sandbox` for development and playtests.

## 6. Look: "Lights on"

Your network is **light**. Amber links and lit buildings on a night-navy ground. Every Customer Hub is ringed by tiny house-lights, its subscribers. Hostile traffic is **cold light** (ice blue). **Offline means dark:** a breached or destroyed building and its neighbourhood go out. Outage % is literally how much of your map has gone dark.

- Palette: ground `#081426`, surface `#0e1a2d`, hairline `#1d2b3e`, ink `#fbf9fa / #e6e6e5 / #d7d7d6`, light `#ffc56b` (glow only), hostile `#a8dcff`, action `#fff4e2` with `#040404` labels.
- Type: Host Grotesk for everything. Display weight 500, tight tracking, tabular figures.
- Shape: 16 px surfaces, pill controls, flat cards, no dividers between bands.
- Landing page scroll fade: **night shift to morning.** The landing ground fades from night navy to a light register as you scroll, and the ink flips with it. The page opens at 3 a.m. on call and ends at the morning postmortem. In-game screens stay at night, because the lights need the dark.
