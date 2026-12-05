# Plan: fixes from the Levels 3–15 live playtest

Source: `reports/peering-war-levels-3-15.md` (live site, canonical save, 2026-12-04).
Baseline: branch `fix/scouting-clarity` **with its uncommitted working tree** (a large clarity pass that
is not yet deployed). Every task below builds on that tree. Do not revert or reformat unrelated changes.

## 0. Baseline status (recorded before any task)

| Check | Result |
|---|---|
| `npm test` (vitest) | **27 files, 350 tests, all pass** (exit 0). No pre-existing failures. |
| `npm run typecheck` | **clean** (exit 0): `tsc -p packages/sim && tsc -p packages/sim/test && tsc -p apps/client` |

## 1. What the investigation found (read this before picking up a task)

The playtest ran against production, which is roughly `HEAD`; several of its complaints are already fixed
in the working tree (noted per finding in §4). Verified against the code and by running the sim headlessly
(`npx vite-node <script>.ts` importing `packages/sim/src/index.ts`):

1. **There is no 8-squad Ping cap.** Ping squads cost 5 Gbps (`housing 1000 × squad 5`); Core 4 = 60 Gbps
   (12 squads), Core 5 = 70 Gbps (14 squads). The only limit is `used + per(k) > budget`
   (`apps/client/src/ui/ArmyBuilder.tsx`). The tester's army was the **previous level's army carried over**
   (`localStorage` `pw.army.v1`, e.g. 6 Ping + 4 Amp = 50 Gbps from Maze), then topped up to 8 Ping + 4 Amp
   = 60/60. "More Ping" was disabled because the 4 Amplifiers filled the budget; the builder never said
   so, and the "Use suggested army" button was never pressed. Every opening already fits its Core
   (`apps/client/test/openings.test.ts`). With the real openings: Speed Bump, Two Fronts and Fail Open
   reach **3★**; Fortress and Backbone 2★. This one UX gap explains most of the 0★/2★ "walls".
2. **`offline` == destroyed == counted as dark.** `BorderList` shows `· offline` for `!alive || breached`;
   a Border Router is never "cut off" (reachability is computed *from* the borders, `computeReach`), so
   for a border `offline` means destroyed, and it counts in the outage. The real survivors at the 2★
   plateaus are **standing (often unused) Border Routers** (weight 6 each): Maze 91.2% = 1 of 3 borders
   standing (6/68), Fail Open 90.6% = 6/64, Speed Bump 89.5% = 6/57, Ring/Star 82.3% = 2 borders.
   Pings target borders last, and an unused door is often unreachable once its neighbours fall.
   Per `docs/design/PROGRESSION.md` §3.1 the solver's best is **2★ on Star, Ring, Maze, ECMP, Fortress and
   Backbone** by design; the game never says so, and "Try next: Keep squads coming until the very end"
   implies more squads would do it.
3. **Rate Limiter 32 is the top killer from every door** on Star, Ring, ECMP and Fortress (per-door
   Ping floods, one a second). The result's "Come in from another border" advice is therefore false there.
   Star/Ring/ECMP have a pacing cliff: Pings ≤ 1.8 s apart → 2★ (82%), ≥ 2.0 s apart → 0★ (~6–12%).
   The tester spaced Pings 2.5 s apart on Star → 0★.
4. **Amplifiers "cut no cables" because they never left the door.** On Two Fronts/Fortress the tester
   sent Amplifiers after the firewall right behind each door was destroyed. A unit at a live border
   whose every neighbour is destroyed has no next hop and holds forever (`act` → `holding`). The client
   lets you deploy into such a door with no warning.
5. **Known-opening reliability with human timing** (100 jittered replays each; first click 1–3 s, "at
   once" bursts 0.2–0.8 s apart, paced clicks ±0.5 s; same model as `packages/sim/test/openings.test.ts`):
   Closed Door 100% 3★, Bump 100% 3★, Fronts 100% 3★, Fail Open 100% 3★, Ring 99% 2★, ECMP 99% 2★,
   Backbone 100% 2★ — but **Knock First 73% 3★, Hidden Rules 59% 3★, Fortress 45% 2★ (55% 0★)**.
   Robust rewrites found: Knock First "1 SYN Flood into west BR2, then 6 Pings alternating west/north
   one every 3 s" = 100% 3★ (also fixes the tip/army contradiction, CONF-004); Hidden Rules "7 Pings
   alternating west/east one every 5 s" = 100% 3★. Fortress is sensitive to the wait after the SYN
   burst (west-first one-a-second: ~98% with a 1–4 s wait, ~55% with 3–8 s), so it needs its own task.
6. **Raid ends `exhausted` while cut-off clocks are still running.** `score()` ends the raid as soon as
   the army is spent and no unit is alive, even if buildings are cut off and counting down (5 of 900
   random runs, e.g. ECMP hubs at 9/100 ticks). The spec (`docs/specs/M0-prototype.md` line 439) chose
   this ("Breach clocks stop. Favors the defender"), but the HUD now shows "cut off · 9s" countdowns that
   then never resolve. Treated as a design fix (T2).
7. **"It counts as a loss"** (End raid / Back confirm, `RaidHud.tsx` `AbandonConfirm`) is false: a
   surrender is scored normally and `game.award()` pays its stars. Level 5's "87% called off → 2★" is
   this plus pending cut-offs the confirm never mentions.
8. **Two Fronts timing**: both "alternate, one a second" (opening) and "pairs at the same time" (tip)
   reach 3★; the copy just contradicts itself. Star's "at once" applies to SYN Floods and Amplifiers,
   which never load a cable (only Pings have `loadTraversing`; Amplifiers load only when parked).
9. Text truncation (`… [+45 chars]`) is the tester's accessibility-snapshot tool, not the game: no
   `text-overflow`/`line-clamp` on any opening or result text.

## 2. Goals (exit criteria, all verifiable)

- G1. `npm test`, `npm run typecheck` and `npm run build` pass.
- G2. Every campaign network's `opening` has a `stars` field; `opening.army` equals the army pinned in
  `packages/sim/test/campaign.test.ts` `PLANS`, and that pinned plan still reaches `opening.stars`.
  Every opening fits its Core's budget and unlocked payloads (existing `apps/client/test/openings.test.ts`).
- G3. Every Known opening, replayed **from its text** with human jitter, reaches its stated `stars` in
  ≥ 90% of 100 runs (Star: ≥ 80%) — enforced for all 15 networks in `packages/sim/test/openings.test.ts`.
- G4. Opening the army builder on a campaign network preselects that network's known opening, whatever
  army was used last; whenever a "More …" button is disabled, a visible reason says what to remove
  (`apps/client/test/armyPick.test.ts`).
- G5. No in-game copy says ending a raid "counts as a loss"; the confirm states the stars/outage kept and
  warns about buildings still on their cut-off clock (`apps/client/test/raidControls.test.ts`).
- G6. A raid never ends `exhausted` while any alive weighted building is cut off and not yet dark
  (`packages/sim/test/scenarios.test.ts`).
- G7. The Scout report names the defenses that stop squads in its prediction (on ECMP Split, Rate
  Limiter 32 is named for every door) and where an ECMP split happens (`apps/client/test/predict.test.ts`).
- G8. The result's "Try next" never says "come in from another border" when every door passes the top
  defense, and names the standing Border Routers when only "all dark" is missing
  (`apps/client/test/postmortem.test.ts`).
- G9. Squads cannot be sent into a Border Router with no way in; the player is told why
  (`apps/client/test/raidControls.test.ts`).

## 3. Tasks

Execution waves (tasks in one wave touch disjoint files and may run in parallel):

| Wave | Tasks | Notes |
|---|---|---|
| 1 | T1, T2, T5, T6, T7 | disjoint files. T5 only *imports* existing `combatView.ts` exports that T6 must keep backward compatible. |
| 2 | T3 (needs T1), T4 (needs T1 + T7), T8 (needs T1; same files as T1) | T3, T4, T8 are disjoint from each other. |
| 3 | T9 (docs, needs all), then T10 (verification, last) | |

Every task ends by running `npm test` and `npm run typecheck`. If a test in a file the task does not own
fails because a parallel task is mid-flight, note it in the hand-off instead of editing that file.

---

### T1 — Campaign openings: stars field, robust rewrites, consistent timing copy

- **Rationale:** CONF-004 (L5 tip says SYN, opening has none), CONF-006 (L7 "at once" vs jam advice),
  CONF-015 (L12 tip vs opening), §1 items 2, 3, 5, 8; report §16.6 #1–2.
- **Files:** `packages/sim/src/content/campaign.ts`, `packages/sim/test/openings.test.ts`,
  `packages/sim/test/campaign.test.ts`. (Do **not** touch the `fortress` opening text: that is T8.)
- **Change:**
  1. Extend `CampaignNetwork.opening` with `stars: 2 | 3` (required): the star count the pinned plan and
     the text reliably reach. Values: porch 3, doors 3, watch 3, closed 3, knock 3, hidden 3, star 2,
     ring 2, maze 2, bump 3, ecmp 2, fronts 3, fortress 2, failopen 3, backbone 2. Update the doc comment.
  2. **Knock First:** army `{ syn: 1, ping: 6 }` (32/35 Gbps). Text along the lines of: "Send 1 SYN Flood
     into the west Border Router 2. Right after, send the 6 Pings alternating the west and north borders,
     one every 3 seconds." Keep the hint ("SYN first, wait a few seconds, then the Pings.") — it now
     matches. Add a `tip` with the measured 3★ window. Measured: 100% 3★ at 3 s spacing for waits of
     0–8 s after the SYN; 2 s spacing is only ~70%, 1 s ~30%.
  3. **Hidden Rules:** text "7 Ping Floods, alternating the west and east borders, one squad every
     5 seconds." (measured 100% 3★; the current 4 s is 59%). Add a matching `tip`.
  4. **Star, Ring, ECMP Split:** say that "at once" is safe because SYN Floods and Amplifiers are single
     units that don't load a cable, and give the Ping pacing limit: "one a second (no slower than one
     every 1.5 seconds: slower squads arrive one by one and the Rate Limiter grinds them down)". Keep the
     phrase `Once the Amplifiers are out, wait 5 seconds` in Star (existing test regex).
  5. **Two Fronts:** rewrite the `hint` so it agrees with the opening, e.g. "Keep both borders busy:
     alternate them, one squad a second." (Both cadences reach 3★; only the copy disagreed.) The hint
     must not mention a door side together with "NOC" (else `doorRoutes.test.ts` requires `doors` data).
  6. `campaign.test.ts`: update `PLANS.knock` (`{ army: { ping: 6, syn: 1 }, syn: 2, ping: [2, 3], gap: 30,
     min: 3 }` or equivalent that passes) and `PLANS.hidden` (gap 50). Add a test: for every network,
     `PLANS[key].army` deep-equals `opening.army` and `PLANS[key].min === opening.stars`.
  7. `openings.test.ts`: add a text-replay plan (same jitter helpers) for **every** network with an
     opening and assert ≥ 90% of 100 runs reach `opening.stars` (Star keeps ≥ 80%). For Fortress, add the
     test as `it.skip` with a comment pointing at T8 (T8 un-skips it). Each plan must be a literal reading
     of the text (doors, order, spacing, waits); also assert key phrases of each text with regexes so a
     text edit without a plan edit fails.
- **Acceptance:** `npm test` passes; the new per-network tests exist for all 15 networks (Fortress
  skipped); `apps/client/test/openings.test.ts` and `doorRoutes.test.ts` still pass unchanged.
- **Depends on:** none. **Parallel with:** T2, T5, T6, T7.

### T2 — Sim: don't end "exhausted" while cut-off clocks are running

- **Rationale:** §1 item 6; report top-10 #3 and §18.3 (waiting is always correct, so the sim should
  not cut the wait short when the player has no squads left).
- **Files:** `packages/sim/src/sim.ts`, `packages/sim/test/scenarios.test.ts` (+ its
  `__snapshots__/scenarios.test.ts.snap` only if hashes legitimately change), `docs/specs/M0-prototype.md`.
- **Change:** in `score()`, the `exhausted` reason additionally requires that no alive node with
  `weight > 0` is `!reachable && !breached`, and no link has a pending routing change
  (`changeAt >= 0`). Otherwise the raid continues until `total` or `time`. Bump `SIM_VERSION` to
  `'m0-sim-2'` (replays recorded with the old rule could end at a different tick). Update the spec table
  row for `exhausted` ("Ends when the army is spent, all units are dead and no building is still on its
  cut-off clock") and the doc comment in the same section if it restates the rule.
- **Tests:** add a scenario where the last unit dies while a building is cut off by a destroyed node
  (or by DNS loss) and assert the raid reaches the breach (event `breach` fires, end reason `total` or
  `time`, not `exhausted` before the breach). Keep scenario 4 (amplifier killed, link recovers →
  `exhausted`) passing. If any snapshot hash changes, explain why in the hand-off.
- **Acceptance:** G6; all sim and client tests pass (pinned campaign plans can only gain outage).
- **Depends on:** none. **Parallel with:** T1, T5, T6, T7.

### T3 — Army builder: start from the known opening and explain the capacity limit

- **Rationale:** BUG-011/013/015/018/021/023 (the "8-squad cap"), BUG-009 (Maze "only 2 Amplifiers"),
  report top-10 #1 and #10, §18.6 #1. Classification: playtester misunderstanding caused by a real UX gap.
- **Files:** new `apps/client/src/armyPick.ts`, `apps/client/src/ui/ArmyBuilder.tsx`,
  new `apps/client/test/armyPick.test.ts`, `apps/client/src/style.css` (only if a new class is needed).
- **Change:**
  1. Move the "suggested army" logic out of `ArmyBuilder.tsx` into pure `armyPick.ts`:
     - `suggestedArmy(net, core): Record<PayloadKind, number> | null` (unchanged rules: every payload
       unlocked at `core`, fits `core.armyMbps`).
     - `initialArmy({ net, core, saved })`: campaign network with a suggested army → the suggested army
       (**regardless of `saved`**); otherwise `saved` trimmed to unlocked payloads if it fits and is
       non-empty; otherwise all Pings. Test attacks on your own network keep using `pw.army.v1`.
     - `maxSquads(kind, budget)`.
     - `addBlockedReason(army, kind, core): string | null`: null when another squad fits; otherwise the
       smallest single change that makes room, e.g. "Capacity full: remove 1 Amplifier to fit another
       Ping squad." or, when nothing else is in the army, "Core 4 fits at most 12 Ping squads."
  2. `ArmyBuilder.tsx`: use `initialArmy`; show `up to N squads` (or `up to N`) in each row's
     description; when a "More …" button is disabled show the reason in a visible `muted small` line in
     that row (`aria-live="polite"`) and wire it with `aria-describedby`; label the opening
     "Known opening (reaches {opening.stars}★):". When the current army equals the suggested army, hide
     the naive "Prediction" line (it only models all Pings into the first door and contradicts mixed
     openings); otherwise relabel it "Pings only, all into {door}, one a second → …".
- **Tests (`armyPick.test.ts`, stub `location`/`localStorage` like `openings.test.ts`):** for every
  campaign network at its own Core and at Core 5, `initialArmy` with `saved = { ping: 6, syn: 0, amp: 4 }`
  returns the opening army; Speed Bump at Core 4 with `{ ping: 8, amp: 4 }` → `addBlockedReason(…,'ping')`
  mentions "Amplifier"; `{ ping: 12 }` at Core 4 → reason mentions "12"; `maxSquads('ping', 60000) === 12`
  and `70000 → 14`; range ctx (no net) falls back to the saved army.
- **Acceptance:** G4; build passes.
- **Depends on:** T1 (`opening.stars`). **Parallel with:** T4, T8.

### T4 — Result screen: truthful "Try next", loss breakdown, stranded Amplifiers

- **Rationale:** CONF-009, BUG-003/017 (losses with no defense listed), BUG-007, BUG-016/019,
  BUG-008/012 (proximity to 3★), report §11 "Come in from another border is false advice", §16.6 #3, #5.
- **Files:** `apps/client/src/postmortem.ts`, `apps/client/src/ui/RaidResult.tsx`,
  `apps/client/test/postmortem.test.ts`.
- **Change:**
  1. `PostmortemOpts` gains `standingBorders?: number[]`, `openingStars?: 2 | 3`,
     `topDefenseOnEveryDoor?: boolean`.
  2. `tryNext()` (attacker voice):
     - all-dark missing and `standingBorders.length > 0` → name them: "Try next: everything dark needs
       every Border Router destroyed, and Border Router 3 is still standing. Squads go for Border Routers
       last." Append " The known opening for this network tops out at 2★." when `openingStars === 2`.
       Replaces "Keep squads coming until the very end" in that case.
     - top defense ≥ 50% of the army and `topDefenseOnEveryDoor` → "… stopped most of your army, and
       every door passes it. Send Ping squads about a second apart so they arrive as one wave, or take it
       out first." (Keep "Come in from another border" only when some door avoids it.)
     - overlap advice says "Ping squads" (SYN Floods and Amplifiers never jam a cable).
  3. New pure helpers: `lossBreakdown(events)` → per payload: kills by each defense node plus `drop`
     (unit's next building fell under it); `strandedAtDoor(setup, inputs)` → units alive at the end that
     are holding at a Border Router, by payload.
  4. `RaidResult.tsx`: compute `standingBorders` from the final `r.sim` (alive borders), `openingStars`
     from `CAMPAIGN`, and `topDefenseOnEveryDoor` with `predictFlood(layout, b, { payload: 'ping',
     squads: <pings in the army or 1>, gap: 10 }).defenseKills` (added by T7) for every border; show a
     one-line loss breakdown under the Attackers table ("Lost: 15 to Rate Limiter 32 · 10 to IDS Sensor
     31 · 5 dropped when the building ahead fell"); for Amplifiers that cut nothing and were stranded,
     append "· 4 never left Border Router 2 (no way in)".
- **Tests:** all-dark try-next names "Border Router 3" for a Maze run that ends with BR3 standing; ECMP
  run with Rate Limiter 32 on top and `topDefenseOnEveryDoor: true` never contains "another border";
  `lossBreakdown` totals equal `perPayload.lost`; a Two Fronts run with Amplifiers sent after both
  firewalls fall reports 4 stranded Amplifiers. Existing postmortem tests keep passing (adjust only
  strings this task intentionally changes).
- **Acceptance:** G8.
- **Depends on:** T1 (`opening.stars`), T7 (`defenseKills`). **Parallel with:** T3, T8.

### T5 — In-raid controls: honest End-raid confirm, "no way in" doors, defense and traceroute feedback

- **Rationale:** BUG-002, CONF-003, report top-10 #3 (L5 call-off), CONF-005 (traceroute only counts
  firewalls), CONF-009 (`offline` wording), BUG-014/top-10 #6 (Rate Limiter invisible during the raid),
  BUG-016/019 (Amplifiers wasted at a dead door).
- **Files:** `apps/client/src/raidControls.ts`, `apps/client/src/ui/RaidHud.tsx`,
  `apps/client/src/ui/BoardA11y.tsx`, `apps/client/src/game.ts`, `apps/client/test/raidControls.test.ts`,
  `apps/client/test/boardA11y.test.ts`. (Import from `combatView.ts` only; do not edit it — T6 owns it.)
- **Change:**
  1. `raidControls.ts` `abandonCopy({ why, stars, outagePct, cutCount, cutSecsMax, ifCutGoDarkPct })` →
     `{ title, body, confirmLabel }`. Never says "loss". With stars: "You keep what you've done: 2★ and
     87% outage." With 0 stars: "No stars yet, so it pays nothing." With `cutCount > 0`: "3 buildings are
     cut off and go dark within 7 s (≈100% if you wait). Ending now, they don't count." Confirm label
     "End raid and keep result" / "Leave and keep result". `RaidHud.tsx` `AbandonConfirm` uses it, with
     values from `starProgress` / `nodeStatus` (combatView) on `game.raid.sim`.
  2. `noWayIn(sim, borderId): boolean` — the border is alive and every node adjacent to it is destroyed
     (permanent; a jammed or routing-down cable does not count). `noWayInText(layout, sim, borderId)`
     names the fallen neighbour(s). `BorderList` shows `· no way in` and sets `aria-disabled`;
     `game.deploy` refuses such a border with a `bad` toast (covers canvas clicks via `renderer.ts`, which
     calls `game.deploy`).
  3. `BorderList`: replace `· offline` with `· destroyed` (a Border Router is only offline when destroyed).
  4. `tracerouteText(layout, profile, firewallIds)` → per firewall what it does to the traced payload and
     how it fails, e.g. "Traceroute (Ping path): Firewall 20 lets Pings through · fails closed when
     swamped. Firewall 21 blocks Pings." Use the layout's `firewall.deny` classes and the payload class
     (ping/amp volumetric, syn protocol). `game.runTraceroute` toasts it instead of the count.
  5. Defense milestones: `defenseMilestone(prevKills, nextKills): number | null` for thresholds 5/15/30 and
     `defenseToastText(layout, nodeId, kills, noun)` ("Rate Limiter 32 has stopped 15 Pings: its aura
     grinds everything that passes close" / "IDS Sensor 30 has shot down 5 Pings"). `RaidSession` keeps
     a per-defense kill count updated in `handleEvents` on `unitDied` with a defense `by`; toast via
     `raidToast` (debounced key per node).
- **Tests:** `abandonCopy` never contains "loss"; includes the star count and the cut-off sentence when
  `cutCount > 0`; `noWayIn` true for both doors of Two Fronts once Firewalls 20 and 21 are destroyed
  (drive a real sim), false at raid start and while an entry cable is merely jammed; `tracerouteText` on
  Hidden Rules names one blocking and one passing firewall for Pings; milestone thresholds; boardA11y test
  updated for `· destroyed`.
- **Acceptance:** G5, G9.
- **Depends on:** none. **Parallel with:** T1, T2, T6, T7.

### T6 — Live battle panel: who is stopping your squads, which borders still stand

- **Rationale:** BUG-014, CONF-011, CONF-009, BUG-008/012 (proximity to the last star), report §16.5.
- **Files:** `apps/client/src/combatView.ts`, `apps/client/src/ui/CombatPanel.tsx`,
  `apps/client/src/ui/combat.css`, `apps/client/test/combatView.test.ts`.
- **Constraint:** keep every existing export and field of `combatView.ts` (T5 imports `starProgress`,
  `nodeStatus`); changes are additive.
- **Change:**
  1. `StarProgress.all` gains `standing: number[]` (ids of alive Border Routers). `starLines` "all" `why`
     names them: "not yet: needs every Border Router destroyed; still standing: Border Router 3".
  2. `defenseTally(s, layout)` → defenses with kills > 0 (from `s.stats.defKills` / `defDamage`), most
     kills first: `{ id, name, kills, note }` where note is "aura: hurts everything within range" for a
     Rate Limiter and "one target at a time" for an IDS Sensor.
  3. `AtRiskList` gets a "Stopping your squads" sub-list (top 3 from `defenseTally`), shown once any
     defense has a kill.
  4. `LEGEND` gains an `aura` entry ("Faint amber circle — a Rate Limiter's aura or an IDS Sensor's range:
     squads inside are slowed and/or shot") with a `.cbt-sw-aura` swatch.
- **Tests:** on an ECMP Split run (opening army, Pings into BR4 one a second) `defenseTally` lists
  Rate Limiter 32 first; `starProgress(...).all.standing` equals the alive borders at the end of a Maze
  2★ run; the "all" line names them.
- **Acceptance:** tests pass; existing combatView/doorRoutes tests unchanged.
- **Depends on:** none. **Parallel with:** T1, T2, T5, T7.

### T7 — Scout report: defenses in the plan, fail modes, ECMP split

- **Rationale:** BUG-014 / top-10 #6, CONF-013, CONF-017, CONF-019, report §16.5 ("scouting screen is the
  weakest surface").
- **Files:** `apps/client/src/predict.ts`, `apps/client/src/ui/ScoutPanel.tsx`,
  `apps/client/src/ui/scout.css`, `apps/client/test/predict.test.ts`.
- **Change:**
  1. `FloodPrediction` gains `defenseKills: { node: number; kills: number }[]` (kills > 0, most first, from
     the final sim state of the prediction run) and `unitsSent: number`.
  2. `ecmpSplit(layout, border, payload)` → the first node on the preview path with more than one
     outgoing equal-cost edge (from `previewProfile(...).edges`), `{ at, via: number[] } | null`.
  3. `ScoutPanel`: under the plan outcome, "Losses in this plan: Rate Limiter 32 stops ≈27 of 50 Pings,
     IDS Sensor 31 ≈9." or "No defense touches this plan."; each Compare-doors row adds "Most losses:
     Rate Limiter 32" when any; the RouteChain firewall line adds each firewall's fail mode from the
     layout ("Firewall 21 (fails open when swamped)"); when `ecmpSplit` is non-null: "Splits at Router 10:
     half via Router 12, half via Router 13."
- **Tests:** ECMP Split: for every door with the opening's 10 Pings one a second, `defenseKills[0].node ===
  32`; `defenseKills` equals the kills of a real `runToEnd` of the same plan (pick 3 networks); Speed Bump
  12 Pings: no Rate Limiter kills; `ecmpSplit` non-null for at least one door on ECMP Split and null on
  Porch Light.
- **Acceptance:** G7; existing predict / clarity-regression tests pass.
- **Depends on:** none. **Parallel with:** T1, T2, T5, T6.

### T8 — Fortress: a known opening a human can follow

- **Rationale:** CONF-016, BUG-018/020, report §13 and §16.7 ("worst" levels); §1 item 5 (45% reliability).
- **Files:** `packages/sim/src/content/campaign.ts` (the `fortress` entry only),
  `packages/sim/test/openings.test.ts`, `packages/sim/test/campaign.test.ts` (`PLANS.fortress` only).
- **Change:** search armies within 70 Gbps (Core 5 payloads), SYN door, Ping doors/order, Ping spacing
  0.5–5 s and the wait after the SYN burst, with the T1 jitter model **plus a stated wait ±1 s**. Pick a
  text whose replay reaches ≥ 2★ in ≥ 90% of 100 runs for each of 5 PRNG seeds. Known lead: "3 SYN Floods
  into the east Border Router 3 at once, then straight away the 12 Pings alternating west and east (west
  first), one a second" is ~98% with a 1–4 s wait but ~55% with a 3–8 s wait, so the text must pin the
  wait ("right after the last SYN") and the test must model it. Update `PLANS.fortress` if the army
  changes and un-skip the T1 Fortress text test. Do **not** change the `fortress` preset layout
  (`content/presets.ts` is shared with the sandbox); if no text reaches 90%, stop, keep the best text,
  set the test threshold to the measured rate minus 5 points, and report the numbers (see D2).
- **Acceptance:** G2/G3 for Fortress (or the documented fallback).
- **Depends on:** T1 (same files). **Parallel with:** T3, T4.

### T9 — Player docs and design notes

- **Rationale:** keep `docs/HOW_TO_PLAY.md` and design notes truthful after T1–T8; report §18.6, §19.
- **Files:** `docs/HOW_TO_PLAY.md`, `docs/design/PROGRESSION.md`.
- **Change:** HOW_TO_PLAY: the army builder starts from the network's known opening and its stars; the
  capacity meter is the only limit (squad counts per Core already listed); ending a raid keeps your stars
  and outage, but buildings still on their cut-off clock don't count; a door whose next building is
  destroyed has "no way in"; SYN Floods and Amplifiers don't load cables, Ping squads do; Rate Limiters
  grind squads that trickle past, so keep Pings about a second apart; Traceroute shows each firewall's
  verdict for the traced payload. PROGRESSION §3.1: add the human-timing reliability of every opening
  (T1/T8 numbers), the Knock First / Hidden Rules / Fortress rewrites, and the exhausted-end rule change
  (T2). Keep "Best reachable stars" unless T1/T8 measured otherwise.
- **Acceptance:** docs match the shipped copy; no code changes.
- **Depends on:** T1–T8.

### T10 — Final verification

- **Files:** this plan (append a "Results" section only).
- **Do:** `npm test`, `npm run typecheck`, `npm run build`; confirm each goal G1–G9 by naming the test
  that covers it; record test counts vs the baseline (27 files / 350 tests). If a dev server can run,
  `npm run playtest:smoke` (needs `npm run playtest:server`). List anything left open.
- **Depends on:** T1–T9.

## 4. Finding-by-finding classification

(a) real bug · (b) design/balance change · (c) clarity/copy · (d) misunderstanding / not worth changing ·
"baseline" = already fixed in the uncommitted working tree.

| Finding | Class | Verdict / task |
|---|---|---|
| Top-1, BUG-011/013/015/018/021/023 "8-squad Ping cap" | (d)+(c) | No cap; budget full from carried-over Amplifiers. T3. |
| BUG-009 Maze opening needs 4 Amps | (d)+(c) | Opening is 6 Ping + 4 Amp = 50/50; carried-over army. T3. |
| Top-2 Level 12 high point | — | No change; T1 aligns its hint with its opening. |
| Top-3 L5 call-off at 87% | (c)+(b) | Player surrendered with buildings on their clock. T5 confirm warns; T2 fixes the related exhausted-end cut. |
| Top-4, BUG-001, §16.6 #7 Home vs Map denominators | baseline | `progressCopy.chapterProgress` labels "N of M★ needed for Core X" vs "N of 9★ earned" (clarity-regression test 1). |
| BUG-004 chapter card lag | baseline | Map uses `chapterMeta` with uncapped earned stars. |
| Top-5, CONF-009, Q1 offline vs dark | (d)+(c) | Offline borders are destroyed and counted; survivors are standing borders. T5 (`destroyed` wording), T6, T4. |
| Top-6, BUG-014 Rate Limiter invisible | (c) | Aura rings are drawn on canvas only. T7 (scout), T6 (live tally), T5 (toasts). |
| Top-7, BUG-003/017 "None fired" | baseline+(c) | Now "Defenses never hit anything"; unexplained losses are drops. T4 loss breakdown. |
| Top-8, BUG-016/019 Amplifiers wasted | (c) | Sent into doors whose firewall had fallen; stranded. T5 gating, T4 result line. |
| Top-9, BUG-008/012 wide 2★ band | (d)+(c) | Stars are independent conditions by design (GDD §7.4). Proximity via T6/T4 naming what still stands. |
| Top-10, §16.3 economy | (d) | Intended (stars gate, credits generous). No change. |
| BUG-002, CONF-003 "counts as a loss" | (a) | Copy contradicts `award()`. T5. |
| BUG-005 squads vs units | baseline | Result shows "N squads (M Pings) sent" (`progressCopy.squadsLabel`). |
| BUG-006 0% dark though firewall destroyed | (d) | Attempt 3 destroyed nothing; 1–2 count the firewall (2/68). T4 breakdown helps. |
| BUG-007 15 of 30 stopped, 30 lost | (c) | Other losses were other defenses/drops. T4. |
| BUG-010 repeat pay after a worse run | (d) | Pay is per star; same star count. Baseline already explains repeat pay. |
| BUG-020 / BUG-024 identical percentages | (d) | Weighted building sets; result lists what went dark (baseline). |
| BUG-022 90.6% with few defense kills | (d) | Fail-open gate working as designed. |
| CONF-001 one-line scout preview | baseline | Route chain + door comparison in `ScoutPanel`. T7 adds defenses. |
| CONF-002 NOC destroyed but 1★ | (d) | The NOC star is the 1★; star pills are labelled (baseline). |
| CONF-004 L5 tip vs army | (c) | T1 (1 SYN + 6 Pings opening). |
| CONF-005 Traceroute counts only | (c) | T5 `tracerouteText`. |
| CONF-006 L7 "at once" vs jam | (c) | Only Ping squads jam. T1 copy, T4 try-next wording. |
| CONF-007 L8 tip vs amps | (d) | Pinned no-Amp plan reaches the same 82.3%; cutting the ring does nothing. |
| CONF-008/010, §16.6 #6 truncation | (d) | Snapshot-tool truncation; no CSS truncation in the game. |
| CONF-011 BR3 destroyed, not all dark | (c) | Other borders stand. T6. |
| CONF-012 RL33 missing from cut-off list | baseline | Full "What went dark, in order" timeline. |
| CONF-013 ECMP split not shown | (c) | T7. |
| CONF-014 "4 buildings behind it" vs % | baseline | Result line "N of M buildings dark" + timeline. |
| CONF-015 L12 tip vs opening | (c) | T1. |
| CONF-016 Fortress cascade never seen | (d)+(b) | Wrong army; but the real opening is fragile (45%). T8. |
| CONF-017 which gate is fail-open | baseline+(c) | Canvas labels show FAIL-OPEN; T7 adds it to text. |
| CONF-018 / CONF-021 capture gaps | — | Report-process notes, nothing to change. |
| CONF-019 "Everything at once" | (d) | Door comparison exists (baseline); T7 adds losses/split. |
| CONF-020, §18.5 4× speed | won't fix | See R4. |
| §11 "Come in from another border" false | (a) copy | T4. |
| "Keep squads coming until the very end" misleading | (c) | T4. |
| Openings fragile with human timing (found here) | (b) | T1 (Knock, Hidden), T8 (Fortress). |
| Exhausted end cuts running clocks (found here) | (b) | T2. |

## 5. Won't fix / rejected / deferred

- **R1. Raise or remove a Ping squad cap.** There is none; the budget is the limit and every opening fits
  it (`apps/client/test/openings.test.ts`). Fixed as UX in T3.
- **R2. Change star thresholds / narrow the 2★ band (BUG-008/012).** Stars are three independent
  conditions (GDD §7.4, CoC-style); changing them would invalidate the solver tuning, Core star gates
  and payouts. Proximity is surfaced instead (T4, T6).
- **R3. Repeat clears paying after a worse run (BUG-010).** Pay is per star earned, documented on the
  army builder and result (baseline). A lower outage with the same stars is the same result.
- **R4. Warn about 4× speed (CONF-020).** The tester's automation clicked slowly; speed is a player
  choice and pausing (Space) exists. Not worth UI.
- **R5. Text truncation (CONF-008/010).** Not a game bug (see §1 item 9).
- **R6. Identical percentages (BUG-020/024) and low defense contact (BUG-022).** Correct behaviour.
- **R7. Ring tip "Cutting won't work here" (CONF-007).** True for the ring; the tester's jump came from
  the cascade, not the cuts (same 82.3% without Amplifiers).
- **D1 (deferred, owner decision). Six networks top out at 2★.** "All dark" needs every Border Router
  destroyed, and on Star, Ring, Maze, ECMP, Fortress and Backbone the unused door is unreachable once its
  neighbours fall, so no known plan reaches 3★ (PROGRESSION §3.1). This plan makes it visible (opening
  `stars`, T3/T4/T6). A rules change — e.g. a Border Router with no alive neighbour counts as dark — would
  make 3★ possible but changes the sim, the solver tuning and every pinned plan; decide separately.
- **D2 (deferred). Fortress is bimodal (0★ or 2★) with small timing changes.** T8 picks the most robust
  text; if it cannot reach 90%, a layout/balance change is a separate decision (the preset is shared with
  the sandbox).
- **D3 (deferred). Revenue collection effect (report Q10).** Untested by the playtest; out of scope.

## Results — verification round 1 (T10)

Run on the uncommitted working tree after T1–T9 (2026-12-04). The verifier did not change any source.

### Checks

| Check | Result |
|---|---|
| `npm test` | **28 files, 465 tests, all pass** (baseline 27 / 350). |
| `npm run typecheck` | clean (exit 0). |
| `npm run build` | passes (exit 0). The only output is the usual chunk-size warning, 748 kB main chunk. |
| `npm run playtest:smoke` (with `playtest:server`) | passes: Porch Light 3★, 100%, `total`, no console errors. The rewritten `_smoke.md` was restored, since only a tick count changed. |

### Goals

- **G1 — MET.** See the checks above.
- **G2 — MET.** Every network has `opening.stars`. `campaign.test.ts` has a new per-network test that `PLANS[key].army` deep-equals
  `opening.army` and `PLANS[key].min === opening.stars`, and the existing plan test still reaches `min`.
  `apps/client/test/openings.test.ts` (fits the Core and its payloads) passes unchanged. Knock is `{syn:1, ping:6}`, Fortress `{ping:13, syn:2}`.
- **G3 — MET.** `packages/sim/test/openings.test.ts` "Every Known opening…" has one case for each of the 15 networks (the `covers all 15`
  check), and no case is skipped. Each case pins its text with regexes and replays the plan with jitter. I checked
  every door word in the texts against the layouts (west/north/east → border ids), and every plan is a literal reading.
  Re-measured independently (100 runs, seed 1): Porch 95%, Star 97%, every other network 100%. Fortress (new text) got 100/100 on each
  of seeds 1–5; the old text got 39/41/41/27/35. The Fortress wait (0–11 s) and the Ping spacing (1–4 s) have robustness tests.
- **G4 — MET.** `armyPick.initialArmy` returns the opening for every network at its own Core and at Core 5, whatever army
  was saved. `addBlockedReason` is non-null exactly when the + button is disabled (exhaustive test over every Core and payload).
  `ArmyBuilder.tsx` shows the reason in a visible `muted small` line with `aria-live`, adds `aria-describedby`, shows
  "Known opening (reaches N★)" and "up to N squads", and hides the Pings-only prediction while the suggested army is selected.
- **G5 — MET.** No "loss" copy is left in `apps/client/src` or `HOW_TO_PLAY`. `abandonCopy` states the stars and outage you keep
  and the cut-off sentence. `RaidHud.AbandonConfirm` feeds it from `starProgress` and `nodeStatus` on the live sim (`raidControls.test.ts`).
- **G6 — MET.** In `sim.ts`, `score()` now needs `!cutoffPending(s)` before it ends `exhausted`. `cutoffPending` reports a pending routing change
  (`changeAt >= 0`, or a cable whose "both ends alive" state differs from `routingUp`, which catches a building destroyed on the
  scoring tick), or an alive weighted building that is unreachable (DNS rule included, through the new shared `reachNow`) and not yet breached.
  The wait has a bound, because an unreachable building always breaches and the raid clock still caps it. `scenarios.test.ts` adds DNS-loss and
  same-tick-destruction scenarios, and both assert a breach after the last death. Scenario 4's hash changed for a legitimate
  reason: the end now waits for the cable to converge back up, and the test asserts `end.tick === lastRoutingChanged.tick`.
  **SIM_VERSION `m0-sim-2`:** nothing keys on it. Progress, battles and saves never compare it, and `game.openReplay` warns only on
  `balanceVersion`, so the bump breaks nothing. The flip side: an old `m0-sim-1` replay that ended `exhausted` with clocks running now
  plays on past `file.ticks` with no warning, so the replay bar reads e.g. "1:40 / 1:31" and the result can differ from the saved summary (F4).
- **G7 — MET.** `predictFlood` returns `defenseKills` and `unitsSent`. Tests: Rate Limiter 32 comes first from every ECMP door,
  `defenseKills` equals a real `runToEnd` on 3 networks, Speed Bump shows no Rate Limiter kills, and `ecmpSplit` is non-null on ECMP and null on Porch.
  `ScoutPanel` shows the losses line, "Most losses" in each door row, firewall fail modes and the split sentence.
- **G8 — MET as specified** (`postmortem.test.ts` T4 block): when all-dark is missing it names Border Router 3 on Maze, ECMP never says
  "another border", `lossBreakdown` totals match, and 4 stranded Amplifiers are reported on Two Fronts. The wording is incomplete once the bug below is known (F2).
- **G9 — NOT MET (the requirement itself was wrong).** The tests pass, but the behaviour is wrong for Ping squads. The plan's §1 item 4
  ("a unit at a live border whose every neighbour is destroyed has no next hop and holds forever") holds only for **Amplifiers**
  (`spof_link` finds no usable cable, so `NO_TARGET` and the unit holds). For a Ping, `chooseTarget` from that border finds no service or infra, falls
  through to "Border Routers last", and picks **the door it is standing on** (distance 0). It attacks that door and destroys it.
  Measured with the sim headlessly (`noWayIn` from `raidControls.ts`): one Ping squad sent into a no-way-in door at tick 400
  destroys it on ECMP Split (82%→91%), Ring (82%→91%) and Backbone (82%→91%). On Fortress it reaches **3★ / 100% `total`**.
  With the **opening armies unchanged**, holding back the last 1–2 Ping squads and sending them into the dead-end doors gives
  **3★ on ECMP Split, Ring and Fortress** (deterministic timing). `game.deploy` now refuses every payload at such a door, and the
  toast and `HOW_TO_PLAY` say "squads sent there would sit at the door". So T5 blocks the only way to take the last Border
  Routers. Before T5 that worked. This is a regression and false copy (F1). It also weakens the premise of D1 and of the
  "tops out at 2★" copy: a 3★ plan exists on those networks without any rules change (F5, owner decision).

Other spot checks found no problems: `campaign.ts` texts and hints (Two Fronts hint, Star/Ring/ECMP "at once is safe", where only Pings have
`loadTraversing`), `combatView.defenseTally`, the `standing` line and the `aura` legend, defense milestone toasts in `game.handleEvents`,
`tracerouteText`, `BorderList` "· destroyed", the loss line and the `topDefenseOnEveryDoor` wiring in `RaidResult.tsx`. Knock First's hint ("wait a few
seconds") and text ("Right after") differ slightly, but the measured window (0–8 s) makes both true. No change is needed.

Pending item from T8/T9: `docs/design/PROGRESSION.md` still reads "Fortress | 2 | was 45%; rewritten, see below", and its Fortress bullet
says the text is "rewritten separately to pin that wait". Both are stale (F3).

### Follow-up tasks

| Wave | Tasks |
|---|---|
| 1 | F1, F2 (disjoint files; F2 only imports the existing `noWayIn` export, which F1 must keep) |
| 2 | F3 (docs, after F1+F2 so copy matches), F4 (touches `game.ts`, so after F1) |
| — | F5: owner decision, not an implementation task |

**F1 — "No way in" applies only to payloads that would hold (Amplifiers); Pings attack the door.**
- Files: `apps/client/src/raidControls.ts`, `apps/client/src/game.ts` (`deploy` only), `apps/client/src/ui/BoardA11y.tsx`,
  `apps/client/test/raidControls.test.ts`, `apps/client/test/boardA11y.test.ts`.
- Change: keep `noWayIn(sim, border)` (geometry, used by the result screen). Add `wouldHold(sim, border, payload)`, which is true when the
  door is no-way-in and the payload's profile gets no target from it (use the sim's `chooseTarget(sim, profile, idx, -1)`:
  no node and no link). That is Amplifiers today. In `game.deploy`, refuse only when `wouldHold(...)` holds for `r.payload`, with the
  current toast reworded to "Amplifiers sent there would sit at the door". In `BorderList`, tag the door "dead end". When the selected
  payload would hold, set `aria-disabled` with a title naming the fallen building(s). Otherwise the title reads e.g. "Nothing is left
  behind Border Router 3: a Ping squad sent here attacks the door itself."
- Acceptance: a new test on a real sim. On ECMP Split with the opening army (3 SYN into BR2, 8 Pings one a second into BR4, then from
  tick ≥ 300 one Ping squad into each door where `noWayIn` is true), the run ends `total` with 3★. Also: `wouldHold(...,'amp')` is
  true and `wouldHold(...,'ping')` false on Two Fronts once Firewalls 20 and 21 fall. No copy says Pings would "sit at the door". The
  existing noWayIn tests still pass.

**F2 — "Try next" points at the dead-end door.**
- Files: `apps/client/src/postmortem.ts`, `apps/client/src/ui/RaidResult.tsx`, `apps/client/test/postmortem.test.ts`.
- Change: add `PostmortemOpts.deadEndBorders?: number[]`, the standing borders with `noWayIn(r.sim, b)` in the final state, computed in
  `RaidResult`. When all-dark is the missing star and some standing border is a dead end, the try-next says e.g. "Try next:
  everything dark needs every Border Router destroyed, and Border Router 3 is still standing with nothing left behind it.
  Keep a Ping squad back and send it straight into Border Router 3: it attacks the door itself." Drop the "tops out at 2★" suffix in
  that case. Otherwise keep the current sentence.
- Acceptance: a postmortem test on a real Fortress or ECMP 2★ run where a standing border is a dead end. The sentence names it and
  contains "send it straight into". The existing Maze test (no dead ends: BR 2/3/4 have live neighbours) is unchanged.

**F3 — Docs: Fortress numbers and the corrected dead-end rule.**
- Files: `docs/design/PROGRESSION.md`, `docs/HOW_TO_PLAY.md`.
- Change: PROGRESSION §3.1 table row 13 → "100% (was 45%; 27–41% across 5 seeds)". Replace the Fortress bullet with the shipped
  text ("2 SYN Floods into the east Border Router 3, then the 13 Pings alternating west Border Router 2 and north Border
  Router 4, one a second"), 100% 2★ for each of 5 seeds, robust to any 0–10 s wait and 1–4 s Ping spacing. With that, D2 is resolved
  and needs no fallback. In "Why the 2★ networks stop at 2★", say that a Ping squad sent into a standing door with nothing behind it
  attacks that door, so 3★ is reachable on ECMP Split, Ring and Fortress by holding Pings back. The *known openings* stop at 2★.
  HOW_TO_PLAY: rewrite the "No way in" bullet to match F1 (Amplifiers can't leave such a door and the game won't send them; Ping squads attack the
  door itself). Make the stars bullet say "the known opening tops out at 2★", not "the best known plan". Fortress needs no other change in
  HOW_TO_PLAY: it quotes no Fortress opening.
- Acceptance: the docs match the F1/F2 copy and the `campaign.ts` Fortress text word for word. No code changes.

**F4 — Warn when a replay was recorded on another sim version.** (small)
- Files: `apps/client/src/game.ts` (`openReplay` only).
- Change: next to the `balanceVersion` toast, add `if (file.simVersion !== SIM_VERSION) toast('Replay was recorded on sim
  ${file.simVersion}; it may end differently', 'bad')`.
- Acceptance: typecheck and tests pass. Opening an `m0-sim-1` replay shows the toast.

**F5 — Owner decision (not an agent task): ECMP Split, Ring and Fortress can reach 3★.**
The measurements in G9 show 3★ with the unchanged opening armies once Pings may enter dead-end doors (after F1). Decide whether
to (a) leave the openings at 2★ and let F2's "Try next" point players at it, or (b) rewrite those openings to 3★ (re-run the
T1/T8 reliability bar, update `opening.stars`, `PLANS.min`, Core star gates in PROGRESSION §3.1 "Best reachable stars"). Deferred
item D1 (a rules change) is no longer needed to make 3★ possible on these three. Star, Maze and Backbone were not shown to change: Backbone
still leaves Border Router 3 standing, and it is not a dead end.

## Results — verification round 2 (after F1–F4)

The verifier did not change any source. F5 is still an owner decision: the openings stay at 2★, and "Try next" points at the dead-end door.

### Checks

| Check | Result |
|---|---|
| `npm test` | **29 files, 473 tests, all pass** (round 1: 28 / 465; baseline 27 / 350). |
| `npm run typecheck` | clean. |
| `npm run build` | passes (chunk-size warning only). |
| `npm run playtest:smoke` | passes: 3★, 100%, `total`, no console errors. `_smoke.md` was restored because only the tick count changed. |

### Follow-ups

- **F1 — MET.** `raidControls.wouldHold` asks the sim's `chooseTarget` on a private shallow copy. The copy has fresh `nodes` and `links`, and
  `rows`, `aliveCache` and `upCache` are reset. The door's neighbours are removed with `destroyForPreview`, whose `recomputeRouting` only
  *reassigns* `rows`, `spof` and `routingVersion` on the copy, so the live state is never mutated. A test confirms this: a clean replay of the same inputs
  gives the same result. The copy is justified: right after a fall, the live cables stay routed for the convergence delay.
  - `game.deploy` refuses only when `wouldHold` is true, which today means Amplifiers.
  - `BorderList` tags the door "dead end", disables it only for a payload that would hold, and otherwise titles it with
    `deadEndText`.
  - Tests: Amplifiers are true and Ping/SYN false on Two Fronts. On ECMP, the opening army plus one Ping squad per dead-end door ends `total` at 3★.
    The exact refusal string "No way in from Border Router 2: Firewall 20 behind it is destroyed. Amplifiers sent there would sit at the
    door; pick another Border Router." is asserted, so the example in the docs matches `fallenBehind` output.
- **F2 — MET.** `deadEndBorders` comes from `noWayIn` on the final sim. The dead-end branch runs only when `sev3 && sev2`, i.e. when all-dark is the
  only missing star. It sits above the overlap and top-defense advice, which is right: with only that star missing, the dead-end door is the
  actionable fix. Real-run tests cover Fortress ([3]) and ECMP ([2, 3]), plus a mixed standing/dead-end case. Maze is unchanged.
- **F3 — MET, apart from one claim (F6).** The PROGRESSION Fortress row now reads "100% (was 45%; 27–41% across 5 seeds)", and the Fortress bullet quotes the
  shipped text word for word. "Why 2★" now says the plateau belongs to the known openings, not the rules. HOW_TO_PLAY has a "Dead ends" bullet and
  says "the known opening tops out at 2★".
- **F4 — MET.** `storage.simVersionNote` (with a test) is toasted in `game.openReplay`. Every replay the client creates (`game.replayFile`, `overnight.ts`)
  stamps `SIM_VERSION`, so only old or imported replays trigger it.

### Goals G1–G9

**ALL MET.** No sim source changed in this round, so G2, G3 and G6 stand as measured in round 1. G9 now matches the sim. Amplifiers, which
would hold forever, are refused with a reason. Pings are allowed, and they take the door down.

### Remaining follow-up

**F6 — Dead-end copy overstates what SYN Floods do (small, docs plus one string).**
Both HOW_TO_PLAY ("Ping and SYN squads sent there attack the door itself and can destroy it") and PROGRESSION §3.1 ("A Ping or
SYN squad sent into it … can destroy it") make this claim. Measured on Fortress against dead-end Border Router 3, a SYN Flood attacking a Border Router does about
6 health points a second (60k raw per 10 s), and the door has 2,000 points. So one SYN needs about 5.5 minutes, three need about 110 s, and the raid is 90 s.
A run with 3 extra SYNs sent at tick 400 still ended `time` with the door standing at 1,100. One Ping squad destroys it. A player who follows the docs and
sends SYN Floods wastes them. In-game, `deadEndText(…, 'syn')` reads "a SYN squad sent here attacks the door itself", which is literally true but implies it helps.
- Files: `docs/HOW_TO_PLAY.md`, `docs/design/PROGRESSION.md`, `apps/client/src/raidControls.ts` (`deadEndText` only),
  `apps/client/test/raidControls.test.ts`.
- Change: in the docs, say Ping squads take a dead-end door down, while SYN Floods attack it but barely scratch it. For `deadEndText` with `syn`, write e.g.
  "Nothing is left behind Border Router 3: a SYN Flood sent here only scratches the door; send a Ping squad to take it down."
  Leave the Ping and Amplifier strings unchanged.
- Acceptance: no doc says a SYN can destroy a dead-end door. A test asserts the `syn` string mentions a Ping squad, and the existing Ping
  string assertion is unchanged.
- Can run alone (no other open task).
