# Peering War

A browser strategy game where you raid ISP networks, knocking them offline by jamming their cables, and attack traffic follows **the defender's own routing table**: OSPF costs are the maze, redundancy is the armor. Alongside the raids you build and defend a network of your own.

This repo is at **M0.5**: a browser-only prototype with a Clash of Clans–style climb. You start at Core 1 with one attack type, raiding the first network on a single-player Map of 15; each of five Cores unlocks new ideas, and the Map teaches each one. Your own two-border network is there from the start (**Edit network** on Home), but the first session is about raiding. Ghost ASNs raid your saved network while you're away, groundwork for async multiplayer.

The look is **"Lights on"**: your network is amber light on a night ground, attackers are cold light, and anything offline goes dark.

- Design: [`docs/design/GDD.md`](docs/design/GDD.md) · status and decisions: [`docs/design/STATUS.md`](docs/design/STATUS.md)
- M0 spec: [`docs/specs/M0-prototype.md`](docs/specs/M0-prototype.md)
- Progression (Cores, the Map, Overnight) and the visual direction: [`docs/design/PROGRESSION.md`](docs/design/PROGRESSION.md) · design brief: [`design-prompt.md`](design-prompt.md)
- Free Cloudflare hosting (Pages, Workers, Durable Objects): [`docs/DEPLOY_CLOUDFLARE.md`](docs/DEPLOY_CLOUDFLARE.md)

## Run it
```bash
npm install
npm run dev        # http://localhost:5173
```
The first visit opens the landing page; **Play** creates your network (saved in this browser). Press `?` in the game for controls, and see **[How to Play](docs/HOW_TO_PLAY.md)**.

Add `?sandbox` to the URL for the old M0 sandbox: every tool and preset unlocked, no progression. Add `#landing` to see the landing page again.

## Develop
```bash
npm test           # sim unit tests, 12 golden scenarios, campaign solvability, purity guard, perf bench
npm run typecheck
npm run build      # static client build → apps/client/dist (deployable to Cloudflare Pages)
```

| Path | What |
|---|---|
| `packages/sim` | Deterministic, integer-only simulation (routing, combat, scoring). The future server runs this same code. |
| `packages/sim/src/content` | Preset bases and the 15 Map networks (`campaign.ts`) |
| `apps/client` | Vite + React + PixiJS v8 client: landing page, Home, the Map, editor, raids, replays |
| `apps/client/src/progress.ts` | Core levels, caps, unlocks, rewards, the saved profile |
| `apps/client/src/overnight.ts` | Ghost ASN raids on your saved network |
| `data/balance/m0.json` | Balance tables (zod-validated at load) |

Golden scenario hashes live in `packages/sim/test/__snapshots__`. If you change the sim or the balance **on purpose**, regenerate them with `npx vitest run -u`. If you didn't mean to change behavior, a snapshot diff means something regressed.
