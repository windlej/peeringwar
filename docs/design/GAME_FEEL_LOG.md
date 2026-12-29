# Game feel: build log (feat/game-feel)

## Start state
- Branch `feat/game-feel`, created from `main` at `7dccced`.
- The working tree had one untracked folder, `.redesign/` (138 MB: the owner's redesign scripts, review notes and screenshots). It was **stashed, not committed**: `git stash list` → `stash@{0}: On main: pre-game-feel: owner's untracked .redesign/ work (stashed by Claude before feat/game-feel)`. To restore it: `git stash pop` (on any branch).

## Baseline (before any change)
`npm run typecheck && npm test && npm run build`: **all green.**

```
 Test Files  30 passed (30)
      Tests  479 passed (479)
   Duration  8.84s
✓ 847 modules transformed.
✓ built in 1.55s
```

`npm run bench` (150 nodes, 300 units), three runs:
```
bench: 602 ticks in 25.1 ms → 37.5 ms per full raid; end=exhausted
bench: 602 ticks in 24.7 ms → 36.9 ms per full raid; end=exhausted
bench: 602 ticks in 25.6 ms → 38.2 ms per full raid; end=exhausted
```
Baseline median: **37.5 ms per full raid**. The 10% budget is ≤ 41.3 ms.

## Decisions
Full text and reasons in `STATUS.md`.
- **D26** Ops are inputs with per-raid charges (max 3); invalid casts are free; unused Ops don't hold a raid open.
- **D27** Old raids hash byte-for-byte (extension block only when new content is used); m0-sim-2 replays are labelled "earlier version, plays the same".
- **D28** Slowloris holds IDS/Rate Limiters only, −60% doesn't stack, max 2 per defense.
- **D29** Frag Storm hunts IDS/Rate Limiters and walks through gates.
- **D30** LSA Injection applies and reverts instantly.
- **D31** HTTP Flood squads of 3.
- **D32** HTTP Flood HP 70 → 105 (solver: at 70 it can't beat two Rate Limiters).
- **D33** DNS Amp Burst reflector and radius rules.
- **D34** Port Scan only reveals and is always valid.
- **D35** Slowloris → Core 4, LSA Injection → Core 5.
- **D36** Bonus networks in `BONUS`, never counted toward upgrades.
- **D37** First 3★ ever: one-time ₵150.
- **D38** Core 4–5 Ghost ASNs use the new payloads, not Ops.
- **D39** Raid labels laid out without overlaps.
- **D40** Effects are one-way from sim events, seeded, reset on seek.

## How the work ran
The sim went first (Phase 3's sim half), so the client worked against the final types. Then three parallel agents (effects + sound; army bar + HUD; result/Map/Reveal/Home/logs) owned separate files while the lead designed the bonus networks with the solver. Sim changes were never parallelized. Commits on `feat/game-feel`, oldest first:

| Commit | Phase |
|---|---|
| `5c70c4d` | Plan, exact rules, baseline |
| `49148af` | 3 (sim): new payloads, Ops, hashing, 6 new goldens |
| `d179ed3`, `6d0cc79` | Groundwork: effects bus, icon set, sfx API, first-3★ bonus |
| `e21e10a` | 3 (content): bonus networks + solver |
| `56e67fb` | 1: per-attack effects and sound |
| `e2bf0c3` | 2: army bar, advice, live feedback |
| `f800e27` | 2 + 4: result reveal, Map, Reveal, Home, logs |
| `5291710`, and later | 5: integration fixes, label layout, docs |

## Phase notes

### Phase 3: determinism proof
- The 12 existing golden hashes passed **without `-u`** right after the sim change (`packages/sim/test/__snapshots__/scenarios.test.ts.snap` is untouched on the branch: `git diff main -- packages/sim/test/__snapshots__/scenarios.test.ts.snap` is empty).
- Every pinned plan in `campaign.test.ts` and every opening in `openings.test.ts` passed unchanged.
- New goldens X1–X6 (one per new payload and Op) live in their own snapshot file. X1 (HTTP) was regenerated once, deliberately, when HTTP HP was tuned (D32).
- `purity.test.ts` passes: the new code is integer-only and RNG-free.

### Phase 3: bonus networks
Solver numbers and what failed along the way: `PROGRESSION.md` §3.2. Reproduce with `npx vitest run -c packages/sim/solve/vitest.solve.config.ts`.

### Phase 5: playtest pass (`playtest/game-feel/`)
Script: `playtest/game-feel/run.mjs` (landing → Porch Light → Star → Detour with LSA + Frag → sandbox Backbone with a full Core 5 army, Port Scan and DNS Amp Burst → Home collect → Core 4 reveal → reduced motion + keyboard). It writes `run-log.txt` and 28 screenshots at 1280×720 next to the script; they aren't kept in the repo. Shortcuts are disclosed in the script (some deploys and casts go through `window.__pw.game` for exact timing; Porch Light and the LSA cast use the real canvas, the keyboard run uses the DOM Border Router list).
- **Console errors:** none in any scenario.
- **Keyboard:** Enter begins the attack and focuses the first Border Router button; Enter sent 4 squads.
- **Reduced motion:** 0 live particles, no shake/slow-mo; the result shows final values with a fade.
- Fixed from the art-director pass: the raid HUD ran under the new Sound chip and off the right edge at 1280 px; the taller bottom HUD covered the bottom of the board; labels collided on dense networks; "Firewall N swamped" toasted twice; a spent attack stayed selected.
- Not fixed (logged): a translucent grey box appears above the result dialog in headless Chromium only. It is not in the DOM and not on the canvas (bisected by hiding layers), so it looks like a SwiftShader compositing artifact; check on a real GPU. Screenshot 21 caught the sandbox's first-visit Help dialog over the DNS Amp Burst.

## Measurements
**Tests:** 479 tests in 30 files before → **601 tests in 38 files** after. Typecheck and build green.

**Bench** (`npm run bench`, 150 nodes, 300 units), five runs after the last sim change: 37.4, 38.9, 37.5, 37.3, 38.1 ms → **median 37.5 ms per raid**, the same as the 37.5 ms baseline (budget ≤ 41.3 ms).

**Frame rate** (headless Chromium + SwiftShader, 1280×720; real GPUs will do better, so treat these as a floor):
| Scene | fps (rAF, 2–3 s) | worst frame | live particles | `draw()` |
|---|---|---|---|---|
| Detour, 2 Frag + 12 Ping squads on the board after an LSA | 60 | 17 ms | 80–223 | 0.25 ms |
| Backbone, full 70 Gbps Core 5 army (Ping, HTTP, Frag, Slowloris) | 57–58 | 133–150 ms (one hitch at deploy) | 176–182 | 0.31–0.37 ms |
| Backbone after Port Scan + DNS Amp Burst | 60 | 17 ms | 131–142 | 0.28 ms |
| Porch Light under reduced motion | 60 | — | 0 | 0.15 ms |
The particle pool is capped at 600 (150 under reduced motion) and never got near it. The effects workstream found the existing blurred glow layer, not the new effects, to be the main GPU cost when zoomed in (28–56 ms frames at 2.2× zoom in SwiftShader).

## Partial or skipped
- **Frag Storm is a minor helper on Detour** (+5 points); no network makes it decisive yet. **DNS Amp Burst** has no lesson network. Both are tested (goldens X3, X5) and usable anywhere.
- **Blind Spot can be brute-forced** by Ping + SYN or a burst at a wrong gate (gates are weak to bursts, an M0 trait this pass doesn't rebalance). The scan decides whether the simple paced plan works.
- **Gate-open highlight** shows the Ping route onward from the broken gate, not from the nearest Border Router.
- **200% zoom (720×450):** every control is reachable and nothing clips, but the board is small under the army bar.
- **Real-GPU fps** not measured here (no GPU in this environment).

## Next to tune after a human playtest
1. Busy Signal's HTTP pacing window (4.5–5.5 s) is narrow; the result tip explains it, but humans may still miss. Consider making squads that lose their target retarget instead of dropping (a sim change: needs a version bump).
2. Sound mix: synthesized placeholders at a low default volume. Check loudness balance, especially Ping ticks in a full swarm and the tension layer.
3. Effects density on Backbone-sized maps with a full army: readable in screenshots, but judge it in motion.
4. Where Frag Storm and DNS Amp Burst get their own lesson (a Core 5 network with a fail-closed gate and a DNS-heavy cluster).
5. Gate strength vs bursts, if hidden rules should matter more (affects M0 balance and the pinned plans, so it's an owner call).
