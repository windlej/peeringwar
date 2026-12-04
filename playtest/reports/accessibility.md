# Persona — Accessibility

## Scope and method

Declared target per `docs/design/STATUS.md` **D13**: desktop-first, mouse + keyboard, **≥1280×720**. I therefore weight the declared desktop experience, 1280×720, 200% zoom (720×450 proxy), dialog focus, screen-reader semantics and contrast. Phone 390×844 and tablet 768×1024 are reported but explicitly scoped as **out-of-scope / future opportunity** (S4), even where they clip.

Tested with Playwright/Chromium on the live dev server at `http://localhost:5199`, using `playtest/lib.mjs`.

- Keyboard pass: seeded returning Core 1 player at **1440×900**, plus a fresh context for landing → Play. Keyboard only (Tab / Shift+Tab / Enter / Space / Escape / `?` / number keys), except where noted.
- Declared minimum: seeded Core 1 at **1280×720** (Home, editor).
- Zoom: seeded Core 1 at **720×450** (200% of 1440×900) — Home, Map, editor, raid scout, result.
- Out of scope: fresh/seeded at **390×844** and **768×1024**.
- Reduced motion: seeded context with `reducedMotion: 'reduce'` at 1440×900.
- Screen reader: `page.locator('body').ariaSnapshot()` saved for Landing, Home, Help, Map, editor, raid scout and result; plus DOM/accessibility inspection.
- Core 3 seed used once to expose the Checks list (SPOF warnings only appear when Amplifiers are available).

**State shortcuts disclosed:** the raid was *ended* with the harness `autoPlayRaid` (canvas mouse clicks/state speed) so the result screen could be inspected; responsive passes used `game.go('screen')` to switch screens after the editor; the phone pass entered through the landing "Play now" click. All keyboard findings below were produced with real key presses, not shortcuts.

Artifacts: `playtest/runs/accessibility/keyboard-aria.json`, `playtest/runs/accessibility/responsive-contrast.json`, `playtest/runs/accessibility/aria-*.yml`, shots in `playtest/shots/accessibility/`.

---

## Findings

### F-A11Y-01 · S1 · Keyboard / editor · Tab is swallowed in the editor, and the board has no keyboard model
- **Expected:** Tab moves focus through Select/Cable, the building palette, Auto-Cable, the inspector's Checks/Delete controls and Test-attack. A keyboard user can select, place, move, link and delete buildings (or has an equivalent non-canvas control).
- **Observed:** Entering the editor leaves focus on `document.body`. Four Tab presses leave focus on `document.body` — focus never moves. Root cause: the editor key handler calls `e.preventDefault()` on **Tab** unconditionally (`apps/client/src/ui/App.tsx:147-151`), including inside the ArmyBuilder dialog. The stage canvas has `tabIndex:-1`, no role/label, and contains **0** focusable elements. Number keys `1`–`9` / `L` / `V` only change the tool; there is no keyboard way to place at a tile, select an existing building/cable, draw a link, right-click for the context menu, or move. At Core 3 the Checks list is correctly exposed as a button (`"2 weak cables: no backup path. Amplifiers target these."`) but it cannot be reached by Tab.
- **Repro:** 1) Seed `{seed:true}`. 2) Tab to **Edit network**, press Enter. 3) Press Tab four times → active element remains `BODY`. 4) Press `2` → tool becomes `{t:'place', kind:'border'}` but no key can place it.
- **Evidence:** `playtest/shots/accessibility/editor-1440.png`, `playtest/shots/accessibility/editor-core3-checks.png`; `keyboard-aria.json` → `editor.canvas`, `editor.paletteTabs`, `editor.afterHotkey2`; code `src/ui/App.tsx:147`.
- **WCAG:** 2.1.1 Keyboard (A), 2.4.3 Focus Order (A).
- **Confidence:** high.

### F-A11Y-02 · S1 · Keyboard / raid · You cannot deploy a squad without a mouse
- **Expected:** A keyboard user can choose a border router and send a squad (or has a DOM list of borders with labelled send actions).
- **Observed:** After the raid starts, focus is on `BODY`. The stage canvas is `tabIndex:-1`; there are **0** focusable elements in `.stage`; no DOM representation of border routers exists. The reachable controls are only the payload button, Start now, Pause, speed, End raid, Back. Hotkeys `1`/`2`/`3` select a payload, `Space` pauses, `F` changes speed, `T` arms Traceroute, `Enter` starts early — **none selects or deploys at a border**. Keyboard can start, pause and quit, but cannot perform the attack, so keyboard-only users cannot earn stars. "Shift+click sends five" has no keyboard equivalent.
- **Repro:** Seed → Map → Porch Light → Start raid → press Enter to begin → Tab through the HUD: Start now/Pause/Speed/End are reachable; no border target is ever focusable. Press `1` then Tab repeatedly; no deploy action appears.
- **Evidence:** `playtest/shots/accessibility/raid-scout-1440.png`; `keyboard-aria.json` → `raid.keyboardDeploy` (`canvasTabIndex:-1`, `focusableInStage:0`), `raid.attackTabs`; `aria-raid-scout.yml`.
- **WCAG:** 2.1.1 Keyboard (A).
- **Confidence:** high.

### F-A11Y-03 · S2 · Dialogs · ArmyBuilder claims `aria-modal="true"` but does not move, trap, restore or close focus correctly
- **Expected:** When the ArmyBuilder opens, focus moves into it, Tab stays inside, Escape closes it, and focus returns to the trigger. `aria-modal` reflects actual behaviour.
- **Observed:** From the Map, focus remains on the network card **behind** the overlay (`inDialog:false`). Tab goes to "Back to your network" (behind the modal), then to the modal's Fewer/Cancel controls. Pressing Escape on the Map navigates **Home behind the modal** (`screen:"home"`, `dialogs:1`, focus now on Cancel); the modal is left open over the wrong screen. From the editor, because Tab is dead (F-A11Y-01), Cancel and Start raid cannot be reached at all and Escape just switches the editor tool — a keyboard dead end. Cancel/Start raid are only reachable with a mouse.
- **Repro:** 1) Map → focus a card → Enter. 2) Note active element is the card. 3) Tab → "Back to your network". 4) Escape → Home renders behind the still-open ArmyBuilder.
- **Evidence:** `playtest/shots/accessibility/map-army-open.png`, `playtest/shots/accessibility/map-army-escape.png`, `playtest/shots/accessibility/editor-army-escape.png`; `keyboard-aria.json` → `map.army`, `map.army.afterEscape`, `editor.army`.
- **WCAG:** 2.4.3 Focus Order (A), 2.1.2 No Keyboard Trap (A — editor case), 4.1.2 Name, Role, Value (A).
- **Confidence:** high.

### F-A11Y-04 · S2 · Screen reader · The network board has no accessible representation at all
- **Expected:** The interactive canvas has a role and name, and the network is also exposed as structured content (nodes, kinds, levels, cables, border routers) with operable controls; or there is an equivalent non-canvas mode.
- **Observed:** `.stage canvas` is `tabIndex:-1`, `role:null`, `aria-label:null`, `aria-hidden:null`. It does not appear in any `ariaSnapshot`. There is no DOM list of buildings/cables/topology on Home, in the editor, or in a raid. The aria trees describe the chrome, stats, tips and HUD text, but not the thing the player edits or attacks. In a raid, border routers — the only deploy targets — are unnamed, unfocusable pixels. Decorative Map `NetArt` canvases are correctly `aria-hidden="true"`; the interactive board is not distinguished from them.
- **Repro:** Seed → snapshot Home, Map, editor, raid scout. Search the YAML for the network/node/border names: none appear. Inspect `.stage canvas` attributes.
- **Evidence:** `aria-home.yml`, `aria-map.yml`, `aria-editor.yml`, `aria-raid-scout.yml`; `keyboard-aria.json` → `home.canvas`, `editor.canvas`; `playtest/shots/accessibility/editor-1440.png`.
- **WCAG:** 1.1.1 Non-text Content (A), 1.3.1 Info and Relationships (A), 4.1.2 Name, Role, Value (A).
- **Confidence:** high.

### F-A11Y-05 · S2 · Screen reader · Result dialog is not focused or announced, and background controls come first in tab order
- **Expected:** When a raid ends, focus moves to the result heading/dialog and its actions are the next tab stops; the dialog is modal or at least announced as a status.
- **Observed:** Focus stays on `document.body`. The result is `role="dialog"` **without** `aria-modal` and with no focus management. First Tabs go to the HUD payload (Ping Flood ×0) and "Back to the Map" **behind** the result card, only then to "Save replay". The aria snapshot places the result dialog after all background HUD content. The "Raid over" toast is in a polite status region, so the *end* is announced, but the result details and actions are not. Escape does exit the raid when the phase is ended (this part works).
- **Repro:** Finish a raid (or `autoPlayRaid`) → wait for result → check `document.activeElement` is BODY → Tab: background payload → background Back to the Map → Save replay.
- **Evidence:** `playtest/shots/accessibility/result-1440.png`; `keyboard-aria.json` → `raid.result` (focus BODY, `ariaModal:null`, tab order); `aria-result.yml`.
- **WCAG:** 2.4.3 Focus Order (A), 4.1.2 Name, Role, Value (A), 1.3.1 Info and Relationships (A).
- **Confidence:** high.

### F-A11Y-06 · S2 · Zoom 200% · Raid HUD is clipped and collides with the top bar
- **Expected:** At 200% zoom (720×450 CSS viewport) the scouting/attack HUD reflows or wraps; the timer, outage, stars and star conditions remain visible without horizontal scrolling.
- **Observed:** `.hud-top` is **x=-60, width=840** in scout (and **x=-65, width=850** at result) on a 720px viewport. Phase/title and timer are cut on the left, and the rightmost star-condition chip is cut on the right. The top bar's wordmark and HUD overlap. `document.documentElement.scrollWidth` is 720 with `body{overflow:hidden}`, so the clipped content cannot be scrolled to. The bottom payload/controls panel still fits. In the result state the action buttons sit below the fold inside the result card's internal scroll (reachable).
- **Repro:** Seed at viewport 720×450 → Porch Light raid → scout. Measure `.hud-top`; see screenshot.
- **Evidence:** `playtest/shots/accessibility/raid-720x450-zoom200.png`, `playtest/shots/accessibility/result-720x450-zoom200.png`; `responsive-contrast.json` → `zoom200.raid.hudRect` (`[-60,14,840,55]`).
- **WCAG:** 1.4.10 Reflow (AA), 1.4.4 Resize Text (AA).
- **Confidence:** high.

### F-A11Y-07 · S3 · Zoom 200% · Editor board is squeezed to 152px wide
- **Expected:** At 200% zoom the editor keeps a usable board area (e.g. collapsible panels or overlay drawers).
- **Observed:** At 720×450 the fixed 272px + 296px panels leave the canvas **152×378px** (21% of viewport width) between them. Nothing overlaps or overflows (`scrollWidth 720`), but building/cable targeting on a 40-tile-wide network at 152px is impractical and inspection text must compete for space. No responsive panel mode exists.
- **Repro:** Seed at 720×450 → Edit network → measure `.stage canvas` and `.panel` rects.
- **Evidence:** `playtest/shots/accessibility/editor-720x450-zoom200.png`; `responsive-contrast.json` → `zoom200.editor` (`canvas:[272,72,152,378]`, panels 272/296).
- **WCAG:** 1.4.10 Reflow (AA) — layout does not overflow, but the primary interaction surface is reduced below practical size; 1.4.4 Resize Text (AA).
- **Confidence:** high (measurement); impact judgment medium.

### F-A11Y-08 · S3 · Navigation · Every screen change drops focus to the document body
- **Expected:** Route/screen changes move focus to the new screen's `h1`/`main` (or announce it), so keyboard and screen-reader users know where they are.
- **Observed:** After keyboard-activating **Play now** on the landing page, the game loads Home with focus on `document.body`. Entering the editor from "Edit network" → BODY. Entering the Map → BODY. Starting a raid → BODY. The next Tab often resumes from an unpredictable position (e.g. Map's first Tab lands on the first card; the raid's first Tab lands on "Peering War"). No route announcement is present.
- **Repro:** Landing → Tab 5 → Enter → inspect `document.activeElement`; repeat via Edit network / The Map / Start raid.
- **Evidence:** `keyboard-aria.json` → `landing.afterEnter.focus`, `editor.afterEnterFocus`, `map.afterEnterFocus`, `raid.scoutFocus` (all BODY).
- **WCAG:** 2.4.3 Focus Order (A), 4.1.3 Status Messages (AA, for SPA navigation).
- **Confidence:** high.

### F-A11Y-09 · S3 · Help dialog · Focus escapes to the background; Escape closes but does not restore focus
- **Expected:** `aria-modal="true"` means Tab stays inside Help; Escape closes and returns focus to the help trigger.
- **Observed:** Opening Help with `?` correctly focuses **Got it** inside the dialog. Tab then moves to `BODY`, then to the background "Peering War" and "?" controls — so the modal is not trapping. Closing immediately with Escape (at 1280×720) leaves focus on `document.body`, not the "?" trigger. The dialog does close on Escape.
- **Repro:** Home → press `?` → note focus "Got it" → Tab ×3 (background controls receive focus) → reopen and press Escape immediately → active element is BODY.
- **Evidence:** `playtest/shots/accessibility/help-focus.png`; `keyboard-aria.json` → `home.help.tabFromGotIt`; `responsive-contrast.json` → `helpFocusRestore` (`onOpen` Got it, `onEscape` BODY).
- **WCAG:** 2.4.3 Focus Order (A), 2.1.2 No Keyboard Trap (A — inverse: background remains operable), 4.1.2 (A).
- **Confidence:** high.

### F-A11Y-10 · S3 · Declared minimum 1280×720 · Upgrade CTA falls below the fold in a nested scroll area
- **Expected:** At the declared minimum viewport, the progression CTA is visible or clearly discoverable.
- **Observed:** The seeded Core 1 Home's **Upgrade to Core 2** button has `rect=[40,683,174,43]` → bottom **726 > 720**. It sits inside `.home-core` (`max-height: calc(100% - 230px)` → 490px, `overflow:auto`), whose scrollbar is not visibly cued in the screenshot; the unlock list is cut mid-row ("Traceroute"). Mouse-wheel scroll reveals it, so this is friction, not a block.
- **Repro:** Seed at 1280×720 → Home → measure/see left column; the Upgrade button is off-screen until the inner panel scrolls.
- **Evidence:** `playtest/shots/accessibility/home-1280x720.png`; `responsive-contrast.json` → `min1280.home` (`offenders` contains the button at y=683).
- **WCAG:** 1.4.10 Reflow (AA) advisory at the declared minimum; no direct SC for CTA prominence.
- **Confidence:** high (measurement).

### F-A11Y-11 · S4 · Out of declared scope · Phone 390×844 is actively clipped (future opportunity)
Per D13 this is not a declared target; recorded so a future mobile effort has a starting list. If mobile becomes declared, these become S2.
- **Observed at 390×844:**
  - Home: top bar overflows right — revenue chip at `x=358,w=148`; Help circle at `x=518` and squeezed to 22px (entirely off-screen). `.home-core` is 360px at `x=40` (10px clipped). `.home-go` row is at `x=-163,w=513`: **Edit network is fully off-screen**, Battle log partly cut, and "Next on the Map" collides with the scrolled Upgrade button.
  - Editor: panels shrink to 187px + 203px; the stage canvas is laid out at `x=187,w=390` and paints **over** the right panel (positioned stage paints above the static panel), so Inspector/Checks/Test-attack are invisible; the canvas itself is clipped 187px past the viewport. Done (`x=440`) and Help (`x=524`) are off-screen.
  - Raid: `.hud-top` at `x=-225,w=840` — 435px clipped; phase/title/timer and star conditions lost. Result: HUD `x=-230,w=850`; "Save replay" starts at `x=-87` (clipped).
  - Map cards fit (342px), but the Help button is off-screen at `x=415`.
  - Tap targets: 5/5 raid controls are 37–41px high and 15/16 landing controls are <44px. This is informational under a mouse-first D13; it would matter on touch.
- **Evidence:** `playtest/shots/accessibility/landing-390x844.png`, `home-390x844.png`, `map-390x844.png`, `editor-390x844.png`, `raid-390x844.png`, `result-390x844.png`; `responsive-contrast.json` → `phone.*`.
- **WCAG:** 1.4.10 Reflow (AA), 2.5.8 Target Size (Minimum) (AA) if mobile were supported.
- **Confidence:** high (measurements + screenshots).

**Tablet 768×1024 (also below D13's 1280 minimum):** no horizontal overflow and all content reachable; the editor canvas is 200px wide (similar to the 200%-zoom issue) and Map cards are 720px wide. Future opportunity only. Evidence: `home-768x1024.png`, `map-768x1024.png`, `editor-768x1024.png`; `responsive-contrast.json` → `tablet.*`.

### F-A11Y-12 · S4 · Contrast · Empty progress marks are below 3:1 non-text contrast (information duplicated)
- **Expected:** Graphical objects needed to understand state meet 3:1 against adjacent colours.
- **Observed:** Empty star glyphs are `#2c3a52` on `#0e1a2d` = **1.52:1**; empty Home pips are `#132238` on `#081426` = **1.15:1**. The filled/empty distinction is nearly invisible at low brightness. However the same information is always in adjacent text or the accessible name ("0 of 5 stars", card label "Best 0 of 3 stars"), so no information is lost; this is polish, not a blocker.
- **Repro:** Map/Home → measured computed colours; see contrast table.
- **Evidence:** measured values in `responsive-contrast.json`; `playtest/shots/accessibility/map-1440.png`, `home-1280x720.png`.
- **WCAG:** 1.4.11 Non-text Contrast (AA) — advisory because the information is redundant.
- **Confidence:** high.

### F-A11Y-13 · S4 · Screen reader · Minor semantics: CSS-generated heading text, unexposed status label, heading-less HUD
- **Expected:** Accessible names match the visible/semantic label; status groups have a role when labelled.
- **Observed:**
  - The Map chapter heading's accessible name is **"Home LabYou are here"** because the CSS `::after` badge text is included in the heading name.
  - `.home-status` has `aria-label="Network status"` on a plain `<div>`; the aria snapshot exposes only `text: 100% Lights on 48 Homes served`, not a named region.
  - The raid `main` has no heading; it starts with plain text `"Scouting · 30s 1. Porch Light 1:30 0% dark"` and the star conditions are unlabelled text chips (the stars themselves have a good `role="img"` name).
- **Repro:** `aria-map.yml`, `aria-home.yml`, `aria-raid-scout.yml`.
- **Evidence:** same YAML files.
- **WCAG:** 1.3.1 Info and Relationships (A), 4.1.2 (A) — low impact.
- **Confidence:** high.

---

## What worked

- **Landing → Play is fully keyboard-operable.** Tab order is How it plays → The five Cores → Dev log → Source → **Play now** (5th stop); Enter loads Home. Focus is clearly visible (2px outline, high-contrast dark ring on the cream primary button), and there is no trap.
- **Home's primary actions are in the normal tab order and activate with Enter:** Edit network, Battle log, The Map, Attack, plus Upgrade Core and the revenue Collect chip. No custom widgets block them.
- **Help opens from the `?` hotkey and from the top bar, focuses "Got it" immediately, and closes with Escape** (the focus-restore gap is F-A11Y-09).
- **Map is the strongest screen for screen readers:** real `h1`/`h2` headings, labelled `<section>` chapters, every network card is a native button with a full accessible name (number, name, idea, best stars, locked state), locked cards are truly `disabled`, and decorative network art canvases are correctly `aria-hidden="true"`.
- **Raid transport controls work by keyboard:** after starting, Tab reaches Start now → Pause → speed → End raid → Back; Enter on Pause actually sets `paused:true`, Space/F/Enter/T hotkeys work, and Escape leaves an ended raid.
- **Result actions are native buttons and reachable** (Save replay / Attack again / Back to the Map) — the gap is focus placement/order, not operability once reached.
- **Status messages exist:** `Toasts` is `role="status" aria-live="polite"`, and key raid events (routing change, building dark, "★ Everything dark", "Raid over") are announced as toasts. Star meters use `role="img"` with names like "3 of 3 stars".
- **Checks is semantically sound when populated:** at Core 3 the SPOF warning is a real `<button>` with the name "2 weak cables: no backup path. Amplifiers target these." (It is just unreachable by Tab because of F-A11Y-01.)
- **Contrast passes for text.** All sampled text at 1280×720 and 390×844 was ≥ **7.82:1**: eyebrows 12.81, muted/panel labels 12.11–12.81, lede 14.77, disabled button 7.82, hint/feed metadata 12.17. Accent colours are strong: amber on ground **11.82:1**, ice on surface **11.91:1**, coral on ground **9.06:1**. Primary buttons use near-black on cream (very high). Focus ring amber on the dark ground is **11.82:1**.
- **Reduced motion is honoured by CSS:** under `prefers-reduced-motion: reduce`, `.feed-list li`, `.btn`, `.overnight`, the injected `.toast` and `body` all compute `animation-name:none`, `animation-duration:0s`, `transition-duration:0s`. Screenshot: `home-reduced-motion.png`.
- **No console errors, page errors or failed requests** were captured in the keyboard, responsive, zoom or reduced-motion contexts.

## Console & network errors

None. Both scripts and the auxiliary Core 3/contrast checks reported no `pageerror`, `console.error`, or failed request (favicon excluded): `keyboard-aria.json → raid.errors` = "No console errors, page errors, or failed requests were captured."

## Limits

- **Screen-reader evidence is Playwright `ariaSnapshot()` + DOM inspection, not a real screen reader** (VoiceOver/NVDA). Names/roles/order are verified; announcement *timing* and verbosity are not. Mark live-region impact medium where timing matters.
- **Canvas pixels are not audited.** Text drawn inside Pixi (building labels, cable costs, in-canvas hints) has no DOM to inspect, so its contrast and accessibility cannot be measured this way. The interactive board's absence from the tree is the finding; its visual labels are unverified for contrast.
- **200% zoom was emulated with a 720×450 viewport**, not DevTools page zoom. For reflow measurements this is equivalent in CSS pixels; browser page-zoom may also scale the Pixi renderer resolution.
- **Only Core 1 (and a Core 3 editor snapshot) were exercised.** Core 2–5 dialogs (firewall rules, fail open/closed, cable-cost controls, Amplifier) were not keyboard-tested; findings are likely to extend there because the canvas and Tab handler are shared.
- **The ArmyBuilder result was reached via harness auto-play**, so no human-timing observations (e.g. short scout countdown) are included.
- **Forced-colors / Windows High Contrast, text-spacing overrides, and OS cursor-size** were not tested.
- **Reduced motion:** CSS is disabled correctly, but the Pixi ticker continues to draw ambient glows/particles (no `matchMedia` gate in `renderer.ts`). It looked subtle in screenshots; I did not run a motion-sensitivity review, so this is **needs confirmation**, not a defect.
- **Mobile/tablet** findings are static layout/measurement only (no touch gestures); they are explicitly out of D13 scope.
