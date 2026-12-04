# Verifier: verify-flow (M0.5 fix pass)

Branch `fix/playtest-m05` at `8fc72ce`, against the already-running server at http://localhost:5199. Chromium (Playwright) at 1440×900; C14 checked at 1280×720.
Scripts: `playtest/runs/verify-flow/01-raid.mjs` and `02-home-economy.mjs`. Raw output is in the matching `.log` files.
I compared each fix with the Decisions table in `playtest/FIX_PROMPT.md`.

**Shortcuts (disclosed):**
- Profiles were seeded through `openGame({seed})`.
- In 01 §B, I set `raid.speed = 4` through `__pw` after the rush, so the raid would finish sooner.
- In 02 §A, I jumped the overnight replay to its end with `seekReplay`.
- In 02 §E, I read `raid.sim.links[].saturated` to time the saturation.
- I read state through `__pw`. Every action (Map, ArmyBuilder, Start now, border clicks, Back, Abandon, Keep raiding, Auto-Cable, Watch the replay, reload) went through the real UI.

## Results

| ID | Status | Evidence |
|---|---|---|
| B3 | fixed | "Back to the Map" during an attack opens an alertdialog: "Abandon this raid? It counts as a loss…". Focus lands on "Keep raiding", and choosing it resumes the attack. "Abandon raid" ends the raid (`endReason: surrender`, `phase: ended`) and opens the result dialog. A reload mid-attack lands on Home with the toast "Your last raid was abandoned when the page closed. It earned nothing." The toast shows once and is gone after a second reload. Shots: `shots/verify-flow/04-abandon-confirm.png`, `05-abandon-result.png`, `06-reload-abandoned.png`. |
| B4 | fixed | The rushed Porch Light run ended 1★ at 48.1% dark. The stars read `half dark:off, NOC dark:on, all dark:off`, with aria-label "1 of 3 stars: NOC dark". The HUD lights the "NOC dark" chip too. Shot: `03-result.png`. |
| B5 | **partial** | **Fixed:** the toast wording is right ("Entry cable jammed: wait for it to clear."). The loss postmortem names the overlap ("Your squads overlapped on the entry cable at Border Router 2 and jammed it (0:06)") and adds a "Try next" line. **Not met:** decision 2 says a brief saturation shows no toast. In fact one correctly paced squad keeps the entry cable saturated for about 21 ticks (ticks 7–28), past `JAM_TICKS = 15`. So the jam toast fires about 1.6 s after the very first squad. A second toast, "Router 10–NOC cable jammed", follows at about 4.0 s (that link was saturated for ticks 31–54). Evidence: `PACED_ONE_SQUAD_TOASTS` and `B5_SAT_TRACE` in the logs; shot `01-paced-one-squad.png`. See F-vf-01. |
| C2 | fixed | Home always shows "Upgrade to Core 2 · 5★ + ₵250", including while the button is locked. The count reads "3 of 5 stars … · 2 to go", and the lock note says "Earn 2 more stars on the Map, and have ₵250 (you have ₵120)". Shot: `12-core1-home-2stars.png`. |
| C3 | fixed (note) | After 10 h away the two raids are stamped "4 h ago" and "7 h ago". Their tactic and border differ ("Paced Pings, east border" and "Ping swarm, west border"). Both still end with the same result (★★, 64.51% dark). See F-vf-03. Shot: `10-overnight-home.png`. |
| C4 | fixed | Cables are named by their endpoints ("Routing changed around the Border Router 2–Router 10 cable", "Router 10–NOC cable jammed…"). Over the rush and the rest of the raid, each distinct toast appeared once, with no repeats. Evidence: `RUSH_TOASTS` and `LATER_TOASTS` in `01-raid.log`. |
| C6 | fixed | The Map lede reads "New stars pay in full; a repeat clear pays 15%." A 3★ card shows "repeat clear · 15% pay". When storage is capped, Home reads "Revenue stored ₵150 of ₵150 · full: income is being lost. Collect it up top." Otherwise it reads "fills in 4.7 h". Shots: `12-…`, `13-core1-map.png`. |
| C10 | fixed | While the result dialog is open, the only visible buttons are the topbar, Save replay, Attack again and Back to the Map: the payload tray, HUD Back and End raid are gone. The payout is a 15 px `.payout` block shown large next to the stars, and the stars carry the `pop` animation class. Focus starts inside the dialog, and pressing Space did nothing harmful. Shot: `03-result.png`. |
| C14 | fixed | At 1280×720 the Upgrade CTA ends at y=413 when enabled and y=390 when disabled, within the 720 px viewport. Shot: `15-1280x720-ready.png`. |
| D4 | fixed | Before the gate, Map chapter 1 reads "3 of 9 stars · Core 2 needs 5★ + ₵250 · 2 more stars to go". Once the gate is met it reads "5 of 9 stars · 5★ reached: upgrade to Core 2 on Home for ₵250". Shot: `14-gate-met-map.png`. |
| D5 | fixed | Auto-Cable on the starter network adds nothing (6 → 6 links) and says "Already fully wired. Auto-Cable fills gaps when you add buildings." Shot: `16-autocable.png`. |
| B8 | fixed | Home shows "Your network was hit" with "Back online by morning · 65% was dark at worst" under it, beside "100% Lights on", which no longer contradicts it. At Core 1 the button reads "Watch the replay" rather than "Fix my network". It opens the overnight replay, whose result says "This happened overnight. The damage was repaired by morning." Shots: `10-overnight-home.png`, `11-overnight-result.png`. |

## New issues

### F-vf-01 · S3 · Raid feedback · A single correctly paced squad still triggers "jammed" toasts
- **Expected:** decision 2 says a brief saturation from one squad shows no toast, and only a sustained jam (about 1.5 s or more) gets the "wait for it to clear" message.
- **Observed:** one Ping squad at 1× keeps the entry copper link saturated for about 21 ticks. That crosses the 15-tick threshold, so "Entry cable jammed" fires about 1.6 s after the first click. "Router 10–NOC cable jammed" fires as the same squad moves on. A player following the hint gets a "bad"-tone toast on the first squad, and gets the same toast when they rush, so the toast can't tell them apart. The wording is helpful, and the toast's border renders blue rather than red.
- **Repro:** 1) Core 1, Map, Porch Light, Start raid, Start now. 2) Click the border once and wait 4 s.
- **Evidence:** `shots/verify-flow/01-paced-one-squad.png`; `B5_SAT_TRACE` in `02-home-economy.log`.
- **Confidence:** high. The fix may be to tune `JAM_TICKS` (UI only) above one squad's dwell time, or to accept this and update the decision.

### F-vf-02 · S4 · Overnight · "Paced Pings" replay's postmortem says the squads overlapped
- **Observed:** the overnight result for the "Paced Pings, east border" raid says "Their squads overlapped on the entry cable at Border Router 3 and jammed it (0:02)". That reads oddly for a paced tactic, and may come from the same single-squad dwell as F-vf-01.
- **Evidence:** `OVERNIGHT_RESULT` in `02-home-economy.log`; `11-overnight-result.png`.
- **Confidence:** medium, needs confirmation. I did not inspect the replay's spawn timing.

### F-vf-03 · S4 · Overnight · The two raids end identically
- **Observed:** with different tactics and borders, both raids still end at ★★ and 64.51% dark. The rows still look alike, though no longer clones.
- **Evidence:** `OVERNIGHT_DATA` in the log; `10-overnight-home.png`.
- **Confidence:** high for the observation. Whether it matters is a design call.

### F-vf-04 · S4 · Home layout · Overnight buttons are crowded, and the unlock list is clipped at 1280×720
- **Observed:** the "Watch the replay" button sits directly against the "Simulate a night" link, with no gap between them (`10-overnight-home.png`). At 1280×720 the "Core 2 adds" list is cut off after "Firewall rules" (`15-1280x720-ready.png`). The CTA itself is fine.
- **Confidence:** high for the visuals. I did not check whether the clipped list can scroll.

## Console & page errors
No console errors, page errors or failed requests were captured in either script.

## Limits
- I did not play a 3★ repeat clear, so the "repeat clear · 15% pay" text inside the result dialog went unseen. I saw it on the Map card, the Map lede and Home storage.
- I did not test "Fix my network" with an actionable issue (Core 3 or above); only the Core 1 "Watch the replay" path ran.
- The B3 reload check covered one reload only, with no close-and-reopen of the tab.
- Another verifier was using the same server in parallel, in isolated browser contexts.
