# Tactician — round 2 verification (combat, scouting, postmortem)

## What I played

Seeded a returning **Core 3** player (`{ core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } }`) at **1440×900** on the live dev server (`localhost:5199`). A second context used **Core 5** (`credits: 10000`, Core 3–4 at 3★) for Fortress / Fail Open and the own-network test.

Three scripts, all under `playtest/round2/runs/tactician/`:

| Run | What happened | Result |
|---|---|---|
| `01-star-combat.mjs` | Scouted all three Star borders, used Traceroute, started the attack, followed the **Known opening in real time** (3 SYN + 2 Amp → BR2, wait 5 s, 6 Pings → BR4 one a second), saved the replay, read the Battle log, scrubbed to 0:45. Then a 3-click rush attempt (not a clump) and a single-squad + paced control. | Star 2★ (82.3%) |
| `02-maze-core5-own.mjs` | Star **shift-click rush** (5 squads in one deploy), Maze **Known opening in real time**, Fortress / Fail Open scout, and **Test-attack your own network**. | Star rush 0★; Maze 2★ (58.8%); own network 100% dark |
| `03-jam-toast-shot.mjs` | Re-ran the Star shift-click rush to catch the jam toast in frame. | toast at tick 14 |

**State / speed shortcuts (all disclosed):** `window.__pw` was used to **read** tick, preview paths, traceroute state, revealed gates, toasts and the layout (including firewall fail modes for cross-checking the labels). After the opening's last deploy I set raid speed to **4×** to run out the 90 s clock; all deploy timing before that was real-time at 1×. The own-network test used `autoPlayRaid` (sets payload/speed/deploy through `__pw`). No source, data, harness or round-1 files were modified.

## Prior issue verification

| Issue | Status | Evidence | Notes |
|---|---|---|---|
| **B5** (combat feedback: squad floods copper; rush not diagnosed) | **Fixed** | `playtest/round2/shots/tactician/r2-12-star-single-squad.png`, `r2-13-star-paced.png`, `r2-22-star-jam-toast.png`, `r2-16-star-shift-rush-result.png` | One Ping squad, sent alone, produced **no** jam/flood toast at 2.6 s. Three paced squads at the north border (1/s) produced only a routing-change toast, no jam. A real **shift-click** (5 squads in one deploy) showed **“Entry cable jammed: wait for it to clear.”** exactly once (`03` log: toasts at tick 14 still one copy; as expected the toast then stays visible). The result names it: “Your squads overlapped on the entry cable at Border Router 2 and jammed it (0:02)” and the Try-next is the pacing line. The old “Cable 100 flooded” red toast is gone for normal pacing. |
| **B6** (scout has no legend; Traceroute leaves old overlay; overlays stale in attack) | **Fixed** | `r2-03-star-scout-border-2/3/4.png`, `r2-04-star-trace-armed.png`, `r2-05-star-traced-west.png`, `r2-06-star-attack-start.png` | Every border now shows a legend with targets: “From Border Router 2: **Ping → NOC** · SYN → Firewall 20 · Amp → Router 14–NOC cable” (3: NOC/Firewall 21/Router 14; 4: NOC/Firewall 20/Router 15–Router 10). With the north overlay showing, arming Traceroute set `preview = null` (old overlay gone); clicking west produced a single trace with `preview = null`, `trace.border = 2`. At attack start `preview = null` and the dashed scout overlay is absent; the deliberate Traceroute line remains and is labelled (screenshot shows “NO RULES · FAIL-CLOSED”). |
| **B7** (Core 3 Star/Maze 0★; known opening not discoverable) | **Fixed** | `r2-02-star-army.png`, `r2-07-star-opening-result.png`, `r2-18-maze-opening-result.png` | Army dialog shows **Known opening** + **Use suggested army** (Star: 3 SYN + 2 Amp → BR2, 5 s, 6 Pings → BR4; capacity 46/50). Followed in real time as written (actual ping cadence drifted to ~1.7 s, opener clicks at ticks 24–59): **Star 2★, 82.35%**, +₵400 first clear. Maze opening (6 Pings alternating BR2/BR4, then 4 Amps → BR2), actual cadence ~2.4 s: **Maze 2★, 58.82%**. Both beat the round-1 0★ results with a reachable, documented plan. |
| **C1** (root cause ignored top defense; no next step) | **Fixed** | `r2-07-star-opening-result.png`, `r2-18-maze-opening-result.png`, `r2-16-star-shift-rush-result.png` | Star 2★ cause: “Firewall 20 was destroyed. 17 buildings behind it were cut off and went dark. **IDS Sensor 31 stopped 12 of 35 attackers (330k damage)**.” Defenses table now shows kills **and** damage (Rate Limiter 32 8 kills 1.5M dmg). A **Try next** line is always present, and with an overlap it is the specific pacing advice. Amplifiers now read “cut 1 cable”. The new Try-next wording has its own finding below. |
| **C11** (test-attack attacker-voiced; no Fix action) | **Fixed** | `r2-20-testattack-army.png`, `r2-21-own-testattack-result.png` | Own-network result is defender-voiced: “**TEST ATTACK ON YOUR NETWORK / Your network went fully dark**”, “**The attack** flooded the cable…”, columns “**Their attackers / Your defenses**”, and a **Fix my network** primary button (count 1) beside Save replay / Attack again / Back to editor. |
| **C12** (Fortress/Fail Open gates read “RULES ?”; lesson unreadable) | **Fixed** | `r2-19-fortress-scout.png`, `r2-19-failopen-scout.png` | Fortress shows **FAIL-CLOSED** on west/east/north and **FAIL-OPEN** on the south gate (state confirms `failMode` closed×3 + open×1); the deny lists are not shown. Fail Open shows north **FAIL-OPEN**, west/east **FAIL-CLOSED**. No gate reads “RULES ?”. Known cosmetic leftover (already in FIXES): on Fortress the south FAIL-OPEN label overlaps the NOC label. |

## New findings

### F-TAC-R2-01 · S3 · result teaching · The 2★ “Try next” asks for squads that no longer exist

- **Expected:** The result's one next step should be possible with the army the player brought, and should explain the gap to the third star.
- **Observed:** On **Star 2★** (82.3%) and **Maze 2★** (58.8%) the Try-next reads **“everything dark is the last star. Keep squads coming until the very end.”** In both raids every squad was deployed early (Star inputs ended at tick 206 = 0:20; Maze at tick 163 = 0:16) and the Battle log records **“SENT 11 squads”** with the full mix (3 SYN · 2 Amp · 6 Ping) and no “unsent” count. The raid then ran to the 1:30 clock with surviving pings doing nothing. The advice is impossible for the army shown and does not say the actual gap (e.g. “you needed 100% / 18% more”).
- **Repro:** 1) Core 3 → Map → 7. Star → Use suggested army → Start raid → Start now. 2) Follow the Known opening. 3) At 2★ read the Try-next line and the Battle log’s “SENT … unsent”.
- **Evidence:** `playtest/round2/shots/tactician/r2-07-star-opening-result.png` (Try next + 82.3%), `r2-18-maze-opening-result.png` (58.8%), `r2-08-battle-log-detail.png` (“11 squads”, 3 SYN · 2 Amp · 6 Ping).
- **Confidence:** high (reproduced in both 2★ results).

### F-TAC-R2-02 · S3 · postmortem attribution · The first destroyed building is reported as the cause of the blackout, and the star gap is never explained

- **Expected:** The root-cause sentence should describe what actually stopped the raid, and the 2★ result should say why it was not 3★.
- **Observed:** Star's 2★ cause leads with **“Firewall 20 was destroyed. 17 buildings behind it were cut off and went dark.”** The player destroyed Firewall 20 at 0:12 (a successful break); the NOC went dark at 0:44, after Border Router 4 (0:30) and Firewall 21 (0:34) were also destroyed. The sentence credits the first break with the later blackout and never says the NOC did go dark / what was still lit. Maze's cause is similarly a single flooded cable. This is the postmortem picking `firstBroken` and counting every later breach, not a second regression of C1's defense line.
- **Repro:** 1) Play Star's Known opening to 2★. 2) Compare the first cause sentence with the “Cut off and went dark” list and the Battle log timeline (FW20 0:12, BR4 0:30, FW21 0:34, NOC 0:44).
- **Evidence:** `r2-07-star-opening-result.png`; `r2-08-battle-log-detail.png` (timeline).
- **Confidence:** medium — the sentence is literally true in the sim's reachability model (all three border paths were cut); whether it should attribute the cascade to the first break is a design call. It is misleading for a player reading it as “destroying the firewall darkened 17 buildings”.

## What worked

- **Pacing rule reads correctly at all three granularities.** Single squad: silent. One a second: silent. Shift-click clump: one toast, named in the postmortem with the border and time. This is the cleanest fix in the wave.
- **Scout legend is now the editor's legend.** “Ping → NOC / SYN → Firewall 20 / Amp → cable” on every border, with the target names. Maze's three borders read differently (IDS 30 / NOC / Credit Vault 50), so the routing lesson is finally visible before committing.
- **Known opening is genuinely playable in real time.** I deliberately drifted the written cadence (pings ~1.7 s and ~2.4 s instead of 1 s / 2 s) and both Star and Maze still reached 2★. The plan is robust to normal click jitter, not just to the sim test.
- **The result tables now carry the information the round-1 report asked for:** kills + damage per defense, damage per payload, “cut N cables” for Amplifiers, and a Try-next line.
- **Traceroute is clean:** arming clears the old preview; the trace is a single labelled path; it stays (intentionally) through the attack and is named in the toast.
- **Battle log + replay remain the best teaching tools.** The Star row recorded 11 squads, 3 SYN · 2 Amp · 6 Ping, first move 0:03 via north/west, first dark 0:44 NOC 1, best defense 12 kills / 330k. Seeking to 0:45 reproduced 2★ / 82.35%.
- **C11 / C12 are real fixes, not copy-only:** the own-network result has the defender voice, the right columns, a specific Try-next and a working Fix button; Fortress/Fail Open gates show their fail mode without exposing rules.
- **No console errors, page errors or failed requests** in any of the three scripts.

## Console & network errors

`errorSummary(errors)` returned **“No console errors, page errors, or failed requests were captured.”** for all three runs (`01`, `02` page 1 and page 2, `03`), including the 4× tail and the replay open/seek.

## Limits

- **One Star opening run and one Maze opening run.** FIXES cites Maze 2★ ×2; I reproduced it once at 58.8% (verifier got 82.3%). The star count is stable, the outage is not — army pathing/click jitter moves it.
- **Deploy cadence was not tick-perfect.** My real-time clicks landed 1.7–2.4 s apart versus the written 1–2 s, and the opener SYN/Amps spread over ticks 24–59. Both still reached 2★, which is the stronger result for B7, but I did not reproduce the exact pinned tick sequence.
- **The no-jam single/paced control was ended with “End raid” (surrender) at tick 80** to save time; its result screen is a surrender, so use the toast state (no jam at 1×) rather than its postmortem for B5.
- **Fortress / Fail Open were scouted only**, not played to a result (same as round 1). The Fortress FAIL-OPEN/NOC label overlap is visible and is already logged as open S4 in FIXES, so it is not counted as new here.
- **The own-network test used `autoPlayRaid`** (speed/payload/deploy shortcut), not manual clicks; the result copy and Fix action are real UI.
- **No 3★ attempt** on Star/Maze, so the third-star pacing and the new Try-next branch for 3★ were not exercised.
- **F-TAC-R2-02 is a design call**, not a code regression: the sim does consider the NOC unreachable after all three border paths are cut, so “17 behind it” is internally consistent. It reads as blaming the player's successful firewall break.
- Time-box: 3 scripts, 3 browser contexts, 6 prior issues verified, 2 new findings. No game source or other agents' files touched.
