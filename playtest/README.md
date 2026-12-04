# Playtest swarm

A repeatable Playwright-based playtest of Peering War. Each **persona agent** drives a real
browser, takes screenshots, captures console errors, and writes a critique report. The reports
are aggregated into [`ISSUES.md`](ISSUES.md).

## 1. Start the game server

```bash
npx vite --port 5199 --strictPort   # from apps/client/
# or from the repo root:
npm run playtest:server
```

The harness defaults to `http://localhost:5199`. Override with `PW_BASE`.

## 2. Harness

`playtest/lib.mjs` wraps Playwright and the game's dev-only `window.__pw` handle.
Read state through `__pw`; **play through the real UI** (clicks, keys) unless a scenario
explicitly needs a state shortcut. Every report must disclose shortcuts.

```js
import {
  openGame, readState, clickButton, clickText, press,
  waitForScreen, waitForRaid, clickNode, clickTile, placeAt, rightClickNode, dragNode,
  startCampaignRaid, setArmy, autoPlayRaid, reload, shot, saveReport, errorSummary,
} from '../lib.mjs';

// A returning Core 1 player (seeded profile; starts on Home).
// `seed: {}` patches the profile: { core: 3, credits: 5000, best: { porch: 3 } }
const { page, errors, context, close } = await openGame({ seed: true });

await clickButton(page, 'The Map');           // accessible-name click
await waitForScreen(page, 'map');
await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
await shot(page, 'newcomer/01-scout.png');
await autoPlayRaid(page);                     // skips scout, 4x, deploys at every border
const st = await readState(page);             // screen, credits, layout, raid, toasts, issues...
await shot(page, 'newcomer/02-result.png');
console.log(st.raid.result, errorSummary(errors));
await close();
```

No seed = a true first visit (landing page). Seeding uses a `sessionStorage` guard, so
`reload(page)` keeps the progress the test made.

Useful coordinate helpers (they account for camera pan/zoom):

- `clickNode(page, id)` / `rightClickNode(page, id)` — centre of a building
- `clickTile(page, tx, ty)` — centre of a world tile
- `placeAt(page, kind, tx, ty)` — place a building so its footprint lands at `(tx, ty)`
- `dragNode(page, id, dxTiles, dyTiles)`

## 3. Rules of engagement

- **Do not modify game source.** This is a read-only playtest. Add files only under
  `playtest/runs/<persona>/`, `playtest/shots/<persona>/`, and `playtest/reports/`.
- **Do not fabricate.** Every finding needs what you did, what happened, and what you expected.
  If a suspicion is unconfirmed, mark it **Needs confirmation** instead of asserting it.
- **Capture evidence.** At least one screenshot per significant finding, plus the extracted
  state or console error. Reference the file path in the finding.
- **Report console/page errors** in a dedicated section, even if they seem unrelated.
- **Time-box.** Aim for 10–20 tool calls and one or two focused scripts. It is better to cover
  the assigned journey deeply than to touch every screen.
- **Do not fix bugs you find.** Write them down.
- If blocked (selector missing, canvas not rendering), say exactly where and continue with the
  next scenario.

## 4. Report format

Write `playtest/reports/<persona>.md`:

```md
# Persona — <name>

## What I played
Short narrative, including seed/profile, viewport, and any state shortcuts.

## Findings
### F-<persona>-01 · <severity> · <area> · <short title>
- **Expected:** ...
- **Observed:** ...
- **Repro:** 1) ... 2) ...
- **Evidence:** `playtest/shots/<persona>/....png`; state: `...`
- **Confidence:** high | medium | low / needs confirmation

## What worked
...

## Console & network errors
...

## Limits
What I could not test and why.
```

Severity: **S1** blocker (cannot play/understand), **S2** major (loses progress, softlock,
serious confusion), **S3** minor (friction, unclear feedback), **S4** polish/critique.

## 5. Personas

| Report | Lens |
|---|---|
| `newcomer.md` | First visit: landing → Play → help → first raid. Does the twist land? Any dead ends? |
| `campaigner.md` | Progression and economy: stars, credits, Core upgrade, overnight, save/reload. |
| `tactician.md` | Combat depth: army choices, borders, pause/speed, traceroute, result/postmortem. |
| `breaker.md` | Adversarial bugs: rapid input, invalid actions, reload mid-raid, corrupt storage, resizing. |
| `accessibility.md` | Keyboard-only, focus, ARIA, viewport/responsive, reduced motion, contrast. |
| `artdirector.md` | Visual/UX critique from screenshots: hierarchy, type, color, density, feedback, identity. |
