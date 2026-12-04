# Running the swarm

Six persona agents, each in its own browser context, play the game in parallel and write
independent reports. A human (or a final agent) dedupes them into [`ISSUES.md`](ISSUES.md).

```
                 ┌─ newcomer ────────┐
                 ├─ campaigner ──────┤
 Playwright ─────┼─ tactician ───────┼──► reports/*.md ──► dedupe ──► ISSUES.md
 (localhost:5199)├─ breaker ─────────┤
                 ├─ accessibility ───┤
                 └─ artdirector ─────┘
```

## Prerequisites

```bash
npm i
npx playwright install chromium
npx vite --port 5199 --strictPort     # from apps/client/
node playtest/smoke.mjs               # confirms the harness and rendering work
```

## Rules for every persona

- Play through the real UI. Use `window.__pw` only to read state / aim canvas clicks.
- Never start, restart, or kill the dev server; never edit game source.
- Scripts: `playtest/runs/<persona>/`; screenshots: `playtest/shots/<persona>/`;
  report: `playtest/reports/<persona>.md`.
- Every finding needs expected vs observed, numbered repro, evidence, and confidence.
- Capture console errors, page errors, and failed requests.
- Time-box: 1–2 scripts, ~15–20 tool calls. Depth over breadth.
- Mark unconfirmed suspicions **needs confirmation**. Do not invent bugs.

## Persona briefs

### 1. Newcomer (`newcomer.md`)
**Seed:** none (true first visit). **Viewport:** 1440×900.
Landing first impression → Play → Home comprehension from on-screen copy → Help discovery →
Map → "1. Porch Light" army builder → scout preview → manual deploy → finish → result.
Judge whether the "attackers follow your routing" twist is legible, whether the next action is
always obvious, and whether the first raid teaches the cable-jam lesson through feedback.

### 2. Campaigner (`campaigner.md`)
**Seed:** returning Core 1, 150 credits.
Clear the three Core 1 networks; track stars/credits/repeat pay. Test the Core 2 upgrade gate
(5 stars + ₵250), revenue accrual/collection/storage cap, Overnight (seed `raidsPlayed` and an
old `lastOvernightAt`, or "Simulate a night"), replay/postmortem, editor Auto-Cable, place/
upgrade/sell/undo, and reload persistence. Seed Core 2 to judge the next chapter's pacing.

### 3. Tactician (`tactician.md`)
**Seed:** Core 3, credits, Core 1–2 stars.
Play "Star" and "Maze" manually: per-border previews, Traceroute, pause/speed, single and
shift-click deploys. Compare all-in vs split, ping/syn/amp. Read the result root cause, save and
seek a replay, check the Battle log. Optional Core 5 scout of "Fortress"/"Fail Open".
Judge decision depth, fairness of hidden information, and whether the result teaches.

### 4. Breaker (`breaker.md`)
**Seed:** Core 5, 10000 credits, all stars.
Economy integrity (buy/sell/undo/level), invalid layouts (delete NOC/cables, overlap, too-long
cables), rapid/double input, reload mid-raid, corrupt localStorage, resize during raid, modal
focus/Escape, impossible profile seeds. Any console errors, stuck states, NaN, or exploits.

### 5. Accessibility (`accessibility.md`)
**Seed:** returning Core 1.
Keyboard-only pass through every journey; canvas-only actions; dialog focus/trap/restore;
`ariaSnapshot` on Home/Map/editor/raid; 390×844 and 768×1024 screenshots + horizontal-overflow
measurement; 200% zoom proxy; reduced motion; computed contrast for muted text.

### 6. Art director (`artdirector.md`)
**Seed:** returning Core 1.
Capture and view landing, Home, Map, editor, raid scout/attack/result, Battle log, Help, mobile.
Critique hierarchy, typography, spacing, color, density, canvas/chrome consistency, combat
legibility, emotional payoff, and fidelity to the "Lights on" direction. Separate visual bugs
from craft opportunities.

## Aggregation

When all reports are in:

1. Read every report. Merge duplicates, keep the clearest repro and strongest evidence.
2. Rank: S1 blockers → S2 major → S3 friction → S4 craft.
3. Separate **confirmed bugs** (reproduced) from **critique/opportunity**.
4. Note which persona found each item and link the report/evidence.
5. Write `playtest/ISSUES.md` with a short "fix first" list, then the full table, then
   open questions that need a design decision rather than a code fix.
