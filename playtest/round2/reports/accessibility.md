# Persona — Accessibility · Round 2

## What I played

Seeded **returning Core 1** player (`seed: true`, AS random, 150 credits, 0 stars), fresh Chromium context per scenario, dev server `http://localhost:5199`. No game source or round-1 artifacts were modified.

- **Keyboard-only journey at 1440×900:** Home → Help (`?` button, Tab trap, Escape) → editor (Tab) → Home → Map → Porch Light card → ArmyBuilder (Tab trap, Escape, restore) → Start raid → Enter to start early → **Tab to the DOM Border Router, Enter to deploy 4 squads** → 3★ result → Tab to **Back to the Map** → Map. The final run reached **3★ / 100% dark / “Total blackout”** with zero pointer interaction; speed was raised with the `F` hotkey (1×→4×) only to fit the test window.
- **Declared minimum 1280×720:** Home upgrade CTA and raid layout measured.
- **200% zoom proxy 720×450:** Home/editor/raid scout/attack; HUD content/rects measured at **720×450, 960×600, 1100×700, 1180×720, 1280×720, 1440×900**.
- **Reduced motion:** two contexts (`reduce` and `no-preference`), a **busy paused raid** (20 units on the board, 2 saturated links) with the DOM chrome hidden, canvas screenshotted 3× at 0.8 s intervals and byte-compared.
- **Aria:** `body.ariaSnapshot()` saved for Home, Map, editor, raid scout, and the final result.
- **Out-of-scope regression:** 390×844 and 768×1024 Home layout/overflow only.

Artifacts: `playtest/round2/shots/accessibility/`, `playtest/round2/runs/accessibility/` (JSON, aria YAML, scripts). Scripts: `keyboard-focus.mjs`, `reflow-motion.mjs`, `raid-motion.mjs`, `motion-busy.mjs`.

**Shortcuts disclosed:** the keyboard raid was played with real keys (no `autoPlayRaid`); layout viewports used mouse `startCampaignRaid` (only layout is judged); motion tests paused the raid with the Pause button after mouse deploys; mobile was seeded and screenshotted, not touch-tested.

---

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **A1** — Tab swallowed in editor; no canvas keyboard model; raid borders unfocusable | **Partially fixed** | `runs/accessibility/keyboard-focus.json` → `editor.tabs`, `raid.*`; `runs/accessibility/raid-motion.json` → `keyboardResult`, `keyboardFinal`; `shots/accessibility/r2-editor-keyboard.png`, `r2-raid-scout-keyboard.png`, `r2-result-keyboard-3star.png` | **Agreed scope met.** Editor entry focuses `MAIN`; 9 consecutive Tabs moved Select → Cable → NOC → Border Router → Router → Firewall → IDS → Rate Limiter → Customer Hub (never BODY). A full Porch Light raid was completed Home→Map→army→raid→**3★**→Map with Tab/Enter only: scout h1 → Enter to attack → 2 Tabs to “Border Router 2 · left” → Enter ×4 → result “Total blackout” (h2 focused) → 3 Tabs to “Back to the Map” → Enter → Map h1. Canvas **placement/move/link remains pointer-only** (explicitly deferred in `FIXES.md`), so the issue as originally filed is not 100% closed. |
| **B1** — ArmyBuilder no focus move/trap/restore; Escape navigates behind; result unfocused | **Fixed** | `keyboard-focus.json` → `army.*`, `result` in `raid-motion.json`; `shots/accessibility/r2-army-focus.png` | Opening the card focuses **“Fewer Ping Flood”** inside the dialog. **25/25 Tabs stayed inside** (`allInside:true`, `escapedTo:[]`). Escape left `screen:"map"`, dialog closed, focus restored to the **Porch Light card**. Result dialog focused its **h2** (`aria-modal`, “Total blackout”); tab path was Save replay → Attack again → Back to the Map. |
| **B10** — 200% zoom raid HUD 840–850 px wide at x≈−60, clipping timer/conditions | **Fixed** | `reflow-motion.json` → `hud`; `shots/accessibility/r2-raid-scout-720x450.png`, `r2-raid-attack-720x450.png` | At **720×450** `.hud-top` is now `x=8, w=704` (inside the viewport) and wraps to `h=84.5`; timer `x=310.5`, star chips right edge `535.4`, brand right edge `142.9`, Help `x=652` — all content clear of both chrome items and fully visible. Same at 960×600, 1100×700; centred/no overlap at 1180×720, 1280×720, 1440×900. `.hud-bottom` bottom is `442` at 720×450 (inside). Caveat: below 1100 px the HUD’s **background panel** spans behind the brand/“?” (padding reserves their space); the chrome paints above it and remains readable, so the content-overlap defect is fixed. |
| **B11** — Canvas had no role/label/text alternative; Border Routers unnamed pixels | **Fixed** | `aria-home.yml`, `aria-editor.yml`, `aria-raid-scout.yml`, `aria-result-keyboard-final.yml`; `keyboard-focus.json` → `home.canvas`, `editor.canvas`, `raid.aria*` | Every interactive board canvas is now `role="img"` with a live text alternative, e.g. Home: *“Your network: 7 buildings (1 NOC, 2 Border Routers…), 6 cables. 2 weak cables have no backup path.”* In a raid it reads *“Defending network: … 0 of 6 dark…”*, and after the run it updated to *“6 of 6 dark, 100% of the network dark.”* A DOM `group "Preview from a Border Router"` / `"Send to a Border Router"` exposes real buttons (`Border Router 2 · left`); those are what the keyboard run used. |
| **C13** — Every screen change dropped focus to body; Help did not trap/restore | **Fixed** | `keyboard-focus.json` → screen focus fields + `help.*` | Focus after transitions: Home **h1 “Core 1 Home Lab”**, Map **h1 “The Map”**, Raid **sr-only h1 “Raid: 1. Porch Light”**, Result **h2 “Total blackout”**, back to Map **h1**. Editor has no h1, so it focused **`MAIN`** (documented fallback). Help: opened from its `?` button, focused **Got it**, 4/4 Tabs stayed inside, Escape closed it and restored focus to the **“Help and controls” button**. |
| **C14** — Upgrade CTA bottom 726 px in a 720 px viewport | **Fixed** | `reflow-motion.json` → `cta1280`; `shots/accessibility/r2-home-1280x720.png` | At 1280×720 the **Upgrade to Core 2** button rect is `y=347.5, bottom=390.5` and `visibleInViewport:true`. |
| **D8** — Map heading name “Home LabYou are here”; labelled status div no role; raid main no heading | **Fixed** | `aria-map.yml`, `aria-home.yml`, `aria-raid-scout.yml` | Map snapshot: `heading "The Map" [level=1]`, then `region "Home Lab"` → `heading "Home Lab"` and a separate `paragraph: You are here` (no badge text merged into the heading). Home status is `group "Network status"`. Raid snapshot has `heading "Raid: 1. Porch Light" [level=1]`. |
| **D9** — 200% zoom editor canvas 152 px wide | **Not fixed** | `reflow-motion.json` → `editor720`; `shots/accessibility/r2-editor-720x450.png` | Unchanged at 720×450: canvas `x=272, w=152, h=378`; left panel 272 px, right panel 296 px, stage exactly 152 px. `scrollWidth=720` (no overflow). Deferred per D13/`FIXES.md`; measured and noted only. |
| **D10** — Reduced motion: CSS honours it but Pixi still draws ambient glow/particles | **Fixed** | `runs/accessibility/motion-busy.json`; `shots/accessibility/r2-motion-busy-reduce.png`, `r2-motion-busy-no-preference.png` | Busy paused raid (tick 32, 20 units, 2 saturated links), DOM chrome hidden. **reduce:** 3 screenshots byte-identical, `diffBytes01=0`, `diffBytes12=0`. **no-preference:** all 3 hashes differ (sizes 78,437 / 86,536 / 75,070). `stage.reducedMotion` tracked `matchMedia` correctly in both contexts. A *quiet* paused raid is static under both settings (the pulse only paints active/flicker/saturated elements), so the busy raid is the discriminating check. |

---

## New findings

### F-A11Y2-01 · S3 · Keyboard / raid · “Start now” unmounts and drops focus to `<body>`; the next Tab skips the payload and Border Router list
- **Expected:** When scouting ends, focus moves to a stable attack-phase control (payload tray or the first Border Router), or “Start now” remains as a disabled control, so the keyboard sequence continues in place.
- **Observed:** Tab order before activation is **Ping Flood ×4 → Border Router 2 · left → Start now**. Pressing Enter on “Start now” starts the attack, the button unmounts, and **`document.activeElement` becomes `BODY`** (`inMain:false`). The next Tab lands on **Pause**, because sequential focus resumes after the removed button’s DOM position; the payload and Border Router buttons are skipped. A keyboard-only player who starts via the visible button must Shift+Tab twice to reach the border they need. (Starting via the global Enter hotkey with focus on the raid h1 avoids this, which is how the verified 3★ run started.)
- **Repro:** 1) Seed Core 1 → Map → Porch Light → Start raid. 2) Tab three times to **Start now**. 3) Press Enter. 4) Inspect `document.activeElement` (BODY); press Tab (Pause).
- **Evidence:** `runs/accessibility/reflow-motion.json` → `startNowFocus` (`before`, `after.tag:"BODY"`, `nextTab:"Pause Space"`); `shots/accessibility/r2-raid-attack-720x450.png` shows the attack HUD that replaces the button. High confidence (deterministic DOM measurement).
- **WCAG:** 2.4.3 Focus Order (A), 2.4.7 Focus Visible (AA — focus disappears entirely).

### F-A11Y2-02 · S4 · Home at 1280×720 · CTA is fixed, but the inner column still scroll-clips the Core 2 unlock list
- **Expected:** At the declared minimum, the progression panel either fits or the hidden continuation is clearly cued; keyboard focus can reach the scrollable panel.
- **Observed:** The Upgrade CTA is now visible (`bottom=390.5`), but `.home-core` still has `clientHeight=490` vs `scrollHeight=656` at 1280×720, so the **“Core 2 adds” unlock rows below the CTA are cut off** and require scrolling inside a nested panel with no visible scrollbar cue in the screenshot. This is already listed as an open S3 in `FIXES.md` (“Home’s left column clips”); recorded here as the round-2 measurement. It is not a blocker (the panel itself is a keyboard-focusable scroll container and the CTA is reachable).
- **Repro:** Seed Core 1 at 1280×720 → Home → inspect the left column; compare CTA rect and panel `scrollHeight`.
- **Evidence:** `runs/accessibility/reflow-motion.json` → `cta1280.panel`; `shots/accessibility/r2-home-1280x720.png`.
- **WCAG:** 1.4.10 Reflow (AA, advisory at the declared minimum); no direct SC for a nested scroll cue.
- **Confidence:** high (measurement); impact low.

No S1 or S2 findings this round.

---

## What worked

- **The full keyboard loop now exists end-to-end.** Home → Map → ArmyBuilder → scout → attack → deploy → 3★ result → Map with Tab/Enter only. The DOM Border Router buttons keep focus across re-renders (`focusHeldOnBorder:true` for all four deploys), and Enter deploys exactly one squad.
- **Editor Tab is genuinely fixed.** Nine Tabs traversed Select, Cable, every unlocked palette item; no swallowed Tab, no BODY stop. The T hotkey remains separate for copper/fibre.
- **One modal manager is doing its job.** ArmyBuilder, Help, Abandon-confirm and Result all move focus in, trap Tab, close only the top layer on Escape, and restore the trigger. ArmyBuilder passed **25/25** Tabs inside.
- **Screen changes are announced by focus.** Home, Map, raid and result each move focus to a heading (`MAIN` only where the editor has no h1), and returning from the result focuses “The Map”.
- **The canvas is now describable and live.** `role="img"` labels list buildings, cables, weak cables and outage; the raid label updated from 0/6 to 6/6 dark at the result. The Map’s decorative `NetArt` remains correctly `aria-hidden`.
- **The zoom fix is real at every claimed width.** The HUD wraps instead of clipping at 720×450 and 960×600; timer, outage, all three star conditions and the whole bottom panel fit on-screen. Brand and “?” remain visible.
- **Reduced motion now stops the Pixi decoration.** A busy paused board is pixel-identical over 1.6 s under `reduce`, while the same board changes under `no-preference`.
- **No console, page or failed-request errors** appeared in any scenario.

## Console & network errors

None. Every context reported “No console errors, page errors, or failed requests were captured.” — keyboard/aria run, six reflow raids, editor at 720×450, both motion contexts, the Start-now test, and the phone/tablet Home checks. (`reflow-motion.json.errors`, `keyboard-focus.json.errors`, `raid-motion.json.keyboardErrors`, `motion-busy.json.*.errors`.)

## Limits

- **Screen-reader evidence is Playwright `ariaSnapshot()` + DOM focus inspection, not a real AT** (VoiceOver/NVDA). Names, roles, order and focus are verified; announcement timing/verbosity are not.
- **200% zoom is a 720×450 viewport proxy**, not DevTools page zoom. Reflow is equivalent in CSS pixels; browser zoom may also change the Pixi renderer’s backing resolution.
- **Only Core 1 was exercised** (Porch Light), plus the editor at Core 1. Core 2–5 dialogs (firewall rules, fail open/closed, Amplifier, Fortress) were not keyboard-tested; they share the same modal manager but their own controls are unverified.
- **Keyboard editing of the board** (placing/moving/linking/deleting at a tile) is still pointer-only; it was not attempted beyond Tab traversal because it is the deferred remainder of A1/D9.
- **B10 box-vs-content caveat:** below 1100 px the HUD’s translucent background rectangle spans the full width behind the topbar; brand and “?” paint above it. I verified content edges and the screenshot, not compositing at every fractional zoom level.
- **Canvas pixels were compared only for motion.** Text drawn inside Pixi (labels, costs) has no DOM, so its contrast remains unaudited; round-1 text contrast was not re-measured.
- **Mobile/tablet** checks are Home-only measurement/screenshots (390×844: Help still at `x=518` off-screen, `.home-go` at `x=-195`, `scrollWidth=390`; 768×1024 fits). They remain out of D13 scope.
- **Forced-colors/Windows High Contrast, OS cursor size, and real switch access** were not tested.
- The keyboard raid used `F` to reach 4× and real Tab/Enter only for control; no `autoPlayRaid` was used.

---

## Round-2 counts

| Status | Count |
|---|---|
| Fixed | 7 (B1, B10, B11, C13, C14, D8, D10) |
| Partially fixed | 1 (A1 — agreed scope met; editor board placement still pointer-only/deferred) |
| Not fixed | 1 (D9 — deferred, still 152×378 at 720×450) |
| Regressed | 0 |
| Not retested | 0 |

**New issues:** 1 S3 (focus lost when “Start now” unmounts), 1 S4 (Home unlock list still clipped at 1280×720).
