# Persona — breaker (round 2)

## What I played

Round-2 verification of B1, B2, B3, B9, C8, C9 on the fixed build, plus a fresh adversarial pass. Profile seeded through the harness as `{ core: 5, credits: 10000, raidsPlayed: 3, best: all 15 networks 3★ }`; viewport 1440×900 for the main runs, with a live-raid resize to 1280×720. Real mouse clicks and key presses were used throughout; canvas aiming went through the harness's `stage.nodeScreen/tileScreen` helpers.

Scripts (logs beside them under `runs/breaker/`):

- `01-modals-raid-editor.mjs` — Army focus trap/25 Tabs, Esc restore, result focus, Help over attack, Back-to-Map confirm, reload mid-raid, editor overlap/out-of-lot/NOC confirm, economy round-trip.
- `02-storage-seeds-boundary.mjs` — Help over result, out-of-lot retry with the camera zoomed out, 1280×720 resize, corrupt JSON, `core:0` / `best.porch=1e9` / garbage-field saves.
- `03-boundary-adversarial.mjs` — error boundary in the browser, double-click start, Space/F spam, 30 border clicks, Help-over-Army layering.
- `04-evidence-topups.mjs` — backup byte check and Help-over-Army screenshots.

**Shortcuts disclosed:**

- Profiles were seeded with the harness. Corrupt JSON was injected directly into `localStorage` and reloaded; the seed guard was left in place so the harness did **not** rewrite the profile.
- The error boundary was reached by mutating `game.profile.best.porch = 1e9` in memory and re-rendering, then opening Porch Light. This is not reachable through a saved profile any more (load clamps), so it verifies the crash UI, not a normal-path crash.
- The "Outside the lot" refusal required zooming the editor out (wheel to scale 0.3) because the default framing does not show the lot edge (a known open S4).
- Raids were ended with "End raid" + confirm, and the exit test used "Abandon raid"; no full 3★ clear was played this round.

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **B1** — Escape navigated behind ArmyBuilder; focus stayed behind; result never focused | **Fixed** | `round2/shots/breaker/b1-army-focus.png`, `b1-army-after-escape.png`, `b1-result-focus.png`; `runs/breaker/01-modals-raid-editor.log.txt` | Army opens focused on "Use suggested army"; **25/25 real Tab presses stayed inside `army-h`** (cycled −, Cancel, Start raid, suggested army). One Escape left `screen:"map"`, 0 dialogs, focus on the "01 Porch Light" card. Result dialog focused `h2#result-h` and trapped correctly. Single-Escape claim holds. See new F-r2-01 for a rapid **double**-Escape wrinkle. |
| **B2** — Help cannot close in a raid; Space leaks; Escape over result exits while Help stays | **Fixed** | `b2-help-after-escape.png`, `b2-help-over-result-after-esc.png`, `b2-double-esc-result.png`; logs 01/02 | During attack Help held focus on "Got it"; `F` left speed 1→1; **Space did not pause (paused false)**. One Escape closed only Help, raid stayed `attack`, `paused:false`, 0 dialogs. Over the ended raid, Help opened as a second layer; one Escape closed only Help, `resultOpen:true`, focus returned to `result-h`. Caveat: Space activates the focused "Got it" button and closes Help (standard button behaviour), so "Space inert" is literally false, but no raid shortcut leaks. |
| **B3** — Back to the Map / reload silently discard a live raid | **Fixed** | `b3-abandon-confirm.png`, `b3-after-abandon-result.png`, `b3-reload-abandoned-notice.png`; log 01 | Back during attack paused the raid and opened an `alertdialog`: "Abandon this raid? It counts as a loss… Keep raiding / Abandon raid", focus on "Keep raiding". Keep resumed attack (`paused:false`); Abandon produced the result dialog (`endReason:"surrender"`, focus `result-h`). Reload mid-attack landed Home with the exact toast "Your last raid was abandoned when the page closed. It earned nothing."; a second reload showed no toast. |
| **B9** — `core:0` and `best.porch=1e9` white-screened; no boundary | **Fixed** | `b9-core0.png`, `b9-best-1e9.png`, `b9-garbage.png`, `b9-error-boundary-crash.png`, `b9-error-boundary-recovered.png`; logs 02/03 | `core:0` loaded as Core 1, Home rendered, Porch's Army dialog opened, **no page errors**. `best.porch=1e9, credits:-50` loaded as 3★ / ₵0, no crash, dialog opened. `core:"x", credits:"lots", best:{porch:-4,doors:99}` sanitized to Core 1 / ₵150 / porch 0 / doors 3. The boundary was separately browser-verified with an injected 1e9-star value: "Something broke · Invalid string length · Reload / Reset save (keeps a backup)"; Reset kept `pw.profile.v1.corrupt-<ts>` and returned to a usable landing page. |
| **C8** — overlap/out-of-bounds silent; only NOC sold in one click | **Fixed** | `c8-outside-lot-zoom.png`, `c8-noc-confirm.png`, `c8-noc-after-undo.png`; logs 01/02 | Overlapping Router over the NOC toasted **"Overlaps the NOC"** with credits 10000 / 7 nodes unchanged. Out-of-lot (tile 47.5 after zoom-out) toasted **"Outside the lot"**, unchanged. NOC "Delete…" opened "Remove your only NOC?" focused on "Keep it"; Escape kept the NOC. Confirm → 6 nodes, `noc_count`, Test-attack disabled, refund ₵0; Ctrl+Z restored 7 nodes and the NOC. |
| **C9** — corrupt JSON silently reset and overwrote the save | **Fixed** | `c9-corrupt-notice.png`, `c9-corrupt-after-play.png`; logs 02/04 | With `pw.profile.v1 = "{bad"`, load showed the landing page plus the banner "Your save couldn't be read. A backup was kept."; `pw.profile.v1.corrupt-…` existed with the **exact value `{bad`**, the main key was removed. "Play now" created Core 1 / ₵150; the backup survived reload, the notice did not repeat, and no console/network errors appeared. |

## New findings

### F-breaker-r2-01 · S4 · Modal/keys · A rapid second Escape triggers the screen shortcut behind the just-closed modal
- **Expected:** One Escape dismisses the top modal; a quick second Escape should not also perform the screen-level action that the first press was meant to consume.
- **Observed, two independent cases:**
  1. Map + ArmyBuilder: Escape #1 closes the dialog and restores focus to the Porch Light card; Escape #2 ~30 ms later navigates **Map → Home** (`screen:"home"`, 0 dialogs, focus `h1#core-h`).
  2. Help over the ended raid: Escape #1 closes only Help (`resultOpen:true`, focus `result-h`); Escape #2 immediately exits the result to **The Map** (`screen:"map"`, `raid:null`, 0 dialogs).
- **Repro:** 1) The Map → 1. Porch Light → press Escape twice quickly. 2) Finish/abandon a raid, press `?`, then Escape twice quickly.
- **Evidence:** `round2/shots/breaker/b2-double-esc-result.png` (Map after the double press); state logs `B1 DOUBLE ESC` and `B2 HELP OVER RESULT` in `runs/breaker/01-…log.txt` / `02-…log.txt`.
- **Confidence:** high on behaviour. Severity S4: both second presses are legitimate screen shortcuts once the modal is gone, and no progress or credits are lost; it is only surprising for players who habitually double-tap Escape. **Not a regression** of the single-Escape fix.

## What worked

- **Economy is still exact.** ₵10,000 → Router −₵30 = 9,970; Ctrl+Z → 10,000 and 7 nodes; eight more Ctrl+Z presses stayed 10,000/7 (no minting or drift). Only-NOC sale refunds ₵0 and undo restores it precisely.
- **Double-start is bounded.** Real double-click on "Start raid" produced one raid in `scout`, zero result dialogs, no errors.
- **Rapid keys stay valid.** 15 alternating Space/F presses ended at `speed:1`, `paused:true`, no invalid values.
- **Border spam is bounded.** 30 rapid border clicks took Ping 14→0, never negative/NaN; credits unchanged; no errors.
- **Modal layering works.** Help over ArmyBuilder: 2 dialogs, focus in Help; Escape closes only Help and restores focus to the Army control ("Use suggested army"); the next Escape closes Army and returns focus to the Porch card on the Map (`help-over-army-both-open.png`, `help-over-army-after-esc.png`).
- **Resize during a live raid works at the declared minimum.** At 1280×720 the top and bottom HUD fit (`hudTop` 271–1009, `hudBottom` 530–704, neither clipped) and a border click still registered (Ping 14→13) (`raid-1280x720.png`).
- **The error boundary is real and recoverable**, not just source-level (see B9).
- **No console, page, or request errors** appeared in any non-injected run.

## Console & network errors

- All normal, seeded, corrupt-save, clamped-seed, reload, resize, modal and spam runs: **no console errors, page errors, or failed requests**.
- The deliberately injected `best.porch = 1e9` run produced the expected `pageerror: Invalid string length` (×2), React's `<ArmyBuilder>` error log, and the boundary's `Peering War crashed RangeError`. These come from the in-memory injection only; sanitized saves no longer reach that path. No failed network requests.

## Limits

- Chromium only; 1440×900 and 1280×720. No mobile/tablet (out of declared scope; round-1 D1), no touch, no Firefox/Safari.
- The error boundary was verified through an in-memory mutation because no sanitized save can crash the app now; the crash-screen UI and Reset path are confirmed, not the reachability.
- "Outside the lot" is only reachable after zooming out; at default framing the lot edge is off-screen (already listed as open S4 in `FIXES.md`).
- Level upgrade/sell/undo was not re-run this round (round 1 was exact); round-2 economy covered buy→undo, only-NOC sell→undo, and undo spam.
- Raids were ended via End raid / Abandon, not played to a 3★ finish, so 3★ payout/animation was not re-checked.
- The double-Escape timing was ~30 ms; slower repeated Escapes behave as two deliberate actions.
