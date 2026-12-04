# Persona — newcomer

## What I played

Fresh browser, **no seed** (landing page, empty `localStorage`), viewport **1440×900**, Vite dev server on `localhost:5199`. Five Playwright runs; all state was read through `window.__pw`, all actions were real UI clicks/keys except as noted.

1. Landing → header **Play now** → Home → **?** help dialog → Map.
2. Map → **1. Porch Light** → ArmyBuilder (default 4 Ping Flood, 20/20 Gbps) → Start raid → 30 s scout → clicked the Border Router to preview → Start now.
3. Run A: deployed all 4 squads in a rapid burst (4 canvas clicks, ~0.36 s) → 1 star. Run B: deployed one squad every ~1.2 s with the on-screen **F** speed key at 2× → 3 stars. Run C: clicked **Back to the Map** mid-attack to see what it does.
4. Returned to Map/Home, opened **Edit network**, inspected BUILD/CHECKS and right-clicked a cable.

State shortcuts: none. Speed-up in Run B used the game's own `F` control. I did not use `autoPlayRaid`. No source files touched.

## Findings

### F-newcomer-01 · S2 · onboarding · The first raid cannot show the game's core twist
- **Expected:** The first network teaches “attack traffic follows *your* routing”, as the landing page and docs promise. The scout preview should let me see a choice of path.
- **Observed:** Porch Light has **one Border Router and one cable chain** (BR 2 → Router 10 → NOC 1) plus two dead-end stubs. The scout preview draws a single dotted line from the border straight to the NOC. There is no alternative route, no visible link cost, and no “cheapest path” label anywhere in the raid. The only on-screen explanation of targeting is in the ArmyBuilder: “Swarm of five. Hits the nearest service.” A newcomer can explain *where* the squad went (“it follows the only cable”) but not *why* in routing terms, and would not discover “raise a cable cost and attackers walk the long way” from play. The twist is legible only from the landing/help copy, not from the first raid.
- **Repro:** 1) Fresh load → Play now → The Map → 1. Porch Light → Start raid. 2) Click the Border Router during scouting. 3) Observe the single dotted path; inspect the field (one border only).
- **Evidence:** `playtest/shots/newcomer/05-map.png`, `06-army-builder.png`, `07-scout.png`, `08-scout-border-preview.png`; state targets: `[{id:2,kind:'border'},{id:10,kind:'router'},{id:1,kind:'noc'},{id:40,kind:'hub'},{id:41,kind:'hub'},{id:60,kind:'dns'}]` — exactly one border, no parallel path. Post-raid success text names the cable: “Your swarm flooded the cable from Border Router 2 to Router 10.”
- **Confidence:** high (that Porch Light cannot demonstrate routing choice). Whether “Two Doors” intentionally carries that lesson is **needs confirmation** — the point here is that the first 10 minutes never show it.

### F-newcomer-02 · S2 · raid exit · “Back to the Map” mid-raid silently abandons the raid
- **Expected:** Leaving a live attack either asks for confirmation or records/abandons the attempt with an explicit result. Destructive exit should not look like navigation.
- **Observed:** During ATTACK, the HUD shows both **End raid** and **Back to the Map**. Clicking **Back to the Map** at ~0:08 immediately returns to the Map with no dialog, no toast, no result panel, and no stars/credits. State after: `screen:"map"`, `best:{}`, `credits:210`, raid gone. A newcomer following the most familiar-looking button loses the run silently.
- **Repro:** 1) Map → Porch Light → Start raid → Start now. 2) Wait ~1 s into ATTACK. 3) Click **Back to the Map**. 4) Observe Map with 0 stars, no summary.
- **Evidence:** `playtest/shots/newcomer/17-back-to-map-midraid.png`; buttons observed: `["Ping Flood ×4","Pause Space","1× F","End raid","Back to the Map"]`; state `best:{}`, `credits:210` (unchanged).
- **Confidence:** high.

### F-newcomer-03 · S2 · feedback/teaching · The jam lesson is only explained when you already did it right
- **Expected:** The first raid should teach “don’t jam the entry cable” through feedback, including when the player rushes.
- **Observed:** The ArmyBuilder pre-selects the **maximum** army (4 squads, 20/20 Gbps) and says “Send squads one at a time. Too many at once jam the cable,” while the HUD then advertises “**Shift+click sends five**” — the exact behaviour that jams. Rushing all 4 squads at the single border produced toasts “Cable 100 flooded” / “Cable 101 flooded”, then 0% dark, and ended with **1 star, 48.1%, “time ran out at 1:30”**. The result panel only says “NOC 1 was destroyed” and never mentions the flooded entry cable, so nothing connects the bad result to the burst. By contrast, the paced run ended **3 stars, 100%, at 0:28**, and its result did explain it: “Your swarm flooded the cable from Border Router 2 to Router 10. 5 buildings behind it were cut off for 10 seconds and went dark.” The lesson is therefore only delivered on the successful path; a newcomer who loses gets “time ran out” with no diagnosis.
- **Repro:** A) Map → Porch Light → Start raid → Start now → click the border 4× within ~0.4 s → wait for the end. B) Repeat, clicking once every ~1.2 s (or one at a time) → 3 stars. Compare result dialogs.
- **Evidence:** `playtest/shots/newcomer/11-rush-entry.png`, `12-rush-mid.png`, `13-result.png` (1 star, “NOC 1 was destroyed… 48.1% dark · time ran out at 1:30”); `15-paced-1.png`…`15-paced-4.png`, `16-paced-result.png` (3 stars, explanation quoted above). State: rush result `{stars:1, outagePct:48.14, endReason:'time', ticks:900}`; paced `{stars:3, outagePct:100, endReason:'total', ticks:273}`.
- **Confidence:** high.

### F-newcomer-04 · S3 · raid feedback · In-raid cable messages use internal IDs and repeat
- **Expected:** Feedback names what the player can see (“entry cable from BR 2 to Router 10 is saturated”) and avoids duplicates.
- **Observed:** Toasts read “Cable 100 flooded”, “Cable 101 flooded” and “Routing changed around 1 cable” — internal numeric IDs, not the border/router names the result panel later uses. “Routing changed around 1 cable” repeated 3–4 times within seconds in both runs. A newcomer cannot map “Cable 100” to the cable under the border.
- **Repro:** Deploy any squad at Porch Light; watch the top-right toast stack for 3–5 s.
- **Evidence:** `playtest/shots/newcomer/11-rush-entry.png`; toasts captured: `["Go: click a Border Router to send a squad","Cable 100 flooded"]`, then `[…,"Routing changed around 1 cable","Cable 101 flooded"]`; `16-paced-result.png` shows the same stack repeating.
- **Confidence:** high.

### F-newcomer-05 · S3 · result panel · Star row and star legend disagree about which star was earned
- **Expected:** The filled star position should match the highlighted condition chip, or the earned star should be labelled.
- **Observed:** On the 1-star result, the panel fills the **leftmost** star, but the HUD legend highlights the **second** chip (“★ NOC dark”) in gold; the first chip (“★ half dark”) stays grey. The panel’s text says “NOC 1 was destroyed”, so the correct condition is the NOC star, but the gold star visually reads as the first (half-dark) star. At 48.1% dark this is actively misleading about how close the next star was.
- **Repro:** Complete Porch Light with only the NOC destroyed and <50% outage; compare the gold star position with the gold legend chip.
- **Evidence:** `playtest/shots/newcomer/13-result.png` (one filled star at left; “NOC dark” chip gold; “half dark” chip grey; 48% dark).
- **Confidence:** high.

### F-newcomer-06 · S3 · help · Help answers the twist but not the questions Home raises
- **Expected:** With Home showing Credits, a stars counter, “+₵32/h of 150”, Overnight, a simulated Global attack log and an Upgrade path, Help should explain those terms or link to where they are explained.
- **Observed:** The **?** button is present on Home, Map, raid and editor (good), and its dialog covers routing, darkness/10 s cutoff, the three star conditions, Ping Flood, raid/editor hotkeys, pan/zoom. It says nothing about credits, uptime revenue, storage (“of 150”), Overnight/ghost attacks, replays/Battle log, or weak cables/Checks. A newcomer must guess or leave the game for `docs/HOW_TO_PLAY.md` to learn the economy and defense loop.
- **Repro:** Home → **?** → read the full dialog. Note the absence of the above topics.
- **Evidence:** `playtest/shots/newcomer/03-home-help-btn.png`, `04-help-dialog.png`; full dialog text captured (5 short sections, ending “Got it”). Home panels: `02-home.png`.
- **Confidence:** high.

### F-newcomer-07 · S3 · editor · “Checks: No problems to fix” contradicts the engine’s single-point-of-failure warnings
- **Expected:** The editor’s Checks panel should surface the two weak cables (Customer Hub 40 and DNS 60 each hang off one link), as the design/docs say weak cables are listed there.
- **Observed:** `readState` on the starting Home layout reports `issues: [{code:"spof", severity:"warning", message:"2 link(s) are single points of failure (Amplifiers target these)", links:[102,105]}]`, but entering **Edit network** shows **CHECKS — No problems to fix.** Either the panel filters these out or the signal is presented nowhere; either way the two views disagree.
- **Repro:** Fresh profile → Home (read issues in state) → Edit network → read CHECKS.
- **Evidence:** `playtest/shots/newcomer/14-editor.png`; state `issues` quoted above; editor body text “CHECKS\n\nNo problems to fix.”
- **Confidence:** medium / **needs confirmation** — I could not tell whether “spof” is deliberately excluded from Checks at Core 1.

### F-newcomer-08 · S3 · economy UI · “+₵32/h of 150” is unexplained and unactionable
- **Expected:** The top-bar revenue pill should say what 150 is (storage), that credits accrue over time, and how to collect them (the docs mention a **Collect** action on Home).
- **Observed:** The pill reads “+₵32/h\nof 150” with no unit or label; the explanation exists only in its hover `title`/ARIA text (“Storage holds ₵150; Credit Vaults hold more”). At 0 pending there is no Collect button or visible “accruing” state, so a newcomer sees a number that never appears to do anything. Credits stay at 150 through the first session until raid rewards arrive.
- **Repro:** Fresh Home → inspect the top-right revenue pill; hover for the tooltip; wait and note no collect affordance.
- **Evidence:** `playtest/shots/newcomer/02-home.png`; pill `title` captured; state `revenue:{pending:0, rate:32, storage:150}`.
- **Confidence:** medium (the mechanic may reveal itself after the first hour, which is outside the 10-minute window).

### F-newcomer-09 · S4 · landing · Four Play CTAs compete, though all converge
- **Expected:** One dominant “Play” and at most one repeated at the end of a long page.
- **Observed:** “Play now” in the header, “Play in your browser” in the hero, “Play now” above the footer, and “Play now” in the footer. They are visually similar cream pills. In practice all four lead to the same fresh game, so the choice is harmless, but the hero’s primary verb differs (“Play in your browser” vs “Play now”), which briefly raises “is this a different mode?” during first contact.
- **Repro:** Load `/` at 1440×900 and count Play buttons in the DOM (4).
- **Evidence:** `playtest/shots/newcomer/01-landing.png`; button dump: `Play now` ×3 + `Play in your browser`.
- **Confidence:** high.

## M0 playtest-protocol questions

1. **Could a first-time player explain *why* their units took the path they did after the scout preview + one raid?**
   Not in routing terms. The scout overlay (`08-scout-border-preview.png`) shows exactly one dotted blue route from the Border Router to the NOC, with rings on both ends. The only explanatory copy is “Scouting: click a Border Router to see where each payload would go.” and, in the ArmyBuilder, “Hits the nearest service.” After the raid the result names the route (“…the cable from Border Router 2 to Router 10”), but that is a post-hoc label, not a path decision. With a single route there is nothing to attribute to “cheapest path”; a player would say “it went down the only cable”, not “it took the cheapest path through my routing table”.
2. **Was changing a link cost a test you could even attempt at Core 1?**
   No — **gated**, not failed. The Core 1 editor offers only **Select / Cable** (“Copper cables only. Fiber arrives at Core 3.”), with no cost readout or cost field in BUILD or INSPECTOR, and the docs list link costs as a Core 3 unlock. My attempt to right-click the cable midpoint produced no menu (`menu: null`, `18-cable-menu.png`) — likely a missed hitbox, so treat the absence of a cost control as confirmed by the UI copy, and the right-click result as needs confirmation.
3. **Did you find more than one viable way to attack Porch Light, or did one obvious approach dominate?**
   Split is impossible: Porch Light has exactly one Border Router, so the “split across both borders” option from the docs does not exist here. The only lever is **pacing**. Rushing 4 squads at once gave 1 star / 48.1%; one squad at a time gave 3 stars / 100% at 0:28. One approach dominates, and the tutorial’s own HUD hint (“Shift+click sends five”) points at the losing approach.

## What worked

- The landing page sells the fantasy in one viewport: “Keep the lights on.”, “Attack traffic follows your own routing table, so every cable you lay is part of the maze,” plus “Free. No account.” Clear what the game is and why it is different, even if the raid doesn’t yet demonstrate it.
- The **?** help button is consistently placed and keyboard-accessible on Home, Map, raid and editor; the dialog is short, readable and covers the one rule, darkness/cutoff, star conditions and hotkeys.
- Core gating is legible: “Upgrade to Core 2 — Earn 5 more stars on the Map to unlock”, locked Map chapters say “Reach Core 2 to open”.
- The 30 s scout is visible and **skippable** (“Start now ⏎”); Pause/Speed are one key each; the raid resolves early when you win (0:28), so a first attempt costs ~2 minutes including preview.
- The **paced** raid result is genuinely good feedback: “Your swarm flooded the cable from Border Router 2 to Router 10. 5 buildings behind it were cut off for 10 seconds and went dark,” plus a “Cut off and went dark” timeline. It taught me that cutoff, not destruction, is the win condition.
- No console errors, page errors or failed requests in any of the five runs.

## Console & network errors

None. `errorSummary(errors)` returned “No console errors, page errors, or failed requests were captured.” in every run (landing/home/help, map/army/scout, rush result, paced result, mid-raid exit/editor).

## Limits

- I did not reach Core 2+, so firewalls, SYN Flood, Traceroute, ECMP and link-cost editing were untested beyond their locked labels.
- The right-click cable test may have missed the cable hitbox (no menu appeared), so “no cost editing at Core 1” is based on the editor’s visible BUILD/INSPECTOR copy and the docs, not a successful menu open.
- Shift-click deployment was not exercised (Porch Light has one border and my scripted second-border click failed); the “sends five” claim is quoted from the HUD, and whether it sends 4 (army cap) or 5 is **needs confirmation**.
- The economy/revenue finding is limited to the first ~15 minutes; I never accumulated pending revenue, so the Collect flow may be discoverable later.
- The 3-star run used the in-game 2× speed key; click spacing was ~1.2 s wall-clock (~4 sim seconds), which still counts as one-at-a-time for a 4-squad army and a single entry cable.
