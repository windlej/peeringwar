# Tactician — combat depth, readability and difficulty curve

## What I played

Seeded a returning Core 3 player (`{ core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } }`) at 1440×900 against the live dev server on `http://localhost:5199`.

I played **7. Star** manually and compared five attack plans on it, then ran paced autoplay controls on **7. Star** and **9. Maze**. I clicked each Border Router in scout and read the per-payload preview, used the one free Traceroute, paused/resumed, changed speed to 4×, deployed single squads and real shift-clicks (five squads), watched cable saturation, toasts, breaches and star ticks, then read the result panel, saved a replay, opened the Battle log, scrubbed a replay, and ran a test attack on my own starter network. I also scouted **13. Fortress** and **14. Fail Open** at Core 5, and used `?sandbox` for one positive-control test of cable costs.

State shortcuts / harness notes (all disclosed): `window.__pw` was used only to read state (preview targets, perPayload/perDefense damage, link loads, replay tick). `game.go('home')` was used once to recover after a replay. Autoplay was used for the two paced controls and the own-network defense test. The sandbox was used only for the cost-reroute control. No source, data or other agents' files were touched.

### Strategy results (Star unless noted)

| Plan | Army | Outcome | Dark | End |
|---|---|---|---|---|
| All-in one border (2 shift-clicks, 10 ping squads) | ping 10 | **0★** | 2.9% | exhausted 0:16; 50/50 pings lost |
| Split west/east (5+5 squads) | ping 10 | **0★** | 5.9% | exhausted 0:18; 50/50 lost |
| SYN gate-break, then pings | SYN 5, ping 5 | **0★** | **23.5%** | time 1:30; both gates down/degraded; 25 pings survived, 4.0M damage, still no star |
| Amplifier on SPOF links, then pings (only 2 amps fit) | ping 6, syn 5, amp 2 | **0★** | 8.8% | time 1:30; both amps died, no saturation captured |
| Paced autoplay, every border (control) | ping 10 | **0★** | 0.0% | exhausted 0:29; 50/50 lost |
| Paced autoplay, **9. Maze** (control) | ping 10 | **0★** | 35.3% | exhausted 1:00; IDS 30 destroyed, 4 hubs breached at 0:38 |

**No campaign raid earned a single star in seven attempts.** The own-network test attack earned 2★ / 80.6% dark.

---

## Findings

### F-TAC-01 · S2 · combat/balance · One atomic ping squad already floods a copper entry cable, so “send squads one at a time” is self-DoS

- **Expected:** Per `HOW_TO_PLAY` Core 1, sending squads one at a time on a thin copper cable should avoid jamming; a single click should be the safe pace. The deploy hint also says “Click a Border Router to send a squad.”
- **Observed:** One click sends 5 pings. Each ping adds `loadTraversing: 500`; the squad therefore puts 2,500 load on a copper cable whose capacity is 2,000. Immediately after one click at the west border, the toast **“Cable 100 flooded”** appears (a-06), the cable saturates, routing changes, and the squad is spent without progress. Across the seven campaign attempts, all ping-heavy plans ended at 0★; the paced autoplay control did 0.0% dark on Star and lost 50/50 pings. The tutorial’s pacing advice cannot be followed at the only granularity the UI offers.
- **Repro:** 1) Core 3 → Map → 7. Star, default ping army. 2) Start raid, click the west Border Router once. 3) Watch the “Cable 100 flooded” toast within the first second. 4) Let the raid end: 0★ with 50/50 pings lost.
- **Evidence:** `playtest/shots/tactician/a-06-single-ping-west.png` (toast after one click); `b-01-allin-one-border.png` (50 sent / 50 lost, RL 42 kills); `f-01-autoplay-star.png` (0.0% dark, 50/50 lost); balance: ping load 500, squad 5, copper capacity 2,000.
- **Confidence:** high for the behaviour; medium for whether self-jam is intended at squad granularity.

### F-TAC-02 · S2 · combat design · Pings usually target the NOC, turning “nearest service” into a single-HP damage race

- **Expected:** Ping Floods should swarm the nearest service (hubs/DNS), so cutting services and choosing a border is a routing/outage puzzle. The result panel and docs call Ping “nearest service”.
- **Observed:** In Star the preview from **all three borders** targets the NOC (id 1). In Maze, west targets **IDS Sensor 30**, east targets the **NOC**, north targets **Credit Vault 50** — so the target is often infrastructure, not a service. In the best Star run, 25 surviving pings dealt **4,000,000** damage to the NOC but produced only 23.5% dark and no star; the NOC (level 3, ~5M HP) is the only route to 50%. The routing choice changes the path, but not the real objective: kill the NOC before the clock.
- **Repro:** 1) 7. Star scout, click each border and read the preview target list (all `[1]`). 2) Run SYN-first then pings; inspect the result: ping damage 4.0M, outage 23.5%, 0★.
- **Evidence:** `a-03-scout-border-2.png`, `a-03-scout-border-3.png`, `a-03-scout-border-4.png`; `c-02-syn-then-ping-result.png`; `04-maze-editor-defense.log` (Maze targets 30/1/50).
- **Confidence:** high.

### F-TAC-03 · S2 · scouting UI · The raid preview has no legend or target list; three payload paths overlap in near-identical dashed strokes

- **Expected:** The per-payload preview should say which line is Ping/SYN/Amplifier and where each will go, at least as clearly as the editor’s Route Preview.
- **Observed:** Clicking Star’s west border draws three dashed paths in similar cold colours, with no legend and no text targets. The HUD hint only says “click a Border Router to see where each payload would go.” The player cannot tell which path belongs to which payload, or that Ping is heading to the NOC while SYN is targeting Firewall 20. The editor has exactly this legend — “Ping (nearest service) → building 30 / SYN (firewalls) → building 20 / Amplifier (SPOF links) → cable 115” — but it is absent in the raid scout.
- **Repro:** 1) Start 7. Star. 2) In scout, click the west border. 3) Compare the canvas with the editor Route Preview after pressing R.
- **Evidence:** `a-03-scout-border-2.png` (no legend) vs `e-03-ring-after.png` (editor legend and target rows); `c-03-amps-parked.png` (overlays persist into attack).
- **Confidence:** high. This directly answers protocol Q1.

### F-TAC-04 · S3 · scout/traceroute · Traceroute leaves the previous border’s preview on screen and both overlays go stale during the attack

- **Expected:** Traceroute should isolate the traced border and the revealed path should reflect the current topology; scouting overlays should not depict destroyed routes during the attack.
- **Observed:** After previewing the north border, pressing **T** and clicking the west border leaves the north preview circle and dashed line visible while a white trace runs west from a different border. During the attack the white/blue scout overlays remain drawn after firewalls are destroyed and routing changes; they never recompute. The toast does name the traced profile (“Ping (nearest service)”) and reveals one firewall label (“NO RULES · CLOSED”), but the stale second origin makes it ambiguous which border was traced.
- **Repro:** 1) Scout 7. Star. 2) Click the north border to preview. 3) Press T, click the west border. 4) Start the attack, destroy Firewall 20, and observe the old overlays.
- **Evidence:** `a-04-traceroute-west.png` (two origins); `a-09-amps-out.png` (scout overlays still drawn at 0:55 after Firewall 20 is gone); `c-01-syn-hits-gates.png`.
- **Confidence:** high.

### F-TAC-05 · S3 · result/postmortem · The root-cause line highlights a destroyed firewall/IDS and ignores the defense that actually killed the army

- **Expected:** The result should explain why the raid earned 0/1/2/3 stars in terms of what stopped the attack, e.g. “42 of 50 pings died to Rate Limiter 32; the NOC took only 2.9%.”
- **Observed:** The all-in result says **“Firewall 20 was destroyed. IDS Sensor 30 stopped 5 of 50 pings.”** while the table shows **Rate Limiter 32 — 42 kills**. In the SYN-first run it says IDS 31 stopped 4 of 5 SYN, while pings survived and did 4M damage but no star. The root-cause text also says IDS 30 stopped **9** attackers while the table says **10 kills**. It never mentions the Rate Limiter or the star gap.
- **Repro:** 1) Run the all-in Star plan. 2) Compare the `.result-line` text with the Defenses table.
- **Evidence:** `b-01-allin-one-border.png`; `a-10-result.png`; `c-02-syn-then-ping-result.png`.
- **Confidence:** high.

### F-TAC-06 · S3 · result UI · Per-payload damage and per-defense damage are recorded but hidden; no “what to try next”

- **Expected:** The result should make per-payload and per-defense performance legible and say what the next attempt should change.
- **Observed:** The result state has `damageDealt` for every payload (e.g. ping **4,000,000**, SYN **1,204,200**) and every defense (e.g. Rate Limiter **1,364,400**), but the panel shows only “25 sent / 0 lost” and “0 kills / 11 kills”. It shows stars and “23.5% dark · time ran out”, but not “you needed 50%” or “your pings reached the NOC but ran out of HP; send them earlier / add SYN”. Zero-kill rows (“Firewall 20 — 0 kills”) add noise.
- **Repro:** 1) Finish any Star raid. 2) Read the Attackers/Defenses tables; compare with the logged `perPayload[].damageDealt` state.
- **Evidence:** `c-02-syn-then-ping-result.png`; `a-10-result.png`; state in `03-syn-amp-replay-defense.log`.
- **Confidence:** high.

### F-TAC-07 · S2 · difficulty curve · Core 3 Star/Maze produced zero stars in seven attempts; the lesson network does not teach a reachable first star

- **Expected:** The Core 3 lesson networks should be beatable for at least one star with the Core 3 50 Gbps army, and should ramp from a 1★ plan to 2–3★. The design notes cite a best-ingress all-in at 1★ on Star and 2★ on Maze.
- **Observed:** Seven campaign raids (all-in, split, SYN-first, amp, paced autoplay on Star and Maze) all earned **0★**. Best results were 35.3% on Maze (still below the 50% first star) and 23.5% on Star. Star’s 50% threshold requires roughly half the weighted network, but pings target the NOC and cannot spread to hubs; Maze’s ping path can cut four hubs but tops out at 35%. There is no partial reward below 50%, so a 35% raid pays nothing and teaches only failure.
- **Repro:** 1) Core 3, 50 Gbps army. 2) Try the five plans in the table. 3) All results are 0★; the best is SYN-first Star at 23.5% or autoplay Maze at 35.3%.
- **Evidence:** `b-01-allin-one-border.png`, `b-02-split-two-borders.png`, `c-02-syn-then-ping-result.png`, `c-04-amp-then-ping-result.png`, `f-01-autoplay-star.png`, `f-02-autoplay-maze.png`.
- **Confidence:** medium — Ring (8) was not played to completion, so Core 3→4 may not be a total wall; if Ring behaves like Star/Maze it is a progression softlock. **Needs confirmation.**

### F-TAC-08 · S3 · defense framing · Test-attack result is still attacker-voiced and has no “Fix my network” action

- **Expected:** A defense-side postmortem should explain the design flaw in player terms, e.g. “Border Router 2 had a single cable; add a backup path,” and offer the editor action.
- **Observed:** The title, red outage and 2★ are clear, and “Cut off and went dark” lists NOC 1 at 0:20, Hub 40 at 0:24, DNS 60 at 0:27. But the root cause reads **“Your swarm flooded the cable from Border Router 2 to Router 10. 3 buildings behind it were cut off…”** — the attacker’s voice — and the actions are Save replay / Attack again / Back to editor. The overnight result has “Fix my network”; the test attack does not. “Defenses: None fired” is honest but does not suggest what to build.
- **Repro:** 1) Home → Edit network → Test-attack your network. 2) Autoplay the default army. 3) Read the result panel.
- **Evidence:** `d-05-own-result.png` (2★, 80.6% dark, attacker-voiced line).
- **Confidence:** high.

### F-TAC-09 · S3 · Core 5 teaching · Fortress and Fail Open hide fail mode behind “RULES ?”; one Traceroute cannot reveal the network’s defining rule

- **Expected:** At Core 5, the fail-open/fail-closed lesson should be readable in scout: which gates are open, which are closed, and what that means for the plan.
- **Observed:** In **13. Fortress** all four firewalls show only **“RULES ?”**; the data is `DENY VOL · CLOSED`, `DENY PRO · CLOSED`, `DENY VOL · CLOSED`, `NO RULES · OPEN`, but none of that is visible. In **14. Fail Open** all three firewalls show “RULES ?” — one is `DENY VOL · OPEN`, two are closed. Traceroute is one use per raid and reveals one path, so at most one gate can be identified. The campaign card’s idea text is the only explanation, and it is gone once the raid starts.
- **Repro:** 1) Core 5 → Map → 13. Fortress or 14. Fail Open. 2) Start the raid and look at the firewall labels before anything hits them.
- **Evidence:** `b-13-fortress-scout.png`, `b-14-failopen-scout.png`; firewall configs in `02-compare-maze-defense.log`.
- **Confidence:** high.

---

## M0 playtest protocol (§10)

**1. Could a player explain why their units took that path? What UI made it clear or unclear?**
No, not confidently after the fact. The only clear UI is the **editor** Route Preview legend (`e-03-ring-after.png`), which names each profile and its target. In raid scout the three paths are unlabelled dashed lines (`a-03-scout-border-2.png`), Traceroute can leave a second border’s preview on screen (`a-04-traceroute-west.png`), and the result/timeline never says “your pings went to the NOC.” The Battle log timeline is better (“Cable 100 flooded”, “Routing changed”, “Border Router 2 destroyed”) but still does not name the target. I would not pass the ≥80% explain threshold on this UI.

**2. Did changing a link cost produce the expected routing change?**
**Yes, when an alternate path exists.** Sandbox Ring: raising cable 101 from cost 4 to 54 rerouted the Ping path from `2>20>10>1` (NOC) to `2>20>12>30` (IDS 30), and the Amplifier target moved from cable 113 to 115; the editor legend updated to “Ping (nearest service) → building 30” (`e-02-ring-before.png`, `e-03-ring-after.png`). Maze’s built-in costs already produce different targets per border: west → IDS 30 via Firewall 20, east → NOC via Firewall 21, north → Vault 50 via Router 15 (`d-01-maze-border-*.png`). On my own starter network (a tree) raising a hub cable 10→60 changed nothing, correctly, because there was no alternate path — but the editor copy “Change a cable’s cost to drag them past your defenses” does not warn that a tree cannot reroute (`d-02-editor-preview-before.png`, `d-03-editor-preview-after.png`).

**3. Distinct winning strategies observed (need ≥2).**
**Threshold not met: zero winning strategies.** I found several distinct *partial* strategies — SYN gate-break then ping (23.5% Star), Ping down the Maze IDS path (35.3%, cuts four hubs), split-front ping (5.9%), all-in ping (2.9%), Amplifier-on-SPOF (8.8%) — but none earned a star. The only 2★ result was a test attack on my own network, not a campaign clear. The closest thing to a “right answer” is SYN-first on Star: it is strictly better than ping-only (23.5% vs 2.9–5.9%) and opens the gates, but it still runs out of NOC HP. If the intent is “SYN opens, Ping crowds,” the crowd never gets a star, so the lesson is incomplete.

**4. Fun rating (1–5).**
- **Attacking: 2/5.** The real-time feedback is satisfying, but most attempts end in 0★ with the army dying to a Rate Limiter or its own entry cable, and the result does not tell me which lever to pull next.
- **Defending: 3/5.** Watching my own NOC/hubs go dark with breach rings and a move-by-move timeline is legible and motivating; the missing piece is a direct “here is the cable to duplicate” fix action.

---

## What worked

- **Real-time feedback is strong.** Cable saturation turns the link cold blue and fires “Cable 100 flooded”; routing changes, firewall swamps/destruction, breaches and star ticks all toast. The cascade in `b-01-allin-one-border.png` reads clearly even though the outcome is bad.
- **The result panel’s structure is good:** stars, outage %, end reason, attacker/defender tables, breach list, and replay/retry actions. The problem is the content selection, not the layout.
- **Replay scrubber and Battle log are the best teaching tools in the build.** Seeking to 0:50/1:30 replayed the raid at 9% dark with the destroyed border visible (`c-07-replay-mid.png`). The log labelled runs “Gate-breaker opener” and “Cable-cut opener”, gave the exact first move, fronts, first dark, best defense, and a timeline with cable flood/recover times (`c-06-battle-detail.png`).
- **Battle log tendencies are useful:** “What kills your units: Rate Limiter 32 (11 kills)” and “You lead from the west border 100% of the time” are exactly the kind of postmortem read the design wants.
- **Pause / speed / 4× work.** Space and F are discoverable from the buttons; 4× makes a 90-second raid ~23 seconds. 30 s of scouting was more than enough. At 1× the last 20 seconds with no army felt long.
- **Cost changes reroute correctly** when the topology has redundancy; the editor’s Route Preview legend is a good model for what the raid scout needs.
- **Test attack is a useful lab:** the own-network run reached 2★ / 80.6% and showed NOC, Hub and DNS breach times, making the defense problem concrete.
- **No crashes, no console errors, no failed requests.**

## Console & network errors

Across six Playwright runs, `errorSummary(errors)` returned **“No console errors, page errors, or failed requests were captured.”** for every run, including the 30-second click timeout noted below.

One harness/UI flake: in the first autoplay control, Playwright resolved the “Start raid” button but it never became clickable for 30 s (a modal-bg intercept was not reported; the button just stayed non-actionable). Re-running with an explicit wait for the Army dialog and a 500 ms settle succeeded. **Needs confirmation** whether this is a real modal-animation/pointer-events issue or harness timing; it did not reproduce.

## Limits

- I played **Star** to completion five ways and **Maze** once via autoplay; **Ring (8)** was not played, so F-TAC-07’s progression-wall claim is medium confidence. **Speed Bump (10)–Two Fronts (12)** were not played; Core 4 was not tested.
- **Fortress/Fail Open** were scouted only (one screenshot each, immediately after Start now), not played to a result.
- The Amplifier comparison was compromised by the army builder retaining 5 SYN from the previous run: the “amp 4” run actually carried `ping 6, syn 5, amp 2`. The amp result (2 amps, both lost, 8.8%) is still real but is not a clean 4-amp test. **Needs confirmation** with a clean budget.
- The first manual run’s “shift-click” used a harness helper that ignored the shift argument; the real shift-click test is the split run (two shift-clicks sent all 10 ping squads, 50 units). This is a harness limitation, not a game finding.
- Replay/Battle-log evidence comes from the last Star raid (amp plan), not the SYN-first raid.
- I did not test Ghost ASN overnight defenses, only the editor’s test attack on the starter tree.
- Time-box: the session used six scripts rather than two because the harness’s fast `setArmy` could not fill a mixed army (it added SYN while the budget was already full), and one click/replay recovery was needed. No source was modified.
