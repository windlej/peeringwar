# Verifier — verify-combat (tactician + art director)

Branch `fix/playtest-m05` at `8fc72ce`, server `http://localhost:5199`. Chromium through `playtest/lib.mjs`.
Scripts: `playtest/runs/verify-combat/01…06*.mjs` (logs `01.log`, `01-maze.log`, `02.log`…`06.log` beside them).
Screenshots: `playtest/shots/verify-combat/`.

**Shortcuts:** seeded profiles (Core 3 with Core 1–2 at 3★; Core 5 for Fortress/Fail Open; Core 1 for the battle log). `__pw` is used for read-only state (tick, preview, traceroute, toasts, node screen positions) and for raising the speed to 4× after deploys are done. `autoPlayRaid` (sets payload and speed through `__pw`) was used only for the C11 test attack, the D6 Porch Light raid and one C1 sample. All B7 attempts were played through the real UI: ArmyBuilder button, payload radio buttons, border clicks and the Space key.

## Status

| ID | Status | Evidence |
|---|---|---|
| B6 | fixed | The scout legend reads "From Border Router 4: Ping → **NOC** · SYN → Firewall 20 · Amp → Router 15–Router 10 cable" (`01.log`, `star-04-scout-border-4.png`). Arming Traceroute sets `preview: null`, which clears the earlier border's overlay (`star-05-trace-armed.png`). When the attack starts, `preview` is null and the route preview is gone (`star-07-attack-start.png`). The traceroute path deliberately stays on screen and is labelled "NO RULES · FAIL-CLOSED". |
| B7 | **partial** | The ArmyBuilder shows "Known opening: …" and **Use suggested army**, which sets Star to ping 6 / syn 3 / amp 2 (46/50 Gbps) and then reads "Suggested army selected" (`star-01/02-army-*.png`). **Star**, with the opening followed in real time: **2★**, 82.3% dark (`star-09-result.png`). **Maze**, with the opening followed in real time: **0★** (29.4%) on both attempts. Amp deploys landed at ticks 12–22 and pings at 30–78 (`01-maze.log`, `03.log`, `maze-09-result.png`, `maze-retry-result.png`). **Maze** with the Amps and the first Ping sent while paused at tick 3: **2★**, 82.3% (`04.log`, `maze-paused-result.png`). The UI is in place, but the Maze opening as written does not reproduce at human speed. |
| C1 | fixed | The postmortem names the top defense and its damage ("Rate Limiter 32 stopped 27 of 50 pings (2.1M damage)"). It adds a "Try next" line, and both the Attackers and Defenses tables now show damage (`02.log` C11-section Star result, `star-09-result.png`). |
| C11 | fixed | The Test-attack result uses the defender's voice: "TEST ATTACK ON YOUR NETWORK · Your network was hit · The attack flooded… · Their attackers / Your defenses". **Fix my network** opens the editor with the weak cable 102 selected (`03.log`, `c11-testattack-result.png`, `c11-after-fix.png`). |
| C12 | fixed | Fortress scout labels its gates FAIL-CLOSED ×3 and FAIL-OPEN ×1. Fail Open scout shows FAIL-OPEN on the north gate and FAIL-CLOSED on the west and east gates. No gate reads "RULES ?" (`c12-fortress-scout.png`, `c12-failopen-scout.png`). |
| C15 | **partial** (confirmed) | "Core 3" went from 84 px to 44 px and is still the largest text on the screen. Status (100% · 48 · 2 weak) now sits on the same row as Attack (y 807 vs 801), but 412 px apart. The network itself is still small: its bounding box is **426×118 px on a 1440×900 canvas** and **313×87 px at 1280×720** (`02.log`, `1440-home.png`, `1280-home.png`). |
| C16 | fixed | Locked cards show a lock SVG and "Unlocks at Core 4", and their aria-label ends "Locked: unlocks at Core 4." Empty stars are outlined (`1440-map.png`, `1280-map-locked.png`). |
| C17 | fixed | The dotted grid is visible. Auto-fit makes the network 556 px wide on an 872 px canvas (64%; it was about 30%). The refused ghost has a dashed outline, an ✕ and the label "Overlaps the NOC", and the refused click toasts "Overlaps the NOC" (`1440-editor-ghost-noc.png`, `02.log`). |
| C18 | fixed | There is one payload radiogroup. The second row is the Border Router list, which is a different control. "End raid" is a red-outlined danger button behind a divider, 37 px from Traceroute (it was 8 px). The scout clock reads "Auto-start in 0:27" (`01.log` geometry, `star-07-attack-start.png`, `1280-raid-attack.png`). |
| D2 | fixed | The empty-star stroke `#7486a3` on the card `#0e1a2d` measures **4.72:1** (computed). Pips use the same `--empty-mark` inset outline. |
| D3 | fixed | The hero has one filled "Play now". The header CTA is outline only (`1440-landing-hero.png`). The old mid-grey band, where black text sat on `~#9a9ea8`, is now a dark slate band with light text (`landing-scroll-sheet.png` panel 4 vs `shots/artdirector/landing-scroll-5.png`). |
| D6 | fixed | The row has a `›` chevron that rotates 90° when expanded, a pointer cursor, a hover background (transparent → `rgb(14,26,45)`) and `aria-expanded` that toggles false→true (`05.log`, `battlelog-hover.png`, `battlelog-open.png`). |
| D7 | fixed | Help has 20 `<kbd>` caps with one action per line, in Raid / Editor / Camera columns (`1440-help.png`). |

### Art-director critique (1440×900 and 1280×720)
- **Home (C15):** the hierarchy is calmer, and the status is now with the actions. The network is still a thin strip in empty space, though: about 30% of the width and 13% of the height. The left column at 1280×720 is an inner scroller that clips "Core 4 adds" (scrollHeight 597 > 490). The next step is scaling the home camera to fit.
- **Raid HUD:** the legend, payloads, border list and controls form one clear bottom panel. End raid finally reads as dangerous. At 1280×720 it fits without clipping. On the selected border pill, the "· top" sub-label nearly disappears.
- **Map:** the outlined stars and lock badges read well. At 1280×720, scrolled card text runs underneath the floating credits/stars chips because the top bar has no backing (`1280-map-locked.png`).
- **Editor:** this is the strongest improvement. The ghost explains itself.
- **Landing:** the hero is clean. The night→day transition still passes through a slate band (panel 4) before it snaps to white (panel 5). That is acceptable, but it is not a smooth fade.
- **Help:** it scans much better. The key caps sit far from their labels across a wide gap, and the modal still scrolls at 1440×900 (934 vs 808 px).

## New issues

### F-verify-combat-01 · S2 · Teaching · The Maze "Known opening" gives 0★ when played as written in real time
- **Expected:** following the Known opening (4 Amps into Border Router 3 at once, then 6 Pings into Border Router 4, one a second) reaches the pinned 2★.
- **Observed:** two real-time attempts got 0★ at 29.4%. The deploys landed at ticks 12–22 (Amps) and 30–78 (Pings) because they had to be clicked after "Start now". Sending the Amps and the first Ping while paused (tick 3) gave 2★. The opening text never mentions pausing.
- **Repro:** 1) Core 3 → Map → 9. Maze → Use suggested army → Start raid → Start now. 2) Click Amplifier, click BR3 ×4, click Ping, click BR4 once a second. 3) The result is 0★.
- **Evidence:** `playtest/shots/verify-combat/maze-retry-result.png`, `maze-paused-result.png`; `runs/verify-combat/03.log`, `04.log`.
- **Confidence:** high (2 of 2 real-time runs at 0★; the paused run at 2★).

### F-verify-combat-02 · S3 · Postmortem · The known opening's own pacing is flagged as a jam
- **Observed:** on Star (2★) and Maze, the postmortem says "Your squads overlapped on the entry cable at Border Router 4 and jammed it (0:02–0:08)". It then says "Try next: wait for the entry cable to clear…", which contradicts the "one a second" in the opening. A winning plan is told it was the mistake.
- **Evidence:** `star-09-result.png`, `maze-paused-result.png`, `01.log`. **Confidence:** high.

### F-verify-combat-03 · S3 · Postmortem · Amplifiers always show "0 dmg"
- **Observed:** Amplifiers show 0 damage in the Attackers table even in the Maze 2★ run, where an Amp-flooded cable cut 12 buildings. This reads as "Amps did nothing".
- **Evidence:** `01.log` / `04.log` result panels. **Confidence:** medium. Needs confirmation that cable flood damage is meant to be excluded.

### F-verify-combat-04 · S3 · Feedback · "Fix my network" toast uses an internal ID
- **Observed:** the toast reads "Weak cable 102: nothing backs it up…", but elsewhere cables are named by their endpoints ("Border Router 2 to Router 10").
- **Evidence:** `03.log`, `c11-after-fix.png`. **Confidence:** high.

### F-verify-combat-05 · S4 · Scout labels · Gate fail-mode labels collide
- **Observed:** on Fortress, "FAIL-CLOSED" runs into a cost tag ("FAIL-CLOSED10"), and the south "FAIL-OPEN" overlaps the NOC label and the DNS icon.
- **Evidence:** `c12-fortress-scout.png`.

### F-verify-combat-06 · S4 · Map / Home at 1280×720
- **Observed:** Map cards scroll underneath the floating top chips, which have no backing. On Home, the left column is an inner scroller that clips "Core 4 adds".
- **Evidence:** `1280-map-locked.png`, `1280-home.png`, `06.log`.

### F-verify-combat-07 · S4 · Navigation · The logo on the Map goes to the landing page
- **Observed:** clicking "Peering War" on the Map set `screen` to `landing` (`03.log`). This may be intended, but a returning player probably expects Home. **Confidence:** low (needs a design call).

## Console & page errors
None. Every script reports "No console errors, page errors, or failed requests were captured." (`01.log`…`06.log`).

## Limits
- I made 3 Maze attempts and 1 Star attempt, so the B7 star counts are a small sample. Real-time tick jitter is about 3–10 ticks per click.
- `fullPage` screenshots do not work on the landing page because it scrolls an inner `.landing` element. I captured it by scrolling that element instead.
- I did not re-run the original tactician scripts verbatim. Their flows were adapted into 01–04, because the HUD and ArmyBuilder selectors changed.
- C15 "before" is the art director's description and `shots/artdirector/home.png`. I did not re-measure the old font size.
- Early harness errors in my own navigation (the `01-error.png` and `03` battle-log timeouts) were selector mistakes on my side, not game bugs. Script 05 redid the battle-log check.
