# Peering War

A browser strategy game where you build an ISP's network as a graph, and attack traffic follows **your own routing table**: OSPF costs are the maze, redundancy is the armor.

This repo is at **M0**: a browser-only prototype that tests whether "routing is the maze" is fun.

- Design: [`docs/design/GDD.md`](docs/design/GDD.md) · status and decisions: [`docs/design/STATUS.md`](docs/design/STATUS.md)
- M0 spec: [`docs/specs/M0-prototype.md`](docs/specs/M0-prototype.md)

## Run it
```bash
npm install
npm run dev        # http://localhost:5173
```
Press `?` in the app for controls. New players: start with **[How to Play](docs/HOW_TO_PLAY.md)**, five short lessons that build up from one attack type to combined attacks and defense.

## Develop
```bash
npm test           # sim unit tests, 12 golden scenarios, purity guard, perf bench
npm run typecheck
npm run build      # static client build → apps/client/dist (deployable to Cloudflare Pages)
```

| Path | What |
|---|---|
| `packages/sim` | Deterministic, integer-only simulation (routing, combat, scoring). The future server runs this same code. |
| `apps/client` | Vite + React + PixiJS v8 client (editor, raid, replays) |
| `data/balance/m0.json` | Balance tables (zod-validated at load) |

Golden scenario hashes live in `packages/sim/test/__snapshots__`. If you change the sim or the balance **on purpose**, regenerate them with `npx vitest run -u`. If you didn't mean to change behavior, a snapshot diff means something regressed.
