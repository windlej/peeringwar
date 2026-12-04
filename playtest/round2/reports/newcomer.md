# Persona — newcomer — Round 2

## What I played

Three fresh browser contexts, **no seed** (true first visit), viewport **1440×900**, clean dev server on
`localhost:5199`. No profile injection, no `autoPlayRaid`, no state shortcuts. All navigation was real
clicks/keys; canvas targets were aimed with the harness's `window.__pw.stage.nodeScreen` helper. Speed
changes used the game's own **F** key.

1. `round2/runs/newcomer/01-journey-rush-paced.mjs` — landing → hero **Play now** → Home → **?** Help →
   Map → **1. Porch Light** → ArmyBuilder → 30 s scout + border preview → 4-click burst at 4× → 3★ →
   return → paced 4× at 2× → 3★. Landing CTA/fade and Help content sampled here.
2. `round2/runs/newcomer/02-exit-jam.mjs` — fresh landing → 4-squad burst at **1×** (the round-1 jam
   repro) → 1★ result; **Back to the Map** confirm (cancel, then abandon); start again → **reload**
   mid-raid; reload a second time.
3. `round2/runs/newcomer/03-stars-map.mjs` — repeat the 1× burst, wait for the star animation to
   settle, measure the result star row, then inspect Map/Home after a 1★ clear.

Logs: `round2/reports/newcomer-journey.log`, `newcomer-exit-jam.log`, `newcomer-stars-map.log`.

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **B3** raid exit | **Fixed** | `round2/shots/newcomer/r2-18-abandon-confirm.png`, `r2-19-abandon-result.png`, `r2-20-reload-abandoned.png`, `r2-21-reload-again.png` | Back mid-attack opens “Abandon this raid? It counts as a loss…” (Keep raiding / Abandon raid). Cancel leaves `phase:"attack"`; Abandon produces `endReason:"surrender"` result. Reload shows “Your last raid was abandoned when the page closed. It earned nothing.” exactly once; second reload shows no toast. |
| **B4** scoring UI | **Fixed** | `round2/shots/newcomer/r2-23-rush-result-settled.png`, `r2-17-rush-result.png`, `r2-22-star-head.png` | 1★ / 48.1% NOC-dark clear now lights only the **middle** slot: `[{half dark:off},{NOC dark:on},{all dark:off}]`, matching the gold “★ NOC dark” HUD chip. `aria-label` = “1 of 3 stars: NOC dark”. |
| **B5** combat feedback | **Fixed** | `round2/shots/newcomer/r2-15-rush-1x.png`, `r2-16-rush-mid.png`, `r2-17-rush-result.png`, `r2-13-paced-result.png` | 1× burst: jam toast “Entry cable jammed: wait for it to clear.” appears **once** and the 1★ postmortem says “Your squads overlapped on the entry cable at Border Router 2 and jammed it (0:02)” + “Try next: after each squad, wait…”. Paced 1/s run: no jam toast, 3★. |
| **C4** raid feedback | **Fixed** | `r2-16-rush-mid.png`, `r2-10-rush-mid.png`, toast snapshots in `newcomer-exit-jam.log` | Toasts now read “Routing changed around the Border Router 2–Router 10 cable”, “Routing changed around the Router 10–NOC cable”, “Entry cable jammed…”. No “Cable 100”/internal IDs. Each message appears once and persists for its 4 s lifetime; no repeated stack. |
| **C5** help | **Fixed** | `round2/shots/newcomer/r2-05-help.png` | Help now has “Your network between raids” covering **Credits, Revenue + storage (“₵150 to start; yours holds ₵150”), Overnight, Replays, Weak cables**, plus the existing routing/darkness/star/hotkey sections. |
| **D3** landing | **Partially fixed** | `round2/shots/newcomer/r2-01-landing-top.png`, `r2-02-landing-play-section.png`, `r2-03-landing-log-section.png` | Hero now has exactly **one filled** Play CTA and the header CTA is quiet outline (was two competing filled buttons). The fade no longer parks a section in grey: Play section is fully night `rgb(8,20,38)`, Dev log fully morning `rgb(239,237,239)`. Remaining: the page still has **four** Play buttons (header, hero, Play band, closing), two of them filled. |

### Details

**B3.** The confirm is a real `role="alertdialog"` with “Abandon this raid? It counts as a loss.” after
clicking the normal `Back to the Map` button during ATTACK. Keyboard/pointer cancel returned to a live
raid (`screen:"raid"`, `phase:"attack"`, confirm closed). Confirming gave `{stars:0, outagePct:0,
endReason:"surrender", ticks:35}` and a normal result panel with one exit. Reload interrupted the raid
at `tick:26`; after reload: `screen:"home"`, best unchanged, toast present. Second reload: `toasts:[]`.

**B5.** The round-1 repro had to be recreated at **1×** with four clicks in one sim tick. At 4× my first
attempt (4 clicks over ~0.3 s wall ≈ 12 sim ticks) was treated as paced and earned 3★/100%; that is the
new timing-based rule, not a failure (see Limits). At 1× the rush earned 1★/48.1% “time ran out”, and
the result explicitly names the overlap and gives the next action. The paced 2× run earned 3★/100% at
0:27 with no jam toast.

**C4.** Snapshot at 0.5 s: `["Go: click a Border Router to send a squad","Entry cable jammed: wait for
it to clear."]`. At 1.0–2.0 s the jam message is still present (single element, 4 s lifetime), then it
expires and “Routing changed around the Router 10–NOC cable” replaces it. No endpoint-less cable IDs.

**D3.** DOM: 4 buttons matching `/^Play/` — header `btn secondary sm`, hero `btn primary`, Play band
`btn secondary big`, closing `btn primary`. The hero's second action is “How routing works”, not a
second Play. The stat row (5/15/3 + legend) fits at 1440×900 without crowding.

## New findings

### N2-01 · S4 · chrome/copy · “1 stars” in the top bar
- **Expected:** Singular “1 star”.
- **Observed:** After the first star, the top-right chip on both Map and Home reads `★ 1 stars`
  (“₵ 210 credits · ★ 1 stars”).
- **Repro:** 1) Fresh play → clear Porch Light with any 1★ result. 2) Return to Map or Home. 3) Read the
  star chip.
- **Evidence:** `round2/shots/newcomer/r2-24-map-one-star.png`, `r2-20-reload-abandoned.png`.
- **Confidence:** high.

### N2-02 · S4 · Map card stars · leftmost star still filled for a NOC-dark-only clear
- **Expected:** With star slots now meaning specific conditions in the raid HUD/result, the Map card
  should either use the same condition slots or a clearly count-only visual.
- **Observed:** The Porch Light card after the 1★ NOC-dark clear shows **one filled leftmost star**
  (`★☆☆`), while the result/HUD for that same clear lights the **middle** “NOC dark” slot. The Map has
  no condition legend, so this may be intentional count rendering.
- **Repro:** 1) Earn 1★ on Porch Light where only the NOC went dark (four-squad 1× burst). 2) Back to
  the Map. 3) Compare the card's star position with the result screenshot.
- **Evidence:** `round2/shots/newcomer/r2-24-map-one-star.png` vs `r2-23-rush-result-settled.png`.
- **Confidence:** high on the mismatch; **needs confirmation** whether Map cards are meant to be
  count-only.

## What worked

- **The exit and reload paths now tell the truth.** Abandoning is a deliberate two-step action with a
  safe default (“Keep raiding”); the result explains “you called it off”; a reload reports the loss
  once and then stays quiet.
- **The star language is consistent where it matters.** The result star, HUD chip and aria-label all
  agree on the earned NOC-dark condition; the 1.5 s settled screenshot shows the middle star amber.
- **The first raid now teaches pacing through feedback.** The ArmyBuilder preselects the suggested army
  and states the Known opening (“4 Ping Floods into Border Router 2, one squad a second”); the hint
  (“Wait for the entry cable to clear”) matches it; a real burst gets a named jam toast and a postmortem
  that names the overlap, the tick, and the fix. The paced run is clean.
- **Toast text is human-readable.** Cables are named by endpoints, and each event is announced once.
- **Help closes the Home comprehension gap.** The new economy/defense section answers what credits,
  storage, Overnight, replays and weak cables are; “yours holds ₵150” is concrete.
- **The first raid's scope is explicit, even if the twist is deferred.** Porch Light still has one
  border and one path, so the routing-choice twist is not demonstrated there; but the scout legend now
  reads “From Border Router 2: Ping → NOC” and the result points to “Next: Two Doors, where the door you
  pick changes the path.” That is a legible hand-off rather than an unexplained gap.
- **Landing hierarchy improved.** One filled hero CTA, quiet header CTA, and dawn changes fully between
  sections instead of parking in mid-grey.
- No console errors, page errors or failed requests in any run.

## Console & network errors

None. All three scripts ended with `errorSummary(errors)` = “No console errors, page errors, or failed
requests were captured.”

## Limits

- **Jam timing is speed-sensitive.** The jam only reproduces when squads clump within the sim-time
  threshold: four clicks in ~0.3 s wall at 4× did **not** jam (3★), while the same four clicks at 1× did
  (1★). This matches the ¼-crossing-time heuristic, but it means “rushing” at high speed may not teach
  the lesson. I did not test 2× bursts or Shift+click.
- Porch Light is still a single-border, single-path network, so the round-1 “twist is not demonstrable
  in raid 1” observation is unchanged by design; I treated it as scope, not a new bug.
- Landing fade was sampled at the Play and Dev-log sections and their computed grounds, not
  frame-by-frame across the whole scroll.
- Map card star semantics (N2-02) are unconfirmed as intentional.
- Did not progress past Core 1 / Porch Light, so later networks, SYN/Amplifier, and the Core 2 gate were
  not exercised.
- Result stars animate in with a 250 ms delay; B4 screenshots were taken after a 1.5 s settle so the
  earned star is visible. A screenshot taken immediately can briefly show the lit slot still at scale 0.

## Summary counts

**Fixed 5 · Partially fixed 1 · Not fixed 0 · Regressed 0 · Not retested 0.**

New: N2-01 (S4, “1 stars”); N2-02 (S4, Map card star slot mismatch, needs confirmation).
