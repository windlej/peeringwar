# Peering War — Live Playtest Report: Levels 3–15

**Run type:** live production site, canonical save (no reset)
**Started:** 2026-12-04T22:28:38Z
**URL:** https://peeringwar.com
**Viewport:** 1086 × 884 CSS px (DPR 2), OpenCode in-app Chromium
**Evidence mode:** visible UI only (accessibility tree + screenshots). Screenshots could not be visually inspected by this agent — see §1.5.

---

## 0. Executive summary

**Run:** one canonical save, levels 3–15, no reset, no purchases beyond Core upgrades. Final: **31★ / ₵3,112**, all five Cores online.

### Top 10 findings

1. **The known openings are frequently unbuildable.** Six levels (10–15) state an opening that needs 10–14 Ping squads, but the selector caps Ping at **8** even when the capacity is 60–70 Gbps. This is the single biggest issue in the game and the root cause of most 0★/2★ ceilings.
2. **Level 12 is the design high point.** Splitting 4 Pings per door within ~1.3 s produced **40/40 surviving pings** and 100% dark at `0:29` — the only zero-loss 3★ in the run.
3. **Level 5 punishes calling off early.** The same army scored 2★ at 87% when called off, then 3★ at 100% when allowed to finish. The last 13% was the 10-second cut-off timer, not missing damage.
4. **The Home page and Map disagree on star totals.** Home shows `5 of 5`, `6 of 6`, `4 of 4`, `5 of 5` (the next-Core requirement) while the Map shows `X of 9`. It is consistent once understood, but it reads as a bug for the whole run.
5. **`offline` and `dark` look like different states, and the UI never says so.** Levels 9, 14, and 15 plateau at 91.2%, 90.6%, and 73.1% while the used border routers show `offline`; if `offline` is not counted as dark, those last buildings are unreachable.
6. **Rate Limiter 32 is invisible until the result screen.** It stops 27–33 pings per run in level 11 and dominates 13/15, yet no preview or in-raid text names it.
7. **`None fired` appears after losses and with live defenses.** Level 4 shows it after 5 Ping losses; level 12 shows it with 2 firewalls and 2 IDS sensors alive.
8. **Amplifiers can be wasted on a shared target.** Level 12's 4 amps report `cut no cables`; level 13's 4 amps do the same. The preview does not warn that both doors point at one cable.
9. **The 2★ band is enormous.** 69.1%, 82.3%, 87.7%, 89.5%, 90.6%, and 91.2% all display `2 of 3 stars`, so the badge tells the player very little about proximity to 3★.
10. **The economy is generous; stars are the real gate.** Core costs total ₵3,350 and the run ends with ₵3,112. Each chapter can be unlocked while skipping its 0★ wall, but "three-star the whole Map" cannot be completed with the current 8-squad cap.

### Progression table

| Chapter | Levels | Stars | Status |
|---|---|---|---|
| Home Lab | 1–3 | **9 / 9** | complete |
| SOHO | 4–6 | **9 / 9** | complete |
| Small ISP | 7–9 | **4 / 9** | 7 blocked at 0★; 8, 9 at 2★ |
| Regional ISP | 10–12 | **5 / 9** | 10 at 2★, 11 blocked at 0★, 12 at 3★ |
| Metro Carrier | 13–15 | **4 / 9** | 13 blocked at 0★; 14, 15 at 2★ |
| **Total** | **3–15** | **31★** | **₵3,112** |

### Levels completed / blocked
- **3★ cleared:** 3, 4, 5, 6, 12.
- **2★ banked:** 8, 9, 10, 14, 15.
- **0★ blocked after 3 attempts:** 7, 11, 13.
- **All 13 levels were played;** the campaign reached the final network and the top Core.
- **Coverage:** 5/13 levels at 3★ (38%), 10/13 cleared at any star (77%), 3/13 blocked at 0★ (23%).

### Biggest blockers
1. **8-squad Ping cap vs 10–14 Ping openings** (levels 10–15).
2. **Invisible Rate Limiter 32** (levels 7, 11, 13, 15).
3. **`offline` vs `dark` ambiguity** (possibly) capping 9/14/15 at 2★.
4. **Contradictory timing advice** in levels 7 and 12.
5. **Wasted Amplifiers on shared/redundant cables** (12, 13).

---

## 1. Method & environment

### 1.1 Actual viewport and browser
- 1086 × 884 CSS pixels, devicePixelRatio 2.
- OpenCode in-app Chromium, driven through the browser tool (click, snapshot, screenshot).
- No devtools, no DOM inspection, no localStorage, no network inspection, no source reading.

### 1.2 Save state at start (verified, not reset)
| Field | Expected | Actual | Match |
|---|---|---|---|
| Credits | ₵528 | ₵528 | yes |
| Stars (header) | 6 | 6 | yes |
| Core 1 chapter | 6/9 | Map: `6 of 9 stars`; Home page: `5 of 5 stars` | yes on Map; Home uses the next-Core requirement as its denominator |
| Porch Light | 3★ | `Best 3 of 3 stars` | yes |
| Two Doors | 3★ | `Best 3 of 3 stars` | yes |
| Night Watch | 0★ | `Best 0 of 3 stars` | yes |
| Core 2 upgrade | available at Home for ₵250 | `Upgrade to Core 2 · 5★ + ₵250` | yes |

### 1.3 Start-of-run anomaly
The Home page says `5 of 5 stars from the Home Lab chapter · stars done` while the Map and header both say 6 stars and the Map chapter card says `6 of 9 stars`. Across the run the Home denominator always matched the **next Core's star requirement** (5, then 6, then 4, then 5) while the Map always showed `/9`. It is therefore a misleading denominator rather than lost progress, but it reads as a contradiction at every gate (BUG-001).

### 1.4 Rules followed
- No progress reset; no purchases.
- Credits spent only on Core upgrades.
- Suggested army used first; experiments only with a stated hypothesis.
- 3-minute blocker rule.
- Max 3 attempts per level, then bank best and proceed only if next level is unlocked.

### 1.5 Time and screenshot limitations
- Wall clock at first screenshot: 2026-12-04T22:28:38Z.
- Screenshots were captured for the first two states only (start and Map-after-level-3). After that, the run used the accessibility tree because **this model cannot view images**. All findings below are based on the accessibility tree (exact visible text) and timers. No visual claims are made beyond text/ARIA descriptions.
- Several result sentences and known openings are truncated by the game itself on this viewport (`… [+45 chars]`, `… [+221 chars]`). Those gaps are marked in the level sections.

### 1.6 Input quirks observed
- Clicking during the attack phase occasionally produced stale element refs when the raid ended between snapshot and click. Re-snapshot resolved it.
- The attack timer advances in whole seconds and is the only reliable clock in text. Unattended waits advanced it unevenly (roughly 0.25–1.5 game seconds per real second), so wall-clock and game-clock diverge.
- The `1× / 2× / 4×` speed toggle (hotkey `F`) changes how fast the raid clock runs. At `4×`, a 1:30 raid can expire during a long click sequence; the UI gives no warning. Most of the late run used `4×` for waiting.
- `End raid` sometimes required two clicks: the first opened the confirm dialog, and the confirm button's ref had to be taken from the fresh dialog tree, not the underlying `End raid` button.

### 1.7 Final state (verified)
| Field | Value |
|---|---|
| Credits | `₵3,112` |
| Stars (header) | `31` |
| Home Lab | `9 of 9 stars` |
| SOHO | `9 of 9 stars` |
| Small ISP | `4 of 9 stars` |
| Regional ISP | `5 of 9 stars` |
| Metro Carrier | `4 of 9 stars` |
| Core | `Core 5 Metro Carrier` (`TOP OF THIS BUILD`) |

---

## 2. Progression ledger

| # | Level | Core | Unlocked? | Attempts | Best stars | Payout (first/new best) | Credits after | Notes |
|---|---|---|---|---|---|---|---|---|
| 3 | Night Watch | 1 | yes | 2 | 3★ | +₵120 (2★ first clear), +₵78 (3★ new best) | 726 | 100% dark at 0:45; 8 buildings cut off |
| — | Core 2 upgrade | — | — | — | — | −₵250 | 476 | Core 2 SOHO online |
| 4 | Closed Door | 2 | yes | 1 | 3★ | +₵360 | 836 | 100% dark at 0:14; single firewall gate |
| 5 | Knock First | 2 | yes | 2 | 3★ | +₵240 (2★), +₵156 (3★) | 1,232 | 100% dark at 0:29 |
| 6 | Hidden Rules | 2 | yes | 1 | 3★ | +₵360 | 1,592 | 100% dark at 1:05; Traceroute used |
| — | Core 3 upgrade | — | — | — | — | −₵600 | 992 | Core 3 Small ISP online; 18★ |
| 7 | Star | 3 | yes | 3 | 0★ | ₵0 | 992 | 3 attempts, best 5.9%; never earned a star |
| 8 | Ring | 3 | yes | 1 | 2★ | +₵400 | 1,392 | 82.3% dark; time ran out |
| 9 | Maze | 3 | yes | 3 | 2★ | +₵400, +₵60, +₵60 | 1,912 | best 91.2%; 4 amps cut 4 cables |
| 10 | Speed Bump | 4 | yes | 3 | 2★ | +₵600, +₵90, +₵90 | 1,692 | best 89.5%; known 12-Ping opening blocked by 8-squad cap |
| 11 | ECMP Split | 4 | yes | 3 | 0★ | ₵0 | 1,692 | best 38.2%; Rate Limiter 32 stopped 27–33 pings/run |
| 12 | Two Fronts | 4 | yes | 1 | 3★ | +₵900 | 2,592 | 100% at 0:29; 40/40 pings survived |
| — | Core 5 upgrade | — | — | — | — | −₵1,500 | 1,092 | Core 5 Metro Carrier online; 27★ |
| 13 | Fortress | 5 | yes | 3 | 0★ | ₵0 | 1,092 | best 22.2%; 8-squad Ping cap blocks the 12-Ping opening |
| 14 | Fail Open | 5 | yes | 3 | 2★ | +₵800, +₵120, +₵120 | 2,132 | best 90.6% |
| 15 | Backbone | 5 | yes | 3 | 2★ | +₵400, +₵460, +₵120 | 3,112 | best 73.1%; 4 amps cut 4 cables |

---

## 3. Level 3 — Night Watch

### Snapshot
- **Number/name:** 3 · Night Watch
- **Core:** 1 (Home Lab)
- **Unlock requirement:** none beyond Core 1
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 3 of 3
- **Status:** cleared

### Brief verbatim
Level card:
> `3. Night Watch: An IDS sensor can only shoot one thing at a time. Best 0 of 3 stars.`

Launch dialog:
> `NETWORK 3 · CORE 1`
> `Night Watch`
> `An IDS sensor can only shoot one thing at a time.`
> `Tip: Come in from two sides so it can’t cover both.`
> `Known opening: 4 Ping Floods, alternating the west and north borders, one squad every 2 seconds.`

Army selector:
> `Suggested army selected`
> `Attack capacity 20 / 20 Gbps`
> `Ping Flood 5 Gbps per squad`
> `Swarm of five. Hits the nearest service. Too many at once jam a thin cable.`
> `SYN Flood unlocks at Core 2, Amplifier at Core 3.`

### New idea / mechanic
An IDS Sensor has a single-target fire cycle. Two simultaneous or closely spaced threats from different doors overload it. The level teaches **entry-point timing**, not raw payload size.

### Map & entry points
Defending network description:
> `Defending network: 11 buildings (1 NOC, 2 Border Routers, 3 Routers, 2 IDS Sensors, 2 Customer Hubs, 1 DNS Server), 10 cables. 0 of 11 dark, 0% of the network d…`

Scout buttons:
- `Border Router 2 · left`
- `Border Router 3 · top`

### Army / loadout & capacity
- `Ping Flood ×4` selected by default.
- `Attack capacity 20 / 20 Gbps`; each squad is `5 Gbps`; 4 squads = 20 Gbps.
- No other payload at Core 1.

### Scout previews (exact)
- From `Border Router 2` (`left`): `Ping → NOC`
- From `Border Router 3` (`top`): `Ping → NOC`

Both previews name only the final destination. Neither preview shows the intermediate chain (border router → router → IDS → NOC), so the path and the IDS location had to be inferred from the result screen and status messages. **Observed:** preview text. **Inferred:** both doors converge on NOC and pass an IDS sensor.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout | What changed |
|---|---|---|---|---|---|---|---|
| 1 | Ping Flood ×4 (20 Gbps) | Alternate left/top every ~2 s: left, top, left, top | Alternating doors every 2 s should make the IDS split fire; at least 2 squads reach NOC, likely 2–3★ | 59% dark; NOC + 4 cut-off buildings dark; called off at 0:43 | 2★ | +₵120 first clear | Learned that NOC destruction alone is not 3★ |
| 2 | Ping Flood ×4 (20 Gbps) | Two per door ~3 s apart: left, left, top, top | Two per door 3 s apart will overload the single-target IDS; cascade should darken all 11 and earn 3★ | 100% dark at 0:45; 11/11 dark | 3★ | +₵78 new best | Correct timing produced a total blackout |

### Exact event log (attempt 1)
- `SCOUTING` · `Auto-start in 0:29`
- `ATTACK` · `Time left 1:28`
- Click `Border Router 2 · left` → timer `1:24`, payload `Ping Flood ×3`, `0% dark`
- Click `Border Router 3 · top` → timer `1:21`, payload `Ping Flood ×2`, status `Routing changed around the Border Router 2–Router 10 cable`
- Two more alternating clicks → `Ping Flood ×0`, status `Routing changed around the Border Router 3–Router 11 cable`
- At `1:00`: `26% dark`, `1 of 11 dark`, `1 of 3 stars earned`, status `NOC destroyed` / `★ The NOC went dark`
- Attempt 1 ended by `End raid` at `0:43` (result quote: `you called it off`)

### Result screen (attempt 1)
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵120 first clear`
> `59.0% dark · you called it off at 0:43`
> `NOC 1 was destroyed. 4 buildings behind it were cut off and went dark. IDS Sensor 31 stopped 5 of 20 pings (363k damage).`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`
> `For 3★: two squads through each door, about 3 seconds apart at each door (2.5–4 s is safe). The gap between the doors doesn’t matter.`

Attackers table:
| Unit | Sent | Lost | Damage |
|---|---|---|---|
| Ping Flood | 20 | 5 | 4.4M |

Defenses table:
| Building | Kills | Damage |
|---|---|---|
| IDS Sensor 31 | 5 | 363k |

Cut off and went dark:
> `Router 12 at 0:34 · Customer Hub 40 at 0:34 · Customer Hub 41 at 0:34 · DNS Server 60 at 0:34`

### Exact event log (attempt 2)
- Sequence executed: left at `1:27`, left at `1:24`, top at `1:21`, top immediately after (timing error — the last pair was <1 s apart, not the planned 3 s).
- At `1:06`: `0% dark`, both border routers eventually showed `· offline`.
- At `0:51`: `31% dark`, `2 of 11 dark`, `0 of 3 stars earned`, status `Routing changed around the Router 10–NOC cable`.
- The raid then resolved automatically at `0:45` with `100% dark`.

### Result screen (attempt 2)
> `Total blackout`
> `3 of 3 stars: half dark, NOC dark, all dark`
> `+₵78 new best on this network`
> `100.0% dark · everything went dark at 0:45`
> `Your swarm flooded the cable from NOC 1 to IDS Sensor 31. 6 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 31 stopped 8 of 20 pings (…`

Attackers table:
| Unit | Sent | Lost | Damage |
|---|---|---|---|
| Ping Flood | 20 | 8 | 8.0M |

Defenses table:
| Building | Kills | Damage |
|---|---|---|
| IDS Sensor 31 | 8 | 545k |

Cut off and went dark:
> `Router 10 at 0:44 · IDS Sensor 30 at 0:44 · Router 11 at 0:45 · Router 12 at 0:45 · IDS Sensor 31 at 0:45 · Customer Hub 40 at 0:45 · Customer Hub 41 at 0:45 · …`

### What happened: observed vs inferred
**Observed**
- 8 of 20 pings were lost to a single IDS.
- The network went from 31% dark at `0:51` to 100% dark at `0:45` (a 10-second cut-off delay after the cable to the NOC was flooded).
- A 2★ result paid ₵120 `first clear`; the later 3★ result paid ₵78 `new best`.
- Destroying the NOC alone produced 59% dark; the remaining 41% only fell after the cut-off timer elapsed.

**Inferred**
- The IDS has a reload/cooldown long enough that two squads spaced ~3 s apart let the second through.
- Sending two squads through the same door too close together (<1 s) is worse than spacing them; they jam or are both covered.
- `all dark` requires cut-off buildings to finish their 10-second dark timer, not just the NOC kill.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-001 | Low | Home page says `5 of 5 stars` while Map/header say 6 and `6 of 9` | Open Home, read chapter line; open Map, read chapter card |
| CONF-001 | Medium | Scout preview shows only `Ping → NOC`; does not show route chain, IDS, or first target | Launch level 3, scout either border router |
| CONF-002 | Medium | `NOC destroyed` status appeared while stars still showed 1 of 3 and 26% dark; result later awarded 2★ | Destroy NOC, watch status vs star row |
| CONF-003 | Low | Result screen says `you called it off` even after the network was already at 59%; the surrender dialog says `It counts as a loss` though a 2★ result and payout were awarded | End raid after partial progress |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | Star row explicitly names `half dark`, `NOC dark`, `all dark`. |
| Control clarity | 5 | `Click a Border Router to send a squad. Shift+click sends five.` is clear, but the route preview is one line. |
| Cause–effect clarity | 4 | IDS kills appear only in the result table; during the raid the player sees `Routing changed…` but not who shot what. |
| Visual hierarchy | 5 | Timer, dark %, and star row are the dominant text; scout buttons are clearly separated. |
| Tension | 6 | 10-second cut-off delay creates a real will-it-cascade moment. |
| Fairness | 5 | Known opening + explicit 3★ recipe in result screen; first attempt still underperformed due to timing. |
| Trust | 5 | Payoff rules are stated, but the 5/5 vs 6/9 star contradiction undermines confidence. |
| Originality | 6 | Single-target IDS vs multi-door swarm is a clean networking idea. |
| Desire to continue | 6 | Result screen gives a concrete next hypothesis. |
| Confidence | 4 | Route chain and IDS behavior are only partially observable. |

### Next unlock / state
- 3★ banked; Home Lab `9 of 9 stars`.
- Credits `₵726` after payouts.
- `Upgrade to Core 2 · 5★ + ₵250` still shown on Home; upgrading is the next gate.

---

## 4. Level 4 — Closed Door

### Snapshot
- **Number/name:** 4 · Closed Door
- **Core:** 2 (SOHO)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 3 of 3
- **Status:** cleared first attempt

### Brief verbatim
Map card:
> `4. Closed Door: Break the only gate and everything behind it goes dark. Best 0 of 3 stars.`

The level teaches that a **single chokepoint** (one firewall / one border) collapses the whole downstream network. The card copy is the only launch text preserved in the run log; the dialog itself was not re-captured verbatim.

### New idea / mechanic
A single gate protects everything behind it. Breaking that one firewall should darken the entire subtree at once, unlike levels 3 and 6 where multiple sensors and paths spread the damage.

### Scout / Traceroute
> `Traceroute revealed 1 firewall on the Ping (nearest service) path`

Only one firewall sat on the Ping path, confirming a single-gate topology. **Observed:** the Traceroute sentence and one firewall on the path. **Inferred:** the rest of the network hangs off that gate.

### Army / loadout
- `Ping Flood ×7` (35 Gbps of a 35 Gbps capacity).
- No SYN or Amplifier needed at Core 2 for this topology.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | Ping Flood ×7 | Send 7 Pings at ~1 s into the only border | The first Pings destroy the single firewall; the cut-off timer then darkens everything behind it, so 3★ should arrive without a second wave | 100% dark at 0:14; `None fired`; 35 sent, 5 lost, 3.0M dmg | 3★ | +₵360 |

### Result
> `+₵360 first clear`
> `100.0% dark · everything went dark at 0:14`

Attackers table:
| Unit | Sent | Lost | Damage |
|---|---|---|---|
| Ping Flood | 35 | 5 | 3.0M |

Defenses table reported `None fired`, i.e. no defensive building dealt damage. This contradicts later levels where firewalls/IDS always appear in the Defenses table even when destroyed; see BUG-003.

### What happened: observed vs inferred
**Observed**
- The raid resolved at `0:14`, far faster than the 1:30 limit.
- The result reported `None fired` and only one gate was on the path.
- 5 of 35 Ping units were lost despite `None fired`.

**Inferred**
- `None fired` likely means no *surviving* defensive building fired, not that the firewall never fired.
- The 5 lost Pings were probably absorbed by the firewall before it died.
- A 14-second clear sets the expectation that later levels scale by adding redundant paths, not by adding raw HP.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-003 | Medium | `None fired` shown after 5 Ping units were lost; no defensive building appears in the table | Finish level 4 |
| CONF-021 | Low | The launch dialog text was not captured; only the map card and Traceroute sentence survive in the log | Reopen level 4 |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | Card copy explicitly says breaking the only gate darkens everything. |
| Control clarity | 6 | One border, one payload type, one decision. |
| Cause–effect clarity | 5 | Fast total blackout is legible, but `None fired` hides the firewall's contribution. |
| Tension | 4 | Low: one wave, no real failure state. |
| Fairness | 6 | Teaches the single-gate idea cleanly. |
| Trust | 5 | `None fired` after 5 losses is confusing. |
| Originality | 5 | Simple but effective topology lesson. |
| Desire to continue | 6 | Fast clear and a new chapter. |
| Visual hierarchy | 5 | Timer, dark %, and star row dominate a one-door screen. |
| Confidence | 6 | Single gate, one wave, 14 s clear; few unknowns. |

### Next unlock / state
- Credits `₵836`, stars `12` (Home 9 + SOHO 3).
- Level 5 `Knock First` visible under SOHO.

---

## 5. Level 5 — Knock First

### Snapshot
- **Number/name:** 5 · Knock First
- **Core:** 2 (SOHO)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 3 of 3
- **Status:** cleared on attempt 2

### Brief verbatim
Map card:
> `5. Knock First: Open the gate, then send the crowd. Best 0 of 3 stars.`

Launch tip:
> `Tip: SYN first, wait a few seconds, then the Pings.`

The suggested army / known opening used `7 Ping Flood`, alternating doors, instead of the tip's SYN-first plan. That mismatch is recorded as CONF-004.

### New idea / mechanic
Two-stage assault: knock the gate open with SYN, then push the crowd through. The tip explicitly sequences payload types; the suggested army does not include the SYN it tells you to use.

### Army / loadout
- Suggested: `7 Ping Flood`, `35 / 35 Gbps`.
- No SYN in the suggested loadout despite the tip.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | Ping Flood ×7 | Alternate doors every ~2 s, then call it off when the cascade looks finished | 7 Pings should open the gate; if the last buildings are cut off, waiting should finish them | 87% dark; called off at 0:25; 35 sent, 0 lost, 8.2M dmg | 2★ | +₵240 |
| 2 | Ping Flood ×7 | Same alternating doors, but let the raid run to the end | The 10-second cut-off timer will take 87% to 100% if the last gate is already down | 100% dark at 0:29; 35 sent, 0 lost, 9.7M dmg | 3★ | +₵156 new best |

### Exact results
Attempt 1:
> `2 of 3 stars`
> `87% dark · you called it off at 0:25`
> `+₵240`
> 35 Ping sent, 0 lost, 8.2M dmg.

Attempt 2:
> `3 of 3 stars`
> `100.0% dark · everything went dark at 0:29`
> `+₵156 new best`
> 35 Ping sent, 0 lost, 9.7M dmg.

### What happened: observed vs inferred
**Observed**
- Calling off at 87% banked only 2★ and `+₵240`.
- Re-running the same army and waiting produced 100% at `0:29` and `+₵156 new best`.
- 0 Pings were lost in both runs.

**Inferred**
- The level is a patience test: the last 13% is the cut-off delay, not missing damage.
- `End raid` at 87% converts a would-be 3★ into a 2★ because the result snapshots the network at that instant.
- The tip's SYN-first plan was unnecessary; the suggested 7-Ping wave was sufficient.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| CONF-004 | Medium | Tip says `SYN first`, but the suggested army is 7 Ping and contains no SYN | Open level 5 launch dialog, read tip, click `Use suggested army` |
| BUG-002 | Medium | `End raid` at 87% reported `It counts as a loss` yet awarded 2★ and ₵240; same dialog earlier said calling off is a loss | End a raid after partial progress |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | `Open the gate, then send the crowd.` |
| Control clarity | 5 | Door buttons are clear; the tip contradicts the loadout. |
| Cause–effect clarity | 4 | 87% → 100% is invisible until it happens. |
| Tension | 6 | The final cascade genuinely looks stalled. |
| Fairness | 5 | Same army, same plan, different result purely from waiting. |
| Trust | 4 | Tip vs suggested army contradiction. |
| Originality | 5 | Two-stage payload idea is sound. |
| Desire to continue | 5 | Result screen explains the missing 13%. |
| Visual hierarchy | 5 | Timer/dark %/stars are clear; door buttons lack route detail. |
| Confidence | 4 | Outcome flips on waiting; the cut-off timer is invisible. |

### Next unlock / state
- Credits `₵1,232`, stars `15` (Home 9 + SOHO 6).
- Core 3 purchasable (`6★ + ₵600`) but not bought until after level 6.

---

## 6. Level 6 — Hidden Rules

### Snapshot
- **Number/name:** 6 · Hidden Rules
- **Core:** 2 (SOHO)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 3 of 3
- **Status:** cleared first attempt

### Brief verbatim
Launch dialog:
> `NETWORK 6 · CORE 2`
> `Hidden Rules`
> `Rules are hidden until you trace them.`
> `Tip: Use your Traceroute (T) before you commit.`
> `Known opening: 7 Ping Floods, alternating the west and east borders, one squad every 4 seconds.`

Army:
> `Attack capacity 35 / 35 Gbps`
> `Ping Flood 5 Gbps per squad`

### New idea / mechanic
Firewall rules are **hidden** during scouting. A one-use `Traceroute` reveals how many firewalls are on a payload's path, but not their rules. The player must commit without full information.

### Map & entry points
Defending network:
> `Defending network: 13 buildings (1 NOC, 2 Border Routers, 2 Routers, 2 Firewalls, 2 IDS Sensors, 2 Customer Hubs, 1 Credit Vault, 1 DNS Server), 12 cables.`

Scout buttons:
- `Border Router 2 · left`
- `Border Router 3 · right`

### Scout previews (exact)
- From `Border Router 2` (`left`): `Ping → NOC`
- From `Border Router 3` (`right`): `Ping → NOC`

### Traceroute
> `Traceroute revealed 1 firewall on the Ping (nearest service) path`

The button then changed to `Traceroute used` and was disabled for the rest of the scouting phase. It appears to be **once per raid**, not per border.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | Ping Flood ×7 | Alternate left/right every 4 s: left, right, left, right, left, right, left | 4-second spacing avoids the thin-cable jam; alternating doors spreads the IDS/firewall fire and the trailing Pings finish the cut-off buildings | 100% dark at 1:05; 35 sent, 5 lost, 11M dmg | 3★ | +₵360 |

### Exact event log
- `SCOUTING` · `Auto-start in 0:29`
- Traceroute on the right border → `Traceroute revealed 1 firewall on the Ping (nearest service) path`
- `Start now ⏎`
- Click order `left, right, left, right, left, right, left` at ~4.1 s intervals.
- Payload count after each click: `×6, ×5, ×4, ×3, ×2, ×1, ×0`.
- At `1:13`: `4% dark`, `0 of 3 stars`, both borders still online.
- After a 15 s wait: `87% dark`, `2 of 3 stars`, right border `offline`, timer `0:36`.
- After a further 30 s: `100% dark`, `3 of 3 stars`, `Total blackout`.

### Result screen
> `Total blackout`
> `3 of 3 stars: half dark, NOC dark, all dark`
> `+₵360 first clear`
> `100.0% dark · everything went dark at 1:05`
> `Firewall 21 was destroyed. 8 buildings behind it were cut off and went dark. Firewall 20 dealt the most damage (150k damage).`

Attackers table:
| Unit | Sent | Lost | Damage |
|---|---|---|---|
| Ping Flood | 35 | 5 | 11M |

### What happened: observed vs inferred
**Observed**
- A single wave of 7 Pings at 4 s spacing produced 3★.
- The dark percentage jumped from `4%` to `87%` during an unattended wait, then to `100%`.
- The result credited `Firewall 21` with being destroyed and `Firewall 20` with the most damage.

**Inferred**
- The hidden rule was probably "each firewall only fires on one path", so alternating borders let half the wave through.
- The jump from 4% to 87% is the 10-second cut-off cascade again; the network looked almost untouched for most of the raid.
- `Firewall 20 dealt the most damage` while `Firewall 21 was destroyed` means the *surviving* firewall is not necessarily the one that dealt damage.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| CONF-005 | Medium | Traceroute is described as revealing `firewall rules`, but the status only counts firewalls on the path | Use Traceroute; compare to the dialog copy |
| BUG-003 | Medium | Level 4 result says `None fired`; levels 6–9 always list damage even when the firewall is destroyed | Compare Defenses tables across levels |
| BUG-004 | Low | Chapter card lagged at `6 of 9 stars` after this 3★ clear (header went to 18★); it showed `9 of 9` only after the Core 3 purchase, suggesting the card displays the unlock threshold until the gate is taken | Finish level 6, click `Back to the Map`, read SOHO card |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | Star row and result copy are explicit. |
| Control clarity | 6 | Two doors, one payload, clear hotkeys. |
| Cause–effect clarity | 4 | The 4% → 87% jump is not explained in-raid. |
| Tension | 6 | Long flat period then a huge cascade. |
| Fairness | 5 | Traceroute helps, but the hidden rules are still opaque. |
| Trust | 4 | `Hidden Rules` plus the star-card mismatch. |
| Originality | 6 | Hidden-rule scouting is a strong idea. |
| Desire to continue | 6 | Core 3 unlock is visible. |
| Visual hierarchy | 6 | Traceroute status and the star row are easy to scan. |
| Confidence | 5 | Hidden rules are only revealed as a count. |

### Next unlock / state
- Credits `₵1,592`, stars `18`.
- Core 3 purchased at Home for `₵600` → credits `₵992`, `Core 3 Small ISP` online, `Small ISP 0 of 9 stars`.

---

## 7. Level 7 — Star

### Snapshot
- **Number/name:** 7 · Star
- **Core:** 3 (Small ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 0 of 3
- **Status:** blocked after 3 attempts; next level still unlocked

### Brief verbatim
Launch dialog:
> `NETWORK 7 · CORE 3`
> `Star`
> `A cable with no backup is a weak point.`
> `Tip: Pings only chip at the NOC. Amplifiers cut the cables with no backup.`
> `Known opening: Send the 3 SYN Floods and 2 Amplifiers into the west Border Router 2 at once. Once the Amplifiers are out, wait 5 seconds, then send the 6 Pings into the north …` *(truncated in the accessible tree)*

Army:
> `Attack capacity 35 / 50 Gbps` initially; suggested army filled `46 / 50` with `Ping Flood ×6`, `SYN Flood ×3`, `Amplifier ×2`.

Unit costs revealed in the level 9 dialog and reused here:
- `Ping Flood 5 Gbps per squad`
- `SYN Flood 2 Gbps per unit`
- `Amplifier 5 Gbps per unit`

### New idea / mechanic
**Weak cables** (no backup path) are the real target. Pings chip the NOC; Amplifiers park on a cable with no backup and flood it. A star topology with a single uplink is fragile; a ring is resilient (set up for level 8).

### Map & entry points
Defending network:
> `Defending network: 22 buildings (1 NOC, 3 Border Routers, 6 Routers, 2 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 2 Credit Vaults, 1 DNS Server), 12 cables.`

Scout buttons:
- `Border Router 2 · left`
- `Border Router 4 · top`
- `Border Router 3 · right`

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · left | `NOC` | `Firewall 20` | `Router 14–NOC cable` |
| BR 4 · top | `NOC` | `Firewall 20` | `Router 15–Router 10 cable` |
| BR 3 · right | `NOC` | `Firewall 21` | `Router 14–NOC cable` |

All three Pings target the NOC directly; amplifiers target different weak cables.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 6 Ping, 3 SYN, 2 Amp | Burst 3 SYN + 2 Amp into left, then 6 Ping into top | SYN opens Firewall 20, amps cut the left uplink, Pings finish the NOC | 5.9% dark; `the army was spent` at 0:36 | 0★ | ₵0 |
| 2 | 6 Ping, 3 SYN, 2 Amp | Same order but space every squad 1.5 s; wait 5 s; Pings at 2.5 s | Spacing avoids the entry-cable jam and lets each payload land | 2.9% dark; `the army was spent` at 1:01 | 0★ | ₵0 |
| 3 | 6 Ping, 3 SYN, 2 Amp | SYNs left, Amps left, 5 s pause, all Pings top at 2.5 s | The known opening's geometry should still work with spaced clicks | 0.0% dark; `time ran out` at 1:30 | 0★ | ₵0 |

### Exact result quotes
Attempt 1:
> `0 of 3 stars`
> `5.9% dark · the army was spent at 0:36`
> `Firewall 20 was destroyed. Your squads overlapped on the entry cable at Border Router 4 and jammed it (0:09). Rate Limiter 32 stopped 25 of 30 pings (1.9M damage).`
> `Try next: after each squad, wait for the entry cable to clear before sending the next one there, or alternate borders.`

Attempt 2:
> `0 of 3 stars`
> `2.9% dark · the army was spent at 1:01`
> `Firewall 20 was destroyed. Rate Limiter 32 stopped 15 of 35 attackers (2.1M damage).`
> `Try next: the NOC going dark earns a star on its own. Lead with the border closest to it.`

Attempt 3:
> `0 of 3 stars`
> `0.0% dark · time ran out at 1:30`
> `Rate Limiter 32 stopped 11 of 30 pings (1.3M damage).`
> `Try next: the NOC going dark earns a star on its own. Lead with the border closest to it.`

### Attackers tables
| Attempt | Unit | Sent | Lost | Damage |
|---|---|---|---|---|
| 1 | Ping Flood | 30 | 30 | 2.2M |
| 2 | Ping Flood | 30 | 30 | 2.4M |
| 3 | Ping Flood | 30 | 30 | 2.2M |

SYN/Amplifier rows were truncated on this screen and are not recorded.

### What happened: observed vs inferred
**Observed**
- All three attempts ended with 0★ and 100% of the Ping force lost.
- Attempt 1 explicitly reported `Your squads overlapped on the entry cable at Border Router 4 and jammed it (0:09)`.
- Attempts 2 and 3 spaced the clicks but still lost all 30 Pings to `Rate Limiter 32`.
- `Rate Limiter 32` is the dominant defender: 25, 15, and 11 kills across the three runs.

**Inferred**
- The limiting factor is **Rate Limiter 32**, not the firewall. Sending more Pings into the same path feeds the limiter.
- The known opening's `at once` instruction for SYN/Amps conflicts with the result screen's `wait for the entry cable to clear` advice. The game gives contradictory timing guidance.
- The 10-second cut-off cascade cannot rescue a raid where the Pings never reach the target; no star was earned even though `Firewall 20` died every run.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| CONF-006 | High | Known opening says send SYN/Amps `at once`, but the result screen says overlapping squads jam the entry cable | Attempt 1 of level 7 |
| BUG-005 | Medium | Attempt 1 sent 6 Pings but the Attacker table says `Ping Flood 30 sent`; `30` is *units*, not squads, and the UI never explains the unit/squad distinction | Read army (`×6`) vs result (`30 sent`) |
| BUG-006 | High | `0.0% dark` after the full army was spent, yet `Firewall 20 was destroyed` in attempts 1–2 | Finish level 7 attempt 3 |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 7 | Card copy names the exact mechanic. |
| Control clarity | 5 | Three payloads, three doors, but no in-raid feedback on which cable is weak. |
| Cause–effect clarity | 3 | Firewall dies, nothing goes dark; rate limiter eats the wave silently. |
| Tension | 3 | Long waits with no progress. |
| Fairness | 2 | Contradictory timing advice and an invisible rate limiter. |
| Trust | 2 | 3 attempts, 0 stars, same result despite changed spacing. |
| Originality | 6 | Weak-cable topology is a good idea. |
| Desire to continue | 3 | The next level is open, but this one feels unsolved. |
| Visual hierarchy | 5 | Timer/dark %/stars readable, but no cue for the Rate Limiter. |
| Confidence | 2 | Three runs, no visible lever; advice contradicts itself. |

### Next unlock / state
- Credits unchanged at `₵992`.
- Best `0 of 3`; `8. Ring` and `9. Maze` already unlocked because chapter stars were banked from levels 4–6, not because level 7 was cleared.

---

## 8. Level 8 — Ring

### Snapshot
- **Number/name:** 8 · Ring
- **Core:** 3 (Small ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 2 of 3
- **Status:** cleared (2★) first attempt; 3★ not retried

### Brief verbatim
Launch dialog:
> `NETWORK 8 · CORE 3`
> `Ring`
> `Redundancy shrugs off a cut cable.`
> `Tip: Cutting won’t work here. Pick the border with the clearest path.`
> `Known opening: Send the 3 SYN Floods into the east Border Router 3 at once, and the 8 Pings into the north Border Router 4, one a second.`

Army:
> `Attack capacity 46 / 50 Gbps`
> `Ping Flood ×6`, `SYN Flood ×3`, `Amplifier ×2`

### New idea / mechanic
A **ring** has a backup path, so cutting one cable does not isolate anything. The lesson is the inverse of level 7: redundancy defeats cable cuts, so you must attack the service/route directly instead of the link.

### Map & entry points
Defending network:
> `Defending network: 22 buildings (1 NOC, 3 Border Routers, 6 Routers, 2 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 2 Credit Vaults, 1 DNS Server), 12 cables.`

Scout buttons:
- `Border Router 2 · left`
- `Border Router 4 · top`
- `Border Router 3 · right`

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · left | `NOC` | `Firewall 20` | `Customer Hub 40–Router 10 cable` |
| BR 4 · top | `NOC` | `Firewall 20` | `Credit Vault 50–Router 15 cable` |
| BR 3 · right | `NOC` | `Firewall 21` | `Customer Hub 41–Router 11 cable` |

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 6 Ping, 3 SYN, 2 Amp | Follow known opening: SYN×3 right, Ping×6 top at 1 s; then use both Amplifiers on the remaining doors when progress stalls | The ring will shrug off the first cut, but the second cut on a different branch should isolate a whole side | 82.3% dark at 1:30; `time ran out`; 30 Ping sent, 30 lost, 1.4M dmg; 2 Amps cut 2 cables | 2★ | +₵400 |

### Exact event log
- `SCOUTING` · `Auto-start in 0:29`
- `Start now ⏎`
- SYN ×3 → right border at ~1.2 s spacing: `0% dark`, no status text.
- Ping ×6 → top border at ~1 s spacing: `12% dark` at `1:05`.
- After 15 s: `15% dark`, `0 of 3 stars`.
- Amplifier selected → one to left, one to right.
- Within 8 s of the amplifiers: `82% dark`, `2 of 3 stars`.
- Held at `82%` for the rest of the raid; result at `1:30`.

### Result screen
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵400 first clear`
> `82.3% dark · time ran out at 1:30`
> `Firewall 21 was destroyed. 17 buildings behind it were cut off and went dark. Rate Limiter 32 stopped 15 of 30 pings (1.4M damage).`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attackers table:
| Unit | Sent | Lost | Damage |
|---|---|---|---|
| Ping Flood | 30 | 30 | 1.4M |
| Amplifier | 2 | 0 | cut 2 cables |

### What happened: observed vs inferred
**Observed**
- SYN×3 + Ping×6 alone reached only `15%` by the time the wave was spent.
- Two Amplifiers, sent to two different borders, jumped the result to `82%` in under 8 seconds.
- The result credited `Firewall 21` and a single cable (`17 buildings behind it`) for most of the blackout.
- The last `17.7%` never fell even with 40+ seconds left.

**Inferred**
- The ring's redundancy means the first cut is routed around; the second cut on the opposite side is what isolates the majority.
- `17 buildings behind it` implies the surviving 5 buildings are the far side of the ring, plus the two entry borders.
- To reach 3★ the player likely needs a third cut or a direct service kill after the ring collapses. Two amplifiers were not enough.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| CONF-007 | Medium | Tip says `Cutting won’t work here`, but the winning move was two cable cuts | Play level 8, compare tip to the Amplifier-driven jump |
| BUG-007 | Low | `Rate Limiter 32 stopped 15 of 30 pings` while all 30 Pings are also listed as lost | Read result table and paragraph |
| BUG-008 | Medium | `82.3%` with `2 of 3 stars: half dark, NOC dark` — the same 2★ badge appears at 69% and 91% in level 9, so the 2★ band is very wide | Compare 2★ results across levels 8–9 |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | `Redundancy shrugs off a cut cable.` |
| Control clarity | 5 | Three borders, three payloads, no route-cost display. |
| Cause–effect clarity | 4 | The 15% → 82% jump is dramatic but only visible after the fact. |
| Tension | 6 | Amplifier timing creates a real comeback moment. |
| Fairness | 5 | Tip discourages the move that actually works. |
| Trust | 4 | Tip vs outcome mismatch. |
| Originality | 6 | Ring-vs-star contrast is a clean topology lesson. |
| Desire to continue | 6 | 2★ with an obvious missing third cut. |
| Visual hierarchy | 5 | The 15% → 82% jump is visible; the cut-off list is truncated. |
| Confidence | 4 | Ring behaviour inferred from one result. |

### Next unlock / state
- Credits `₵1,392`, stars `20`.
- `9. Maze` already unlocked (same chapter). Core 4 not yet available (needs 4 chapter stars; currently 2).

---

## 9. Level 9 — Maze

### Snapshot
- **Number/name:** 9 · Maze
- **Core:** 3 (Small ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 2 of 3 (91.2%)
- **Status:** banked at 2★ after 3 attempts; Core 4 unlocked by chapter total

### Brief verbatim
Launch dialog:
> `NETWORK 9 · CORE 3`
> `Maze`
> `Link costs drag your traffic past the sensors.`
> `Tip: Compare the preview from every border.`
> `Known opening: Pings first: send the 6 Pings alternating the west Border Router 2 and the north Border Router 4, one every 2 seconds. Once the last one is out, send the 4 Ampl…` *(truncated)*

The known opening is only executable if you **remove all SYN Floods** and add two Amplifiers: `6 Ping (30) + 4 Amp (20) = 50 / 50 Gbps`. The default suggested army is `6 Ping + 3 SYN + 2 Amp = 46 / 50` and `More Amplifier` is disabled until the SYNs are removed. This is a hidden loadout puzzle.

### New idea / mechanic
The preview from each border differs by payload:
- Ping targets the **nearest service** on that path.
- SYN targets a **firewall**.
- Amplifier targets a **weak cable**.

`Maze` is about choosing the border whose path is cheapest/shortest for the payload you are sending, not about sending everything through one door.

### Map & entry points
Defending network:
> `Defending network: 22 buildings (1 NOC, 3 Border Routers, 6 Routers, 2 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 2 Credit Vaults, 1 DNS Server), 12 cables.`

Scout buttons:
- `Border Router 2 · left`
- `Border Router 4 · top`
- `Border Router 3 · right`

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · left | `IDS Sensor 30` | `Firewall 20` | `Customer Hub 42–Router 12 cable` |
| BR 4 · top | `Credit Vault 50` | `Firewall 21` | `Credit Vault 50–Router 15 cable` |
| BR 3 · right | `NOC` | `Firewall 21` | `Customer Hub 41–Router 11 cable` |

Only the **right** border's Ping goes straight to the NOC. Only the **top** border's Ping targets the Credit Vault. The left border's Ping hits an IDS sensor. This is the core of the maze.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 6 Ping, 3 SYN, 2 Amp | Known opening pings left/top at 2 s; then 2 Amps left; then 3 SYN left | Alternating pings should kill the NOC via the right-side route; amps cut the left branch; SYNs finish the firewall | 69.1% dark; 30 Ping (18 lost, 8.4M), 3 SYN (0 lost, 1.1M), 2 Amp (cut 2 cables) | 2★ | +₵400 |
| 2 | 6 Ping, 0 SYN, 4 Amp | Same pings left/top at 2 s; all 4 Amps right | The 4 amps will cut four right-side cables and collapse the ring | 91.2% dark; 30 Ping (12 lost, 11M), 4 Amp (cut 4 cables) | 2★ | +₵60 |
| 3 | 6 Ping, 0 SYN, 4 Amp | All 6 Pings top (Credit Vault 50); all 4 Amps right | If the last 9% is the two Credit Vaults, pings at the vault path plus right-side cuts will reach 100% | 82.3% dark; 30 Ping (5 lost, 11M), 4 Amp (1 lost, cut 4 cables) | 2★ | +₵60 |

### Exact result quotes
Attempt 1:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵400 first clear`
> `69.1% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Customer Hub 42 to Router 12. 7 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 14 of 3…`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attempt 2:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵60 repeat clear · 15% pay`
> `91.2% dark · you called it off at 1:06`
> `Your swarm flooded the cable from Border Router 3 to Firewall 21. 17 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 9 of…`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attempt 3:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵60 repeat clear · 15% pay`
> `82.3% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Customer Hub 41 to Router 11. 12 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 stopped 4 of 30 …`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 30 | 18 | 8.4M |
| 1 | SYN Flood | 3 | 0 | 1.1M |
| 1 | Amplifier | 2 | 0 | cut 2 cables |
| 2 | Ping Flood | 30 | 12 | 11M |
| 2 | Amplifier | 4 | 0 | cut 4 cables |
| 3 | Ping Flood | 30 | 5 | 11M |
| 3 | Amplifier | 4 | 1 | cut 4 cables |

Top defenders by attempt:
- Attempt 1: `Rate Limiter 32` 14 kills / 754k, `IDS Sensor 31` 3 / 195k, `Firewall 20` 0 / 128k, `IDS Sensor 30` 1 / 105k, `Firewall 21` 0 / 90k.
- Attempt 2: `Rate Limiter 32` 9 / 562k, `IDS Sensor 31` 2 / 270k, `Firewall 21` 0 / 120k, `Firewall 20` 0 / 113k, `IDS Sensor 30` 1 / 90k.
- Attempt 3: `IDS Sensor 30` 4 / 225k, `IDS Sensor 31` 1 / 225k, `Rate Limiter 32` 0 / 148k, `Firewall 21` 0 / 75k, `Firewall 20` 0 / 45k.

### What happened: observed vs inferred
**Observed**
- The best result (`91.2%`) came from **4 Amplifiers all sent to the right border**, each cutting a separate cable. `17 buildings behind it` fell at once.
- Swapping the Pings to the top border (`Credit Vault 50` path) *reduced* the result to `82.3%`, so the vault is not the missing 9%.
- The same 4-amp right-side setup with left/top pings killed the NOC and reached 91%.
- The last 9% (2 buildings) survived both the 4-cable collapse and the vault pings.
- At 91%, the surviving border routers `BR 2` and `BR 4` were labelled `offline`; `BR 3` (the amp door) stayed online.

**Inferred**
- The two survivors are probably the two **entry border routers** used for the pings (BR 2 and BR 4), which show `offline` but not `dark`. If so, darkening them may require sending the finishing payload *through* them after they are offline, or the level simply cannot reach 100% with this loadout.
- Alternatively the two survivors are the two Credit Vaults; but attempt 3's vault-focused pings made things worse, so this is less likely.
- `offline` and `dark` are not the same state. The UI never explains the difference, and the star condition `all dark` may not be satisfiable while an entry border is offline but powered.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| CONF-008 | High | The full known opening is truncated (`… [+45 chars]`), so the target for the 4 Amplifiers is never readable in the accessible UI | Open level 9 dialog |
| BUG-009 | High | The known opening requires 4 Amplifiers, but the suggested army only shows 2 and `More Amplifier` is disabled at 46/50; the player must first remove all SYNs | Open level 9, click `Use suggested army`, try to add an Amplifier |
| CONF-009 | High | `offline` (border router) vs `dark` (building) is never explained; two `offline` borders appear to cap the score at 91.2% | Finish level 9 with 4 amps right |
| CONF-010 | Medium | `Rate Limiter stopped 9 of…` is truncated; the player cannot read the full defensive report on a 1086 px viewport | Open any result with a long sentence |
| BUG-010 | Low | The result pays `+₵60 repeat clear · 15% pay` even when the *new* attempt scored lower (82.3%) than the best (91.2%) | Replay level 9 after a better score |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | `Link costs drag your traffic past the sensors.` plus per-door previews. |
| Control clarity | 6 | The preview table is the clearest in the run: each payload shows a different target per door. |
| Cause–effect clarity | 5 | Amp → cable → 17 buildings is traceable after the fact, but not during. |
| Tension | 7 | The 9% → 69% → 91% cascade is the best in the run. |
| Fairness | 3 | The winning loadout is hidden behind removing SYNs; the known opening is truncated. |
| Trust | 3 | `offline` vs `dark` ambiguity makes the last star feel unreachable. |
| Originality | 7 | Per-door, per-payload routing is the strongest puzzle design so far. |
| Desire to continue | 6 | 91.2% is tantalising; Core 4 is now open. |
| Visual hierarchy | 6 | Per-door preview table is the clearest in the run; result text is truncated. |
| Confidence | 4 | The two survivors are never identified. |

### Next unlock / state
- Credits `₵1,912`, stars `22` (Home 9 + SOHO 9 + Small ISP 4).
- `Small ISP 4 of 9 · 4★ reached: upgrade to Core 4 on Home for ₵1000`.
- Level 10 `Speed Bump` is unlocked by Core 4, not by clearing level 9.

---

## 10. Level 10 — Speed Bump

### Snapshot
- **Number/name:** 10 · Speed Bump
- **Core:** 4 (Regional ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 2 of 3 (89.5%)
- **Status:** banked at 2★ after 3 attempts

### Brief verbatim
Launch dialog:
> `NETWORK 10 · CORE 4`
> `Speed Bump`
> `A Rate Limiter slows and grinds whatever passes it.`
> `Tip: Go around the aura, or go big through it.`
> `Known opening: 12 Ping Floods, alternating the north and east borders, one squad a second.`

Army:
> `Attack capacity 50 / 60 Gbps` (suggested `6 Ping + 0 SYN + 4 Amp`)
> `Ping Flood 5 Gbps per squad`, `SYN Flood 2 Gbps per unit`, `Amplifier 5 Gbps per unit`

### New idea / mechanic
A **Rate Limiter aura** slows and grinds traffic that passes through it. Two counters:
1. **Go around** — cut the cables that feed the rate limiters so traffic bypasses the aura.
2. **Go big** — push enough volume straight through the aura that the slowdown does not matter.

The level's known opening names the "go big" route (12 Pings), but the selector caps Ping at **8 squads**, so the stated opening is not directly executable. See BUG-011.

### Map & entry points
Defending network:
> `Defending network: 17 buildings (1 NOC, 3 Border Routers, 4 Routers, 1 Firewall, 1 IDS Sensor, 2 Rate Limiters, 3 Customer Hubs, 1 Credit Vault, 1 DNS Server), …`

- `Border Router 2 · left`
- `Border Router 3 · top` (north)
- `Border Router 4 · right` (east)

### Scout previews (exact)
| Border | Ping target | Amp target |
|---|---|---|
| BR 2 · left | `NOC` | `Router 10–Rate Limiter 32 cable` |
| BR 3 · top | `NOC` | `Router 11–Credit Vault 50 cable` |
| BR 4 · right | `NOC` | `Router 12–Rate Limiter 33 cable` |

All Ping paths end at the NOC; the Amp target is the only per-door difference. The two Rate Limiters are on the left and right branches; the Credit Vault is on the north branch.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 4 Amp (60/60) | Pings alternate top/right at 1 s; 2 Amps left + 2 Amps right | Cutting both Rate Limiter feed cables bypasses both auras; pings kill the NOC | 87.7% dark; 40 Ping (20 lost, 9.3M); 4 Amp (1 lost, cut 3 cables) | 2★ | +₵600 |
| 2 | 8 Ping, 4 Amp | Same pings; 2 Amps top + 2 Amps left | The previous run missed the Credit Vault branch; cutting the vault cable plus the left aura should reach 100% | 89.5% dark; 40 Ping; 4 Amp; `11 buildings behind` the vault cable | 2★ | +₵90 |
| 3 | 8 Ping, 4 Amp | Same pings; 2 Amps left + 1 top + 1 right | Covering all three Amp targets (RL32, vault, RL33) removes whichever two buildings survived | 87.7% dark; 4 Amp (1 lost, cut 3 cables) | 2★ | +₵90 |

### Exact event log (attempt 1)
- `SCOUTING` · `Auto-start in 0:29`
- Ping previews: left/top/right all `Ping → NOC`.
- Amp previews: left `Router 10–Rate Limiter 32 cable`, top `Router 11–Credit Vault 50 cable`, right `Router 12–Rate Limiter 33 cable`.
- `Start now ⏎`
- 8 Pings alternating top/right at ~1 s: `0% dark`, status `Routing changed around the Border Router 4–Router 12 cable`.
- 2 Amps left + 2 Amps right at ~1.6 s: still `0%`.
- At `0:21` (4× speed): `88% dark`, `2 of 3 stars`.
- Result at `1:30`.

### Result screen (attempt 1)
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵600 first clear`
> `87.7% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Router 10 to Rate Limiter 32. 10 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 dealt the most d…`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attempt 2 result:
> `89.5% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Router 11 to Credit Vault 50. 11 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 stopped 1 of 40 …`
> `+₵90 repeat clear · 15% pay`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 40 | 20 | 9.3M |
| 1 | Amplifier | 4 | 1 | cut 3 cables |
| 2 | Ping Flood | 40 | — | — |
| 2 | Amplifier | 4 | — | cut cables including vault feed |
| 3 | Ping Flood | 40 | 20 | 9.3M |
| 3 | Amplifier | 4 | 1 | cut 3 cables |

Attempt 1 defenses: `IDS Sensor 30` 0 kills / 116k, `Rate Limiter 32` 0 / 81k, `Rate Limiter 33` 0 / 72k.
Attempt 3 defenses: `IDS Sensor 30` 0 / 116k, `Rate Limiter 32` 0 / 112k, `Rate Limiter 33` 0 / 10k.

### What happened: observed vs inferred
**Observed**
- The UI would not allow more than 8 Ping squads even though `12 × 5 = 60` matches the 60 Gbps capacity exactly.
- Attempt 1 cut the RL32 cable and darkened 10 buildings.
- Attempt 2 cut the vault cable and darkened 11 buildings, improving to 89.5%.
- Attempt 3 repeated attempt 1's cable set (`cut 3 cables`, 87.7%).
- At 89.5%, exactly 2 of 17 buildings stayed lit.

**Inferred**
- The last two buildings are likely the two **Rate Limiters themselves** or the two entry border routers. Cutting their feed cables darkens their subtrees but does not necessarily darken the limiter buildings.
- A single raid may not be able to cover both Rate Limiter branches plus the vault branch with only 4 Amplifiers and 8 Pings.
- The `12 Ping` opening is the intended "go big" solution and is blocked by the 8-squad selector cap; this is a likely balance/progression bug, not a player error.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-011 | High | Known opening says `12 Ping Floods`, but `More Ping Flood` stops at 8 even though capacity is 60 and each squad is 5 Gbps | Open level 10, set Ping to maximum |
| CONF-011 | Medium | `Border Router 3 destroyed` appeared during the raid but the result still showed only 2★ and did not count it as `all dark` | Attempt 2/3 of level 10 |
| BUG-012 | Medium | The same 2★ band covers 87.7%, 89.5% and 91.2% across levels 10 and 9 | Compare results |
| CONF-012 | Medium | `Rate Limiter 33` appears in the Defenses table but never in the visible cut-off list, so the player cannot tell whether it survived | Finish level 10, read both tables |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | Tip gives two explicit strategies. |
| Control clarity | 5 | Amp targets are clear, but the Ping cap contradicts the known opening. |
| Cause–effect clarity | 5 | `10 buildings behind` the cut cable is legible. |
| Tension | 6 | 0% → 88% in one amp wave. |
| Fairness | 2 | The stated opening cannot be built. |
| Trust | 3 | Known-opening vs selector cap. |
| Originality | 6 | Aura + bypass is a good twist on the cable-cut mechanic. |
| Desire to continue | 6 | 89.5% is one building-pair away. |
| Visual hierarchy | 5 | Timer/dark %/stars are clear; the aura itself is invisible. |
| Confidence | 3 | 89.5% ceiling and an unbuildable opening. |

### Next unlock / state
- Credits `₵1,692`, stars `24` (Regional ISP 2 of 9).
- Core 5 needs `5★ + ₵1500`; 3 more stars needed, credits already sufficient.

---

## 11. Level 11 — ECMP Split

### Snapshot
- **Number/name:** 11 · ECMP Split
- **Core:** 4 (Regional ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 0 of 3
- **Status:** blocked after 3 attempts; level 12 remains unlocked

### Brief verbatim
Launch dialog:
> `NETWORK 11 · CORE 4`
> `ECMP Split`
> `Equal-cost paths split a swarm in two.`
> `Tip: Half your swarm goes each way. Plan for both halves.`
> `Known opening: Send the 3 SYN Floods into the west Border Router 2 at once, and the 10 Pings into the north Border Router 4, one a second.`

Army:
> `Attack capacity 60 / 60 Gbps`
> Suggested `Ping Flood ×8`, `SYN Flood ×0`, `Amplifier ×4`

### New idea / mechanic
**Equal-cost multipath (ECMP)**: a swarm entering one door is split across two equally cheap routes. Each half arrives weaker, so a single door's wave can be ground down by the shared Rate Limiter on one of the paths. The counter is to plan for both halves — either send enough volume to win both, or remove one path so the whole swarm takes the other.

### Map & entry points
Defending network:
> `Defending network: 22 buildings (1 NOC, 3 Border Routers, 6 Routers, 2 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 2 Credit Vaults, 1 DNS Server), …`

- `Border Router 2 · left` (west)
- `Border Router 4 · top` (north)
- `Border Router 3 · right` (east)

### Scout previews (exact)
| Border | Ping target | Amp target |
|---|---|---|
| BR 2 · left | `IDS Sensor 30` | `Customer Hub 40–Router 10 cable` |
| BR 4 · top | `Credit Vault 50` | `Credit Vault 50–Router 15 cable` |
| BR 3 · right | `NOC` | `Customer Hub 41–Router 11 cable` |

Only the right door's Ping goes straight to the NOC. The left door's Ping hits `IDS Sensor 30`; the top door's Ping hits `Credit Vault 50`. This is the same routing triangle as level 9, with a different amp-cable on the left.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 4 Amp | 4 Amps right, then 8 Pings right | Cutting the right-side cables removes the equal-cost alternative, so the right swarm stops splitting and reaches the NOC | 29.4% dark; 40 Ping (40 lost, 4.4M); 4 Amp cut 4 cables | 0★ | ₵0 |
| 2 | 8 Ping, 4 Amp | 4 Amps top, then 8 Pings top | The top path avoids `Rate Limiter 32`; the vault branch should fall and the pings survive | 26.5% dark; 40 Ping (40 lost, 5.4M); 4 Amp cut 4 cables | 0★ | ₵0 |
| 3 | 8 Ping, 4 Amp | 4 Amps left, then 8 Pings left | The left path is the only one not yet tried; it should bypass the right-side limiter | 38.2% dark; 40 Ping (40 lost, 5.1M); 4 Amp (2 lost, cut 2 cables) | 0★ | ₵0 |

### Exact result quotes
All three attempts shared:
> `The lights stayed on`
> `0 of 3 stars`
> `No credits`

Attempt 1:
> `29.4% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Customer Hub 41 to Router 11. 4 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 27 of 4…`
> `Try next: Rate Limiter 32 stopped most of your army. Come in from another border, or take it out first.`

Attempt 2 (26.5%):
> `Your swarm flooded the cable from Credit Vault 50 to Router 15. 4 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 33 of 4…`

Attempt 3 (38.2%):
> `Your swarm flooded the cable from Customer Hub 40 to Router 10. 4 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 29 of 4…`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 40 | 40 | 4.4M |
| 1 | Amplifier | 4 | 0 | cut 4 cables |
| 2 | Ping Flood | 40 | 40 | 5.4M |
| 2 | Amplifier | 4 | 0 | cut 4 cables |
| 3 | Ping Flood | 40 | 40 | 5.1M |
| 3 | Amplifier | 4 | 2 | cut 2 cables |

Defenses:
- Attempt 1: `Rate Limiter 32` 27 kills / 2.1M, `IDS Sensor 30` 13 / 255k, `IDS Sensor 31` 0 / 255k, `Firewall 21` 0 / 225k.
- Attempt 2: `Rate Limiter 32` 33 / 2.1M, `IDS Sensor 30` 6 / 315k, `IDS Sensor 31` 1 / 120k.
- Attempt 3: `Rate Limiter 32` 29 / 1.8M, `Firewall 20` 0 / 225k, `IDS Sensor 30` 1 / 165k.

### What happened: observed vs inferred
**Observed**
- Every attempt lost all 40 Pings; `Rate Limiter 32` killed 27–33 of them each time.
- Amplifiers cut 4 cables in attempts 1–2 and 2 in attempt 3, but the dark percentage stayed between 26.5% and 38.2%.
- The left-door run was the best of the three despite cutting the fewest cables.
- No attempt earned even the `half dark` star (needs 50%).

**Inferred**
- `Rate Limiter 32` sits on the common path behind all three doors, so "come in from another border" does not avoid it.
- Cutting the amp cables does not remove the limiter from the Ping path; it only darkens small downstream branches.
- The known opening's 3 SYN + 10 Ping plan likely works by destroying `Firewall 20` to open a route that bypasses the limiter. We could not test it because the selector caps Ping at 8 squads. This is the same BUG-011 as level 10.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-013 | High | Known opening requires 10 Ping squads but the selector caps Ping at 8 (and 10 would fit in 50 of 60 Gbps) | Open level 11, try to add a ninth Ping |
| CONF-013 | High | The tip says `half your swarm goes each way`, but no preview or in-raid text shows the split ratio or the second path | Scout any door, start the raid |
| BUG-014 | High | `Rate Limiter 32` is invisible in every preview and only appears in the post-raid Defenses table, despite being the deciding defender | Finish any attempt |
| CONF-014 | Medium | `4 buildings behind it` for a cable cut, yet 26–38% of a 22-building network is dark; the arithmetic never reconciles in the UI | Compare paragraph to dark % |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 5 | `Equal-cost paths split a swarm in two` is clear conceptually. |
| Control clarity | 4 | Three doors, but no way to see the split or the limiter. |
| Cause–effect clarity | 2 | 40/40 Pings die and the screen never says where the limiter is. |
| Tension | 3 | Repeated failure with no visible lever. |
| Fairness | 1 | The stated opening cannot be built; the hidden limiter decides every run. |
| Trust | 1 | Three different doors, same wall, no actionable feedback. |
| Originality | 6 | ECMP is a strong concept. |
| Desire to continue | 2 | Only the next level being unlocked keeps the run alive. |
| Visual hierarchy | 4 | Three doors, but no split ratio or limiter visual. |
| Confidence | 2 | Rate Limiter 32 is invisible; every door hits the same wall. |

### Next unlock / state
- Credits `₵1,692` (no payouts).
- Stars `24` (Regional ISP 2 of 9).
- `12. Two Fronts` unlocked. Core 5 still needs `5★ + ₵1500`; 3 more stars required.

---

## 12. Level 12 — Two Fronts

### Snapshot
- **Number/name:** 12 · Two Fronts
- **Core:** 4 (Regional ISP)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 3 of 3
- **Status:** cleared first attempt — cleanest 3★ in the run

### Brief verbatim
Launch dialog:
> `NETWORK 12 · CORE 4`
> `Two Fronts`
> `Split your army so no defense sees all of it.`
> `Tip: Send half through each border at the same time.`
> `Known opening: 12 Ping Floods, alternating the west and east borders, one squad a second.`

Army:
> `Attack capacity 60 / 60 Gbps`
> `Ping Flood ×8`, `SYN Flood ×0`, `Amplifier ×4`

### New idea / mechanic
**Simultaneity, not alternation.** The tip says "at the same time"; the known opening says "one squad a second", which is the opposite. Sending 4 squads through each border within ~1.3 seconds overloads the shared defenses so neither firewall/IDS can cover the whole swarm.

### Map & entry points
Defending network:
> `Defending network: 18 buildings (1 NOC, 2 Border Routers, 4 Routers, 2 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 1 Credit Vault, 1 DNS Server), …`

Only two doors, one per front:
- `Border Router 2 · top left`
- `Border Router 3 · top right`

### Scout previews (exact)
| Border | Ping target | Amp target |
|---|---|---|
| BR 2 · top left | `NOC` | `Router 13–IDS Sensor 30 cable` |
| BR 3 · top right | `NOC` | `Router 13–IDS Sensor 30 cable` |

Both fronts share the same Amp cable, which is why the amps are a trap here: four amps all target the same cable and cut nothing.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 4 Amp | Send 4 Pings left + 4 Pings right in ~0.3 s alternation, then 4 Amps alternating 1.6 s | Splitting the swarm simultaneously means no single firewall/IDS sees all of it; both halves reach the NOC and the shared cable cut finishes the rest | 100% dark at 0:29; 40 Ping sent, 0 lost, 11M; 4 Amp `cut no cables`; `None fired` | 3★ | +₵900 |

### Exact event log
- `SCOUTING` · `Auto-start in 0:29`
- Ping previews: both doors `Ping → NOC`.
- Amp previews: both doors `Router 13–IDS Sensor 30 cable`.
- `Start now ⏎`
- Ping pattern: left, right, left, right… 8 clicks at ~0.32 s.
- Status: `Routing changed around the Border Router 2–Firewall 20 cable`.
- Amp pattern: left, right, left, right at ~1.6 s.
- At `1:20`: `7% dark`, status `Firewall 21 destroyed`, `Routing changed around 2 cables`.
- Result at `0:29`: `100.0% dark`, `3 of 3 stars`.

### Result screen
> `Total blackout`
> `3 of 3 stars: half dark, NOC dark, all dark`
> `+₵900 first clear`
> `100.0% dark · everything went dark at 0:29`
> `Firewall 20 was destroyed. 14 buildings behind it were cut off and went dark.`

Attackers table:
| Unit | Sent | Lost | Damage / effect |
|---|---|---|---|
| Ping Flood | 40 | 0 | 11M |
| Amplifier | 4 | 0 | cut no cables |

Defenses:
> `None fired`

Cut-off list starts:
> `NOC 1 at 0:14 · Router 10 at 0:14 · Router 11 at 0:14 · Router 12 at 0:14 · Router 13 at 0:14 · IDS Sensor 30 at 0:14 · IDS Sensor 31 at 0:14 · Rate Limiter 32 …`

### What happened: observed vs inferred
**Observed**
- 40 Ping units were sent and **0 were lost** — the only zero-loss run in the campaign.
- The network hit 100% at `0:29`, with the NOC and most routers already dark at `0:14`.
- All four Amplifiers were sent and the result says `cut no cables`.
- The result says `None fired` even though two firewalls and two IDS sensors were on the map.

**Inferred**
- The winning variable was the **0.3 s simultaneity**, not the amps. Spreading the same 8 squads at 1 s (the known opening's cadence) would likely let the defenses fire between waves.
- `cut no cables` confirms both doors' amps target the same `Router 13–IDS Sensor 30 cable`, which was already redundant or already cut.
- The level is a direct rebuke of the "alternate slowly" pattern taught in earlier levels: here, speed and overlap are the point.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-015 | High | Known opening says `12 Ping Floods`, but `More Ping Flood` caps at 8 even though capacity is 60 | Open level 12, try to add a ninth Ping |
| CONF-015 | High | Tip says `at the same time`; known opening says `one squad a second` — opposite advice | Read both lines in the same dialog |
| BUG-016 | Medium | Four Amplifiers sent, `cut no cables`; the UI never warns that both doors share one amp target | Scout Amp on both doors |
| BUG-017 | Medium | `None fired` with two firewalls and two IDS sensors alive at the start; contradicts the entire defense model | Finish level 12 |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 7 | Tip and card copy both say split the army. |
| Control clarity | 6 | Two doors, one clear simultaneity decision. |
| Cause–effect clarity | 6 | Zero losses and 100% at 0:29 make the winning variable obvious. |
| Tension | 5 | Low tension because the run snowballs immediately. |
| Fairness | 5 | The tip is right; the known opening is wrong. |
| Trust | 4 | Known-opening cadence contradicts the tip. |
| Originality | 6 | Simultaneity as a counter to single-target defenses is clean. |
| Desire to continue | 7 | Best result in the run; Core 5 unlocks. |
| Visual hierarchy | 6 | Simultaneity and the zero-loss result are legible. |
| Confidence | 6 | Clean one-run 3★; little ambiguity. |

### Next unlock / state
- Credits `₵2,592` before Core 5, `₵1,092` after the `₵1,500` upgrade.
- Stars `27`; `Regional ISP 5 of 9`; Core 5 `Metro Carrier` online.
- Levels 13–15 unlocked.

---

## 13. Level 13 — Fortress

### Snapshot
- **Number/name:** 13 · Fortress
- **Core:** 5 (Metro Carrier)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 0 of 3
- **Status:** blocked after 3 attempts; level 14 remains unlocked

### Brief verbatim
Launch dialog:
> `NETWORK 13 · CORE 5`
> `Fortress`
> `Fail-closed gates cut off what’s behind them.`
> `Tip: Breaking a gate can do the work for you.`
> `Known opening: Send the 3 SYN Floods into the east Border Router 3 at once, then the 12 Pings alternating west and east, one every 2 seconds.`

Army:
> `Attack capacity 66 / 70 Gbps`
> Chosen: `Ping Flood ×8`, `SYN Flood ×3`, `Amplifier ×4` (suggested was `8 / 0 / 4`)

### New idea / mechanic
**Fail-closed gates**: a firewall that is swamped shuts and cuts off everything behind it. Breaking the right gate should darken an entire wing without killing every building. The level is the dark mirror of level 14's fail-open gate.

### Map & entry points
Defending network:
> `Defending network: 24 buildings (1 NOC, 3 Border Routers, 6 Routers, 4 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 2 Credit Vaults, 1 DNS Server), …`

- `Border Router 2 · left` (west)
- `Border Router 4 · top`
- `Border Router 3 · right` (east)

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · left | `NOC` | `Firewall 20` | `NOC–Firewall 23 cable` |
| BR 4 · top | `NOC` | `Firewall 22` | `NOC–Firewall 23 cable` |
| BR 3 · right | `NOC` | `Firewall 21` | `NOC–Firewall 23 cable` |

All three Amp paths point at the same `NOC–Firewall 23 cable`. In practice the amps `cut no cables` on two of three attempts.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 3 SYN, 4 Amp | 3 SYN right (spaced 1.6 s), 8 Pings left/right (1.6 s), 4 Amps left/right | Destroy Firewall 21 so its fail-closed wing darkens; pings overload the remaining gates; amps cut the NOC gate cable | 22.2% dark; 40 Ping (20 lost, 5.8M); 3 SYN (3 lost, 600k); 4 Amp `cut no cables` | 0★ | ₵0 |
| 2 | 8 Ping, 3 SYN, 4 Amp | 3 SYN right **at once** (0.35 s), 8 Pings left/right (1.6 s), no amps | The burst destroys Firewall 21 before it can fire; the fail-closed wing then darkens | 22.2% dark at 0:40; 43 attackers; Rate Limiter 32 16 kills | 0★ | ₵0 |
| 3 | 8 Ping, 3 SYN, 4 Amp | 3 SYN right burst, 8 Pings **all right** | Concentrating the pings on the border closest to the NOC breaks through one gate instead of splitting damage | 11.1% dark at 0:34; Firewall 21 destroyed; 40 Ping (20 lost, 3.8M); 3 SYN (3 lost, 279k) | 0★ | ₵0 |

### Exact result quotes
Attempt 1:
> `The lights stayed on`
> `0 of 3 stars`
> `22.2% dark · time ran out at 1:30`
> `Firewall 20 was destroyed. Rate Limiter 32 stopped 15 of 40 pings (989k damage).`
> `Try next: the NOC going dark earns a star on its own. Lead with the border closest to it.`

Attempt 2:
> `0 of 3 stars`
> `22.2% dark · you called it off at 0:40`
> `Firewall 20 was destroyed. Rate Limiter 32 stopped 16 of 43 attackers (984k damage).`

Attempt 3:
> `0 of 3 stars`
> `11.1% dark · you called it off at 0:34`
> `Firewall 21 was destroyed. Rate Limiter 32 stopped 16 of 40 pings (1.1M damage).`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 40 | 20 | 5.8M |
| 1 | SYN Flood | 3 | 3 | 600k |
| 1 | Amplifier | 4 | 4 | cut no cables |
| 2 | Ping Flood | 40 | 20 | 5.8M |
| 2 | SYN Flood | 3 | 3 | 600k |
| 3 | Ping Flood | 40 | 20 | 3.8M |
| 3 | SYN Flood | 3 | 3 | 279k |

Attempt 1 defenses: `Rate Limiter 32` 15 kills / 989k, `IDS Sensor 31` 5 / 220k, `IDS Sensor 30` 3 / 160k, `Firewall 21` 0 / 75k.
Attempt 3 defenses: `Rate Limiter 32` 16 / 1.1M, `IDS Sensor 31` 4, `IDS Sensor 30` 3.

### What happened: observed vs inferred
**Observed**
- Destroying `Firewall 20` (attempts 1–2) or `Firewall 21` (attempt 3) did **not** produce the expected fail-closed cascade.
- Attempts 1 and 2 both ended at exactly `22.2%`; attempt 3 fell to `11.1%`.
- All 3 SYN squads were lost in every attempt.
- Four Amps pointing at `NOC–Firewall 23 cable` reported `cut no cables` in attempt 1, and the amps were all lost.
- No attempt reached the `half dark` star (50%).

**Inferred**
- The 22.2% ceiling is structural: the available 8 Ping squads cannot kill the NOC through three firewalls and a Rate Limiter, and breaking a flank firewall does not isolate enough of the 24-building map.
- The known opening's `12 Pings` are not optional: with 12 (60 Gbps) plus 3 SYN (6) the player would have 66 of 70 Gbps and enough pressure. The 8-squad selector cap removes the intended solution.
- `NOC–Firewall 23 cable` is likely redundant or protected, so all Amp doors share a dead end.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-018 | Critical | Known opening needs `12 Pings`; `More Ping` is disabled at 8 even with 70 Gbps capacity and only 66 used | Open level 13, try to add a ninth Ping |
| CONF-016 | High | `Fail-closed gates cut off what’s behind them` is never demonstrated: two different firewalls were destroyed and the percentage did not jump | Attempts 1–3 of level 13 |
| BUG-019 | High | Four Amplifiers on `NOC–Firewall 23 cable` reported `cut no cables` in attempt 1, but the same amps were consumed | Attempt 1 of level 13 |
| BUG-020 | Medium | Attempts 1 and 2 produce identical `22.2%` despite different timing (spaced vs burst) and no amps in attempt 2 | Compare results |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | `Fail-closed gates cut off what’s behind them.` |
| Control clarity | 4 | Four firewalls plus three doors; the preview never says which gate is fail-closed. |
| Cause–effect clarity | 2 | Gates visibly die but the map barely changes. |
| Tension | 3 | 22% plateau with no lever. |
| Fairness | 1 | The stated opening cannot be built. |
| Trust | 1 | `Breaking a gate can do the work for you` is contradicted by the results. |
| Originality | 6 | Fail-closed vs fail-open is a strong pair of ideas. |
| Desire to continue | 2 | Only the unlocked level 14 keeps the run moving. |
| Visual hierarchy | 4 | Four firewalls and three doors, with no fail-closed indicator. |
| Confidence | 2 | 22.2% plateau; the promised cascade never appears. |

### Next unlock / state
- Credits `₵1,092` (no payouts).
- Stars `27`; Metro Carrier `0 of 9`.
- `14. Fail Open` unlocked.

---

## 14. Level 14 — Fail Open

### Snapshot
- **Number/name:** 14 · Fail Open
- **Core:** 5 (Metro Carrier)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 2 of 3 (90.6%)
- **Status:** banked at 2★ after 3 attempts

### Brief verbatim
Launch dialog:
> `NETWORK 14 · CORE 5`
> `Fail Open`
> `Overload a fail-open gate and walk through.`
> `Tip: One gate lets the swarm through when swamped.`
> `Known opening: 14 Ping Floods, alternating the north and east borders, one squad a second.`

Army:
> `Attack capacity 66 / 70 Gbps`
> Suggested `Ping Flood ×8`, `SYN Flood ×3`, `Amplifier ×4`

### New idea / mechanic
**Fail-open gate**: when one specific firewall is swamped, it stops filtering and lets the swarm pass. The trick is to find that gate, push enough volume at it, and use the opening before the other defenses grind the wave down. The level pairs with level 13's fail-closed gate.

### Map & entry points
Defending network:
> `Defending network: 20 buildings (1 NOC, 3 Border Routers, 4 Routers, 3 Firewalls, 2 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 1 Credit Vault, 1 DNS Server), …`

- `Border Router 2 · top left`
- `Border Router 3 · top` (north)
- `Border Router 4 · top right` (east)

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · top left | `NOC` | `Firewall 20` | `Router 10–Customer Hub 40 cable` |
| BR 3 · top | `NOC` | `Firewall 21` | `NOC–Router 13 cable` |
| BR 4 · top right | `NOC` | `Firewall 22` | `Router 11–Customer Hub 41 cable` |

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 3 SYN, 4 Amp | 8 Pings alternating top/right (1 s), 4 Amps top, 3 SYN right | The ping wave swamps the fail-open north gate; the top amp cuts the NOC cable; the east SYN destroys Firewall 22 | 90.6% dark; 40 Ping (1 lost, 12M); 3 SYN (1 lost, 213k); 4 Amp cut 1 cable | 2★ | +₵800 |
| 2 | 8 Ping, 3 SYN, 4 Amp | Same pings, 2 Amps top + 2 Amps left, 3 SYN right | The two survivors from attempt 1 are on the left; splitting the amps covers both wings | 81% dark (called off at ~1:00); lower than attempt 1 | 2★ | +₵120 |
| 3 | 8 Ping, 3 SYN, 4 Amp | Same pings, 4 Amps top, 3 SYN left | Destroying Firewall 20 (left) instead of 22 opens the wing that survived attempt 1 | 71.9% dark at 0:45; 40 Ping (0 lost, 7.1M); 4 Amps; Firewall 22 destroyed | 2★ | +₵120 |

### Exact result quotes
Attempt 1:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵800 first clear`
> `90.6% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Border Router 3 to Firewall 21. 12 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 stopped 1 of 4…`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attempt 2:
> `…81% dark · you called it off…`
> `Customer Hub 40 destroyed`

Attempt 3:
> `2 of 3 stars: half dark, NOC dark`
> `+₵120 repeat clear · 15% pay`
> `71.9% dark · you called it off at 0:45`
> `Your swarm flooded the cable from Border Router 3 to Firewall 21. 13 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 dealt the most…`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 40 | 1 | 12M |
| 1 | SYN Flood | 3 | 1 | 213k |
| 1 | Amplifier | 4 | 0 | cut 1 cable |
| 2 | Ping Flood | 40 | — | — |
| 2 | SYN Flood | 3 | — | — |
| 2 | Amplifier | 4 | — | cut cables |
| 3 | Ping Flood | 40 | 0 | 7.1M |
| 3 | SYN Flood | 3 | — | — |
| 3 | Amplifier | 4 | — | cut cables |

Attempt 1 defenses: `IDS Sensor 30` 1 kill / 90k, `IDS Sensor 31` 0 / 36k. Two defenses, both nearly harmless — evidence that the fail-open gate really did let the swarm through.

### What happened: observed vs inferred
**Observed**
- Attempt 1 lost only **1 of 40** Ping units and reached `90.6%` in one wave.
- The result says the `Border Router 3–Firewall 21` cable was flooded and `12 buildings behind it` went dark.
- Attempt 2 (split amps) and attempt 3 (left SYNs) both scored lower (81% and 71.9%).
- The two survivors at 90.6% never appeared in the visible cut-off list.

**Inferred**
- The fail-open gate is on the **north/top** path (BR3–FW21). Once swamped, the whole 12-building wing fell.
- The last 9% is the two **entry border routers** used by the ping wave (top and east), or the two Credit Vault/Hub leaves on the untouched left branch. Either way, the available 8 Pings cannot finish them.
- The known opening's 14 Pings (70 Gbps) is the intended finisher; the 8-squad cap again removes the last two buildings' worth of pressure.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-021 | Critical | Known opening needs `14 Pings`; the selector caps Ping at 8 with 70 Gbps capacity | Open level 14, try to add a ninth Ping |
| CONF-017 | High | The tip says `one gate lets the swarm through`, but no preview or in-raid text identifies which of the three firewalls is fail-open | Scout all three doors |
| BUG-022 | Medium | `None`-level defenses (`IDS Sensor 30` 1 kill, `IDS Sensor 31` 0) coexist with a 90.6% blackout; the defense model is opaque | Finish attempt 1 |
| CONF-018 | Medium | Attempt 2's result was not captured in full (called off during the attempt); its 81% is reconstructed from the live percentage | Attempt 2 |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 6 | `Overload a fail-open gate and walk through.` |
| Control clarity | 5 | Three doors, but the fail-open gate is unidentified. |
| Cause–effect clarity | 6 | One wave, one lost Ping, 12 buildings dark — very legible. |
| Tension | 6 | 0% → 90% in one cascade. |
| Fairness | 4 | The winning gate is guessable but not shown. |
| Trust | 4 | The last 9% is unreachable without the blocked 14-Ping opening. |
| Originality | 7 | Fail-open vs fail-closed is the best pair of ideas in the run. |
| Desire to continue | 6 | 90.6% invites one more try. |
| Visual hierarchy | 6 | The 90.6% wave and the 12-building cut are legible. |
| Confidence | 4 | The last 9% is unexplained. |

### Next unlock / state
- Credits `₵2,132`, stars `29`.
- `15. Backbone` unlocked; Metro Carrier `2 of 9`.

---

## 15. Level 15 — Backbone

### Snapshot
- **Number/name:** 15 · Backbone
- **Core:** 5 (Metro Carrier)
- **Best stars at entry:** 0 of 3
- **Best stars at exit:** 2 of 3 (73.1%)
- **Status:** final level; banked at 2★ after 3 attempts

### Brief verbatim
Launch dialog:
> `NETWORK 15 · CORE 5`
> `Backbone`
> `Everything at once.`
> `Tip: Scout every border. Spend your Traceroute well.`
> `Known opening: Send the 4 Amplifiers into the west Border Router 2 at once, then the 10 Pings alternating west and east, one a second.`

Army:
> `Attack capacity 66 / 70 Gbps`
> Suggested `Ping Flood ×8`, `SYN Flood ×3`, `Amplifier ×4`

### New idea / mechanic
The finale combines every prior idea: weak cables, redundant paths, fail-open/closed gates, rate limiting, and multi-front simultaneity. The known opening's `10 Pings` is again above the 8-squad selector cap.

### Map & entry points
Defending network:
> `Defending network: 22 buildings (1 NOC, 3 Border Routers, 5 Routers, 3 Firewalls, 3 IDS Sensors, 1 Rate Limiter, 4 Customer Hubs, 1 Credit Vault, 1 DNS Server), …`

- `Border Router 2 · left` (west)
- `Border Router 3 · top`
- `Border Router 4 · right` (east)

### Scout previews (exact)
| Border | Ping target | SYN target | Amp target |
|---|---|---|---|
| BR 2 · left | `NOC` | `Firewall 20` | `Router 10–IDS Sensor 30 cable` |
| BR 3 · top | `NOC` | `Firewall 21` | `Router 10–IDS Sensor 30 cable` |
| BR 4 · right | `NOC` | `Firewall 22` | `Router 11–IDS Sensor 31 cable` |

Two amp branches: left/top share `Router 10–IDS Sensor 30`; right uses `Router 11–IDS Sensor 31`.

### Attempts table
| Attempt | Army | Plan | Prediction (written before deploy) | Result | Stars | Payout |
|---|---|---|---|---|---|---|
| 1 | 8 Ping, 3 SYN, 4 Amp | 4 Amps west at once, 8 Pings west/east (1 s), 3 SYNs top at the end | The four west amps cut four backbone cables; the ping wave then finishes the NOC | 49.3% dark; 40 Ping (2 lost, 8.4M); 3 SYN (2 lost, 1.3M); 4 Amp cut 4 cables | 1★ | +₵400 |
| 2 | 8 Ping, 3 SYN, 4 Amp | 4 Amps **right** at once, 8 Pings west/east, 3 SYNs top | The right amp cable feeds the IDS31 wing; cutting it should darken more than the west cable | 73.1% dark; 40 Ping (10 lost, 7.0M); 3 SYN (3 lost, 672k); 4 Amp cut 2 cables | 2★ | +₵460 new best |
| 3 | 8 Ping, 3 SYN, 4 Amp | 2 Amps right + 2 Amps left, 8 Pings west/east, 3 SYNs top | Splitting the amps covers both the IDS30 and IDS31 wings, removing the survivors from attempt 2 | 73.1% dark; 40 Ping (10 lost, 7.0M); 4 Amp cut 4 cables | 2★ | +₵120 |

### Exact result quotes
Attempt 1:
> `Outage caused`
> `1 of 3 stars: NOC dark`
> `+₵400 first clear`
> `49.3% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Router 10 to IDS Sensor 30. 4 buildings behind it were cut off for 10 seconds and went dark. Rate Limiter 32 stopped 2 of 40 p…`
> `Try next: half the network dark earns a star; you reached 49%. Cut a cable that feeds several buildings.`

Attempt 2:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵460 new best on this network`
> `73.1% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Router 11 to IDS Sensor 31. 14 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 31 dealt the most dam…`
> `Try next: everything dark is the last star. Keep squads coming until the very end.`

Attempt 3:
> `Major outage`
> `2 of 3 stars: half dark, NOC dark`
> `+₵120 repeat clear · 15% pay`
> `73.1% dark · time ran out at 1:30`
> `Your swarm flooded the cable from Router 10 to IDS Sensor 30. 14 buildings behind it were cut off for 10 seconds and went dark. IDS Sensor 30 dealt the most dam…`

### Attackers / Defenses
| Attempt | Unit | Sent | Lost | Damage / effect |
|---|---|---|---|---|
| 1 | Ping Flood | 40 | 2 | 8.4M |
| 1 | SYN Flood | 3 | 2 | 1.3M |
| 1 | Amplifier | 4 | 0 | cut 4 cables |
| 2 | Ping Flood | 40 | 10 | 7.0M |
| 2 | SYN Flood | 3 | 3 | 672k |
| 2 | Amplifier | 4 | 0 | cut 2 cables |
| 3 | Ping Flood | 40 | 10 | 7.0M |
| 3 | SYN Flood | 3 | 3 | 672k |
| 3 | Amplifier | 4 | 0 | cut 4 cables |

Attempt 1 defenses: `Rate Limiter 32` 2 kills / 941k, `IDS Sensor 30` 0 / 216k, `IDS Sensor 31` 2 / 216k.
Attempt 2 defenses: `IDS Sensor 31` 0 / 216k, `Rate Limiter 32` 0 / 179k, `IDS Sensor 30` 0 / 78k.
Attempt 3 defenses: `IDS Sensor 30` 0 / 216k, `IDS Sensor 31` 0 / 216k.

### What happened: observed vs inferred
**Observed**
- West amps cut 4 cables but only darkened **4 buildings** (attempt 1, 49.3%).
- Right amps cut 2 cables and darkened **14 buildings** (attempt 2, 73.1%).
- Splitting 2 right + 2 left cut 4 cables but still ended at exactly `73.1%` (attempt 3), with the *other* 14-building cable named.
- Both 73.1% runs left the same-sized 26.9% remainder (6 buildings).
- At 4× speed, the 1:30 raid can elapse faster than a long click sequence; SYN squads were still unspent when the timer reached `0:26` in attempt 1.

**Inferred**
- The backbone has two symmetric 14-building wings (`Router 10–IDS30` and `Router 11–IDS31`); cutting either one caps the score at 73.1%. The remaining 6 buildings are the other wing plus the entry borders.
- A winning run needs to cut **both** wings *and* keep enough pings to finish the NOC, which requires more than 4 amplifiers or more than 8 Ping squads — both unavailable.
- The known opening's `10 Pings` + 4 Amps = 70 Gbps exactly. The 8-squad cap leaves 4 amps + 8 pings = 60 Gbps, i.e. 10 Gbps of intended damage missing.

### Bugs / confusions
| ID | Severity | Issue | Repro |
|---|---|---|---|
| BUG-023 | Critical | Known opening needs `10 Pings`; the selector caps Ping at 8 with 70 Gbps capacity | Open level 15, try to add a ninth Ping |
| CONF-019 | High | `Everything at once` is never operationalized: no UI shows which wings exist or how many buildings each cable feeds until the result screen | Play all three attempts |
| BUG-024 | Medium | Two different 14-building cable cuts both produce exactly `73.1%`; the percentage does not distinguish which wing fell | Compare attempts 2 and 3 |
| CONF-020 | Medium | At 4× speed the timer can expire mid-sequence; the speed control gives no warning that it shortens the real-time window for clicks | Set 4×, then execute a 15-click sequence |

### Ratings (1–7)
| Dimension | Score | Evidence |
|---|---|---|
| Goal clarity | 7 | `Everything at once` plus a concrete known opening. |
| Control clarity | 5 | Three doors, three payloads, 8-squad cap. |
| Cause–effect clarity | 5 | `14 buildings behind it` is clear, but the two symmetric wings look identical. |
| Tension | 7 | 49% → 73% with one amp wave; the 73% plateau is agonizing. |
| Fairness | 2 | The stated opening is unbuildable; the winning combination exceeds the cap. |
| Trust | 2 | `Everything at once` cannot actually be built at once. |
| Originality | 7 | A strong finale that reuses every mechanic. |
| Desire to continue | 5 | 73.1% is close, but the cap makes 3★ look impossible. |
| Visual hierarchy | 5 | Two symmetric wings look identical on screen. |
| Confidence | 3 | 73.1% ceiling; amplifier targeting is unclear. |

### Next unlock / state
- Credits `₵3,112`, stars `31` (Home 9, SOHO 9, Small ISP 4, Regional 5, Metro 4).
- No Core 6; `Metro Carrier` is `TOP OF THIS BUILD`.
- Level 15 is the last network; the campaign ends here.

---

## 16. Cross-level synthesis

### 16.1 Mechanics matrix

| Level | Core idea | Payload answer | Defensive answer | Result | Why |
|---|---|---|---|---|---|
| 3 Night Watch | Single-target IDS | 2 squads per door, ~3 s apart | IDS reload | 3★ | Timing overloads one sensor. |
| 4 Closed Door | Single choke point | 7 Pings at 1 s | One firewall | 3★ | Break the gate, everything behind falls. |
| 5 Knock First | Two-stage gate | 7 Pings, wait out cascade | Gate + cut-off timer | 3★ | Patience, not SYN. |
| 6 Hidden Rules | Hidden firewall rules | 7 Pings alternating, 4 s | 1 hidden firewall | 3★ | Traceroute + spacing. |
| 7 Star | Weak cables | SYN + Amp + Pings | Rate Limiter 32 | 0★ | Contradictory `at once` advice; limiter eats the wave. |
| 8 Ring | Redundancy | SYN + Pings, then 2 Amps | Ring backup | 2★ | One cut is routed around; two cuts isolate 17 buildings. |
| 9 Maze | Per-door routing | 4 Amps right + pings | Rate Limiter 32 | 2★ | 4 amps cut 4 cables, 91.2% ceiling. |
| 10 Speed Bump | Rate-limiter aura | Pings or amps around aura | Two Rate Limiters | 2★ | 89.5% ceiling; known 12-Ping opening unbuildable. |
| 11 ECMP Split | Equal-cost paths | Split or remove a path | Rate Limiter 32 | 0★ | Hidden limiter kills 27–33 pings per run. |
| 12 Two Fronts | Simultaneity | 4 Pings per door in 0.3 s | Shared firewall/IDS | 3★ | 40/40 pings survive; 100% at 0:29. |
| 13 Fortress | Fail-closed gates | SYN + Pings | 4 firewalls + RL32 | 0★ | 22.2% ceiling; 12-Ping opening unbuildable. |
| 14 Fail Open | Fail-open gate | Swamp the north gate | 3 firewalls + RL32 | 2★ | 90.6% on one wave; last 9% unreachable. |
| 15 Backbone | Everything | 4 Amps + split Pings | 3 firewalls, 3 IDS, RL32 | 2★ | 73.1% ceiling; two symmetric wings. |

### 16.2 Difficulty curve
- **3–6 (tutorial ramp):** each level introduces one idea and gives a working suggested army. 3★ in 1–2 attempts. The result screen teaches the recipe.
- **7 (first wall):** 0★ in 3 attempts. The known opening, the suggested army, and the result advice contradict each other (`at once` vs `wait for the entry cable to clear`). Rate Limiter 32 is the real opponent.
- **8–10 (recovery):** 2★ runs with one obvious missing cut. Each result screen gives a concrete next hypothesis. 10 is the first "known opening cannot be built" level.
- **11 (second wall):** 0★ in 3 attempts. The level hides the deciding defender (RL32) from every preview. "Come in from another border" is false advice: all three doors pass the limiter.
- **12 (spike down):** the easiest 3★ in the run. The tip is correct and the simultaneity trick is discoverable. 40/40 pings survived.
- **13 (third wall):** 0★, 22.2% plateau. Destroying firewalls does not produce the promised fail-closed cascade. The 12-Ping opening is blocked by the 8-squad cap.
- **14–15 (2★ ceiling):** both produce a dramatic 90.6% / 73.1% run, then a hard plateau. The last 9–27% requires the blocked 10–14 Ping openings.

### 16.3 Economy
- First-clear payouts: 78 (3★ new best) up to 900 (12 3★). 2★ first clears: 120–800.
- Repeat clears pay 15% of the best payout, even when the new attempt scores lower.
- Core costs: 250 + 600 + 1,000 + 1,500 = **₵3,350**.
- Final state: **₵3,112** after all Core purchases and payouts, i.e. the economy is generous for a player who clears most levels; the binding constraint is **stars**, not credits.
- The star gates are intentionally forgiving: Core 3 needed 6 of 9 SOHO stars (levels 4–5 suffice), Core 4 needed 4 of 9 Small ISP (levels 8–9 suffice), Core 5 needed 5 of 9 Regional (levels 10 + 12 suffice). A player can skip the 0★ walls and still reach the finale, but cannot "three-star the whole Map" because the 0★ walls are capped by the army selector.

### 16.4 Star thresholds
- **1★:** either `half dark` (≥50%) or `NOC dark`. Level 15 proves `NOC dark` alone is 1★ at 49.3%.
- **2★:** `half dark` + `NOC dark`. Observed at 69.1%, 73.1%, 81%, 82.3%, 87.7%, 89.5%, 90.6%, 91.2%.
- **3★:** `all dark` (100%). Observed on levels 3, 4, 5, 6, 12.
- The 2★ band is therefore enormous (roughly 50–99%), which makes "2 of 3" a poor signal of how close the player is.

### 16.5 UI patterns
- The timer, `% dark`, and three-star row are the dominant text and are always readable.
- The result dialog is the main teaching surface: it names the building that fell, the number cut off, the top defender, and a `Try next` line.
- The scouting screen is the weakest surface: one-line route previews, no link costs, no rate-limiter aura, no fail-open/closed label, no split ratio.
- The map card is the only place that shows the chapter total (`X of 9`); the Home page shows the next-Core requirement instead (`X of X`).

### 16.6 Repeated confusions
1. **Known opening vs suggested army vs selector cap.** Six levels state openings the UI cannot build.
2. **`at once` vs click spacing.** Level 7 says `at once`, then punishes overlap; level 12 says `at the same time`, while its known opening says `one squad a second`.
3. **`offline` vs `dark`.** Border routers can be offline without counting as dark.
4. **Units vs squads.** The selector says `×6`; the result says `30 sent`.
5. **`None fired`.** Appears after losses and with live defenses.
6. **Truncated text.** Known openings and result sentences end in `… [+N chars]` on the 1086 px viewport.
7. **Home denominator.** `5 of 5`, `6 of 6`, `4 of 4`, `5 of 5` never matches the Map's `X of 9`.

### 16.7 Best and worst
**Best**
1. **12 Two Fronts** — the only zero-loss 3★, and the clearest cause–effect in the game.
2. **6 Hidden Rules** — Traceroute plus hidden rules is a genuine scouting puzzle.
3. **8 Ring / 14 Fail Open** — both produce a dramatic late cascade that rewards patience.

**Worst**
1. **7 Star** — three attempts, 0★, and the game gives contradictory timing advice.
2. **11 ECMP Split** — three doors, all pass the same hidden Rate Limiter; no actionable feedback.
3. **13 Fortress** — the fail-closed fantasy never happens; 22.2% plateau and an unbuildable opening.

### 16.8 Verified 3★ recipes (reproducible)
| Level | Recipe that produced 3★ | Evidence |
|---|---|---|
| 3 Night Watch | 2 Pings per door, ~3 s apart at each door; door gap irrelevant | `100% dark at 0:45` |
| 4 Closed Door | 7 Pings at ~1 s into the single border | `100% dark at 0:14` |
| 5 Knock First | 7 Pings alternating doors, then **wait** for the 10 s cascade | `100% dark at 0:29` |
| 6 Hidden Rules | 7 Pings alternating left/right every ~4 s after Traceroute | `100% dark at 1:05` |
| 12 Two Fronts | 4 Pings per door within ~1.3 s total, then 4 Amps (amps cut nothing) | `100% dark at 0:29`, 40/40 survived |

These five are the only 3★ results in the run. Every other level was capped by the 8-squad selector, a hidden defender, or the offline/dark ambiguity.

---

## 17. Consolidated bug list

Severity: **Critical** = blocks stated solution or progression; **High** = major confusion or unwinnable-looking state; **Medium** = misleading feedback; **Low** = cosmetic/arithmetic.

| ID | Severity | Level(s) | Issue | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| BUG-011 (also 013/015/018/021/023) | Critical | 10, 11, 12, 13, 14, 15 | Ping squad selector caps at 8 while known openings require 10–14 and capacity is 60–70 | Build the stated 10–14 Ping army | `More Ping Flood` disabled at `×8`; capacity often 60–70 | `Known opening: 12 Ping Floods…`; selector `×8` |
| BUG-009 | High | 9 | Known opening needs 4 Amplifiers, but suggested army has 2 and `More Amplifier` is disabled until all SYNs are removed | 4 amps available as stated | `Amplifier ×2`, `More Amplifier` disabled at 46/50 | Launch dialog + scouting |
| BUG-001 (also 004) | Medium | all | Home page shows `X of X` (next-Core requirement) while Map shows `X of 9` | Consistent chapter total | `5 of 5`, `6 of 6`, `4 of 4`, `5 of 5` vs `6/9`, `9/9`, `4/9`, `5/9` | Home vs Map |
| BUG-002 | Medium | 3, 5, 14 | `End raid` says `It counts as a loss`, yet awards stars and credits | Loss = no stars/payout, or copy should say "bank current result" | 2★ + ₵240 after calling off at 87% | Level 5 result |
| BUG-003 (also 017) | Medium | 4, 12 | `None fired` shown despite losses and/or live defenses | Defense table lists who fired | `None fired` after 5 Ping losses (L4) and with 2 FW + 2 IDS alive (L12) | Result tables |
| BUG-005 | Low | 6–15 | Selector uses squads (`×6`), result uses units (`30 sent`) with no conversion | Same unit or a legend | `×6` vs `30 sent` | Level 7 result |
| BUG-006 | High | 7 | Full army spent, `Firewall 20 destroyed`, yet `0.0% dark` | At least a partial cascade | `0.0% dark · time ran out` | Attempt 3 |
| BUG-014 | High | 11, 13, 15 | Rate Limiter 32 is the deciding defender but is absent from every preview and in-raid text | Preview should show aura/limiter on the path | Only appears in the post-raid Defenses table | `Rate Limiter 32 stopped 27–33…` |
| BUG-008 (also 012) | Medium | 8–15 | The 2★ band spans ~50–99%; 69.1%, 82.3%, 87.7%, 89.5%, 90.6%, 91.2% all show `2 of 3` | Stars should track proximity to 100% | Same badge for a 20-point range | Results |
| BUG-019 (also 016) | Medium | 12, 13 | Multiple Amplifiers can target the same cable and report `cut no cables` while being consumed | Warn "no weak cable on this path" or retarget | `4 sent · cut no cables` | L12 result; L13 attempt 1 |
| BUG-020 | Low | 13 | Spaced vs burst SYN and different plans both produce exactly `22.2%` | Different plans should move the number | Identical 22.2% | Attempts 1–2 |
| BUG-024 | Low | 15 | Two different 14-building cable cuts both produce exactly `73.1%` | Percentage should distinguish which wing fell | Identical 73.1% | Attempts 2–3 |
| BUG-022 | Low | 14 | `90.6%` dark with defenses at 1 kill / 0 kills | High dark % should imply heavy defense contact | `IDS 30` 1 kill, `IDS 31` 0 | Attempt 1 |
| BUG-010 | Low | 9, 10, 14, 15 | Repeat clear pays 15% even when the new attempt scores lower than the best | Pay only for improvement, or label "attempt fee" | `+₵60/90/120 repeat clear` after a worse run | Results |
| BUG-007 | Low | 8 | `Rate Limiter 32 stopped 15 of 30 pings` while all 30 Pings are listed lost | Consistent arithmetic | 15 stopped, 30 lost | Result table + paragraph |
| CONF-006/015 | High | 7, 12 | Timing advice contradicts itself | One cadence | L7 `at once` vs `wait for the entry cable to clear`; L12 `at the same time` vs `one squad a second` | Dialog + result |
| CONF-008/009 | High | 9, 14, 15 | `offline` (border router) vs `dark` (building) is never explained | Clear state legend | `BR 2 · offline` but not counted dark; 91.2% ceiling | Live state + result |
| CONF-010/019 | Medium | 9–15 | Known openings and result sentences are truncated (`… [+45 chars]`, `… [+221 chars]`) on the tested viewport | Full text or expandable | Player cannot read the Amp target or full cut list | Snapshots |

---

## 18. Balance / progression notes

### 18.1 Payouts and costs
| Item | Cost / payout |
|---|---|
| Core 2 | −₵250 |
| Core 3 | −₵600 |
| Core 4 | −₵1,000 |
| Core 5 | −₵1,500 |
| 3★ first clear | +₵360 to +₵900 |
| 2★ first clear | +₵240 to +₵800 |
| 1★ first clear | +₵400 |
| Repeat clear | 15% of best payout |

Final: **₵3,112** and **31★**. A completionist who 3★s the early levels has more credits than the Core chain requires; the star gates, not the credit price, are the real progression wall.

### 18.2 Star gates
- Core 2: 5★ from Home (levels 1–3). We had 6.
- Core 3: 6★ from SOHO. We had 6 after levels 4–5, so level 6 was optional for the gate.
- Core 4: 4★ from Small ISP. We had 4 from levels 8–9 (2+2), so the 0★ level 7 was optional.
- Core 5: 5★ from Regional. We had 5 from levels 10 + 12 (2+3), so the 0★ level 11 was optional.
- This is a deliberate escape hatch: each chapter's hardest level can be skipped for progression, but the final "three-star the whole Map" goal still requires it.

### 18.3 Retry economics
- The first clear pays in full at whatever star tier you achieve. A 2★ first clear pays less than a 3★, but a later 3★ pays only the **difference** as `new best`.
- Calling off early at 87% cost ₵240 vs ₵396 total for the eventual 3★ (level 5). Waiting is almost always correct.
- 0★ runs pay nothing, so the three 0★ walls (7, 11, 13) are pure time sinks. With a 3-minute blocker rule, they consume the largest share of the run.

### 18.4 Difficulty and fairness
- The game is at its best when the result screen teaches a concrete next hypothesis (levels 3, 5, 8, 12, 14).
- It is at its worst when the stated opening cannot be built (10–15) or when the deciding defender is invisible (11, 13).
- The 8-squad Ping cap is the single largest balance issue: it turns six "solved" levels into 2★/0★ ceilings and makes the advertised openings misleading.

### 18.5 Time and speed
- The `1× / 2× / 4×` speed toggle (hotkey `F`) is essential for waiting out cascades, but at 4× a 1:30 raid can expire mid-sequence. The UI gives no warning.
- Unattended waits advanced the clock unevenly (roughly 0.25–1.5 game seconds per real second), so timers are not a reliable wall-clock budget without the speed control.

### 18.6 Priority fixes
1. **Remove or raise the 8-squad Ping cap**, or rewrite the six known openings that require 10–14. This alone would make 10–15 match their own tutorials.
2. **Show the Rate Limiter and its aura in the scout preview and raid HUD.** Levels 11, 13, and 15 are decided by a defender the player cannot see.
3. **Unify the star denominator**: Home should say `6 of 9`, not `5 of 5`; the Map is already correct.
4. **Define `offline` vs `dark`** in the legend and make the star row say whether an offline border still counts toward `all dark`.
5. **Make Amplifier targeting explicit**: warn when all doors share a cable and show `no weak cable on this path` before the squad is spent.
6. **Change `End raid` copy** to "Bank current result" when stars/payout will still be awarded, or stop awarding them.
7. **Add a star-progress bar / threshold labels**: 69% and 91% both showing `2 of 3` hides how close 3★ is.
8. **Make known-opening text expandable**; `… [+45 chars]` hides the target of the most important instruction in level 9.

---

## 19. Glossary of networking terms as taught by the game

| Term | In-game meaning | First seen | Player lesson |
|---|---|---|---|
| **NOC** | The core building whose darkness is a star | 3 | Kill or cut it off. |
| **Border Router** | Entry door for the attacker; can be `offline` without being `dark` | 1 | Door choice changes the route. |
| **Firewall** | Gate that filters a path; can be `fail-open` or `fail-closed` | 4 | SYN does 5× damage to gates. |
| **IDS Sensor** | Single-target shooter with a reload | 3 | Overload it with two threats. |
| **Rate Limiter** | Aura that slows and grinds traffic passing through | 10 | Go around it or overwhelm it. |
| **Ping Flood** | Swarm of five; hits the nearest service | 1 | Cheap volume; jams thin cables. |
| **SYN Flood** | Gate breaker; 5× damage vs firewalls | 2 | Opens the way for the crowd. |
| **Amplifier** | Parks on a cable with no backup and floods it | 3 | Cuts weak links; useless on redundant ones. |
| **Traceroute** | One-use reveal of hidden firewall rules on a path | 6 | Scout before committing. |
| **Weak cable** | A cable with no backup path | 7 | The star-topology failure mode. |
| **Redundancy / ring** | A backup path that shrugs off one cut | 8 | One cut is not enough. |
| **ECMP** | Equal-cost paths split a swarm in two | 11 | Plan for both halves. |
| **Fail-closed** | A swamped gate shuts and cuts off what is behind it | 13 | Breaking it can do the work for you. |
| **Fail-open** | A swamped gate opens and lets the swarm through | 14 | Overload the right gate. |
| **Aura** | A passive area effect that slows/grinds traffic | 10 | Route around it or push volume. |
| **Half dark / NOC dark / all dark** | The three star conditions | 3 | 50%, NOC, 100%. |
| **Cut off / went dark** | A building isolated from the NOC after ~10 s | 3 | Do not call off early. |
| **Offline** | A border router that can no longer be used as a door | 9 | Not necessarily `dark`. |

---

## 20. Open questions & unverified claims

1. **Are `offline` border routers counted as dark?** Levels 9, 14, and 15 plateau at 91.2%, 90.6%, and 73.1% with the used borders `offline`. If offline ≠ dark, those last buildings may be unreachable. **Unverified.**
2. **Is the 8-squad Ping cap intentional?** It contradicts six known openings and the 60–70 Gbps capacity. Could be a UI bug, a balance cap added late, or a deliberate constraint the copy was never updated for. **Unverified.**
3. **Do stacked Amplifiers pick new cables or retarget the same one?** Level 9's 4 amps cut 4 cables; level 12's 4 amps cut none; level 13's 4 amps cut none. The rule is not stated. **Inferred, inconsistent.**
4. **What does `None fired` mean?** It appears in level 4 after 5 losses and in level 12 with live defenses. Possibly "no surviving defense fired", but not confirmed. **Unverified.**
5. **Does the Home `X of X` denominator equal the next Core requirement?** It matches every gate (5, 6, 4, 5) and never the Map's 9. **Inferred from four observations.**
6. **Does 4× speed shorten the real-time input window?** The timer advanced much faster during waits at 4×; a long click sequence nearly expired. The exact multiplier is unclear. **Observed, not measured.**
7. **Can levels 7, 11, 13 be 3★ed with an army we did not try?** We used the suggested army and two variants per level. The known openings are unbuildable; a hidden interaction (e.g., Shift+click sends five) might change the math, but Shift+click only affects in-raid sends, not the loadout. **Unverified.**
8. **Is `all dark` ever achievable on 9/14/15?** We reached 91.2%, 90.6%, and 73.1% with the maximum buildable armies. Without the blocked openings, 3★ looks impossible. **Inferred.**
9. **Are stars awarded per best attempt or per current attempt?** We assumed best; the Map card showed `Best 2 of 3` after a lower replay. **Observed.**
10. **Revenue collection.** The Home page offered `Collect ₵56 of 150`; we did not collect it, to keep the credit ledger clean. The effect on progression is untested. **Untested.**

---

## 21. Appendix: raw run log, quotes, screenshots

### Screenshot paths (not visually inspected)
- Start/Home: `/Users/jeremiahwindle/.cache/opencode/browser-exports/bdeab5044f6e1b583eca46ff14ae3785cecf7a57fb696790efecc58ec2823970/52819e4d-f4f4-4c2c-b537-d0ab94de880f/0/screenshot.jpeg`
- Map after level 3: `/Users/jeremiahwindle/.cache/opencode/browser-exports/bdeab5044f6e1b583eca46ff14ae3785cecf7a57fb696790efecc58ec2823970/9ce79325-3eee-439b-acf2-5a6c3413b720/0/screenshot.jpeg`

No further screenshots were captured during levels 5–15; those sections are documented from the accessibility tree (exact visible text) and timers only.
- Final Map (post-run): `/Users/jeremiahwindle/.cache/opencode/browser-exports/bdeab5044f6e1b583eca46ff14ae3785cecf7a57fb696790efecc58ec2823970/ad8e169b-b682-4214-8bc5-7acdfc51c6fd/0/screenshot.jpeg`

### Final-state transcript (exact)
> `₵ 3,112 credits`
> `★ 31 stars`
> `Home Lab — 9 of 9 stars · Core 2 unlocked`
> `SOHO — 9 of 9 stars · Core 3 unlocked`
> `Small ISP — 4 of 9 stars · Core 4 unlocked`
> `Regional ISP — 5 of 9 stars · Core 5 unlocked`
> `Metro Carrier — 4 of 9 stars`

### Raw run sequence
| Level | Attempts | Best | Time of best clear | Credits after |
|---|---|---|---|---|
| 3 Night Watch | 2 | 3★ | 0:45 | 726 |
| Core 2 | — | — | — | 476 |
| 4 Closed Door | 1 | 3★ | 0:14 | 836 |
| 5 Knock First | 2 | 3★ | 0:29 | 1,232 |
| 6 Hidden Rules | 1 | 3★ | 1:05 | 1,592 |
| Core 3 | — | — | — | 992 |
| 7 Star | 3 | 0★ | — | 992 |
| 8 Ring | 1 | 2★ | 1:30 (time) | 1,392 |
| 9 Maze | 3 | 2★ | 1:06 (called off) | 1,912 |
| 10 Speed Bump | 3 | 2★ | 1:30 (time) | 1,692 |
| 11 ECMP Split | 3 | 0★ | — | 1,692 |
| 12 Two Fronts | 1 | 3★ | 0:29 | 2,592 |
| Core 5 | — | — | — | 1,092 |
| 13 Fortress | 3 | 0★ | — | 1,092 |
| 14 Fail Open | 3 | 2★ | 1:30 (time) | 2,132 |
| 15 Backbone | 3 | 2★ | 1:30 (time) | 3,112 |

### Canonical-save note
All stars and credits in this report belong to one canonical browser profile/save. No parallel isolated profiles were used. No purchases were made beyond the four Core upgrades; revenue was not collected.
