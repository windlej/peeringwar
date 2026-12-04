# Campaigner — round 2 (progression, economy, Overnight)

## What I played

1440×900 Chromium against the dev server at `http://localhost:5199` (plus one 1280×720 pass). Three focused runs:

1. **Core 1 → Core 2 journey** (`openGame({ seed: true })`, 150 credits, empty Map). Played all three Core 1 networks with the real ArmyBuilder and canvas clicks: Porch Light = 4 single Pings on its one border ~10 ticks apart; Two Doors and Night Watch = **two squads per door**, doors paired, 20 and 30 ticks between the pairs. All three reached **3★ / 100%**. Then re-cleared Porch Light for the repeat rate, forced 8 h of revenue, upgraded to Core 2, and used the editor (Auto-Cable twice, place, L2, sell, Ctrl+Z, reload).
2. **Overnight + Core 2 seed**: `{raidsPlayed: 3, lastOvernightAt: now−10h, credits: 400, revenue: {pending: 0, at: now−10h}}`; then a separate `{core: 2, credits: 1200, best: {porch: 3, doors: 3, watch: 3}}` profile; then a 1280×720 `seed: true` pass.
3. **Fresh pass**: a seeded 3★ profile played Two Doors as a deliberate rush (all four squads on one border) to force the pacing tip, then placed a Customer Hub near the network and ran Auto-Cable to confirm it fills a real gap.

**Shortcuts disclosed:** seeded profiles exactly as above; `game.accrueRevenue(8h)` for the storage cap; `game.seekReplay(totalTicks)` to jump the overnight replay to its result; `raid.speed = 4` during raids. Every deploy, Start, Upgrade, Watch, Auto-Cable, Sell/Undo and reload was a real UI action. The 10 h revenue was genuinely accrued by the profile load (seed set `revenue.at` 10 h back), not forced.

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **B8** · Overnight · hit vs Lights on / Fix my network dead end | **Fixed** | `playtest/round2/shots/campaigner/20-overnight-home-r2.png`, `22-overnight-result-r2.png` (round 1: `playtest/shots/campaigner/20-overnight-home.png`, `23-fix-my-network.png`) | `Back online by morning · 65% was dark at worst` is directly under “Your network was hit”. At Core 1 the panel now offers **Watch the replay**, no **Fix my network** (`watchVisible:true`, `fixVisible:false`); opening it shows the replay result with `This happened overnight. The damage was repaired by morning.` and no dead-end Fix button. The status strip still says `100% Lights on`, but the repair line now explains the contradiction. |
| **C2** · Progression · upgrade price hidden until star gate met | **Fixed** | `01-home-start-r2.png`, `07b-home-repeat-r2.png`, `30-core2-home-r2.png` (round 1: `01-home-start.png`, `30-core2-home.png`) | At 0★ the blocked button already reads `Upgrade to Core 2 · 5★ + ₵250`, with `Earn 5 more stars on the Map, and have ₵250 (you have ₵150).` Ready state reads the same price and `Ready to climb`. Seeded Core 2 at 0★ reads `Upgrade to Core 3 · 6★ + ₵600`. |
| **C3** · Overnight · “1 min ago” stamps and clone raids | **Fixed** | `20-overnight-home-r2.png` (round 1: same file name in `playtest/shots/campaigner/`) | 10 h absence produced `Paced Pings, east border · 4 h ago` and `Pings from west and east · 6 h ago`. Borders and tactics differ (`firstBorder: 3` vs `2`). Both outcomes still coincide at `2★ · 64.5% dark`, which the claimed fix explicitly allows (the same-outcome coincidence is the known S4 already recorded in `FIXES.md`). |
| **C6** · Economy · repeat rate invisible / cap overflow silent | **Fixed** | `05-repeat-clear-r2.png`, `06b-map-gate-met-r2.png`, `07b-home-repeat-r2.png`, `08-revenue-capped-r2.png` (round 1: `05-repeat-clear.png`, `08-revenue-capped.png`) | Replay of 3★ Porch paid `+₵27 repeat clear · 15% pay` (first clear was +₵180). All three 3★ Map cards show `repeat clear · 15% pay`; Home’s next line also shows it. At the cap the chip reads `Collect ₵150 full` and Home says `Revenue stored ₵150 of ₵150 · full: income is being lost. Collect it up top.`; collecting paid +₵150. |
| **C7** · Difficulty · paced Two Doors/Night Watch landed 2★ / no pacing hint | **Fixed** | `03-result-doors-r2.png`, `03-result-watch-r2.png`, `50-pacing-tip-r2.png` (round 1: `03-result-2.png`, `03-result-3.png`) | The advised plan (two squads per door, left-door second ~2 s later) reached **3★ / 100%** on both in the live client (`ticks 608` and `387`), so 3★ is not tick-perfect under that plan; clicks still slipped ~1–2 ticks. A deliberate rush produced 2★ / 75% and the result shows `For 3★: two squads through each door, and send the left door’s second squad within 3.5 seconds of its first.` plus the jam-specific “Try next”. |
| **C14** · 1280×720 · Upgrade CTA below the fold | **Fixed** | `playtest/round2/shots/campaigner/40-home-1280x720-r2.png` (round 1: `playtest/shots/accessibility/…` cited in ISSUES) | At 1280×720 the button rect is `top 347.5 / bottom 390.5`, fully inside the 720 px viewport (`upgradeInViewport:true`). The claimed y=413 differs because this seed has 0★/short copy, but the defect is gone. The “Core 2 adds” list below it is a separate known residual (N-01). |
| **D4** · Map copy · “5 unlock Core 2” static/ambiguous | **Fixed** | `06a-map-3stars-r2.png`, `06b-map-gate-met-r2.png`, `31-core2-map-r2.png` (round 1: `06-map-after-core1.png`, `31-core2-map.png`) | At 3★: `3 of 9 stars · Core 2 needs 5★ + ₵250 · 2 more stars to go`. After the gate: `9 of 9 stars · 5★ reached: upgrade to Core 2 on Home for ₵250`. Completed Core 1 on the Core 2 seed: `9 of 9 stars · Core 2 unlocked`; Core 2 current: `0 of 9 stars · Core 3 needs 6★ + ₵600 · 6 more stars to go`. |
| **D5** · Auto-Cable · first use says nothing to add | **Fixed** | `12a-autocable-first-r2.png`, `51-autocable-gap-r2.png` (round 1: `12-autocable.png`) | First use on the untouched starter toasts exactly `Already fully wired. Auto-Cable fills gaps when you add buildings.` After placing a Customer Hub near the network, Auto-Cable toasts `Auto-Cable added 1 cable` and adds exactly one link to the new Hub (`links 6→7`, `linkedToNew:true`). A deliberately far router correctly got the “move buildings closer” message. |

## New findings

### N-campaigner-01 · S4 · Home 1280×720 · “Core 2 adds” list is clipped by the left column (known-open re-confirmation)
- **Expected:** At the declared minimum 1280×720, all four items in “Core 2 adds” should be readable, or the column should show an obvious scroll affordance.
- **Observed:** Only `SYN Flood` and part of `Firewall rules` are visible; `Traceroute` and `Level 2 buildings` sit below the inner column’s `max-height: calc(100% - 230px)` (490 px at 720). The page itself does not scroll (`document/body scrollHeight = 720`), so the only way to reach the rest is to scroll the narrow left pane, which has no visible scrollbar. The upgrade CTA above it is fixed and visible.
- **Repro:** 1) Open with viewport 1280×720 and a returning Core 1 seed. 2) Stay on Home. 3) Compare the `CORE 2 ADDS` list with the viewport; scroll the document (no movement), then scroll the left column.
- **Evidence:** `playtest/round2/shots/campaigner/40-home-1280x720-r2.png`, `41-home-1280-scrolled-r2.png`; metrics: `home-core 92→582`, `unlocks-h top 462.5`, `unlocks list top 488.5 / bottom 725.5`, `docScrollHeight 720`.
- **Confidence:** high.
- **Note:** `FIXES.md` already lists the Core 2 adds list clipping at 1280×720 as an open S4; this re-confirms it after the C14 fix. **Not a regression.**

No new S1–S3 issue and no regression surfaced in this pass. The old “Watch the replay / Simulate a night” tight spacing and the two overnight raids sharing the same 65% outcome remain the known S4s already recorded in `FIXES.md`.

## What worked

- **The new Two Doors/Night Watch plan is genuinely 3★.** Two squads per door (not alternating single squads) cleared each at 100% in the live client, so the C7 copy is describing a real, achievable line rather than an exact-tick secret.
- **Core 1 economy still funds the gate comfortably.** First clears paid 3×₵180 = ₵540; after the repeat (+₵27) and ₵150 revenue the wallet was ₵717, and the ₵250 Core 2 upgrade left ₵617. No grinding needed.
- **Repeat pay and cap overflow are now self-explaining** on the Map card, Home next line, result payout and storage line.
- **The genuine returning-player revenue path worked:** seeding `revenue.at` 10 h back produced exactly ₵150 pending (the cap) on first Home paint, with the full/overflow warning. This closes a round-1 limit where only forced accrual was tested.
- **Editor commit/undo/persistence still exact:** Router L2 cost ₵100, sell refunded ₵65, Ctrl+Z restored L2 and the credits, and a reload kept Core 2, ₵487, the 8-node/6-link layout and the expected `router 61 is not linked` issue.
- **No console errors, page errors or failed requests** in any of the three runs.

## Console & network errors

None. `ERRORS []` in all three scripts (console `error`, `pageerror`, and non-favicon `requestfailed` listeners from `lib.mjs`).

## Limits

- I climbed Core 1 → 2 only. Core 2→3 was inspected on a seeded profile (`₵600` / 6★), not earned, and no Core 2 network was played.
- One overnight seed only (10 h, 3 prior raids). Both raids were hits, so the “Held · +₵” branch and storage of 3+ overnight rows were not exercised.
- The overnight replay was watched briefly and then jumped to its result with `seekReplay(totalTicks)`; I did not watch the full 90 s at 1×.
- 3★ runs used real canvas clicks at 1× with tick waits; inputs can be ~1–2 ticks off the ideal spacing. They still reached 3★, but this is not a queued exact-tick proof.
- The 1280×720 pass measured Home only; Map/editor at that size were not re-audited in round 2.
- The rushed Two Doors run is one sample; the pacing tip was verified, but I did not sweep every spacing to map the 3★ window.
