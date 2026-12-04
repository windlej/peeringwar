# Peering War — M0.5 playtest critique

**Build:** M0.5 progression prototype, dev server at `localhost:5199` · **Date:** 2026-12-03
**Method:** six Playwright persona agents (newcomer, campaigner, tactician, breaker, accessibility,
art director) in isolated browser contexts. 173 screenshots, ~50 raw findings. The agents made no
gameplay changes; the only source edit is a dev-only camera helper for canvas clicks.
**Scope:** desktop 1440×900 and the declared minimum 1280×720 (`STATUS.md` D13). Phone/tablet
results are recorded but marked out of scope.

Raw reports: [`reports/`](reports/) · screenshots: [`shots/`](shots/) · harness: [`lib.mjs`](lib.mjs) · rerun: [`SWARM.md`](SWARM.md)

---

## Verdict

No blocker was found on the normal mouse-and-keyboard path. The economy, undo, sim determinism,
and render loop held up under adversarial input; no console or network errors appeared outside
deliberately malformed saves. The problems are concentrated in **what the game tells the player**
after a raid and in **modal/exit state**, not in the core simulation.

The five things most worth fixing, in order:

1. **Own the modal layer.** Escape currently navigates the screen behind an open dialog, Help
   cannot be closed during a raid, and raid shortcuts leak through overlays.
2. **Fix the teaching loop.** The star row shows the wrong condition, a failed rush is not
   diagnosed, the scout overlay has no legend, and the postmortem ignores the defense that did
   the work.
3. **Make Core 3's intended plans discoverable.** Star/Maze are not softlocked — the deterministic
   campaign tests still clear them at 2★ — but a reasonable player can go 0-for-7 because the
   required mixed army and pacing are not surfaced.
4. **Give the Overnight aftermath a coherent story.** "Hit for 65%" sits beside "100% Lights on",
   and "Fix my network" opens an editor that says there is nothing to fix.
5. **Make costs and rates visible before commitment.** The Core upgrade price is hidden until the
   star gate is met; the 15% repeat rate and the storage-cap overflow are invisible until you do
   the arithmetic.

**Cheap wins:** show the upgrade cost while blocked; confirm or hide "Back to the Map" during an
attack; render stars by condition rather than count; reuse the editor's route legend in raid
scout; add an error boundary and clamp loaded profiles.

---

## Severity key

| Severity | Meaning |
|---|---|
| **S1** | Blocks an entire user group or normal-path progression. |
| **S2** | Major: loses work, breaks a flow, or materially misleads. |
| **S3** | Friction: noticeable, recoverable, worth scheduling. |
| **S4** | Polish / opportunity / out of declared scope. |

Counts after dedupe: **1 S1 · 11 S2 · 18 S3 · 10 S4**.

> The single S1 is an accessibility exclusion (keyboard-only), not a blocker for the declared
> mouse+keyboard target. If keyboard-only support is out of scope, treat A1 as S2.

---

## Issue list

### S1 — accessibility

| ID | Area | Finding | Evidence | Status |
|---|---|---|---|---|
| **A1** | Keyboard | The game cannot be completed without a pointer: Tab is swallowed in the editor, the canvas has no focus model, and a raid's Border Routers are unfocusable pixels. | [a11y F-01/F-02](reports/accessibility.md), `shots/accessibility/editor-1440.png`, `raid-scout-1440.png` | Confirmed; source `App.tsx:147`, `Stage` canvas `tabIndex=-1` |

**A1 detail.** Entering the editor leaves focus on `document.body`; the editor key handler calls
`preventDefault()` on every Tab (`App.tsx:147-151`), so focus never leaves the body. Number keys
only change the tool — there is no key to place, move, link, select, or open Checks. In a raid,
keyboard can pick a payload, start/pause/speed/end, but cannot select a border or deploy. This is
a hard exclusion for keyboard-only and switch users. The declared D13 target assumes a mouse, so
this is an S2 for the shipped input model and an S1 for accessibility. Fix: either expose a DOM
border list + keyboard placement cursor, or scope the claim explicitly and add an "accessible
mode" backlog item.

### S2 — major

| ID | Area | Finding | Evidence | Status |
|---|---|---|---|---|
| **B1** | Modals/focus | Escape on the Map changes the screen to Home **behind** the open ArmyBuilder; focus stays on the card behind the dialog; the result dialog never receives focus and background controls come first in tab order. | [breaker F-02](reports/breaker.md), [a11y F-03/F-05](reports/accessibility.md), `shots/breaker/13-army-after-escape.png` | Confirmed; source `App.tsx:46`, `EditorPanels.tsx:333` |
| **B2** | Modals/keys | Help over a raid cannot be closed with Escape; Space still pauses the raid behind it, and Escape over the result exits to the Map while Help stays open. | [breaker F-01](reports/breaker.md), `shots/breaker/14-help-over-raid.png` | Confirmed; `Help.tsx` effect re-binds on every inline `onClose` |
| **B3** | Raid exit | "Back to the Map" during a live attack silently discards the run (no confirm, no result); reloading mid-raid silently abandons it. | [newcomer F-02](reports/newcomer.md), [breaker F-06](reports/breaker.md), `shots/newcomer/17-back-to-map-midraid.png` | Confirmed; `game.ts:677` |
| **B4** | Scoring UI | The result/HUD fills the **leftmost** star for a 1★ result even when the earned condition is "NOC dark" (the second chip). At 48% dark this reads as a half-dark star. | [newcomer F-05](reports/newcomer.md), `shots/newcomer/13-result.png` | Confirmed; `RaidPanels.tsx:14-20` fills by count |
| **B5** | Combat feedback | A single ping squad puts 2,500 load on a 2,000-capacity copper cable, so "Cable flooded" fires on the intended one-at-a-time pace; a rushed loss is reported as "time ran out" without naming the jam. | [newcomer F-03](reports/newcomer.md), [tactician F-01](reports/tactician.md), `shots/newcomer/11-rush-entry.png` | Confirmed behavior; intent of squad-granular saturation **needs confirmation** |
| **B6** | Scouting | Raid scout draws up to three payload paths with no legend or target list, unlike the editor's Route Preview; Traceroute leaves the previous border's overlay on screen and scouting overlays go stale in attack. | [tactician F-03/F-04](reports/tactician.md), `shots/tactician/a-03-scout-border-2.png`, `a-04-traceroute-west.png` | Confirmed |
| **B7** | Difficulty/teaching | Core 3's intended plans are not discoverable: seven attempts (including mixed SYN/amp plans) on Star/Maze earned 0★. **Not a softlock** — `campaign.test.ts` still clears Star/Maze at 2★ with the known mixed army/timing. | [tactician F-02/F-07](reports/tactician.md), `packages/sim/test/campaign.test.ts` | Confirmed as UX problem; sim verified 2★ |
| **B8** | Overnight | "Your network was hit · 65% dark" sits beside "100% Lights on" and fully lit art; "Fix my network" opens an editor whose Checks says "No problems to fix." | [campaigner F-01/F-03](reports/campaigner.md), `shots/campaigner/20-overnight-home.png`, `23-fix-my-network.png` | Confirmed; SPOF warnings intentionally hidden before Core 3 |
| **B9** | Resilience | Impossible profile values white-screen the app with no error boundary: `core:0` crashes on `undefined.payloads`; `best.porch=1e9` crashes ArmyBuilder on `'★'.repeat(1e9)`. | [breaker F-04](reports/breaker.md), `shots/breaker/22-seed-core0.png`, `25-seed-best-1e9.png` | Confirmed; only via edited/corrupt saves |
| **B10** | Zoom | At 200% zoom (720×450) the raid HUD is 840–850 px wide at x≈−60, clipping the timer and star conditions with no horizontal scroll. | [a11y F-06](reports/accessibility.md), `shots/accessibility/raid-720x450-zoom200.png` | Confirmed |
| **B11** | Screen reader | The interactive network canvas has no role, label, or text alternative on Home, in the editor, or in a raid; Border Routers are unnamed pixels and no DOM topology exists. | [a11y F-04](reports/accessibility.md), `aria-*.yml` | Confirmed |

**B1 detail.** The global Escape handler is screen-based, not dialog-based
(`App.tsx:46`). The ArmyBuilder has `aria-modal="true"` but no focus trap, no Escape handler, and
no focus restore. Opening it leaves focus on the trigger behind the overlay; Tab reaches the page
behind before the dialog. Fix: one modal manager — Escape closes the top layer, focus moves in on
open and returns to the trigger on close, and background shortcuts are suspended.

**B2 detail.** Help's Escape listener is torn down/re-added on every render because `onClose` is an
inline function (`Help.tsx:7-12`), while the global raid handler keeps running. Fix: handle Escape
once at the top of the global key handler when any modal is open, and stop dispatching raid keys.

**B3 detail.** `exitRaid()` immediately sets `raid = null` and navigates. During `attack` it should
confirm ("Abandon this raid?") or route through surrender + result. Reload mid-raid can stay a
loss, but it should say so rather than reappear on Home silently.

**B4 detail.** `Stars` renders `[0,1,2].map(i => i < count)`, but star conditions are independent
(sev1/sev2/sev3). A 1★ result from "NOC dark" lights the first slot. Fix: render each slot from its
condition (`sev3`, `sev2`, `sev1`) or label the earned slot.

**B5 detail.** Balance is `ping.squad=5`, `ping.loadTraversing=500`, copper capacity 2,000. One
squad = 2,500 load. The link saturates briefly even on a perfect pace, firing a red "flooded"
toast that contradicts "send squads one at a time". Fix either the load/capacity relationship or
the wording: "Entry cable saturated — wait for it to clear" and only escalate to failure when it
persists. Then make the loss postmortem say "your squads overlapped on the entry cable."

**B6 detail.** The editor already has the right legend
("Ping (nearest service) → building 30 / SYN → building 20 / Amp → cable 115"). Reuse it in raid
scout, clear prior previews when Traceroute arms, and recompute or hide scout overlays once the
attack starts.

**B7 detail.** The known Star plan is `ping 6, syn 3, amp 2`, SYN/amp at tick 0, pings from tick
60 every 10 ticks at border 4; Maze is `ping 6, amp 4`. The ArmyBuilder defaults to all pings and
the hints are easy to miss. Fix: preselect the lesson army when a campaign network opens, show a
"known opening" line, and add a 1★ partial-reward/feedback path so a 35% attempt teaches instead
of paying nothing. This is a communication fix, not a rebalance.

**B8 detail.** The overnight damage is real in the replay but the Home map is restored, and no copy
says "repaired by morning." Add one line ("Back online by morning · 65% was dark") and make "Fix my
network" open the editor with the relevant weak cable/building highlighted, or replace it with a
concrete suggestion. Before Core 3, SPOF warnings are deliberately filtered (`EditorPanels.tsx:164`),
so the editor genuinely has nothing to show — the button should not promise a diagnosis it cannot
give.

**B9 detail.** `loadProfile()` accepts any `v:1` object and no boundary exists around the app.
Clamp `core` to 1–5, stars to 0–3, credits to a finite non-negative number, and add a top-level
error boundary that offers "reset save" rather than a blank page.

**B10 detail.** The HUD uses a fixed-width centered row. At 200% zoom the left phase/timer and the
rightmost condition are unreachable. Reflow into two rows or allow the HUD to shrink/wrap.

**B11 detail.** `.stage canvas` is `tabIndex=-1`, `role:null`, `aria-label:null`. It does not appear
in the accessibility tree, and there is no DOM list of buildings, cables, or Border Routers. The
decorative Map canvases are correctly `aria-hidden="true"`, which makes the omission on the
interactive board more confusing. Fix in the same pass as A1: expose the topology as structured
content and label the board.

### S3 — friction

| ID | Area | Finding | Recommendation | Evidence |
|---|---|---|---|---|
| **C1** | Postmortem | Root cause names a destroyed firewall/IDS while ignoring the Rate Limiter with 42 kills; per-payload/per-defense damage is recorded but hidden; no "what to try next". | Include the top damage/kill source and one next-step hint; show damage, not only kills. | [tactician F-05/F-06](reports/tactician.md) |
| **C2** | Progression | Core upgrade cost appears only after the star gate is met, so players can't budget. | Always show `5★ + ₵250`; change "Earn 5 more stars" to remaining. | [campaigner F-05](reports/campaigner.md), `Home.tsx:50` |
| **C3** | Overnight | Raids from a 10-hour absence are stamped "1 min ago"/"2 min ago"; two raids are near-clones (same border/tactic/outage). | Stamp `at` from the absence window; vary seed/tactic. | [campaigner F-02/F-04](reports/campaigner.md), `game.ts:266` |
| **C4** | Raid feedback | Toasts say "Cable 100 flooded" / "Routing changed around 1 cable" repeatedly; internal IDs don't map to the named result language. | Name endpoints; debounce/dedupe. | [newcomer F-04](reports/newcomer.md) |
| **C5** | Help | Help covers routing/darkness/hotkeys but not credits, revenue/storage, Overnight, replays, or weak cables. | Add a short economy/defense section or link to How to Play. | [newcomer F-06](reports/newcomer.md) |
| **C6** | Economy | Repeat clears pay 15% but say only "repeat clear"; the ₵150 cap fills in ~4.7 h and overflow is silently lost. | State the repeat rate; warn when storage is full or show projected loss. | [campaigner F-07/F-08](reports/campaigner.md) |
| **C7** | Difficulty | A paced Two Doors/Night Watch run landed 2★ at 83%/59%; 3★ may require near-tick-perfect spacing. | Verify with exact-tick inputs; widen the 3★ window or explain timing in the result. | [campaigner F-09](reports/campaigner.md) — **needs confirmation** |
| **C8** | Editor | Overlap/out-of-bounds placements fail silently; the only NOC can be sold in one click with no confirmation. | Toast the refusal reason; confirm NOC deletion or offer undo prominently. | [breaker F-07](reports/breaker.md) |
| **C9** | Storage | Corrupt JSON silently resets to a fresh Core 1 / ₵150 profile and overwrites the bad save. | Detect and warn before overwriting; offer export/reset. | [breaker F-05](reports/breaker.md) |
| **C10** | Result UI | Result modal leaves the live payload tray and a second "Back to the Map" active; payout is a 12 px line and star animation is absent. | Disable/hide HUD when ended; one exit; promote payout and animate stars. | [campaigner F-10](reports/campaigner.md), [artdirector F-07](reports/artdirector.md) |
| **C11** | Defense framing | Test-attack on your own network is still attacker-voiced ("Your swarm flooded…") and has no "Fix my network" action. | Switch to defender voice and offer the editor action. | [tactician F-08](reports/tactician.md) |
| **C12** | Core 5 teaching | Fortress/Fail Open show every gate as "RULES ?"; one Traceroute can reveal at most one, so the defining fail-mode lesson is unreadable. | Reveal fail mode on the gate label in scout, or grant enough traces. | [tactician F-09](reports/tactician.md) |
| **C13** | Navigation/focus | Every screen change drops focus to `body`; Help lets Tab escape to the background and does not restore focus to the trigger. | Focus the new `h1`/main on navigation; trap and restore modal focus. | [a11y F-08/F-09](reports/accessibility.md) |
| **C14** | 1280×720 | The Upgrade CTA bottom is 726 px in a 720 px viewport, inside an unscrolled inner panel. | Reduce panel height or make the CTA sticky. | [a11y F-10](reports/accessibility.md) |
| **C15** | Home hierarchy | "Core 3" at 84 px is the hero; the network is a small diagram in a dead centre; status and Attack are 500 px apart. | Make the network the hero; demote Core to context. | [artdirector F-04](reports/artdirector.md), `shots/artdirector/home.png` |
| **C16** | Map legibility | Empty stars are ~1.5:1 and nearly invisible; locked cards have no lock glyph or per-card reason. | Outline empty stars; add lock badge + "Unlocks at Core N". | [artdirector F-05](reports/artdirector.md), `shots/artdirector/map.png` |
| **C17** | Editor craft | Grid is nearly invisible, the network occupies ~30% of the canvas, and the invalid ghost is a flat red block with no reason. | Raise grid contrast, auto-fit, outline the footprint, label "Overlaps NOC". | [artdirector F-08](reports/artdirector.md), `shots/artdirector/editor-ghost.png` |
| **C18** | Raid controls | Two payload pickers 40 px apart; "End raid" is styled like Pause and sits 8 px from Traceroute; scouting shows the raid clock (1:30) beside "Start now". | Remove the duplicate hotkey row; make End raid a separated danger action; label scout as "Auto-start in 1:30". | [artdirector F-06](reports/artdirector.md), `shots/tactician/a-03-scout-border-2.png` |

### S4 — polish / out of scope

| ID | Area | Finding | Evidence |
|---|---|---|---|
| **D1** | Mobile | At 390 px Home overlaps its two "next" lines and clips Battle log/Help; the editor's panels squeeze/clip the canvas; the raid HUD loses the timer. **Out of declared D13 scope** — would be S2 if mobile is declared. | [artdirector F-01..03](reports/artdirector.md), [a11y F-11](reports/accessibility.md), `shots/artdirector/m-*.png` |
| **D2** | Contrast | Empty stars 1.52:1, empty pips 1.15:1. Information is duplicated in text/accessible names, so it is polish, not a content loss. | [a11y F-12](reports/accessibility.md), [artdirector F-05](reports/artdirector.md) |
| **D3** | Landing | Four Play CTAs, two filled ones competing in the hero; night→morning fade parks a section in muddy grey; stat row crowds the legend. | [newcomer F-09](reports/newcomer.md), [artdirector F-10/F-11](reports/artdirector.md) |
| **D4** | Map copy | "8 of 9 stars · 5 unlock Core 2" never says whether 5 is total or remaining, and does not change after the gate is passed. | [campaigner F-06](reports/campaigner.md), `MapScreen.tsx:41` |
| **D5** | Auto-Cable | First use on the starter says "nothing to add" because the network is already wired, making the flagship unlock look inert. | [campaigner F-10](reports/campaigner.md) |
| **D6** | Battle log | Rows have no chevron/hover affordance, so the excellent expanded postmortem is discoverable only by guessing. | [artdirector F-12](reports/artdirector.md) |
| **D7** | Help | Shortcut lists are a wall of middot-separated text; key caps and one action per line would scan better. | [artdirector F-09](reports/artdirector.md) |
| **D8** | Semantics | Map heading name becomes "Home LabYou are here"; a labelled status div has no role; raid `main` has no heading. | [a11y F-13](reports/accessibility.md) |
| **D9** | Zoom/editor | At 720×450 the editor canvas is 152 px wide between fixed panels. | [a11y F-07](reports/accessibility.md) |
| **D10** | Motion | CSS honours reduced motion, but the Pixi ticker still draws ambient glow/particles; subtle in screenshots, not fully reviewed. | [a11y limits](reports/accessibility.md) — **needs confirmation** |

---

## Design decisions needed

These are not code bugs; the team should choose and document the intent.

1. **Should the first raid demonstrate routing choice?** Porch Light has one border and one path,
   so the first 10 minutes teach pacing, not "your routing is the maze." If that is deliberate
   sequencing, the landing copy should not promise the twist before Two Doors.
2. **Is a single squad saturating a copper cable intentional?** If yes, "send squads one at a
   time" is the wrong instruction; it should be "wait for the entry cable to clear." If no, adjust
   `ping.loadTraversing` (500×5 vs capacity 2,000) or copper capacity.
3. **Is the NOC a valid "nearest service" for Ping Floods?** On Star every border previews to the
   NOC, which makes Pings look like a single-HP race. If intended, the preview must label the NOC
   target and the lesson must explain that Pings are chip damage while Amplifiers do the cutting.
4. **Does overnight damage persist?** Today the replay says 65% dark and Home says 100% lit. Pick
   one story: repaired by morning (label it) or still damaged (show it and gate income).
5. **Are 15% repeats and the ₵150 cap the intended economy?** If yes, surface them; if no, tune
   them before the next playtest.
6. **Is mobile in scope?** D13 says no. If that changes, the three mobile layouts need real
   breakpoints, not clamping.
7. **Is 3★ meant to require near-tick-perfect pacing?** Two Doors/Night Watch landed 2★ at
   2–5 tick offsets. Decide whether that is mastery or a knife-edge, and communicate it.

---

## What held up

- **Economy and undo are exact.** Repeated buy/sell/upgrade/undo/redo over 10,000 credits showed
  no minting or drift; L2 sale/undo restored level and credits precisely.
- **Rapid input is bounded.** Double-clicking Start raid/Start now/Attack again never duplicated a
  raid or result; 40 rapid border clicks never went negative; key spam left a valid state.
- **Resize hit-testing works.** Border clicks landed correctly at 375×812 and again at 1440×900;
  the canvas re-fits without console/WebGL errors.
- **Determinism holds.** `campaign.test.ts` passes all 15 known plans, including Star/Maze at 2★,
  and the live client uses the same sim.
- **Replay + Battle log are the best teaching tools in the build.** Scrubbing to the first dark
  moment, the "first move / first dark / best defense" summary, and the coaching line are strong.
- **The visual identity is coherent.** Amber-for-yours / cold-for-hostile / dark-for-offline holds
  across landing, HUD, result, and log; text contrast passes (≥7.8:1 sampled) and focus rings are
  visible.
- **Reduced motion is honoured in CSS**, and the Map is the strongest screen for semantics:
  labelled sections, native buttons, full accessible names, decorative canvases hidden.
- **No console, page, or failed-request errors** appeared in normal play across all six personas;
  only the deliberately malformed saves produced page errors.

---

## Method & limits

- Each persona ran in a fresh Chromium context; seeded profiles were used to reach Core 2–5 and
  Overnight states. State shortcuts are disclosed per report.
- Canvas clicks were aimed through the dev-only `window.__pw.stage.nodeScreen/tileScreen` helpers;
  actual play used the real UI. No game source was modified.
- Sim/balance claims were cross-checked against `data/balance/m0.json` and
  `packages/sim/test/campaign.test.ts`; the Core 3 "wall" is a discoverability problem, not a
  softlock.
- Mobile is measured, not touch-tested, and is out of the declared desktop scope.
- Screen-reader evidence uses Playwright `ariaSnapshot`/DOM, not a real AT; announcement timing is
  unverified.
- The 3★ timing finding (C7) needs exact-tick confirmation in the live client; the sim test pins
  it on paper.
- Raw per-persona repro steps and full evidence are in [`reports/`](reports/).
