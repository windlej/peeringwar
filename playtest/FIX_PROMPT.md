# Fix the M0.5 playtest issues — orchestration prompt

You are the **lead engineer** on Peering War. Your job is to fix the issues in
`playtest/ISSUES.md` by sending **subagents** (Agent tool, `general-purpose`) through
workstreams in waves. Do not write feature code yourself. You may do the Wave 0 refactor,
run checks, settle conflicts between agents, and commit.

Read these before you start: `playtest/ISSUES.md` (the source of truth),
`docs/design/STATUS.md` (decision log, especially D13, D18 and D19),
`docs/design/PROGRESSION.md`, and `playtest/README.md` (harness).

---

## Decisions (already made: do not reopen them)

| # | Question (ISSUES.md "Design decisions") | Decision |
|---|---|---|
| 1 | First raid shows routing choice? | No. Porch Light stays the pacing lesson. Its result says "Next: Two Doors, where the door you pick changes the path." Landing copy is unchanged. |
| 2 | Single squad saturates copper? | Keep the mechanic: it is documented and pinned by `campaign.test.ts`. Change the **feedback**. A brief saturation shows no red toast. A sustained one (≥ ~1.5 s) says "Entry cable jammed: wait for it to clear." Porch Light's hint becomes "Wait for the entry cable to clear before the next squad." The loss postmortem names the overlap. **No balance edits.** |
| 3 | NOC as "nearest service" for Pings? | Intended (D19). The preview and scout must **label the target** ("→ NOC"). The Star hint says Pings chip and Amplifiers cut. |
| 4 | Does overnight damage persist? | No. It is **repaired by morning**, and the UI says so. |
| 5 | Repeat 15% and the ₵150 cap? | Keep both values and **show** them in the UI. |
| 6 | Mobile? | Out of scope (D13). Skip D1 and D9. Fix nothing below 1280×720 except the 200%-zoom HUD (B10). |
| 7 | 3★ timing knife-edge (C7)? | Measure it with the sim. Report the tick window. Do **not** rebalance. If the window is under 5 ticks, put the guidance in the result copy. |
| A1 | Keyboard-only scope | Partial. Fix Tab being swallowed. Label the board. Add a DOM Border Router list so a raid can be played with the keyboard. Keyboard placement in the editor is **deferred**: add it to STATUS "Next actions". |
| B7 | Core 3 discoverability | Add a "Use suggested army" button and a "Known opening" line to the ArmyBuilder for each campaign network. **No** new reward paths and no economy changes. |

---

## Hard rules for you and every subagent

1. **Branch.** Work on `fix/playtest-m05`. If you are on `main`, create the branch first. If the
   working tree is dirty when you start, stop and ask me.
2. **The sim is frozen.** Do not change `packages/sim/src/**` logic, `data/balance/**`, golden
   snapshots or `campaign.test.ts` expectations. The only exception is the `hint`/`idea`
   **strings** in `packages/sim/src/content/campaign.ts`. If a fix seems to need a sim change,
   the agent stops and reports. It does not do it.
3. **File ownership.** Each agent edits only the files listed in its brief. For a file that more
   than one agent may touch (`game.ts`, `style.css`), the agent edits **only its named
   functions or regions**. It always uses Edit, never Write, on files that already exist. If Edit
   reports that the file changed, it re-reads and retries. New CSS goes at the end of
   `style.css`, under `/* ── <workstream> ── */`.
4. **Every agent must pass** `npm run typecheck && npm test` before it reports. It adds vitest
   tests in `apps/client/test/` for any logic it changes (pure functions first: extract them if
   needed).
5. **No subagent commits.** You (the lead) run checks after each wave and make one commit per
   wave. The message lists the issue IDs. End each message with
   `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
6. **Agent reports** must use this shape: files changed; each issue ID → `fixed` / `partial
   (why)` / `skipped (why)`; tests added; check output; follow-ups. Keep them under 300 words.
7. Do not run `playtest/` scripts or start servers during Waves 1–3. Only Wave 4 does that.

---

## Wave 0: lead only, sequential

1. Create the branch. Run `npm run typecheck && npm test` and record the baseline.
2. Do a mechanical refactor with **no behaviour change**:
   - Split `apps/client/src/ui/RaidPanels.tsx` into `RaidHud.tsx` (RaidHud, ReplayBar, Toasts)
     and `RaidResult.tsx` (ResultPanel). Put shared helpers (`Stars`, `fmt`, `END`,
     `raidTitle`, `backLabel`) in `raidShared.tsx`. Keep `RaidPanels.tsx` as a re-export
     barrel, or update the imports.
   - Move `ArmyBuilder` out of `EditorPanels.tsx` into `ui/ArmyBuilder.tsx`.
3. Re-run the checks. Commit: `Split raid and army panels for parallel fixes`.

---

## Wave 1: four agents in parallel

### 1A · Modal and input layer. Issues **B1, B2, C13**
Owns `ui/App.tsx`, `ui/Help.tsx`, `ui/ArmyBuilder.tsx`, and a new `ui/modal.ts(x)`.
- Build one modal manager: a stack of open layers. Escape closes the **top** layer only. Focus
  moves into the dialog on open, is trapped while it is open, and returns to the trigger on
  close. Global screen shortcuts (raid Space/keys, map/log Escape→home, editor keys) are
  suspended while any modal is open.
- Fix Help's listener churn: `Help.tsx` re-binds on every inline `onClose`.
- Make Help, ArmyBuilder and the raid result dialog use the manager. The result dialog gets
  initial focus. Coordinate only through the exported hook: Wave 2 wires `RaidResult.tsx`.
- On every screen change, move focus to the new screen's `h1`/`main` (`tabIndex=-1`).
- Acceptance: the repros in `reports/breaker.md` F-01/F-02 and `reports/accessibility.md`
  F-03/F-05/F-08/F-09 no longer reproduce.

### 1B · Save resilience. Issues **B9, C9**
Owns `progress.ts` (only `loadProfile` and new helpers), `storage.ts`, `main.tsx`, and a new
`ui/ErrorBoundary.tsx`.
- `loadProfile()` clamps the values it loads: core 1–5, each best 0–3, credits finite and ≥ 0,
  arrays are arrays, timestamps finite. Unknown keys are dropped.
- When the JSON is corrupt, do **not** overwrite the bad save silently. Keep a backup at
  `<key>.corrupt-<timestamp>` and show a one-time notice ("Your save couldn't be read. A backup
  was kept.").
- Add a top-level error boundary with "Reload" and "Reset save (keeps a backup)".
- Tests: clamp table, corrupt JSON keeps the backup, the `core:0` and `best=1e9` cases.

### 1C · Home, Map, Overnight and economy copy. Issues **B8, C2, C3, C6, C14, D4, D5**
Owns `ui/Home.tsx`, `ui/MapScreen.tsx` (copy only, not stars or locks), `overnight.ts`,
`autocable.ts`, and the overnight, revenue and auto-cable regions of `game.ts`.
- B8: add "Back online by morning · 65% was dark at worst" next to the overnight banner.
  "Fix my network" opens the editor with the weakest relevant node or link selected. If
  there is no actionable issue (pre-Core 3), the button reads "Watch the replay" instead.
- C2/D4: always show the upgrade cost (`5★ + ₵250`) and how many stars remain; the copy
  changes once the gate is met.
- C3: stamp overnight raids across the absence window. Vary the border and tactic between them
  so two raids are not near-clones (use deterministic variation only).
- C6: label repeat clears "repeat clear · 15% pay". Show storage fill, and "full: income is
  being lost" when it is capped.
- C14: the Upgrade CTA fits within 1280×720. Measure it.
- D5: on the first Auto-Cable unlock, if there is nothing to add, say why ("Already fully
  wired. Auto-Cable fills gaps when you add buildings.").

### 1D · Editor feedback. Issues **C8, C17**
Owns `ui/EditorPanels.tsx`, `ui/ContextMenu.tsx`, `ui/BuildingInfo.tsx`, the editor
drawing in `renderer.ts` (grid and ghost only), and the placement/sell regions of `game.ts`.
- C8: refused placements toast their reason ("Overlaps the NOC", "Outside the lot"). Selling
  the **only** NOC asks for confirmation; it can still be undone.
- C17: raise the grid contrast. Auto-fit the camera to the network when the editor opens. The
  invalid ghost is drawn as an outline, with the reason as a label.

**After Wave 1:** run the checks, resolve any `game.ts` conflicts, and commit `Fix playtest
wave 1: B1 B2 B8 B9 C2 C3 C6 C8 C9 C13 C14 C17 D4 D5`.

---

## Wave 2: two agents in parallel

### 2A · Result and postmortem. Issues **B4, B5 (postmortem part), C1, C10, C11, D6**
Owns `ui/RaidResult.tsx`, `ui/raidShared.tsx` (`Stars`), `postmortem.ts`, `battles.ts`,
`ui/BattleLog.tsx`.
- B4: `Stars` renders each slot from its condition (sev1/sev2/sev3), not from a count. Use the
  same rendering in the HUD, the result and the Battle log.
- B5/C1: the root cause includes the top damage or kill source (for example "Rate Limiter: 42
  kills"), shows damage and not only kills, names an entry-cable overlap when that happened,
  and gives one "Try next" line.
- C10: when a raid ends, hide or disable the payload tray and the HUD's "Back to the Map".
  Leave one exit. Promote the payout line and animate the stars (respect reduced motion).
- C11: range or overnight results use the defender's voice and offer "Fix my network" (reuse
  1C's behaviour).
- D6: Battle log rows get a chevron, a hover state and `aria-expanded`.
- Wire the result dialog into 1A's modal hook.

### 2B · HUD, scouting and raid feedback. Issues **B3, B5 (toast part), B6, B10, C4, C12, C18**
Owns `ui/RaidHud.tsx`, the raid overlay drawing in `renderer.ts`, and the raid regions of
`game.ts` (`exitRaid`, the event→toast mapping, traceroute).
- B3: during `attack`, "Back to the Map" asks "Abandon this raid? It counts as a loss." and
  then goes through surrender to the result. After a reload mid-raid, show "Your last raid was
  abandoned" once.
- B5 toast part and C4: debounce and dedupe toasts. Name cables by their endpoints
  ("NOC–Router 3 cable"), not by internal IDs. Apply decision 2's sustained-jam rule.
- B6: the scout uses the editor's Route Preview legend (payload → target, with the NOC
  labelled). Arming Traceroute clears the previous border's overlay. Scout overlays are
  cleared or recomputed when the attack starts.
- C12: in scout, gate labels show the fail mode (fail-open or fail-closed) and not "RULES ?".
  Rules themselves stay hidden.
- C18: drop the duplicate payload/hotkey row. "End raid" becomes a separated danger button.
  The scout clock reads "Auto-start in 1:30".
- B10: the HUD wraps into two rows below ~900 px wide, with nothing clipped at 720×450.

**After Wave 2:** run the checks and commit.

---

## Wave 3: three agents in parallel

### 3A · Core 3 teaching. Issues **B7, C7**
Owns `ui/ArmyBuilder.tsx` and the hint/idea strings in `packages/sim/src/content/campaign.ts`.
It may add a read-only script under `packages/sim/test/`.
- B7: add a "Use suggested army" button and a "Known opening" line, taken from the plans that
  `campaign.test.ts` pins (Star: ping 6 / syn 3 / amp 2, SYN+amp at once, then pings every
  second at border 4; Maze: ping 6 / amp 4). Add these as data on the campaign entries, not as
  UI literals. Update the Star/Maze hints per decision 3.
- C7: write a sim sweep of the 3★ pacing window on Two Doors and Night Watch. Report the tick
  ranges. Apply decision 7.

### 3B · Accessibility. Issues **A1 (scoped), B11, D8, D10**
Owns `ui/App.tsx` (editor Tab handling only), a new `ui/BoardA11y.tsx`, the reduced-motion
gating in `renderer.ts`, and the mount point in `ui/RaidHud.tsx`.
- Stop `preventDefault` on Tab in the editor.
- Give the board canvas `role="img"` and a live `aria-label` summary (buildings, dark count,
  weak cables).
- In a raid, add a visually compact, keyboard-operable **Border Router list** (select a border
  and deploy; Shift deploys five), with names that match the canvas.
- D10: when `prefers-reduced-motion` is set, the Pixi ticker skips ambient glow and particles.
- D8: fix the raid `main` heading and the role of the status div. The Map heading is 3C's.
- Add "Editor keyboard placement" to the STATUS.md "Next actions" list.

### 3C · Visual polish and Help. Issues **C5, C15, C16, D2, D3, D7, D8 (Map heading)**
Owns `style.css` (existing rules), `landing.css`, `ui/Landing.tsx`, `ui/MapScreen.tsx`
(stars, locks and heading) and `ui/Help.tsx` (content only; do not touch the modal wiring).
- C16/D2: empty stars and pips get an outline at ≥ 3:1 contrast. Locked cards get a lock glyph
  and "Unlocks at Core N".
- C5/D7: add a short Help section on credits, revenue/storage, Overnight, replays and weak
  cables. Render shortcuts as key caps, one action per line.
- D3: the landing hero has one filled Play CTA. Remove the muddy grey section in the
  night→morning fade.
- C15: make the Home network the visual hero and demote "Core N". Use the art-director
  screenshots as the before. Keep it to layout and CSS.

**After Wave 3:** run the checks and commit.

---

## Wave 4: verification (lead plus three agents)

1. Start the server in the background with `npm run playtest:server`, then run
   `npm run playtest:smoke`.
2. Send three verifier agents in parallel. Each one re-runs the relevant existing scripts in
   `playtest/runs/<persona>/`, adapting selectors where the UI changed. It writes new scripts
   under `playtest/runs/verify-<name>/` and screenshots under `playtest/shots/verify-<name>/`:
   - **verify-flow:** newcomer + campaigner: B3 B4 B5 B8 C2 C3 C4 C6 C10 C14 D4 D5
   - **verify-break:** breaker + accessibility: A1 B1 B2 B9 B10 B11 C8 C9 C13 D8 D10
   - **verify-combat:** tactician + art director: B6 B7 C1 C11 C12 C15 C16 C17 C18 D2 D3 D6 D7
   Each one writes `playtest/reports/verify-<name>.md`, with every ID marked **fixed /
   partial / regressed / not fixed** and backed by evidence. It also lists any **new** issues.
3. You merge these into `playtest/FIXES.md`: an ID → status → evidence table, then
   regressions and new issues, then deferred items (D1, D9, editor keyboard placement).
4. Fix any regression with one more targeted agent, re-verify that ID, and commit.
5. Stop the server. Do not push or open a PR. Report back with a summary and the `FIXES.md`
   table.
