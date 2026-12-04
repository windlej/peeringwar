# Round 2 — fix verification

**Build:** `a24fd1b` — “Fix playtest wave 4: B5 B7 B10 regressions and verification reports” · **Date:** 2026-12-03 → 04
**Server:** clean dev server on `http://localhost:5199` (port cleared, `npm run playtest:server`), smoke OK
**Baseline:** `npm test` 19 files / 206 tests passed · `npm run typecheck` clean · `playtest/round2/baseline.txt`
**Scope:** desktop 1440×900 primary, declared minimum 1280×720, 200% zoom proxy 720×450, reduced motion; phone 390×844 and tablet 768×1024 measured as out-of-scope regression checks.
**Method:** six independent Playwright personas in isolated browser contexts, 147 screenshots. Round-1 artifacts were never overwritten; round-2 output lives under [`reports/`](reports/), [`shots/`](shots/), [`runs/`](runs/). Statuses were only assigned from browser reproductions.

> Working-tree note: `.gitignore`, `README.md` and `docs/DEPLOY_CLOUDFLARE.md` changed during the run from outside the swarm (unrelated Cloudflare hosting docs). They were left untouched and are not part of this playtest.

---

## Scoreboard

**Fixed 36 · Partially fixed 3 · Not fixed 1 · Regressed 0 · Not retested 0** — 40 round-1 issues, all retested.

| Result | Issues |
|---|---|
| **Fixed (36)** | B1 B2 B3 B4 B5 B6 B7 B8 B9 B10 B11 C1 C2 C3 C4 C5 C6 C7 C8 C9 C10 C11 C12 C13 C14 C16 C17 C18 D2 D3 D4 D5 D6 D7 D8 D10 |
| **Partially fixed (3)** | A1 (keyboard raid fixed; editor placement still pointer-only), C15 (Core demoted; network still small), D1 (mobile raid HUD fixed; mobile Home/Editor not) |
| **Not fixed (1)** | D9 (200%-zoom editor canvas still 152 px — deferred/out-of-scope) |
| **Regressed (0)** | No assigned round-1 ID regressed. One **new regression** outside the ID list: Help now overflows 1280×720 (below). |
| **Not retested (0)** | — |

No open S1/S2 issue remains on the normal path. The keyboard S1 is now playable end-to-end; its editor-placement remainder is explicitly deferred.

---

## Full table

| Issue | Round-1 severity | Status | Persona | Evidence | Notes |
|---|---|---|---|---|---|
| **A1** Keyboard | S1 | **Partially fixed** | accessibility | [keyboard-focus.json](runs/accessibility/keyboard-focus.json), [r2-raid-scout-keyboard.png](shots/accessibility/r2-raid-scout-keyboard.png), [r2-result-keyboard-3star.png](shots/accessibility/r2-result-keyboard-3star.png) | Agreed scope met: Home→Map→ArmyBuilder→scout→attack→deploy→**3★**→result→Map with Tab/Enter only, via the DOM Border Router list. Editor Tab traverses the full palette. Canvas place/move/link remains pointer-only (deferred). |
| **B1** Modals/focus | S2 | **Fixed** | breaker, accessibility | [b1-army-focus.png](shots/breaker/b1-army-focus.png), [b1-army-after-escape.png](shots/breaker/b1-army-after-escape.png), [r2-army-focus.png](shots/accessibility/r2-army-focus.png) | Focus enters Army; 25/25 Tabs trapped; one Esc closes only the dialog and restores the network card; result focuses `h2#result-h`. |
| **B2** Modals/keys | S2 | **Fixed** | breaker | [b2-help-after-escape.png](shots/breaker/b2-help-after-escape.png), [b2-help-over-result-after-esc.png](shots/breaker/b2-help-over-result-after-esc.png) | Space/F no longer reach the raid with Help open (Space activates the focused “Got it”, standard button behaviour); one Esc closes only Help in attack and result. |
| **B3** Raid exit | S2 | **Fixed** | newcomer, breaker | [r2-18-abandon-confirm.png](shots/newcomer/r2-18-abandon-confirm.png), [r2-19-abandon-result.png](shots/newcomer/r2-19-abandon-result.png), [b3-reload-abandoned-notice.png](shots/breaker/b3-reload-abandoned-notice.png) | Back mid-attack opens “Abandon this raid? It counts as a loss.” Keep resumes; Abandon → surrender result. Reload shows the abandoned toast once, then not again. |
| **B4** Scoring UI | S2 | **Fixed** | newcomer | [r2-23-rush-result-settled.png](shots/newcomer/r2-23-rush-result-settled.png) | 1★ / 48.1% NOC-dark clear lights only the **middle** slot; aria-label “1 of 3 stars: NOC dark”; HUD chip agrees. Map-card count rendering is a separate S4 (N-R2-09). |
| **B5** Combat feedback | S2 | **Fixed** | newcomer, tactician | [r2-15-rush-1x.png](shots/newcomer/r2-15-rush-1x.png), [r2-22-star-jam-toast.png](shots/tactician/r2-22-star-jam-toast.png), [r2-16-star-shift-rush-result.png](shots/tactician/r2-16-star-shift-rush-result.png) | Single squad and 1/s pacing are silent; a 1× four-click clump and a real shift-click (5 squads) fire **one** “Entry cable jammed: wait for it to clear.” Postmortem names the BR2 overlap and the fix. |
| **B6** Scouting | S2 | **Fixed** | tactician | [r2-03-star-scout-border-2.png](shots/tactician/r2-03-star-scout-border-2.png), [r2-05-star-traced-west.png](shots/tactician/r2-05-star-traced-west.png), [r2-06-star-attack-start.png](shots/tactician/r2-06-star-attack-start.png) | Legend per border with targets (“Ping → NOC · SYN → Firewall 20 · Amp → cable”); arming Traceroute clears the old preview; scout overlay gone at attack start. |
| **B7** Difficulty/teaching | S2 | **Fixed** | tactician | [r2-02-star-army.png](shots/tactician/r2-02-star-army.png), [r2-07-star-opening-result.png](shots/tactician/r2-07-star-opening-result.png), [r2-18-maze-opening-result.png](shots/tactician/r2-18-maze-opening-result.png) | “Known opening” + “Use suggested army” present. Followed in real time with drift (1.7–2.4 s cadence): **Star 2★ / 82.3%**, **Maze 2★ / 58.8%**. Reachable first star, no longer 0-for-7. |
| **B8** Overnight | S2 | **Fixed** | campaigner | [20-overnight-home-r2.png](shots/campaigner/20-overnight-home-r2.png), [22-overnight-result-r2.png](shots/campaigner/22-overnight-result-r2.png) | “Back online by morning · 65% was dark at worst” under the hit line; Core 1 offers **Watch the replay**, not a dead-end Fix; replay says the damage was repaired. |
| **B9** Resilience | S2 | **Fixed** | breaker | [b9-core0.png](shots/breaker/b9-core0.png), [b9-best-1e9.png](shots/breaker/b9-best-1e9.png), [b9-error-boundary-crash.png](shots/breaker/b9-error-boundary-crash.png), [b9-error-boundary-recovered.png](shots/breaker/b9-error-boundary-recovered.png) | `core:0`→Core 1; `1e9` stars/−50 credits→3★/₵0; garbage fields sanitized. Error boundary verified in-browser with working “Reset save (keeps a backup)”. |
| **B10** Zoom | S2 | **Fixed** | accessibility | [r2-raid-scout-720x450.png](shots/accessibility/r2-raid-scout-720x450.png), [r2-raid-attack-720x450.png](shots/accessibility/r2-raid-attack-720x450.png) | At 720×450 `.hud-top` is x=8 w=704 and wraps (h=84.5); timer, stars and conditions fully visible; bottom HUD inside. Same at 960/1100/1180/1280/1440. At <1100 the translucent panel runs behind the brand/“?”, but content clears it. |
| **B11** Screen reader | S2 | **Fixed** | accessibility | [aria-home.yml](runs/accessibility/aria-home.yml), [aria-raid-scout.yml](runs/accessibility/aria-raid-scout.yml) | Every interactive board is `role="img"` with a live topology/outage label; raids expose a DOM Border Router group with named buttons. |
| **C1** Postmortem | S3 | **Fixed** | tactician | [r2-07-star-opening-result.png](shots/tactician/r2-07-star-opening-result.png) | Root cause names the top defense with kills + damage; Attackers/Defenses show damage; Amplifiers show “cut N cables”; “Try next” is present. New wording bug in N-R2-03. |
| **C2** Progression | S3 | **Fixed** | campaigner | [01-home-start-r2.png](shots/campaigner/01-home-start-r2.png), [30-core2-home-r2.png](shots/campaigner/30-core2-home-r2.png) | Blocked button always shows “Upgrade to Core 2 · 5★ + ₵250” with stars remaining; Core 3 reads “6★ + ₵600”. |
| **C3** Overnight | S3 | **Fixed** | campaigner | [20-overnight-home-r2.png](shots/campaigner/20-overnight-home-r2.png) | 10 h absence yields “4 h ago” / “6 h ago”, different borders and tactics. Outcomes can still coincide (known S4). |
| **C4** Raid feedback | S3 | **Fixed** | newcomer | [r2-16-rush-mid.png](shots/newcomer/r2-16-rush-mid.png) | Cables named by endpoints; each toast appears once, no repeated stack, no internal IDs. |
| **C5** Help | S3 | **Fixed** | newcomer | [r2-05-help.png](shots/newcomer/r2-05-help.png) | New “Your network between raids” section covers credits, revenue/storage, Overnight, replays and weak cables. Content growth caused the Help-height regression below. |
| **C6** Economy | S3 | **Fixed** | campaigner | [05-repeat-clear-r2.png](shots/campaigner/05-repeat-clear-r2.png), [08-revenue-capped-r2.png](shots/campaigner/08-revenue-capped-r2.png) | “repeat clear · 15% pay” on cards/result; cap says “₵150 of ₵150 · full: income is being lost”. |
| **C7** Difficulty | S3 | **Fixed** | campaigner | [03-result-doors-r2.png](shots/campaigner/03-result-doors-r2.png), [03-result-watch-r2.png](shots/campaigner/03-result-watch-r2.png), [50-pacing-tip-r2.png](shots/campaigner/50-pacing-tip-r2.png) | Two squads per door, doors paired, reaches **3★ / 100%** on Two Doors and Night Watch in the live client. A rush gets a concrete pacing tip. |
| **C8** Editor | S3 | **Fixed** | breaker | [c8-outside-lot-zoom.png](shots/breaker/c8-outside-lot-zoom.png), [c8-noc-confirm.png](shots/breaker/c8-noc-confirm.png), [c8-noc-after-undo.png](shots/breaker/c8-noc-after-undo.png) | “Overlaps the NOC” / “Outside the lot” toasts; only-NOC delete confirms, Esc keeps, confirm removes, Ctrl+Z restores. |
| **C9** Storage | S3 | **Fixed** | breaker | [c9-corrupt-notice.png](shots/breaker/c9-corrupt-notice.png), [c9-corrupt-after-play.png](shots/breaker/c9-corrupt-after-play.png) | Corrupt JSON backed up byte-exact at `pw.profile.v1.corrupt-<ts>`, one-time notice, backup survives reload. |
| **C10** Result UI | S3 | **Fixed** | artdirector | [r2-result-0.png](shots/artdirector/r2-result-0.png), [r2-result-1.png](shots/artdirector/r2-result-1.png) | One exit; payload tray/HUD buttons hidden; 28 px payout; stars pop in sequence. Toast stack residual is N-R2-06. |
| **C11** Defense framing | S3 | **Fixed** | tactician | [r2-21-own-testattack-result.png](shots/tactician/r2-21-own-testattack-result.png) | Defender voice (“Your network went dark”, “Their attackers / Your defenses”) and a working **Fix my network** action. |
| **C12** Core 5 teaching | S3 | **Fixed** | tactician | [r2-19-fortress-scout.png](shots/tactician/r2-19-fortress-scout.png), [r2-19-failopen-scout.png](shots/tactician/r2-19-failopen-scout.png) | Fortress: 3×FAIL-CLOSED + 1×FAIL-OPEN; Fail Open: 1×FAIL-OPEN + 2×FAIL-CLOSED. No “RULES ?”; rules stay hidden. |
| **C13** Navigation/focus | S3 | **Fixed** | accessibility | [keyboard-focus.json](runs/accessibility/keyboard-focus.json) | Home/Map/raid/result focus the new heading (editor falls back to `MAIN`); Help traps 4/4 Tabs and restores the “?” trigger. |
| **C14** 1280×720 | S3 | **Fixed** | campaigner, accessibility | [40-home-1280x720-r2.png](shots/campaigner/40-home-1280x720-r2.png), [r2-home-1280x720.png](shots/accessibility/r2-home-1280x720.png) | Upgrade CTA bottom is 390.5 px of 720, visible. |
| **C15** Home hierarchy | S3 | **Partially fixed** | artdirector | [r2-home-1440.png](shots/artdirector/r2-home-1440.png), [r2-home-1280.png](shots/artdirector/r2-home-1280.png) | “Core 3” reduced 84→44 px; status now on the action row. Network is still small: node span 426×118 px at 1440, 313×87 at 1280. 1280 left column still clips. |
| **C16** Map legibility | S3 | **Fixed** | artdirector | [r2-map-top.png](shots/artdirector/r2-map-top.png), [r2-map-locked.png](shots/artdirector/r2-map-locked.png) | Empty stars are 4.72:1 outlines; locked cards show a lock glyph, dashed border and “Unlocks at Core 4”. |
| **C17** Editor craft | S3 | **Fixed** | artdirector | [r2-editor.png](shots/artdirector/r2-editor.png), [r2-editor-ghost-refused.png](shots/artdirector/r2-editor-ghost-refused.png) | Visible dot/line grid; network auto-fits at ~64% of canvas; invalid ghost is outlined with × and “Overlaps the NOC”. |
| **C18** Raid controls | S3 | **Fixed** | artdirector | [r2-raid-scout.png](shots/artdirector/r2-raid-scout.png), [r2-raid-attack.png](shots/artdirector/r2-raid-attack.png) | One payload group; “Auto-start in 0:29”; End raid is coral, behind a divider, 37 px from Traceroute. |
| **D1** Mobile | S4 | **Partially fixed** | artdirector | [r2-m-raid-scout.png](shots/artdirector/r2-m-raid-scout.png), [r2-m-home.png](shots/artdirector/r2-m-home.png), [r2-m-editor.png](shots/artdirector/r2-m-editor.png) | Mobile raid HUD now fits (374 px, timer visible). Mobile Home still overlaps/clips and Editor still squeezes the canvas — out of declared scope. |
| **D2** Contrast | S4 | **Fixed** | artdirector | [r2-map-top.png](shots/artdirector/r2-map-top.png) | Empty stars 4.72:1; pips use the same outline token. |
| **D3** Landing | S4 | **Fixed** | artdirector | [r2-landing-hero.png](shots/artdirector/r2-landing-hero.png), [r2-landing-play.png](shots/artdirector/r2-landing-play.png), [r2-landing-morning.png](shots/artdirector/r2-landing-morning.png) | One filled hero CTA, quiet outline header/Play-band CTAs, 14 px nav, night→morning split at the section boundary, no mid-grey parked band. Four Play links remain across the long page, but no longer compete in one viewport. |
| **D4** Map copy | S4 | **Fixed** | campaigner | [06a-map-3stars-r2.png](shots/campaigner/06a-map-3stars-r2.png), [06b-map-gate-met-r2.png](shots/campaigner/06b-map-gate-met-r2.png), [31-core2-map-r2.png](shots/campaigner/31-core2-map-r2.png) | “2 more stars to go” before the gate; “5★ reached: upgrade … for ₵250” after; “Core 2 unlocked” once completed. |
| **D5** Auto-Cable | S4 | **Fixed** | campaigner | [12a-autocable-first-r2.png](shots/campaigner/12a-autocable-first-r2.png), [51-autocable-gap-r2.png](shots/campaigner/51-autocable-gap-r2.png) | First use explains “Already fully wired…”; after adding a nearby Hub it adds exactly one cable (6→7 links). |
| **D6** Battle log | S4 | **Fixed** | artdirector | [r2-battlelog-hover.png](shots/artdirector/r2-battlelog-hover.png), [r2-battlelog-open.png](shots/artdirector/r2-battlelog-open.png) | Right-edge chevron, pointer cursor, hover surface, `aria-expanded` toggles; expanded timeline works. |
| **D7** Help | S4 | **Fixed** | artdirector | [r2-help.png](shots/artdirector/r2-help.png) | 18 definition rows, 20 `<kbd>` caps, one action per line, grouped Raid/Editor/Camera. The rewrite caused a height regression (below). |
| **D8** Semantics | S4 | **Fixed** | accessibility | [aria-map.yml](runs/accessibility/aria-map.yml), [aria-home.yml](runs/accessibility/aria-home.yml), [aria-raid-scout.yml](runs/accessibility/aria-raid-scout.yml) | Map heading “The Map”; “You are here” separate from the h1; Home status is `group "Network status"`; raid has an sr-only h1. |
| **D9** Zoom/editor | S4 | **Not fixed** | accessibility | [r2-editor-720x450.png](shots/accessibility/r2-editor-720x450.png) | Still 152×378 px between the 272/296 px panels at 720×450. Deferred with D1; measured, out of declared scope. |
| **D10** Motion | S4 | **Fixed** | accessibility | [motion-busy.json](runs/accessibility/motion-busy.json), [r2-motion-busy-reduce.png](shots/accessibility/r2-motion-busy-reduce.png) | Busy paused raid under `reduce`: 3 screenshots byte-identical (0 px changed); under `no-preference` all three differ. |

---

## Regressions

### R2-REG-01 · S3 · Help no longer fits the declared minimum, and its close action falls below the fold

**What worked in round 1:** Help was a 680×604 modal that fit at 1440×900 and 1280×720, with a visible “Got it”.

**Now:** the C5 economy section plus the D7 key-cap table grew the dialog beyond the viewport. At **1280×720** the modal is 648 px tall (`scrollHeight 850` vs `clientHeight 646`) and “Got it” sits at y=810–853, **below the 720 px viewport**; only the first shortcut rows are visible. Escape and backdrop-click still close it, but the primary visible action and most of the D7 content are hidden inside an unmarked inner scroll.

Independent re-measure (round-2 verifier):
- 1440×900: dialog y=45–855, `Got it` y=819–862 → **visible**, though `scrollHeight 850` vs `clientHeight 808` means ~42 px of content still needs scroll.
- 1280×720: `Got it` y=810–853 → **not visible**. [help-1280x720.png](shots/verify/help-1280x720.png)

Art-director measurements reported the 1440 case as clipped too (`y=903`); my re-measure found the button visible there, so treat 1440 as “content slightly clipped” and 1280 as the confirmed regression. This is a layout regression, not a failure of the D7 formatting itself.

**Fix:** cap the dialog at `calc(100vh - 48px)` with an internal scroll body and a **sticky footer** holding “Got it”; or move Camera shortcuts into the existing columns/shorten prose on short viewports.

No assigned round-1 issue regressed.

---

## New issues (ranked)

### N-R2-01 · S3 · Accessibility / raid · “Start now” unmounts and drops focus to `<body>`
- **Expected:** Starting the attack moves focus to a stable attack control (payload or first Border Router), or the button persists disabled.
- **Observed:** Tab order before activation is Ping Flood → Border Router → Start now. Enter unmounts the button and sets `document.activeElement = BODY`; the next Tab lands on **Pause**, skipping payload and the Border Router list. Shift+Tab twice is required to deploy.
- **Repro:** 1) Seed Core 1 → Map → Porch Light → Start raid. 2) Tab to “Start now”, press Enter. 3) Read `activeElement` (BODY); press Tab (Pause).
- **Evidence:** [reflow-motion.json](runs/accessibility/reflow-motion.json) → `startNowFocus`; [r2-raid-attack-720x450.png](shots/accessibility/r2-raid-attack-720x450.png)
- **Confidence:** high (deterministic DOM measurement).

### N-R2-02 · S3 · Result teaching · “Try next” asks for squads the player no longer has
- **Expected:** The one next step is possible with the army brought, and explains the gap to the next star.
- **Observed:** On Star 2★ (82.3%) and Maze 2★ (58.8%) the line reads “everything dark is the last star. Keep squads coming until the very end.” Every squad was already sent by 0:16–0:20 (Battle log: 11 sent, full mix, no unsent), and the raid then ran to 1:30. It never says how much more outage was needed.
- **Repro:** 1) Core 3 → Star → Use suggested army → Start now. 2) Follow the Known opening. 3) At 2★ read “Try next”.
- **Evidence:** [r2-07-star-opening-result.png](shots/tactician/r2-07-star-opening-result.png), [r2-18-maze-opening-result.png](shots/tactician/r2-18-maze-opening-result.png), [r2-08-battle-log-detail.png](shots/tactician/r2-08-battle-log-detail.png)
- **Confidence:** high (reproduced on both networks).

### N-R2-03 · S3 · Postmortem · The first destroyed building is blamed for a later blackout, and the 2★ gap is unexplained
- **Expected:** The cause sentence describes what actually ended the raid, and a 2★ result says why it was not 3★.
- **Observed:** Star’s 2★ cause leads with “Firewall 20 was destroyed. 17 buildings behind it were cut off and went dark.” FW20 fell at 0:12, but the NOC only went dark at 0:44 after BR4 (0:30) and FW21 (0:34) also fell. It reads as if the player’s successful gate-break caused the blackout, and the result never explains the third-star gap.
- **Repro:** 1) Play Star’s Known opening to 2★. 2) Compare the first cause sentence with the “Cut off and went dark” list and Battle-log timeline.
- **Evidence:** [r2-07-star-opening-result.png](shots/tactician/r2-07-star-opening-result.png), [r2-08-battle-log-detail.png](shots/tactician/r2-08-battle-log-detail.png)
- **Confidence:** medium — internally consistent with the sim’s reachability model; misleading as player-facing copy. Design call.

### N-R2-04 · S4 · Modals/keys · A rapid second Escape fires the screen shortcut behind the just-closed modal
- **Expected:** One Escape dismisses the top layer without also triggering the screen action.
- **Observed:** Map + Army: Esc #1 closes the dialog and restores the card; Esc #2 ~30 ms later navigates **Map → Home**. Help over an ended raid: Esc #1 closes Help; Esc #2 exits the result to the **Map**.
- **Repro:** 1) Map → Porch Light → press Escape twice quickly. 2) Finish a raid, press `?`, Escape twice quickly.
- **Evidence:** [b2-double-esc-result.png](shots/breaker/b2-double-esc-result.png); `B1 DOUBLE ESC` / `B2 HELP OVER RESULT` in [01-modals-raid-editor.log.txt](runs/breaker/01-modals-raid-editor.log.txt)
- **Confidence:** high on behaviour. No progress lost; surprising only for double-tappers. Not a regression of the single-Escape fix.

### N-R2-05 · S4 · Result · The toast stack survives the end card and looks like a second set of buttons
- **Expected:** The result owns the screen; transient raid feedback is cleared or absorbed into the postmortem.
- **Observed:** At result open, six outlined pills stack top-right (“DNS Server 60 destroyed” … “Raid over (total)”); three remain 1.9 s later. They sit outside the modal and duplicate the “Cut off and went dark” list, pulling the eye from the three real actions.
- **Repro:** Finish any raid and watch the top-right for 2 s.
- **Evidence:** [r2-result-0.png](shots/artdirector/r2-result-0.png), [r2-result-1.png](shots/artdirector/r2-result-1.png)
- **Confidence:** high (visual); medium on whether toasts are intentionally retained.

### N-R2-06 · S4 · Editor · “Test-attack your network” outranks Done
- **Expected:** The editor’s cream primary belongs to finishing/exiting (Done) or saving.
- **Observed:** A full-width cream “Test-attack your network” button tops the inspector and is the first fixation; the actual primary “Done” is a small 71×34 top-bar button. The banner also consumes ~140 px the Inspector/Checks need.
- **Repro:** 1440×900 → Home → Edit network.
- **Evidence:** [r2-editor.png](shots/artdirector/r2-editor.png)
- **Confidence:** high (visual hierarchy); medium on product intent.

### N-R2-07 · S4 · Copy · Top bar says “1 stars”
- **Expected:** Singular “1 star”.
- **Observed:** After the first star, Home and Map read “★ 1 stars”.
- **Repro:** Clear Porch Light with any 1★ result → Map/Home → read the star chip.
- **Evidence:** [r2-24-map-one-star.png](shots/newcomer/r2-24-map-one-star.png)
- **Confidence:** high.

### N-R2-08 · S4 · Map card stars · Leftmost slot still fills for a NOC-dark-only 1★
- **Expected:** Map cards either use the result/HUD condition slots or clearly read as count-only.
- **Observed:** The Porch Light card after a NOC-dark-only 1★ shows `★☆☆` (leftmost filled), while the result/HUD light the **middle** NOC slot. The Map has no condition legend.
- **Repro:** 1) Earn 1★ with only the NOC dark (1× four-squad burst). 2) Return to the Map. 3) Compare card vs result.
- **Evidence:** [r2-24-map-one-star.png](shots/newcomer/r2-24-map-one-star.png) vs [r2-23-rush-result-settled.png](shots/newcomer/r2-23-rush-result-settled.png)
- **Confidence:** high on the mismatch; **needs confirmation** whether Map cards are intentionally count-only.

### N-R2-09 · S4 · Combat feedback · Jam detection is sim-time, so a 4× burst that feels rushed is treated as paced
- **Expected:** Behaviour should match the lesson at every speed, or the copy should explain that speed changes the required wall-clock spacing.
- **Observed:** Four clicks in ~0.3 s at **1×** clump into one sim tick → 1★ and a jam toast. The same four clicks at **4×** span ~12 sim ticks → treated as paced, no toast, **3★**. The heuristic is internally consistent but speed-sensitive.
- **Repro:** Start Porch Light, Start now; click the border 4× in ~0.3 s at 1× (jam) and again at 4× (no jam).
- **Evidence:** [newcomer-journey.log](reports/newcomer-journey.log), [newcomer-exit-jam.log](reports/newcomer-exit-jam.log); [r2-13-paced-result.png](shots/newcomer/r2-13-paced-result.png)
- **Confidence:** medium — likely intended sim-time semantics; needs a design call, not necessarily a code change.

**No S1 or S2 new issue was found.**

---

## Known-open S4s re-confirmed (not new)

These are already listed in `playtest/FIXES.md`; round 2 re-measured them and did **not** count them as new:

- Home at 1280×720: Upgrade CTA is fixed, but the left column still scroll-clips the “Core 2 adds” list (`clientHeight 490` vs `scrollHeight 656`). Campaigner, accessibility, art director independently.
- Map at 1280×720: cards scroll under the floating credits/stars chips, which have no backing.
- The two overnight raids can still end with identical outcomes (2★ / 64.5% dark) despite different borders/tactics.
- Fortress scout: the south “FAIL-OPEN” label overlaps the NOC label and DNS icon.
- Editor default framing hides the lot edge; “Outside the lot” is only reachable after zooming out.
- Map logo still navigates to the landing page rather than Home (design call).
- “Watch the replay” and “Simulate a night” remain tightly spaced on Home.

---

## Remaining top 5 to fix next

1. **Help modal height (regression).** Cap at `100vh − 48px`, internal scroll body, sticky “Got it” footer; verify 1280×720 and 1440×900. This is the only new regression and it hits the declared minimum.
2. **“Start now” focus handoff.** Move focus to the first Border Router (or Pause) when the scout button unmounts; otherwise keyboard players are pushed backwards in the tab order.
3. **Result “Try next” logic.** Base the hint on unsent army and the actual star gap (“you needed 18% more; send the last four pings after 1:10”), not a generic “keep coming” after the army is spent.
4. **Home hierarchy remainder (C15) + 1280 clipping.** Scale the home camera / bleed the network; make the left column fit or clearly scroll. This is the last visible desktop hierarchy gap.
5. **Postmortem cascade attribution (N-R2-03) and result toast cleanup (N-R2-05).** Name the final breach that caused the blackout, state the missing star condition, and clear/collapse toasts when the result opens.

Deferred by scope: editor keyboard placement (A1 remainder), D1 mobile layouts, D9 zoom editor.

---

## Verdict

**What improved:** This is a large, real improvement. Every S2 issue from round 1 is fixed on the normal path, including the ones that mattered most: modal ownership (B1/B2), raid exit honesty (B3), star semantics (B4), jam teaching (B5), scouting/traceroute (B6), Core 3 discoverability (B7), overnight story (B8), corrupt saves (B9), zoom HUD (B10) and the accessible board (B11). Keyboard-only can now complete a raid at 3★. The result screen, Map star language, editor ghost/fit, raid controls and landing hierarchy all verify visually, not just in code.

**What didn't:** the headline Home network is still a small diagram (C15 partial); mobile Home/Editor remain structurally unshipped (D1, out of scope); the 200% editor canvas is still 152 px (D9, deferred). The new Help layout overshot its container and now hides its close action at 1280×720. The remaining result-copy issues are about *what the postmortem says*, not whether the flow works.

**Ready for another human playtest?** **Yes, at 1440×900** — no S1/S2 remains and the core loop, economy, modals and raid feedback hold up. Fix the Help height first if the session includes 1280×720 or an accessibility pass, since that is the one confirmed regression at the declared minimum.
