# M0.5 playtest fixes: status

Branch `fix/playtest-m05`. Source of truth: [`ISSUES.md`](ISSUES.md). Decisions: [`FIX_PROMPT.md`](FIX_PROMPT.md).
Browser verification: [`verify-flow`](reports/verify-flow.md), [`verify-break`](reports/verify-break.md),
[`verify-combat`](reports/verify-combat.md), plus a Wave 4 re-check in `runs/verify-w4/` (`shots/verify-w4/`).
Checks at the end: `npm run typecheck` clean, `npm test` 19 files / 206 tests, `npm run build` OK, smoke OK.

## Status

| ID | Status | Evidence |
|---|---|---|
| A1 | fixed (agreed partial scope) | Editor Tab moves focus (copper/fiber → `T`); a Porch Light raid played Home → Map → army → raid → 3★ → Map with Tab/Enter only via the DOM Border Router list. verify-break |
| B1 | fixed | Army dialog traps focus (25/25 Tabs); Esc closes only the dialog and returns focus to the card; result dialog takes focus. verify-break |
| B2 | fixed | Help over a raid: Space/F inert, Esc closes only Help (attack and result). verify-break |
| B3 | fixed | "Abandon this raid? It counts as a loss." → surrender → result; reload mid-raid shows the abandoned notice once. verify-flow |
| B4 | fixed | 1★ at 48% lights only the "NOC dark" slot. verify-flow `shots/verify-flow/` |
| B5 | fixed (Wave 4) | Single and 1/s paced squads: no jam toast and no overlap in postmortem; a rush toasts "Entry cable jammed: wait for it to clear." once and is named in the postmortem. `shots/verify-w4/b5-*.png`, `runs/verify-w4/01-b5-jam.log` |
| B6 | fixed | Scout legend "Ping → NOC"; Traceroute clears the old overlay; preview gone at attack start. verify-combat |
| B7 | fixed (Wave 4) | Use suggested army + Known opening present; real-time UI runs: Maze 2★ ×2, Star 2★. Jitter sim test `packages/sim/test/openings.test.ts` (Maze ≈99%, Star ≈90% reach 2★). `runs/verify-w4/03-b7-openings.log` |
| B8 | fixed | "Back online by morning · 65% was dark at worst"; Core 1 button reads "Watch the replay". verify-flow |
| B9 | fixed | `core:0` → Core 1; `best.porch=1e9`, `credits:-50` → 3★, ₵0; no white screen. verify-break |
| B10 | fixed (Wave 4) | No overlap with brand or "?" in scout or attack at 720×450, 960×600, 1100, 1180, 1280, 1440. `shots/verify-w4/b10-*.png` |
| B11 | fixed | Canvas `role=img` with live summary on Home/editor/raid; DOM Border Router list in raids. verify-break |
| C1 | fixed | Root cause names the top defense with kills and damage, the overlap when present, and one "Try next". verify-combat |
| C2 | fixed | "5★ + ₵250" always shown with stars remaining. verify-flow |
| C3 | fixed (note) | Raids stamped "4 h ago" / "7 h ago" with different border and tactic; outcomes can still coincide (see new issues). verify-flow |
| C4 | fixed | Cables named by endpoints; each toast shown once. verify-flow |
| C5 | fixed | Help section on credits, storage, 15% repeats, Overnight, replays, weak cables. verify-combat |
| C6 | fixed | "repeat clear · 15% pay" on the Map; "full: income is being lost" on Home. verify-flow |
| C7 | fixed (copy only, no rebalance) | Sim sweep: Two Doors 3★ needs 2 squads per door, left-door spacing 0–36 ticks (37-tick window); Night Watch both doors spaced 21–42 ticks (22-tick window). Not a knife-edge; result shows a pacing tip. `packages/sim/test/pacing-sweep.test.ts` |
| C8 | fixed | Refusals toast "Overlaps the NOC" / "Outside the lot"; only-NOC sell asks to confirm. verify-break |
| C9 | fixed | Corrupt JSON kept at `pw.profile.v1.corrupt-<ts>`, one-time notice, backup survives reload. verify-break |
| C10 | fixed | Result has one exit; tray and HUD buttons hidden; bigger payout; stars animate. verify-flow |
| C11 | fixed | Own-network results in defender voice with "Fix my network". verify-combat |
| C12 | fixed | Scout gate labels show FAIL-OPEN / FAIL-CLOSED; rules hidden. verify-combat |
| C13 | fixed | Focus moves to the new screen's h1/main; Help traps and restores focus. verify-break |
| C14 | fixed | Upgrade CTA bottom at y=413 of 720. verify-flow |
| C15 | **partial** | "Core 3" 84 → 44 px and status beside Attack, but the Home network is still small (313×87 px at 1280×720): its size comes from the renderer's home camera. verify-combat |
| C16 | fixed | Outlined empty stars; lock glyph + "Unlocks at Core N". verify-combat |
| C17 | fixed | Grid visible, editor auto-fits, invalid ghost outlined with reason. verify-combat |
| C18 | fixed | One payload row, separated danger "End raid", "Auto-start in m:ss". verify-combat |
| D2 | fixed | Empty stars 4.72:1. verify-combat |
| D3 | fixed | One filled hero CTA, shorter grey fade. verify-combat |
| D4 | fixed | Map Core copy changes once the gate is met. verify-flow |
| D5 | fixed | "Already fully wired. Auto-Cable fills gaps when you add buildings." verify-flow |
| D6 | fixed | Battle log chevron, hover, `aria-expanded`. verify-combat |
| D7 | fixed | Shortcuts as key caps, one per line. verify-combat |
| D8 | fixed | Map h1 reads "The Map"; raid sr-only h1; labelled divs have roles. verify-break |
| D10 | fixed | Reduced motion: 0 canvas pixels change on a paused raid (7k–45k without). verify-break |

## Regressions and new issues

No regressions. Wave 4 fixed these new findings from verification:

- **S2 (fixed):** the Maze "Known opening", played in real time as written, earned 0★. Rewrote the opening text (data only) and added a jitter sim test.
- **S3 (fixed):** a single paced squad tripped the jam toast; paced openings were flagged "squads overlapped". Now one spacing-based rule (squads under ¼ of the measured entry-cable crossing time) is shared by the toast and the postmortem.
- **S3 (fixed):** the raid HUD at 720×450 (attack) and 960×600 overlapped the brand and "?".
- **S3 (fixed):** the "Fix my network" toast said "Weak cable 102"; it now names the endpoints.
- **S3 (fixed):** Amplifiers showed "0 dmg"; they now show "cut N cables".

Still open, all S4 unless noted:

- **S3:** Porch Light's hint "Wait for the entry cable to clear before the next squad" (decision 2) sits awkwardly with the one-squad-a-second pace that earns 3★. This needs a design call on the wording.
- The jam/overlap threshold (¼ of crossing time) is a heuristic; Porch Light's harm window depends on squad count.
- The two overnight raids can still end with identical outcomes despite different border and tactic.
- "Watch the replay" sits tight against "Simulate a night" on Home; at 1280×720 the "Core 2 adds" list and Home's left column clip, and the Map scrolls under the top chips.
- The editor's default framing hides the lot edge, so "Outside the lot" only shows after zooming out.
- Fortress gate labels overlap other labels; the Map logo links to the landing page.
- Not verified in the browser: the error boundary's crash screen (no seeded save crashes after clamping), NOC confirm → Ctrl+Z, a keyboard raid with several borders, and the result-dialog "repeat clear" line.

## Deferred

- **D1** mobile layouts and **D9** editor at 720×450: out of scope (D13, desktop ≥ 1280×720).
- **Editor keyboard placement** (A1 remainder): in `docs/design/STATUS.md` Next actions.
- **C15 remainder:** enlarge the Home network (renderer home camera: max zoom 2.4, 440 px left margin).
- Known openings exist for all 15 networks (per decision B7, "each campaign network"). Decide whether non-Core 3 networks should keep discovery.
