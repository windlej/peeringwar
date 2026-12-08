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
(Mirrored in `STATUS.md` D26+.)

## Phase notes
