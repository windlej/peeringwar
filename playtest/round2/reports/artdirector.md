# Persona — Art Director · Round 2

## What I played

Re-checked the "Lights on" direction (`docs/design/PROGRESSION.md` §6) at **1440×900** and the
declared minimum **1280×720**, plus a quick **390×844** out-of-scope mobile pass. Screens viewed:
landing (hero, Play band, morning/Dev-log register), Home (1440, 1280, overnight), Map (top and
locked Core 4/5), Editor (default + invalid Firewall-over-NOC ghost), Raid (scout + attack), Result
(during and after the star animation), Battle log (closed, hover, expanded), Help (1440 and 1280),
and mobile Home/Editor/Raid scout/Raid attack. Round-1 shots were compared side by side.

**Seed:** Core 3, `best = { porch:3, doors:3, watch:3, closed:3, knock:2 }` (14 stars), ₵4,800,
`raidsPlayed: 3`, 8 h since the last overnight, ₵96 revenue pending. One real "Simulate a night"
click produced the populated Overnight panel and defense battle.

**Runs / shortcuts (all disclosed):**
- Desktop capture: `runs/artdirector/desktop.mjs` (Home, Map, Editor, invalid ghost, Help).
- Raid + result + log: `runs/artdirector/raid.mjs` (real Map card → Start raid → Start now; border
  deployments were real canvas clicks; `autoPlayRaid` set 4× and payload choice through `__pw`).
- Landing + mobile: `runs/artdirector/landing-mobile.mjs`.
- Mobile editor/raid, Help sizing, log hover: `runs/artdirector/checks.mjs`. The real mobile
  "Edit network" button is offscreen (x = −163), so the editor was reached with
  `game.go('editor')`; the mobile Map with `game.go('map')`; the log hover with
  `game.checkOvernight(1)` + `game.go('log')`.
- The first desktop script aborted because there is no "The Map" button while the Editor is open
  (script issue, not a product bug); the raid/log pass was re-run as a focused script. No source
  files were modified.

Measurements below are DOM rects / computed styles from the live browser, not source-reading.

---

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **C10** Result UI | **Fixed** | `r2-result-0.png`, `r2-result-1.png`; measured at result open | `Back to the Map` visible count = **1**; `.hud-bottom` is `display:none` (tray buttons = 0); payout **+₵27 at 28 px** amber; lit stars start at `scale(.3)/opacity .2` with `animation: star-pop` delays 0.25/0.53/0.81 s and finish as three 44 px amber stars. HUD top stays as read-only context (good). |
| **C15** Home hierarchy | **Partially fixed** | `r2-home-1440.png`, `r2-home-1280.png`; measured 1440 + 1280 | `Core 3` is **44 px** (was 84) and the status group now shares the bottom action row: 1440 status right edge 854.7 vs first button at ≈886 (31 px gap), same baseline as Attack. But the network is still small: node-centre span **426×118 px at 1440**, **313×87 px at 1280** inside a 654 px-tall usable centre. At 1280 the left column still ends mid-row ("Level 3 buildings") in an inner scroll. Status is beside the **action row**, not tight against Attack. |
| **C16** Map legibility | **Fixed** | `r2-map-top.png`, `r2-map-locked.png`; computed styles | Empty stars are 1 px outlines `#7486a3` (**4.72:1** on `#0e1a2d`, independently computed) instead of filled `#2c3a52` (1.52:1). Locked cards show a lock SVG + literal "**Unlocks at Core 4**" on every card, plus a dashed card border; no 45% fade. |
| **C17** Editor craft | **Fixed** | `r2-editor.png`, `r2-editor-ghost.png`, `r2-editor-ghost-refused.png` | Grid lines + per-tile dots are plainly visible at default zoom (cam scale 1.03); network spans **63.8%** of canvas width (was ~30%). Invalid Firewall ghost is an outlined footprint with an **×** and the label "**Overlaps the NOC**"; clicking it refuses with the same toast. |
| **C18** Raid controls | **Fixed** | `r2-raid-scout.png`, `r2-raid-attack.png`; measured | One `.payloads` group (0 legacy hotkey rows). Scout timer reads "**Auto-start in 0:29**", not the raid clock. Attack: "End raid" is coral (`rgb(255,155,140)`, 8% tint, 50% border), sits in a bordered `.hud-exit` block **37 px** from Traceroute (was 8 px, neutral). |
| **D1** Mobile (out of scope) | **Partially fixed** | `r2-m-home.png`, `r2-m-editor.png`, `r2-m-raid-scout.png`, `r2-m-raid-attack.png`; measured | **Raid HUD is fixed:** 374 px wide at x=8, timer visible (scout 122 px wide; attack 38 px), criteria wrap into readable pills, tray fits. **Home and Editor are not:** Home action row is x=−163→350, Battle log clipped, Edit network fully offscreen; `.home-core` is 360 wide at x=40 (right 400); the two `.next` lines overlap the unlock list; revenue chip runs x=380→531 and "?" is at 543, both offscreen. Editor keeps 187 px left + 203 px right panels; canvas is 390 px starting at x=187 (clipped), "Done" is at x=463. Still S2-grade if mobile is ever declared. |
| **D2** Contrast | **Fixed** | `r2-map-top.png`; computed ratio | Empty stars = **4.72:1** on the card surface (4.99:1 on ground). Pips use the same `--empty-mark` outline token. |
| **D3** Landing | **Fixed** | `r2-landing-hero.png`, `r2-landing-play.png`, `r2-landing-morning.png`; measured | Only the hero has the filled cream CTA (header CTA is outline; Play band CTA is outline); nav is **14 px** (was 16). The Play band sits fully in night; the Dev log is fully in morning, with the register change compressed to the band boundary — no mid-grey parked section. Stat row and legend no longer compete. |
| **D6** Battle log | **Fixed** | `r2-battlelog.png`, `r2-battlelog-hover.png`, `r2-battlelog-open.png`; measured | Row has a right-edge `›`, `cursor:pointer`, `aria-expanded=false/true`; hover changes row bg to `rgb(14,26,45)` and the chevron to amber `rgb(255,197,107)`; expanded row rotates the chevron and opens the facts/timeline. |
| **D7** Help shortcuts | **Fixed** | `r2-help.png`; measured | No middot paragraphs: **18 definition rows**, **20 `<kbd>` caps**, one action per line, grouped Raid/Editor/Camera. The fix did introduce a modal-height regression — see new S3. |

No prior issue regressed. One new regression was introduced by the D7 expansion (Help overflow).

---

## New findings

### F-artdirector-r2-01 · S3 · Help · The shortcut fix pushes the modal past both declared viewports, and the close button is below the fold
- **Expected:** Help opens with all of its content reachable and its primary "Got it" action visible (or a sticky footer) at 1280×720 and 1440×900.
- **Observed:** At **1440×900** the modal is 760×810 at y=45 (`scrollHeight 934` vs `clientHeight 808`); "Got it" sits at **y=903–946**, entirely below the viewport. At **1280×720** the modal is 648 tall (`scrollHeight 934`) and the first shortcut row is all that is visible before the fold; "Got it" is at **y=894**. Escape and backdrop-click still close it, but the visible primary action is unreachable without discovering an inner scrollbar, and the key-cap section D7 fixed is largely hidden at 720.
- **Repro:** 1) 1440×900, Home → press `?`. 2) Resize to 1280×720 (or open at 1280).
- **Evidence:** `playtest/round2/shots/artdirector/r2-help.png`, `r2-help-1280.png`; measurements in `reports/artdirector-measure-checks.json` (`help900`, `help720`).
- **Confidence:** high
- **Recommendation:** Cap the modal to `calc(100vh - 48px)` with an internal scroll body and a **sticky footer** holding "Got it"; or move the camera keys into the Raid/Editor columns and shorten the prose on short viewports. This is a regression from the D7 row/`<kbd>` rewrite, not a new content problem.

### F-artdirector-r2-02 · S4 · Result · The toast stack survives the end card and reads as a second set of buttons
- **Expected:** Once the result dialog is open it owns the screen; transient raid feedback is either cleared or absorbed into the postmortem.
- **Observed:** At the moment the result opens, **six** outlined pills sit stacked at the top-right ("DNS Server 60 destroyed", "Customer Hub 41 destroyed", … "Raid over (total)"). Three are still there **1.9 s later**. They look identical to the old button-styled toasts, sit outside the modal, and duplicate the "Cut off and went dark" list inside it. On a 580 px-wide result panel with three real actions, the eye is pulled to the 6 fake-looking controls.
- **Repro:** Finish any raid → result panel; watch the top-right for 2 s.
- **Evidence:** `playtest/round2/shots/artdirector/r2-result-0.png`, `r2-result-1.png`.
- **Confidence:** high (visual), medium on whether toasts are intentionally kept for postmortem context
- **Recommendation:** On `phase === 'ended'`, clear the toast queue (or collapse it into one "Raid over" line); if a running log is wanted, put the events inside the result as a compact timeline rather than floating controls.

### F-artdirector-r2-03 · S4 · Editor · "Test-attack your network" is the loudest control on a screen whose primary action is Done
- **Expected:** The editor's cream action belongs to finishing/exiting (Done) or to a deliberate save; test-attack is a secondary experiment.
- **Observed:** A full-width cream button "**Test-attack your network**" (≈258×42 px) fills the top of the inspector and is the first fixation on entry, while the actual primary "**Done**" is a small ≈71×34 px button in the top bar. The banner also consumes ~140 px of inspector height that the Inspector/Checks panels need. The result is an editor that advertises attacking before it advertises leaving with your work.
- **Repro:** 1440×900 → Home → Edit network.
- **Evidence:** `playtest/round2/shots/artdirector/r2-editor.png`; measured panel/canvas in `reports/artdirector-measure-desktop.json` (`editor`).
- **Confidence:** high (visual hierarchy), medium on product intent
- **Recommendation:** Demote test-attack to a secondary/outline button with a small "Test" label near the canvas toolbar; keep one filled action in the editor chrome (Done). If test-attack is intentionally the core loop, give it a shorter label and move it beside Done rather than above the inspector.

---

## What worked

- **The result screen finally has a beginning, middle and end.** One exit, no live tray, a 28 px amber payout, and three stars that physically pop in sequence. The 3★ frame (`r2-result-1.png`) is the first genuinely rewarding end-state in the build.
- **Star language is now readable at a glance.** Outlined empties + filled ambers on the Map survive a squint test at card size; the lock glyph and per-card "Unlocks at Core 4" turn faded cards into clearly gated ones.
- **The editor reads as a tool.** Visible dot/line grid, a network framed at 64% of the canvas, and a ghost with a footprint, an × and the words "Overlaps the NOC" — the colour-only guess is gone.
- **Raid controls are clean.** One payload row, "Auto-start in 0:29" in scout, a red-tinted End raid detached from Traceroute. The HUD is legible at 1440 and (unexpectedly) at 390.
- **Landing fixed its two weakest moments.** One filled hero CTA, 14 px nav, and a night→morning transition that now lands as two registers rather than a grey wash.
- **Battle log now announces itself.** The chevron, pointer cursor, `aria-expanded`, hover surface and amber hover chevron make the excellent expanded postmortem discoverable.
- **The "Lights on" identity still holds** across landing, Home, editor, raid and result: amber for yours, ice for hostile, dark for offline; one grotesk; tabular credits/timers. The mobile raid HUD is now a good example of the system reflowing without losing the metaphor.

## Console & network errors

**None.** Across all successful desktop, landing, mobile and hover runs: no console errors, page errors or failed requests (favicon excluded by the harness). The only failed run was the first desktop script aborting on an offscreen "The Map" button while the Editor was open; `send` reported **no browser errors** either.

## Limits

- Mobile is out of the declared D13 scope and was measured, not touch-tested. The Editor was reached via `game.go('editor')` because the real button is offscreen; the mobile Map likewise.
- The result was a **3★ repeat clear of Porch Light** (chosen for a fast, deterministic finish). I did not re-judge a 0★ loss or a first-clear reward state in this pass.
- Star animation was assessed from computed `animation-name`, delay, transform/opacity at 0.25 s and 1.9 s plus screenshots, not video.
- Help was closed with Escape after measuring; I did not scroll its internal body to confirm the footer position when scrolled.
- Battle-log hover was exercised on a seeded "Simulate a night" defense record at 1440 only.
- 1280×720 was checked for Home and Help only; Editor/raid/log were judged at 1440 to stay in the time box.
- Known FIXES residuals still visible and **not** re-filed as new: the Map scrolls under the top chips (visible in `r2-map-locked.png`) and Home's left column clips mid-row at 1280×720 (`r2-home-1280.png`); both are already listed as open in `FIXES.md`.

---

## Verdict

The round-1 desktop friction is largely gone: result, stars, locks, editor ghost, raid controls, landing CTA/fade, battle-log affordance and Help formatting all verify in the browser. The remaining desktop hierarchy problem is the one FIXES already calls partial — **Home's network is still a small diagram**, not the hero. The one regression is **Help grew taller than both declared viewports and hid its own close button**. Fresh craft work is now mostly at the edges: clear the raid toasts when the result opens, and demote the editor's test-attack banner so Done owns the screen.
