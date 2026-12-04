# Persona — breaker

## What I played

Adversarial pass over a seeded Core 5 profile (`{ core: 5, credits: 10000, best: all networks 3★ except backbone }`) at 1440×900 and 375×812 in Chromium. I ran two main scripts plus one short verification script:

- `playtest/runs/breaker/01-economy-invalid-rapid.mjs` — economy/undo, invalid editor states, cable deletion, NOC deletion, too-long cable, double-clicks, key spam, border spam.
- `playtest/runs/breaker/02-resilience-modal-seeds.mjs` — reload mid-raid, corrupt storage, resize, modals/focus, impossible seeds.
- `playtest/runs/breaker/03-verify-edge.mjs` — re-ran the corrupt-storage test without the seed guard, Help/Escape at phone width, double-click “Attack again”, and the impossible seeds that script 02 did not reach.

**State shortcuts disclosed:** seeded profiles via the harness; one subtest set `game.profile.credits = 50` in memory to try to force the blocked-sale undo; corrupt storage was injected directly into `localStorage`; one raid used `End raid` to reach the result panel quickly. Everything else was real clicks/keys.

## Findings

### F-breaker-01 · S2 · Modal/focus · Escape cannot close Help during a raid, and raid shortcuts leak through it
- **Expected:** Escape closes the top modal (Help) and does nothing else. Keyboard shortcuts are inert while a modal is open.
- **Observed:** During an attack-phase raid, `?` opens Help, but Escape leaves it open (`helpOpen:true`, one dialog) — reproduced twice. Home Help closes with Escape normally, so this is raid-specific. Pressing Space while Help is open toggles the raid pause behind the modal (`paused:true`). With Help open over the **ended** raid, Escape does two wrong things at once: it exits to the Map (`screen:"map"`, `raid:null`) while Help stays open (`helpOpen:true`, 1 dialog).
- **Repro:** 1) Map → 1. Porch Light → Start raid → Start now. 2) Press `?` (Help opens). 3) Press Escape → Help remains. 4) Press Space → raid pauses behind Help. 5) Alternatively: end the raid, press `?`, press Escape → app jumps to the Map with Help still open.
- **Evidence:** `playtest/shots/breaker/14-help-over-raid.png`; state: `{screen:"raid", helpOpen:true, phase:"attack", paused:true}` after Space; `{screen:"map", helpOpen:true, raid:null}` after Escape over the result. Likely cause (code reading): the raid key handler calls `game.changed()` on Escape; GameShell re-renders, and Help’s effect is keyed to the inline `onClose` identity, so its window listener is torn down before it receives the event. The behaviour is confirmed; the exact cause is inferred.
- **Confidence:** high on behaviour, medium on cause.

### F-breaker-02 · S2 · Modal/focus · ArmyBuilder Escape navigates the screen behind the dialog and leaves it orphaned
- **Expected:** Escape (or backdrop) closes the army dialog and returns focus to the card that opened it; focus stays inside the `aria-modal` dialog while it is open.
- **Observed:** Map → Porch Light → Escape. The screen changes to **Home** while the Porch Light ArmyBuilder stays open over it (`screen:"home"`, `dialogs:1`). Focus is not moved into the dialog (active element is the Porch card behind it). Tab order reaches background controls before the dialog: “Simulate a night” → “Edit network” → “Battle log” → “The Map” → “Attack” → then the three steppers and Cancel.
- **Repro:** 1) The Map → 1. Porch Light. 2) Press Escape. 3) Observe Home behind the still-open dialog. 4) Tab 6+ times to cycle through background buttons. 5) Cancel closes it, but you are left on Home, not the Map.
- **Evidence:** `playtest/shots/breaker/13-army-after-escape.png`; state: `{screen:"home", dialogs:1}`; tab focus rows in run 02 output.
- **Confidence:** high.

### F-breaker-03 · S3 · Responsive · 375×812 clips the raid HUD and hides result actions; toasts cover the result
- **Expected:** Raid HUD and result panel reflow at phone width; all controls remain visible and reachable.
- **Observed:** At 375×812 the top HUD is 841 px wide at `x:-233`, so phase/title, timer, star count and star conditions are cut off both sides; only the credit HUD fragment and “half” condition are partly visible. The result panel is 343 px wide, but its “Save replay” button spans `x:-102..22` and is off the left edge (the row does not wrap; it relies on horizontal scrolling). Toasts (z-index 5) sit over the result title/body.
- **Repro:** 1) Start Porch, Start now. 2) Resize to 375×812. 3) Observe clipped HUD. 4) End raid at 375×812 and inspect the result panel: “Save replay” is off-screen and toasts overlay the heading.
- **Evidence:** `playtest/shots/breaker/11-raid-375x812.png`, `playtest/shots/breaker/12-result-375x812.png`, `playtest/shots/breaker/21-raid-375-click.png`; rects: `hudTop {x:-233,w:841,right:608,clippedX:true}`, `resultButtons[0] {text:"Save replay",x:-102,right:22,clippedX:true}`.
- **What still worked:** Canvas resized correctly (`375×812`, scale 0.59) and clicks landed on the right nodes: border click took Ping 14→13 at 375, then 13→12 back at 1440.
- **Confidence:** high.

### F-breaker-04 · S2 · State validation · Impossible profile values white-screen the app (no error boundary)
- **Expected:** Invalid/legacy profile fields are clamped, repaired, or rejected with a recoverable message; at minimum the app should not render a blank page.
- **Observed (two independent repros):**
  1. Seed `{ core: 0 }`: `#root` is empty, no `__pw`, page errors `Cannot read properties of undefined (reading 'payloads')` → React unmounts `<Home>`.
  2. Seed `{ best: { porch: 1e9 } }`: Home renders “1,000,000,000 stars”; clicking Porch Light crashes ArmyBuilder with `Invalid string length` from `'★'.repeat(1e9)` and leaves a blank `#root` on the Map screen.
- **Repro:** Open a profile with `core:0` and load. Separately, open a profile with `best.porch = 1000000000`, go to the Map, click 1. Porch Light.
- **Evidence:** `playtest/shots/breaker/22-seed-core0.png` and `25-seed-best-1e9.png` (both blank, 5.8 KB); console output captured in run 03: `[pageerror] Cannot read properties of undefined (reading 'payloads')`; `[pageerror] Invalid string length` + React “The above error occurred in the `<ArmyBuilder>` component”.
- **Confidence:** high. Only reachable via corrupted/edited saves, but there is no recovery UI in that case.

### F-breaker-05 · S3 · Storage resilience · Corrupt JSON silently resets progress instead of warning
- **Expected:** If the save cannot be parsed, tell the player their save was unreadable before starting a new profile (and avoid overwriting the corrupt value without consent).
- **Observed:** With `localStorage['pw.profile.v1'] = '{bad'`, reload does **not** white-screen and logs no errors: the app shows the landing page. Clicking “Play now” creates a fresh Core 1 / ₵150 profile and immediately overwrites the corrupt save. No message explains that the old progress is gone.
- **Repro:** 1) Fresh context, land on the landing page. 2) `localStorage.setItem('pw.profile.v1','{bad')`. 3) Reload. 4) Click Play now. 5) Inspect profile/storage: Core 1, 150 credits, valid profile overwritten.
- **Evidence:** `playtest/shots/breaker/20-corrupt-storage-real.png`; state: `rootChildren:1`, storage still `"{bad"` before Play; after Play `{core:1, credits:150}` and valid JSON saved. No console/page/network errors.
- **Confidence:** high.

### F-breaker-06 · S3 · Reload resilience · Reload mid-raid silently abandons the raid
- **Expected:** At least a confirmation or a clear “raid lost” notice; ideally resume or return to the Map.
- **Observed:** Mid-attack reload (tick 23, 13 Ping left) returns to Home with `raid:null`; credits and best stars are preserved, no toast/notice, and a new raid can be started normally. No console errors. Nothing is spent on raids, so no currency is lost — only the in-progress run and its scouting context.
- **Repro:** 1) Start Porch, Start now, deploy once. 2) Reload. 3) Observe Home; `raid:null`; credits unchanged (10000); start Porch again successfully.
- **Evidence:** `playtest/shots/breaker/08-after-reload-mid-raid.png`; before: `{screen:"raid",tick:23,phase:"attack"}`; after: `{screen:"home",raid:null,credits:10000,best unchanged}`.
- **Confidence:** high on behaviour; whether resume is intended is product judgement.

### F-breaker-07 · S3 · Editor validation · Overlap/out-of-bounds placements fail silently, and the NOC sells in one click
- **Expected:** A refused placement explains why (“overlaps NOC”, “outside the map”); destructive actions on the only NOC ask for confirmation or explain how to rebuild.
- **Observed:** Clicking to place a Router over the NOC and clicking a footprint past the 48-tile edge both do nothing with **no toast and no message**; credits and node count are unchanged. Right-click → Delete on the NOC is allowed immediately (refund ₵0, no confirmation). Afterwards Checks shows “Exactly one NOC required (found 0)” and “unlinked”, and “Test-attack your network” is correctly disabled; the NOC **can** be rebuilt from the palette. Deleting cables likewise produces “unlinked” errors and disables Test-attack. A too-long cable is explained properly (“Too long for copper: 10.0 tiles (max 6)”), though a failed link attempt keeps the old anchor and repeated clicks repeat the same toast.
- **Repro:** 1) Edit network → select Router → click the NOC (overlap) or tile 47,47 (out of bounds): no feedback. 2) Right-click NOC → Delete: node removed with no confirm. 3) Undo restores it; alternatively rebuild from palette. 4) Delete cables one at a time; Checks lists unlinked nodes and Test-attack is disabled.
- **Evidence:** `playtest/shots/breaker/03-all-cables-deleted.png`, `04-noc-deleted.png`; state after NOC delete: `issues:["noc_count","unlinked","unlinked"]`, `attackDisabled:true`, palette NOC not disabled, rebuild succeeded.
- **Confidence:** high. (Our cable loop removed 2 of 3 remaining cables; the last midpoint click missed, so this is “cables deleted”, not literally every cable.)

## What worked

- **Economy/undo is exact.** Starting at ₵10,000: buy Router −30 → 9,970; sell +15 → 9,985; undo sale → 9,970; undo purchase → 10,000; eight repeated Ctrl+Z presses stayed at 10,000/7 nodes (no minting or drift). Upgrade Router 11 to L2 −100 → 9,870; sell L2 +65 → 9,935; undo sale → 9,870 and L2 restored; undo upgrade → 9,970 and L1; undo purchase → 10,000. Redo restored 9,970 and the Router. No credit minting/loss found.
- **Double-clicks did not double-start or duplicate.** Double-clicking “Start raid”, “Start now”, and “Attack again” produced one raid/session, no duplicate result dialog, no console errors; “Attack again” went ended → scout with a fresh army.
- **Rapid keys are bounded.** 15 alternating Space/F presses left a valid state (`paused:true`, `speed:1`); 40 rapid border clicks took Ping 14→0, never negative, no errors.
- **Resize does not break hit-testing.** Border clicks landed at 375×812 and again at 1440×900 (14→13→12).
- **Validation gating works.** Layout errors disable “Test-attack your network” and the Checks panel names them; too-long cables are refused with an explanation.
- **Corrupt JSON does not white-screen** (it silently resets, F-05) and **empty home nodes** are handled gracefully: Home says “No customers yet”, shows problems, no crash.
- **Negative and huge credits render without crashing** (`₵ -500`, `₵ 1e21` formatted with commas; the huge chip still fits at 1440). They are accepted silently rather than clamped — critique, not a crash.
- **Reload does preserve credits/best** and the app remains usable; no request failures or Pixi/WebGL errors appeared in any run.

## Console & network errors

- Normal seeded runs, resize, modals, rapid input, reload, corrupt JSON, negative/empty-huge seeds: **no console errors, pageerrors, or failed requests**.
- `core: 0` seed: `[pageerror] Cannot read properties of undefined (reading 'payloads')` (×3) and React console error for `<Home>`; `#root` emptied.
- `best.porch = 1e9` seed: `[pageerror] Invalid string length` (×3) and React console error for `<ArmyBuilder>` after opening Porch; `#root` emptied.
- No failed network requests were captured in any context.

## Limits / needs confirmation

- **Blocked-sale undo message not reached.** Undo is LIFO, so after selling a Router and buying a Firewall, Ctrl+Z correctly undid the *Firewall purchase* (credits 5 → 65, Firewall removed), not the sale. We did not force the “that sale’s refund is already spent” branch; needs confirmation with a scripted edit sequence that leaves the sale on top.
- **Context-menu Escape not tested.** The Help-over-result Escape bug left a Help overlay on the Map, and its backdrop blocked the click into the editor. Code review suggests the menu’s capture-phase Escape works, but it is unverified here.
- Chromium only; no Firefox/Safari, no real device rotation, no touch events.
- The 1e9-star and core-0 seeds are impossible through normal play; they demonstrate missing save validation, not a normal progression bug.
- I did not test >2-border networks, test-attack-from-editor (its button was correctly disabled while invalid), or replay scrubbing.
