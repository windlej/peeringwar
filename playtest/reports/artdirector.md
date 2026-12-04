# Persona — Art Director

## What I played

Reviewed the game at **1440×900** and **390×844** against its own "Lights on" direction
(`docs/design/PROGRESSION.md` §6): amber light for your network on night navy, cold ice-blue
hostile traffic, offline = dark, Host Grotesk at tight tracking.

Screens captured and viewed: landing hero + full scroll (night → morning), Home (empty and
post-overnight), Map (chapter 1–4, locked cards), Editor (default and ghost-placement), Raid
(scout + attack + second network), Result, Battle log (collapsed + expanded), Help, and the
mobile Home / Map / Editor / Raid equivalents.

State shortcuts (disclosed): profiles were seeded to Core 3 with ~14 stars and 4.8k credits so
unlocks, pips and the populated Map could be judged; "Simulate a night" was clicked on Home to
populate the Overnight panel; raid speed and exit were set through `window.__pw` (deployments
were real border clicks). On mobile the Editor's "Edit network" button was physically offscreen,
so it was invoked via a DOM click to continue. **No source files were modified.** Four capture
scripts ran (two failed partway on offscreen elements and were re-run); failures are themselves
evidence and are noted below.

Console: **no console, page, or request errors were captured in any run.**

---

## Findings

### F-artdirector-01 · S2 · Mobile Home · Fixed-position layout collides and clips at 390 px
- **Expected:** Home reflows or scrolls vertically on a phone; all primary actions and HUD chrome reachable.
- **Observed:** The desktop layout is only clamped, not reflowed. `.home-core` is `left:40px; width:360px` at a 390 px viewport (right edge 400 px), and `.home-go` measures **513 px wide at x = −163 px**. In `m-home.png` the "Earn 4 more stars…" line physically overlaps "Next on the Map: Closed Door…", the "Battle log" button is cut off at the left edge, the Help "?" is pushed offscreen, and the credits/stars chips are clipped by the right edge. The network art — the screen's identity — is absent entirely (the side art hides with the panels under 1199 px).
- **Repro:** 390×844, seeded Core 3 → Home.
- **Evidence:** `playtest/shots/artdirector/m-home.png`; measured state: `.home-core {x:40,w:360}`, `.home-go {x:-163,w:513}`.
- **Confidence:** high
- **Recommendation:** Add a real mobile breakpoint for Home: static vertical flow (Core → network art → next unlock → actions), wrap the top bar to two rows or collapse credits/stars into one chip, and let the action row wrap within `100% - 32px`. The overlap is not cosmetic — two different "next" messages are unreadable on top of each other.

### F-artdirector-02 · S2 · Mobile Editor · Three-column editor is unusable at phone width
- **Expected:** Editor becomes canvas-first, with palette and inspector in a drawer/bottom sheet.
- **Observed:** The fixed three-column grid survives into 390 px: left panel 187 px, right panel 203 px, while the canvas keeps a **390 px width starting at x = 187**, so it ends at x = 577 and is clipped by the viewport. In `m-editor.png` only the left half of the network is visible, the right inspector is unreachable, and palette rows break onto 3–4 lines ("Border… Router… 1 left · ₵80"). There is no horizontal scroll (`scrollWidth = 390`), so the clipped canvas cannot be recovered.
- **Repro:** 390×844 → Home → Edit network (button was offscreen; DOM-invoked).
- **Evidence:** `playtest/shots/artdirector/m-editor.png`; measured: `canvas {x:186.8,w:390,right:576.8}`, right panel hidden beneath it.
- **Confidence:** high
- **Recommendation:** `<900px`: canvas full-bleed, compact floating toolbar, palette + Checks in a sheet; don't preserve the 187/203 split.

### F-artdirector-03 · S2 · Mobile Raid · Battle HUD is wider than the phone; timer and phase are invisible
- **Expected:** Phase, countdown, network name and star conditions remain readable on a phone.
- **Observed:** `.hud-top` is **831 px wide at x = −221 px** and is centred with `translateX(-50%)`, so the left two-thirds (phase "ATTACK", "1. Porch Light", the 1:25 timer, progress bar) are offscreen. In `m-raid-scout.png` / `m-raid-attack.png` only "0% dark" and the dim star icons show; the "?" button overlaps the "half dark" criterion pill. On a timer-driven game the player cannot see the clock or what earns stars.
- **Repro:** 390×844 → Map → Porch Light → Start raid.
- **Evidence:** `playtest/shots/artdirector/m-raid-scout.png`, `playtest/shots/artdirector/m-raid-attack.png`; measured `hud-top {x:-220.7,w:831.3}`.
- **Confidence:** high
- **Recommendation:** At mobile width split the HUD into two rows (name + timer above; 0% dark + criteria below) and hide the duplicate star glyphs. Keep Help out of the HUD edge.

### F-artdirector-04 · S3 · Home · The biggest element is a bookkeeping level, not the network you defend
- **Expected:** First fixation lands on the living network and its lights; "Core 3" is context, not the hero.
- **Observed:** "Core 3" is 84 px and anchors the upper-left; the actual network is a ~470×260 diagram floating in a 1440-wide void, with roughly 400 px of dead navy between the unlock list and the art. The three status stats (100% Lights on / 48 Homes / 2 Weak cables) sit 500 px below the header on the bottom-left, disconnected from both art and the "Attack" CTA on the bottom-right. Eye order is: **Core 3 → unlock list → bottom CTA**; the thing the game is about is the least prominent object.
- **Repro:** 1440×900, seeded Core 3 → Home.
- **Evidence:** `playtest/shots/artdirector/home.png`, `playtest/shots/artdirector/home-overnight.png`.
- **Confidence:** high
- **Recommendation:** Make the network the hero: scale it to fill the centre (or bleed it edge-to-edge behind the panels) and overlay "100% lights on · 48 homes" near it. Drop Core to 56–64 px, and let the disabled "Upgrade to Core 4" row recede rather than occupy primary left-column space.

### F-artdirector-05 · S3 · Map · Star progress — the game's currency — is the weakest mark on the card
- **Expected:** Earned vs unearned stars are instantly legible; locked networks are obviously locked.
- **Observed:** Empty stars use `#2c3a52` on `#0e1a2d` (≈1.5:1) and are almost invisible at card size — `Two Doors` looks like it has two stars, not "2 of 3". The star row is the last, smallest element below the idea copy. Locked Core 4 cards are reduced to 45% opacity with **no lock icon and no per-card reason** ("Reach Core 4 to open" only appears in the chapter column, far left), so they read as broken/faded rather than locked.
- **Repro:** 1440×900 → The Map; scroll to Core 3/4.
- **Evidence:** `playtest/shots/artdirector/map.png`, `playtest/shots/artdirector/map-scroll-locked.png`.
- **Confidence:** high
- **Recommendation:** Draw empty stars as 1 px outlines (not dim fills), move the star row beside the network number or title, and add a lock glyph + "Unlocks at Core 4" to each disabled card. Those three stars are the progression goal; they should not be the quietest pixels.

### F-artdirector-06 · S3 · Raid · Duplicate payload pickers and a destructive action styled as a peer control
- **Expected:** One clear payload choice, one obvious start, and a destructive exit that is unmistakably separate.
- **Observed:** The bottom tray shows **two payload selectors** 40 px apart: large "Ping Flood ×6 / SYN Flood ×5 / Amplifier ×2" cards, then a second "Ping / SYN / Amp" row beside Traceroute. "End raid" sits in the same neutral `btn tool` row as Pause and 2× and is only 8 px from "Traceroute". During scouting the HUD timer reads "1:30" while the tray says "Start now" — it reads as raid time already draining. Toasts ("Go: click a Border Router…") reuse the same outlined-pill shape as buttons and stack over the canvas.
- **Repro:** 1440×900 → Map → Star → Start raid (scout), then Start now.
- **Evidence:** `playtest/shots/artdirector/raid-scout.png`, `playtest/shots/artdirector/raid-attack.png`.
- **Confidence:** high
- **Recommendation:** Remove the second hotkey row (hotkeys can live as small key caps on the payload cards). Move End raid to the HUD's far right with a confirm and a muted/danger treatment. In scout, show "Auto-start in 1:30" rather than the raid clock. Give toasts a left icon/chevron so they don't read as buttons.

### F-artdirector-07 · S3 · Result · The raid is over, but the payload tray is still live and the reward is nearly invisible
- **Expected:** End state is unambiguous; one exit; the reward/stars carry the emotional payoff.
- **Observed:** With "OVER · 0:00" in the HUD and the result modal open, the full payload tray and a second **"Back to the Map"** remain active at the bottom of the screen (the modal has its own "Back to the Map"). Stars in the panel are ~30 px and the first one is the only warm object; the payout **"+₵9 · repeat clear"** is a 12 px amber line between two paragraphs. A 1★ clear and a 0★ loss differ by one small glyph and the title ("Outage caused"), so the reward moment reads like a status report.
- **Repro:** finish/surrender a raid → result panel.
- **Evidence:** `playtest/shots/artdirector/result.png`.
- **Confidence:** high
- **Recommendation:** Hide/disable the raid tray when `phase === 'ended'`; keep a single exit. Promote the payout next to the stars at 20–24 px and animate the stars filling in. Differentiate the loss state (cold/desaturated, "The lights went out") from a clear ("Lights held / Outage caused").

### F-artdirector-08 · S3 · Editor · The canvas reads as empty space, and ghost validity is a colour guess
- **Expected:** A network-building tool: visible grid, confident snapping, obvious valid/invalid placement.
- **Observed:** At default zoom the grid is nearly invisible (faint 20 px squares), the saved network occupies ~30% of the canvas width, and the palette's enabled vs disabled rows differ mostly by opacity (`Rate Limiter · Core 4` vs `IDS Sensor · 2 left`). The ghost building in `editor-ghost.png` is a flat brick-red rectangle with no footprint outline, no snap highlight, and no icon explaining *why* it is invalid (it overlaps the NOC). It reads like a mis-rendered block rather than a placement preview.
- **Repro:** 1440×900 → Edit network → select Firewall → hover over the NOC.
- **Evidence:** `playtest/shots/artdirector/editor.png`, `playtest/shots/artdirector/editor-ghost.png`.
- **Confidence:** high
- **Recommendation:** Raise grid contrast (or draw a light dot grid at default zoom), auto-fit the camera with a margin on entry, outline the ghost's footprint cells, and use a check/cross + label ("Overlaps NOC") instead of colour alone. Add a small "Core 4" lock badge on gated palette rows instead of only dimming them.

### F-artdirector-09 · S4 · Help modal · Shortcut lists are a wall of separators
- **Expected:** Scannable control reference, especially for a first raid.
- **Observed:** The two-column Raid/Editor block packs 12+ actions into 13 px paragraphs separated by middots (`Shift +click for five · 1 2 3 payload · T`); key names are plain text rather than key caps, and lines wrap mid-shortcut. The prose above it is excellent, but the reference half is the least legible content in the game.
- **Repro:** 1440×900 → "?" (or `?`).
- **Evidence:** `playtest/shots/artdirector/help.png`.
- **Confidence:** high
- **Recommendation:** Use a definition list with `<kbd>` chips, one action per line, and group by context (Deploy / Time / Camera). The modal has room: it is 680×604 with the shortcut block cramped into 560×190.

### F-artdirector-10 · S4 · Landing · The night-to-morning fade parks the Play section in muddy grey
- **Expected:** The "night shift to morning" idea lands as deliberate registers: night, then day.
- **Observed:** The fade is interpolated over the Play section, so at a normal 900 px scroll stop (`landing-scroll-5.png`) the whole page is mid-grey: grey ground, grey code block, grey body copy. The section reads washed-out/disabled rather than "dawn." Adjacent bands also carry 200–300 px of empty navy (e.g. the gap after the buildings row in `landing-scroll-3.png`).
- **Repro:** 1440×900 → landing → scroll to the "It runs in your browser" band.
- **Evidence:** `playtest/shots/artdirector/landing-scroll-5.png`, `playtest/shots/artdirector/landing-scroll-3.png`.
- **Confidence:** high (visual); contrast text is programmatically kept ≥4.6:1, so this is a craft/identity issue, not a WCAG failure.
- **Recommendation:** Compress the register transition into a short scroll distance (or trigger it on the Dev log boundary) so content sections sit fully in night or morning, and tighten the cast → feature gap by ~120 px.

### F-artdirector-11 · S4 · Landing hero · Stats hug the fold and two primary CTAs compete
- **Expected:** One obvious first action; the proof numbers read as supporting evidence.
- **Observed:** The 5 / 15 / 3 stat row sits on the bottom edge at y≈790 with the legend beside it at the same baseline, so the two compete in the last 80 px. Meanwhile the header's white "Play now" pill and the hero's "Play in your browser" are both high-contrast filled actions in the same viewport; the nav links (16 px) are also large enough to rival the lede.
- **Repro:** 1440×900 landing first viewport.
- **Evidence:** `playtest/shots/artdirector/landing-hero.png`.
- **Confidence:** high
- **Recommendation:** Make the header CTA a quiet text/outline button until the hero scrolls away, lift the stat row 40 px above the legend, and demote nav to 14 px with more tracking. Keep the hero's single cream CTA.

### F-artdirector-12 · S4 · Battle log · Rows don't announce they open, and the page is half empty
- **Expected:** The log invites inspection; a battle row reads as an expandable object.
- **Observed:** The lone row (70 px) has no chevron, hover affordance or "details" label, so the excellent expanded view (`SENT / FIRST MOVE / FIRST DARK / BEST DEFENSE` + timeline) is discoverable only by guessing. Tags are 11 px pills at the same weight as metadata, and the right "How you get attacked" card is a large empty panel with one sentence.
- **Repro:** Home → Battle log (after one raid), click the row.
- **Evidence:** `playtest/shots/artdirector/battlelog.png`, `playtest/shots/artdirector/battlelog-open.png`.
- **Confidence:** high
- **Recommendation:** Add a right-edge chevron and full-row hover, move the star + % dark into the row's leading column, and give the empty defense card a ghosted network illustration plus a "Simulate a night" CTA instead of dead space.

---

## What works beautifully

- **The core visual metaphor is fully realised.** `landing-hero.png` tells the entire pitch in one image: amber network, cold-blue route entering from the right, and the destination square gone dark. The legend labels map exactly to what the art shows. This is rare and worth protecting.
- **Hero typography.** "Keep the lights on." at 96 px with tight (−0.035em) tracking and a 34ch lede is confident and readable; the mark + "Browser strategy · early prototype" line gives an early prototype real credibility.
- **"Two sides, one routing table."** (`landing-scroll-2.png`) is the best content block on the site: symmetric columns, plain-language rows, equal weight, one idea per line. It explains the twist better than the hero copy does.
- **Result copy is specific, not generic.** "NOC 1 was destroyed. 1 building behind it was cut off and went dark." and "Cut off and went dark — Customer Hub 41 at 1:02" make the sim legible; this is exactly the right tone.
- **The expanded battle row** is dense but scannable: SENT / FIRST MOVE / FIRST DARK / BEST DEFENSE, followed by a coaching line ("Your rushes stall. Try opening with SYN or Amplifier, then the swarm."). That is a postmortem a player will actually read.
- **Night → morning on the landing page** is a genuinely good identity move; the closing "Your first network is two borders and a porch light" panel with its amber wash is the strongest single composition after the hero.
- **Map chapter rhythm.** The `YOU ARE HERE` chip, 240 px chapter rail and 3-up cards create a calm, legible climb; the network preview art is consistent and differentiated.
- **Type + colour system consistency:** one grotesk, tabular figures for credits/timers, amber reserved for "yours" and rewards, ice reserved for hostile — the system holds across landing, HUD, result, and log.

## Console & network errors

None. Across all desktop and mobile runs: no console errors, no pageerrors, no failed requests (favicon excluded by the harness).

## Limits

- Mobile reads were taken at 390×844 only; no tablet (768) breakpoint was checked, where the 1199 px rule already hides Overnight/Global log and stats.
- The Editor's mobile "Edit network" was DOM-clicked because the button was outside the viewport; that offscreen position is itself reported.
- I could not capture a 3-star first-clear result: the scripted Porch Light raid produced a 1★/48% result (the sim's pacing is timing-sensitive), so the "3★ payoff" critique is inferred from the 1★ state and the panel design, not observed directly.
- Locked-chapter screenshots show Core 4 dimmed; hover states and reduced-motion were not exercised.
- I did not test the scrolled mobile Home beyond the single viewport; the overlap/offscreen measurements show it would not resolve by scrolling (the container is fixed).

## Top-line verdict

The "Lights on" identity is strong and unusually coherent for an early prototype — the art direction, copy voice and type system are doing real work. The desktop Home and Map underuse that identity (the network art is too small; stars too quiet), while **mobile is not merely unpolished but structurally unshipped**: Home overlaps, the Editor is clipped, and the Raid HUD loses the timer. Fix the three mobile S2s and the Home/Map hierarchy, and the rest is refinement.
