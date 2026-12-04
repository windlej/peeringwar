# Verifier — verify-break (breaker + accessibility re-check)

Branch `fix/playtest-m05` at `8fc72ce`, server `http://localhost:5199`, Chromium (Playwright, swiftshader), 1440×900 unless noted.
Scripts: `playtest/runs/verify-break/01`–`08-*.mjs`; raw output in `01-out.json`, `02-out.json`, `03-out.json`.

**Shortcuts disclosed:** seeded profiles (Core 5 with stars for most checks; plain Core 1 `seed: true` for the keyboard-only raid). B9/C9 write raw strings to `pw.profile.v1` through an init script. State is read through `window.__pw`. For D10, the raid was paused with `__pw` (`raid.paused = true`) and DOM overlays were hidden with test-only CSS, so only the Pixi canvas was compared. For C8 (out of lot), the camera was zoomed out with the real mouse wheel, because at the default fit the lot edge is off the canvas. Apart from that, all play went through real clicks and keys. The keyboard raid used **only** `Tab`/`Enter`.

## Results

| ID | Status | Evidence |
|---|---|---|
| A1 | **fixed** (within the agreed partial scope) | Editor: six Tab presses move focus through `Select, Cable, Copper, Fiber, NOC 0 left, Border Router 1 left · ₵80`, so Tab is no longer swallowed. `T` toggles `ed.tier` `copper → fiber`. Keyboard-only campaign raid from Home on Core 1: Tab×4 → "The Map", Enter → Tab×1 "01 Porch Light", Enter → Tab×2 "Start raid" (inside `army-h`), Enter → scout. Tab to "Border Router 2 · left", Enter sets `preview.border=2` → Tab to "Start now ⏎", Enter → attack. Tab to "Border Router 2 · left", Enter changes `armyLeft.ping` 4→3. Repeated Enter ended the raid at `stars:3, endReason:"total"`, with focus on the result `h2`. Tab×3 → "Back to the Map", Enter → `screen:map, best:{porch:3}`. Shots: `shots/verify-break/a1-kb-raid-scout.png`, `a1-kb-raid-attack.png`, `a1-kb-raid-result.png`, `a1-editor-tab.png`. Editor keyboard placement is deferred by decision and was not tested. |
| B1 | **fixed** | When ArmyBuilder opens, focus goes to "Use suggested army" (in `army-h`). 25 Tab presses all stay inside the dialog. Escape closes the dialog: `screen:"map"`, 0 dialogs, and focus returns to the Porch Light card (`net-card`). The result dialog takes initial focus (`H2 "The lights stayed on"` in `result-h`). `shots/verify-break/b1-after-escape.png` |
| B2 | **fixed** | With Help open over an attack, Space leaves `paused` false and `f` leaves `speed` at 1, so both are suspended. Escape closes Help, and the screen stays `raid` in `attack`. With Help open over the result, Escape closes Help only: `screenAfter:"raid"`, `resultOpenAfter:true`. `shots/verify-break/b2-help-over-attack.png`, `b2-result-after-help-escape.png` |
| B9 | **fixed** | `core:0` loads clamped to `core:1`, renders Home, and the Porch Light ArmyBuilder opens. `best.porch=1e9` with `credits:-50` loads as `best:{porch:3}`, `credits:0`, and ArmyBuilder shows "Your best: ★★★". There is no white screen, no `.crash`, and no console or page errors. These clamped saves get no notice or backup; the decision only asks for that on corrupt JSON. `shots/verify-break/b9-core0-load.png`, `b9-core0-army.png`, `b9-best1e9-load.png`, `b9-best1e9-army.png` |
| B10 | **partial** | At 720×450 nothing is off-screen: `scrollWidth 720`, `clippedLeaves: []`, and in scout the HUD wraps into two rows (`b10-720x450-scout.png`). In **attack**, though, the HUD drops back to a single row at x 45–675 and is drawn over the "Peering War" brand, so "1. Porch Light" is garbled. Its right edge also overlaps the "?" button (652–692); the button is still hit-testable and opens Help. See new issue F-verify-break-01. `shots/verify-break/b10-720x450-attack.png` |
| B11 | **fixed** | The board canvas now has `role="img"` and a live label. Home: "Your network: 7 buildings (1 NOC, 2 Border Routers, …), 6 cables. 2 weak cables have no backup path." Editor: "Network being edited: …". Raid: "Defending network: 6 buildings …, 0 of 6 dark, 0% of the network dark. 5 weak cables have no backup path." A DOM group "Preview from / Send to a Border Router" lists buttons named "Border Router 2 · left". |
| C8 | **fixed** | A router placed over the NOC is refused with toast "Overlaps the NOC" (node count stays 7). Out of the lot: toast "Outside the lot", node count stays 7 (`05-c8-oob-debug.mjs`). On the only NOC, the context menu reads "Delete…". Choosing it sets `pendingSell=1`, keeps the NOC, and shows "Remove your only NOC? Without a NOC your network has errors… Undo (Ctrl+Z) brings it back". `shots/verify-break/c8-overlap.png`, `c8-noc-menu.png`, `c8-noc-confirm.png`, `c8-out-of-lot.png`. The confirm-then-undo path was not run, because my button-name guess did not match. |
| C9 | **fixed** | Seeding `{bad json` keeps the backup key `pw.profile.v1.corrupt-1796363754328`, clears the bad key, and shows the notice "Your save couldn't be read. A backup was kept. [Dismiss]" (`role=status`) over the landing page. Play then writes a fresh profile and the backup survives. After a reload the notice is gone (one-time) and the backup is still there. `shots/verify-break/b9-badjson-load.png` |
| C13 | **fixed** | Focus lands on the new screen each time: Home→Map on `H1 "The Map"`, raid start on `H1.sr-only "Raid: 1. Porch Light"`, entering the editor on `MAIN`. Help opened from the Map traps 20 of 20 Tab presses, and Escape returns focus to the "?" trigger. |
| D8 | **fixed** | The Map heading's accessible name is now `heading "The Map" [level=1]`; it used to read "Home LabYou are here". The raid has an `h1` "Raid: 1. Porch Light" (sr-only). Every labelled `div` has a role: `group` "Stars: 0 of 3 earned", `radiogroup` "Payload to send", and `group` for the Border Router list. |
| D10 | **fixed** | Under `reducedMotion:'reduce'`, `stage.reducedMotion` and the media query are both true. In a paused raid with 5 flickering (unreachable) nodes, the canvas changed **0 px** across 5 frames over ~550 ms. With `no-preference` it changed 6.9k–45k px. On Home, the only change under reduce came from the DOM feed's "Ns ago" text, not the canvas (`d10-reduce-home-strip-0/2.png`). `shots/verify-break/d10-attack-paused-reduce.png`, `d10-attack-paused-no-preference.png` |

No regressions found in the verified IDs.

## New issues

### F-verify-break-01 · S3 · HUD/zoom · Attack-phase raid HUD overlaps the brand and Help button at 720×450
- **Expected:** At 200% zoom (720×450), the attack HUD wraps the way the scout HUD does, with no overlap.
- **Observed:** In the attack phase, `.hud-top` is a single row at `x 45 → 675, y 8 → 59`. It is drawn over the topbar's "Peering War" brand, so "Peering War" and "1. Porch Light" sit on top of each other, and it overlaps the left part of the "?" button (`652–692`). Help still opens on click. At 960×600 and wider there is no overlap.
- **Repro:** 1) 720×450 viewport, a seeded profile. 2) The Map → 1. Porch Light → Start raid → Start now. 3) Look at the top-left.
- **Evidence:** `playtest/shots/verify-break/b10-720x450-attack.png`, compared with `b10-720x450-scout.png`; data from `08-b10-overlap.mjs`.
- **Confidence:** high

### F-verify-break-02 · S4 · Editor · At the default editor fit, the lot edge is off the canvas
- **Observed:** On a Core 5 starter home at 1440×900, the right and left lot edges sit outside the visible canvas. "Outside the lot" can only be triggered after zooming out with the wheel. This was noted while testing C8. It is not a bug in C8, but it limits whether players can discover the lot boundary.
- **Evidence:** `05-c8-oob-debug.mjs`: `inCanvas:false` for tiles 44–55 before zooming out.
- **Confidence:** medium

Needs confirmation: with the raid paused during scout (set via `__pw`, not the UI), the "Auto-start in 0:28" clock kept counting down. Scout may simply not be pausable in the UI, so this is not filed as an issue.

## Console & page errors

None. No console errors, page errors, or failed requests were captured in any of the eight scripts.

## Limits

- The ErrorBoundary crash screen ("Reload" / "Reset save") never appeared, because none of the seeded saves crashed after clamping. Its rendering is untested.
- C8: the "confirm sell NOC → removed → Ctrl+Z restores" path was not exercised. Only the confirmation prompt and the refusal toasts were verified.
- A1 was tested on Porch Light only, which has a single Border Router. Multi-border keyboard selection was seen only in the DOM structure.
- No screen-reader software was used. Results come from the ARIA and DOM checks above.
- D10 was measured with canvas pixel diffs. CSS animations reported 0 running under both settings.
