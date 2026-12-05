# Peering War

**Your attack traffic follows the defender's routing table.**

Every squad you send takes the cheapest path through someone else's network. OSPF costs are the maze. Redundancy is their armor. Cut the right cable and half the lights go out; cut the wrong one and you've just shown their traffic a new way around.

![A raid on Porch Light](docs/media/raid-porch.gif)

*Porch Light, the first raid: four Ping squads into one border, one a second. Then the lights go out.*

## The whole trick

Most base-builder games put a wall in front of you. Here the defender's own routing does the work. A squad that hits a firewall attacks the gate instead of passing through. An amplifier parks on a cable with no backup and floods it. A building cut off from every border router for ten seconds goes dark — no health bar required.

So you read the paths, choose a door, and pace the swarm. Send everything at once and you might jam your own entry cable.

Then you edit your own network and the same rules turn against you. The first raid on Porch Light is the tutorial; the **Overnight** log is where you find out whether your two-border network survives someone who has read your routing table.

### Gates are everyone's problem

A single firewall can be the only thing holding a network together. Break it, and everything behind it is cut off at once.

![Breaking the only gate on Closed Door](docs/media/raid-gate.gif)

*Closed Door, Core 2: one SYN Flood opens the gate, six Ping squads follow, eight buildings go dark.*

## The climb

This repo is at **M0.5**: a browser-only prototype with a Clash of Clans–style climb.

- **Five Cores**, from a home lab to a metro carrier. Each one adds an idea: SYN Floods and firewall rules, amplifiers and fiber, rate limiters and fail-open gates.
- **Fifteen Map networks**, three per Core. Each one teaches a single lesson, then lets you break it.
- **Your own network** from the start: build it, cable it, test-attack it, and watch Ghost ASN raids hit it while you're away.
- **Deterministic replays** for every raid, with a move-by-move timeline and a read on how it was played.

You start at Core 1 with one attack type. Async multiplayer isn't here yet; Ghost ASNs raid your saved network as the stand-in.

The look is **"Lights on"**: your network is amber house-light on a night ground, attackers are cold light, and anything offline goes dark.

## Play it

```bash
npm install
npm run dev        # http://localhost:5173
```

The first visit opens the landing page. **Play** creates your network, saved in this browser. Press `?` in the game for controls, or read **[How to Play](docs/HOW_TO_PLAY.md)**.

- `?sandbox` — the old M0 sandbox: every tool and preset unlocked, no progression
- `#landing` — see the landing page again

## What's here

| Path | What it is |
|---|---|
| `packages/sim` | Deterministic, integer-only simulation: routing, combat, scoring. The future server runs this exact code. |
| `packages/sim/src/content` | Preset bases and the 15 Map networks. |
| `apps/client` | Vite + React + PixiJS v8 client: landing page, Home, the Map, editor, raids, replays. |
| `apps/client/src/progress.ts` | Core levels, caps, unlocks, rewards, the saved profile. |
| `apps/client/src/overnight.ts` | Ghost ASN raids on your saved network. |
| `data/balance/m0.json` | Balance tables, validated with zod at load. |

## Develop

```bash
npm test           # sim unit tests, 12 golden scenarios, campaign solvability, purity guard, perf bench
npm run typecheck
npm run build      # static client build → apps/client/dist (deployable to Cloudflare Pages)
```

Golden scenario hashes live in `packages/sim/test/__snapshots__`. If you change the sim or balance **on purpose**, regenerate them with `npx vitest run -u`. If you didn't mean to change behavior, a snapshot diff means something regressed.

Hosting is free on Cloudflare Pages + Workers + Durable Objects: **[docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md)**.

## Read more

- **[How to Play](docs/HOW_TO_PLAY.md)** — the rules, the five Cores, and what each network teaches
- **[Game Design Document](docs/design/GDD.md)** — the systems and the reasoning
- **[Status & decisions](docs/design/STATUS.md)** — what's built, what's next, and why
- **[Progression](docs/design/PROGRESSION.md)** — Cores, the Map, Overnight, and the visual direction
- **[M0 spec](docs/specs/M0-prototype.md)** — the original prototype plan
