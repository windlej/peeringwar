# Campaigner — progression & economy (Core 1 → early Core 2)

## What I played

1440×900 Chromium, Vite dev server at `http://localhost:5199`. Two runs:

1. **Returning Core 1 player** (`openGame({ seed: true })`, 150 credits, empty Map), played all three Core 1 networks with the real UI. I set the army to 4 Ping Floods and deployed one squad per click, paced against sim ticks to match the published winning plans (Porch Light: one border every ~1 s; Two Doors: alternating borders every ~3 s; Night Watch: alternating every ~2 s). Replayed networks where I missed 3★. Then tested revenue, the Core upgrade, and the editor (Auto-Cable, place/upgrade/sell/undo, reload).
2. **Two seeded contexts**: (a) `{ raidsPlayed: 3, lastOvernightAt: Date.now()-10h, credits: 400 }` for Overnight, watched a replay, pressed "Fix my network", then used "Simulate a night"; (b) `{ core: 2, credits: 1200, best: { porch: 3, doors: 3, watch: 3 } }` to read the Core 3 gate and Core 2 costs.

**State shortcuts disclosed:** seeded profiles as above; `window.__pw.game.accrueRevenue(8*3600*1000)` to fast-forward revenue; `game.seekReplay(totalTicks)` to jump the overnight replay to its result; `raid.speed`/`paused` set directly for 4×. All deploy clicks, upgrade clicks, Watch/Fix/Simulate, editor actions and the reload were real UI actions.

## Findings

### F-campaigner-01 · S2 · Overnight · "Fix my network" leads to an editor that says there is nothing to fix
- **Expected:** After losing 65% of the network (NOC destroyed) to two overnight raids, the promised "fix what broke" flow should name a weakness and point at it.
- **Observed:** The replay result says "NOC 1 was destroyed … Defenses: None fired", with a **Fix my network** button. Pressing it opens the editor, whose **Checks** panel reads **"No problems to fix."** Internally the layout does have two SPOF warnings (`links 102,105`) but they are filtered out below Core 3. No suggestion (add a firewall, add an IDS, add a second path) is shown anywhere.
- **Repro:** 1) Seed `{raidsPlayed:3, lastOvernightAt: Date.now()-10*3600*1000}`. 2) Home → Overnight → **Watch** on a raid. 3) Seek/play to the end → **Fix my network**. 4) Read Checks.
- **Evidence:** `playtest/shots/campaigner/22-overnight-result.png`, `playtest/shots/campaigner/23-fix-my-network.png`; state: `screen:"editor"`, `issues:[{code:"spof",severity:"warning",links:[102,105]}]`, Checks text `"No problems to fix."`
- **Confidence:** high

### F-campaigner-02 · S3 · Overnight · Raids from a 10-hour absence are stamped "1 min ago" / "2 min ago"
- **Expected:** The Overnight log should show when raids happened during the night (e.g. "6 h ago"), or simply "while you were away".
- **Observed:** After seeding a 10-hour absence, both raids show `1 min ago` and `2 min ago` on Home. The generator stamps `at = now - (n-i)*60_000` (fixed minutes before the visit), so the relative times always look like the raids just landed, contradicting the overnight framing. It also makes the two raids appear simultaneous with the player's visit.
- **Repro:** 1) Seed `lastOvernightAt` 10 h in the past with `raidsPlayed:3`. 2) Open Home and read the Overnight rows.
- **Evidence:** `playtest/shots/campaigner/20-overnight-home.png`; state/UI: rows `"Paced Pings, west border · 1 min ago"`, `"Ping swarm, west border · 2 min ago"`; source `overnight` stamp in `game.ts checkOvernight`.
- **Confidence:** high (UI + source agree)

### F-campaigner-03 · S3 · Overnight/Home · "Your network was hit · 65% dark" sits beside "100% Lights on"
- **Expected:** One coherent story of the morning state: either the network is repaired (say so) or the status reflects the last attack.
- **Observed:** Overnight panel says "Your network was hit" with two `★★ 65% dark` rows, while the status strip directly below says `100% Lights on` and the Home map is fully lit. Nothing says the damage was repaired overnight. A player can reasonably conclude the log is stale or that the raid had no consequence.
- **Repro:** Seed the overnight profile, open Home, compare Overnight panel with `.home-status`.
- **Evidence:** `playtest/shots/campaigner/20-overnight-home.png`; state: `overnight` rows 65% dark; `home-status` = "100% Lights on · 48 Homes served".
- **Confidence:** high for the contradiction; medium on whether "restored by morning" is intended (needs a label)

### F-campaigner-04 · S4 · Overnight · Two raids read as clones of each other
- **Expected:** A night of Ghost ASNs feels like separate attackers probing different weaknesses.
- **Observed:** Both raids are 2★ / 65% dark, both hit the **west** border, both show the same "Paced Pings"/"Ping swarm" family, and both produce the same result text. Only the AS number differs. It reads as filler rather than a report on your defense.
- **Repro:** Same overnight seed; compare the two rows and both replays.
- **Evidence:** `playtest/shots/campaigner/20-overnight-home.png`, `playtest/shots/campaigner/22-overnight-result.png`; rows both `★★ 65% dark`.
- **Confidence:** medium (2-raid sample; deterministic generator)

### F-campaigner-05 · S3 · Progression · Core upgrade cost is hidden until the star requirement is met
- **Expected:** The upgrade card should show the full price (`5★ + ₵250`) while blocked, so the player can budget buildings vs. the Core.
- **Observed:** At 0 stars the button is `Upgrade to Core 2` (disabled) and the note only says `Earn 5 more stars on the Map to unlock.` — no ₵250. After 5 stars it becomes `Upgrade to Core 2 · ₵250`. Same on the seeded Core 2 profile: `Upgrade to Core 3`, no ₵600, note only stars. A player who spends credits on buildings before finishing stars discovers the price only at the gate.
- **Repro:** 1) Fresh seeded Home → inspect `.progress button` (label + disabled + `.lock-note`). 2) Earn 5 stars → inspect again. 3) Repeat on Core 2 seed.
- **Evidence:** `playtest/shots/campaigner/01-home-start.png` vs `playtest/shots/campaigner/07-home-ready.png`, `playtest/shots/campaigner/30-core2-home.png`; states: `{label:"Upgrade to Core 2", disabled:true, lockNote:"Earn 5 more stars…"}` → `{label:"Upgrade to Core 2 · ₵250", disabled:false, lockNote:"Ready to climb."}`
- **Confidence:** high

### F-campaigner-06 · S3 · Map · Chapter meta shows a static unlock number after the chapter is finished
- **Expected:** A completed chapter should say "Core 2 unlocked" (or omit the requirement). A current chapter should distinguish "6 required" from "6 more needed".
- **Observed:** At Core 2 with all Core 1 networks 3★, the Map shows `9 of 9 stars · 5 unlock Core 2`. Earlier, at 7 stars, it showed `7 of 9 stars · 5 unlock Core 2`, which reads like "5 more stars needed" when the gate was already passed. Core 2 shows `0 of 9 stars · 6 unlock Core 3`; the grammar never says whether 6 is total or remaining.
- **Repro:** Seed `{core:2, best:{porch:3,doors:3,watch:3}}` → The Map; read the two chapter metas.
- **Evidence:** `playtest/shots/campaigner/31-core2-map.png`, `playtest/shots/campaigner/06-map-after-core1.png`; state/UI: `"9 of 9 stars · 5 unlock Core 2"`, `"0 of 9 stars · 6 unlock Core 3"`.
- **Confidence:** high

### F-campaigner-07 · S3 · Economy · Repeat clears pay 15% but the result only says "repeat clear"
- **Expected:** The reward line should expose the repeat rate (or at least "15% of star value") so a player deciding whether to grind knows the deal.
- **Observed:** Re-clearing 3★ Porch Light paid **+₵27** ("+₵27 · repeat clear") versus **+₵180** first time. Repeats of 2★ networks paid **+₵18** versus ₵120. That is exactly 15%, but the UI never states it. With a spent wallet, ₵250 needs ~10 repeat clears; at Core 2 a ₵600 gate needs ~17 repeat 3★ clears at 36₵ each. It works as a fallback, but the rate is invisible until you add it up.
- **Repro:** 1) 3★ Porch Light. 2) Replay it with the same paced plan. 3) Compare reward line to the first clear.
- **Evidence:** `playtest/shots/campaigner/05-repeat-clear.png`; state: `reward:{stars:3, prevBest:3, credits:27}`, credits 606→633 (first clear was `credits:180`).
- **Confidence:** high on numbers; medium on whether 15% is intended as the anti-grind rate

### F-campaigner-08 · S3 · Economy · The ₵150 revenue cap fills in ~4.7 h, and an 8 h/10 h absence silently loses the rest
- **Expected:** If a night's revenue is a meaningful reward, the storage cap and overflow loss should be obvious before sleeping.
- **Observed:** Starter income is `+₵32/h`, cap `150`. Forcing 8 h produced exactly `150` pending (not 256), chip `Collect ₵150 full`; collecting added ₵150. A second 8 h forced accrual again produced 150. The chip does show `of 150` and `full`, and its tooltip mentions Credit Vaults, so the cap is discoverable — but with Core 1 having no vault, every night beyond 4.7 h is wasted, and nothing warns at the moment of overflow. 10 h away = ~₵170 lost.
- **Repro:** 1) On Home, run `accrueRevenue(8*3600*1000)`. 2) Read chip and pending. 3) Click collect. 4) Repeat.
- **Evidence:** `playtest/shots/campaigner/08-revenue-capped.png`, `playtest/shots/campaigner/09-revenue-collected.png`; states: pending `0→150`, `revenue.storage:150`, credits `633→783`.
- **Confidence:** high (forced-time shortcut disclosed)

### F-campaigner-09 · S3 · Campaign · 3★ is tick-sensitive, and the postmortem never hints that pacing was the limiter
- **Expected:** A paced, plan-like raid should reliably reach 3★, or the result should tell you that timing/jamming cost the last star.
- **Observed:** Porch Light's paced 4-squad run reached 3★ in 23 s, but Two Doors (4 squads alternating, ~3 s apart) and Night Watch (alternating, ~2 s apart) both ended 2★, 83%/59% dark, time expired. The result explains *what* went dark ("Customer Hub 40 was destroyed. IDS Sensor 30 stopped 5 of 20 pings") but not that squad spacing was the cause. The design doc itself calls the Two Doors 3★ split timing-sensitive; my clicks landed ~2–5 sim ticks off the pinned plan (`0/30/60/90`). Progression still works (7 stars from 3/2/2), so this is a completionist/clarity issue, not a blocker.
- **Repro:** 1) Two Doors, army 4 Pings. 2) Start now, deploy alternately at borders 2/3 with ~30 ticks between clicks. 3) Observe 2★ and the "Major outage" postmortem.
- **Evidence:** `playtest/shots/campaigner/03-result-2.png`, `playtest/shots/campaigner/03-result-3.png`; state: `{stars:2, outagePct:83.3, endReason:"time"}`.
- **Confidence:** medium — real-time clicks cannot hit exact ticks; **needs confirmation** with tick-queued inputs whether 3★ still reproduces in the live build

### F-campaigner-10 · S4 · Editor/Result · Auto-Cable's first use reports "nothing to add"; result modal still shows the raid HUD underneath
- **Expected:** A Core 1 headline tool should demonstrate itself the first time; a completed raid should hand over cleanly to the result.
- **Observed:** On the untouched starter home, **Auto-Cable** toasted `Auto-Cable: nothing to add` (it is already fully wired), so the flagship unlock appears inert. Separately, the result modal sits over the still-active bottom HUD (`Ping Flood ×0`, "Click a Border Router to send a squad") with a second "Back to the Map" button behind the modal, plus up to six stacked toasts on the right.
- **Repro:** 1) Home → Edit network → Auto-Cable on the starter. 2) Finish any campaign raid and inspect the screen behind the result dialog.
- **Evidence:** `playtest/shots/campaigner/12-autocable.png`, `playtest/shots/campaigner/05-repeat-clear.png`; state: toast `"Auto-Cable: nothing to add"`.
- **Confidence:** high for both observations; Auto-Cable wiring a *newly placed* building was not retested (I ran it before placing the router), so that part is **needs confirmation**

## What worked

- **The Core 1 economy is not grindy on the intended path.** First clears paid ₵180 (3★) + ₵120 + ₵120 = ₵420, plus ₵150 collectable revenue, against the ₵250 Core 2 gate. I upgraded with 633 credits after three networks and a couple of replays. Star requirement is 5 of 9 reachable, so 3/2/2 was enough.
- **Pacing as a mechanic lands on Porch Light:** 4 Pings, one squad per ~10 ticks, one border → 3★ in 23 s with a clear "your swarm flooded the cable" explanation.
- **Result panel is otherwise legible:** stars, outage %, end reason/time, credits with "new best on this network"/"repeat clear", attackers sent/lost, kills by defense, and breach timestamps. Overnight result correctly says "Your network was hit", names the destroyed NOC, and shows "None fired".
- **Upgrade moment is clear once earned:** the reveal screen lists SYN Flood, firewall rules, Traceroute and L2 with one-line explanations, then offers "Open the Map" (Closed Door) or "Build with it". The Map correctly shows Core 2 as "YOU ARE HERE" and locks later chapters.
- **Revenue collection works and the cap is enforced:** chip ticks `+₵32/h of 150`, flips to `Collect ₵150 full`, click pays +₵150 with a toast, and re-accrual clamps at 150 again.
- **Editor commit/undo/persistence are solid:** building costs are visible before placement (Router ₵30, Firewall ₵60, Vault ₵80) and L2 is shown as `L2 ₵100` before committing. Selling an L2 router refunded ₵65 (half of ₵130), Ctrl+Z restored it at L2 with credits back, and a page reload kept the new node at L2 and flagged `router 61 is not linked` as an error.
- **No console errors, page errors or failed requests** in either run.

## Console & network errors

None captured in either script (Chromium console error listener, `pageerror`, and `requestfailed` excluding favicon): `ERRORS []` for both runs.

## Limits

- 3★ attempts used real mouse clicks at 1× then 4×; tick offsets of ~2–5 ticks are unavoidable. F-09 is therefore medium confidence, and I did not verify that exact-tick queued inputs still produce 3★ in the live client (the sim test pins 3★ on paper).
- The overnight seed's `revenue.at` defaults to seed creation time, so the simulated 10-hour absence did **not** accrue 10 h of revenue; I tested the cap with a disclosed `accrueRevenue(8h)`. A genuine returning profile would accrue from its stored timestamp — not directly observed.
- I watched one of the two overnight replays and jumped it to the end via `seekReplay(totalTicks)` rather than watching all 90 s in real time.
- No 0★/held overnight occurred, so the hold bonus (`Held · +₵X`) was not exercised.
- The "no revenue while the layout has errors" path and the Core 3 weak-cable Checks copy were not played live; the latter was only read in source (`Amplifiers target these`), so its in-game clarity is **needs confirmation**.
- Only Core 1→2 was actually climbed. Core 2→3 costs/requirements were inspected on a seeded profile, not earned. Core 3+ economy/pacing is untested.
