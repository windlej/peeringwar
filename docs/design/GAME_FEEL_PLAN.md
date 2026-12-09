# Game feel: plan (feat/game-feel)

**Goal:** take M0.5 from "a working demo" to "feels like a game" (GDD R2). Distinct attacks, raids full of feedback, a living Home, progression moments, plus HTTP Flood, Slowloris, Frag Storm and three Ops for Cores 4–5.

**Order of work.** The sim comes first, so the client works on the final set of types. Phase 3's sim half (types, rules, hashing, tests) goes in before the Phase 1–2 client waves, because every `Record<PayloadKind, …>` in the client has to grow anyway. Commits are still grouped and labelled by phase.

| Step | Who | Files (main) | Phase |
|---|---|---|---|
| S1 sim: payloads, Ops, hashing, goldens | lead, alone | `packages/sim/src/{types,sim,balance,hash,preview,index}.ts`, `data/balance/m0.json`, `packages/sim/test/*` | 3 |
| S2 bonus networks + solver | lead | `content/campaign.ts`, `test/campaign.test.ts`, `test/openings.test.ts`, `test/bonus-solver.test.ts` | 3 |
| S3 client plumbing for new kinds and Ops (input, gates, names) | lead | `game.ts`, `progress.ts`, `armyPick.ts`, `raidToasts.ts`, `raidControls.ts`, `predict.ts`, `postmortem.ts`, `battles.ts`, `overnight.ts`, `storage.ts` | 3 |
| W1 raid effects + sound | agent A | new `fx.ts`, `fxParticles.ts`, `sfx.ts`; the raid drawing in `renderer.ts` | 1 |
| W1 icons, army bar, advice, HUD juice | agent B | new `ui/AttackIcon.tsx`, `advice.ts`; `ui/RaidHud.tsx`, `ui/ArmyBuilder.tsx`, `ui/Glyph.tsx` | 2 |
| W2 result reveal, Home/Map/Reveal, first 3★, overnight | agent C | `ui/RaidResult.tsx`, `ui/Home.tsx`, `ui/MapScreen.tsx`, `ui/Reveal.tsx`, `ui/BattleLog.tsx` | 2, 4 |
| W2 Home ambience + collect juice on canvas | agent A (continues) | `renderer.ts` home branch, `fx.ts` | 4 |
| QA, perf, docs | lead | `playtest/game-feel/*`, docs | 5 |

Sim changes are never parallelized. Agents own named files, use Edit on existing files, append CSS under `/* ── <workstream> ── */`, run the checks, and don't commit.

## Risks
- **Golden hashes.** `serializeState` must not change for raids that don't use the new content. Mitigation: an extension block appended only when `setup.army` has a new kind or `setup.ops` is non-empty (`s.ext`). Old snapshots must pass without `-u`.
- **`PAYLOAD_KINDS` grows.** `armyHousing`, `applyInputs`, the `exhausted` check and `raidResult.perPayload` iterate it. New kinds default to 0, so sums and checks are unchanged. `perPayload` gains rows with zeros (not hashed). The client filters on `deployed > 0`.
- **Mutable link cost (LSA).** `World` was immutable. LSA writes `s.world.links[l].cost`, and `s.world` is private to one raid (built in `createRaid`). Preview helpers that try a cost apply it, compute, then restore and drop the row cache.
- **Renderer cost.** The board redraws in immediate mode every frame. Particles go into a fixed-size pool drawn into one Graphics, with a hard cap (600) and fewer under reduced motion.
- **Scope.** Many surfaces. The core (sim, goldens, army bar, per-kind effects) comes first; polish surfaces follow.

## Exact rules for the new mechanics (implemented exactly as written)

Units: HP ×1000, DPS ×100 per tick, speed ×100 (milli-tiles per tick), housing in Mbps, as the existing payloads use. Ticks are 100 ms.

### Payloads
| | HTTP Flood `http` | Slowloris `slowloris` | Frag Storm `frag` |
|---|---|---|---|
| Class | Application | Application | Protocol |
| Squad × housing | 3 × 2,000 (6 Gbps a squad) | 1 × 3,000 | 1 × 4,000 |
| HP | 105,000 (GDD 70 × 1.5: tuned, D32) | 220,000 | 180,000 |
| dpsTick | 1,400 | 0 | 2,000 |
| Speed | 250 | 120 | 300 |
| Targets (profile) | `hub_dns_storage` | `attach_defense` | `defense_then_any` |
| Special | ×2 damage vs Hubs and DNS (`vsHubDnsPct` 200) | Attaches (below) | Evasion (below) |
| Cable load | none (not Volumetric) | none | none |

**Targeting.** The same `bestNode` rule as today: the lowest path cost from the unit's node using the defender's costs, ties to the lower node index, unbreached first.
- `hub_dns_storage`: the nearest alive Hub, DNS Server or Credit Vault. If none is left, fall back to the `any` chain (services → infrastructure → borders).
- `defense_then_any`: the nearest alive IDS Sensor or Rate Limiter. If none is left, fall back to `any`.
- `attach_defense`: the nearest alive IDS Sensor or Rate Limiter that has fewer than `attachMax` (2) *other* live Slowloris units targeting it. If none, fall back to `any` (it walks to a service and does nothing: 0 DPS).

**Slowloris attach.** A Slowloris is *attached* to defense `d` when it is alive, standing at `d`'s node, in `attacking` mode, with `targetNode = d`. Each tick, `runDefenses` counts attached Slowloris per defense. With at least one attached:
- an IDS Sensor's cooldown after a shot becomes `cooldownTicks × 100 / fireRatePct` (10 → 25 ticks: fire rate −60%);
- a Rate Limiter's aura damage is multiplied by `fireRatePct` (40%). Its slow is unchanged.
The effect does not stack. A second Slowloris on the same defense is a backup if the first dies. A third one goes elsewhere. When the defense is destroyed, the Slowloris retargets the way every attacker does. While attached it sits in the defense's own range, so an IDS (nearest unit first) usually shoots it before anything else: the tank half of its job.

**Frag Storm evasion.** At a firewall, `fwBlocks` is always false for a Frag Storm: ACL denies and a fail-closed overload never stop it. It still counts toward the firewall's throughput and still takes inspection damage (×1.5 Protocol) and the inspection delay when the gate isn't overloaded. A fail-open overloaded gate passes it with no inspection, the same as everyone else.

**Interactions with existing rules.** Rate Limiter class multipliers stay as they are: Application ×0.5 (HTTP Flood and Slowloris take half), Protocol ×1.5. IDS: Application ×1.0, Protocol ×1.0. Firewall inspection: Application ×1.0, Protocol ×1.5. HTTP Flood is denied by `DENY APP` rules and attacks the gate like any blocked unit. Slowloris denied at a gate also "attacks" it for 0, so it sits there. Routing reconvergence and holding work as for every unit.

### Ops (spells)
A new input: `{ tick, kind: 'cast', op, x?, y?, link?, cost? }`. `x`/`y` are in milli-tiles (the sim's unit), `link` is a link id. `RaidSetup.ops?: Partial<Record<OpKind, number>>` gives the casts available. The sim caps the total at `rules.opSlots` (3). The client gates by Core: 1 slot at Core 4 (Port Scan only), 3 at Core 5. An invalid cast (no charges left, or a bad target) is ignored and costs nothing, the same as a deploy into a dead border. A valid cast emits `{ t: 'cast', op, x, y, link?, cost? }`.

| Op | Target | Rule |
|---|---|---|
| **Port Scan** `portscan` | a point | Every firewall whose centre is within 7,000 (7 tiles) of the point is revealed (`revealed = true`, `fwReveal` event), exactly as Traceroute reveals. No other effect. Always valid. |
| **DNS Amp Burst** `dnsamp` | a point | Valid only if an alive, unbreached DNS Server's centre is within 3,000 of the point (the reflector). At the cast tick, each alive node whose centre is within 3,000 takes 300,000 damage (no class multiplier). Every link whose segment (centre to centre) passes within 3,000 of the point gets +4,000 load for 60 ticks (6 s), counted in the same tick's load update. Bursts stack. |
| **LSA Injection** `lsa` | a link + cost (1 or 100) | Valid if both ends are alive. The link's OSPF cost becomes `cost` at once and routing recomputes (no convergence delay: the Op is the routing update). After 120 ticks (12 s) it goes back to its authored cost and routing recomputes again. A second LSA on the same link replaces the first and restarts the timer. |

**Order within a tick.** Op expiry, then inputs in the order given (deploys and casts interleaved as recorded) → link loads (units + active bursts) → reachability → units → defenses → cleanup → score. A burst's damage lands in the input phase, so a building it kills is cleaned up in the same tick. LSA expiry is checked at the start of the input phase.

**End of raid.** Unused Ops never hold a raid open (the `exhausted` rule still looks only at squads). An active burst or LSA override counts as "network still settling", the same as a pending routing change, so a raid doesn't end `exhausted` until it has run out.

### Hashing and versions
- `SIM_VERSION` `m0-sim-2` → `m0-sim-3`, balance `m0.3` → `m0.4`.
- `serializeState` is unchanged for every raid whose setup has no new payload and no Ops. Otherwise it appends `[0x7e57, armyLeft/deployed/lost/damage for http, slowloris, frag, opsLeft for portscan, dnsamp, lsa, active bursts (until, link count, links…), LSA overrides (link, cost, until)]`. New unit kinds get codes 4–6 in `KIND`. They can only appear when `ext` is on.
- Old replays (`m0-sim-2` / `m0.3`) replay identically: the 12 goldens are the proof. The client labels them "recorded on an earlier version; the attacks it uses play the same" instead of a "may play differently" warning.

## Progression after this change (client gates, D21)
| Core | New attack | Ops slots | Army |
|---|---|---|---|
| 1 | Ping Flood | 0 | 20 |
| 2 | SYN Flood, Traceroute | 0 | 35 |
| 3 | Amplifier | 0 | 50 |
| 4 | HTTP Flood, Slowloris · Op: Port Scan | 1 | 60 |
| 5 | Frag Storm · Ops: DNS Amp Burst, LSA Injection | 3 | 70 |

Bonus networks (not counted toward Core upgrades): Busy Signal (C4), Blind Spot (C4), Detour (C5). They live in a separate `BONUS` list so `CAMPAIGN`, chapter star counts and the 15 pinned plans don't change.

## Client effects: design notes
- Effects come from `SimEvent`s plus per-frame reads of sim state, never back into the sim. Jitter is seeded from unit id + tick, so a replay looks the same every time.
- One pooled particle system (cap 600, 150 under reduced motion), drawn into one `Graphics` above the board.
- Palette: attackers cold only (ice `#a8dcff`, cyan-white `#e8f7ff`, hot white-cyan `#dffaff`, violet-blue `#8f9dff`, pale violet `#b9b2ff`). Amber is the defender's. Impact is white.
- Reduced motion: no shake, no slow-mo, no camera nudge, static pulses, a quarter of the particles. Fades replace sweeps.
