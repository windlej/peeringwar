# How to Play Peering War

You raid ISP networks: buildings joined by cables. You get in through their Border Routers and knock buildings offline by jamming cables and cutting them off. The twist is:

> **Attack traffic follows the *defender's* routing.** It always takes the cheapest path through their cables. Read the paths and you know where your attack will go.

You also run a network of your own, and the same rule works against you there: change your paths and you change where attackers go. Your first raids come first; building and defending opens up alongside, whenever you want it (**Edit network** on Home).

Networks are **light**: amber cables and lit buildings, with house-lights around every Customer Hub. Attackers are **cold light**. Anything knocked offline goes **dark**.

You don't learn everything at once. You climb five **Core levels**, and each one adds an idea.

---

## The loop
1. **Home** shows one next action (on your first visit, **Attack: Porch Light**), your Core level and star progress, what the next Core unlocks, your **Overnight** log, and a **Global attack log** of raids elsewhere (simulated until multiplayer). **Core** is your network's tier; the **AS number** next to it (e.g. AS64641) is your network's ID on the internet, an Autonomous System number.
2. **The Map** has 15 networks, 3 per Core. Each one teaches one idea. Attack them for **stars** and **credits**. Cores 4 and 5 also have **bonus networks** (Busy Signal, Blind Spot, Detour) that teach the new attacks and Ops. Their stars pay credits but don't count toward a Core upgrade.
3. Earn enough stars in your current chapter, pay the credits, and **upgrade your Core**. New buildings, attacks and tools come online.
4. **Edit network** to use what you unlocked. Your network saves automatically. Hover a building in the palette to read what it does; **right-click** a building or cable on the map for its menu (upgrade, firewall rules, draw a cable, sell). Right-drag still pans.
5. While you're away, **Ghost ASNs** (computer-run attackers) raid your saved network with tactics from your chapter. Watch the replays and fix what broke. When multiplayer arrives, real players' attacks take this slot.
6. The **Battle log** keeps every raid: your attacks, test attacks and raids on you. Open one for a move-by-move timeline and a read of how it was played (Rush, Single front, Gate-breaker opener…). The two cards at the top sum up how you attack and how you get attacked.

## Credits
- **Earn** them from first-time stars on the Map, from holding off overnight raids, and from **uptime revenue**: every building you run earns a little each hour (Customer Hubs the most). Tap **Collect** in the top bar on Home.
- Revenue stops at your storage: ₵150 in the NOC, plus ₵250 per level of each **Credit Vault**. A network with errors earns nothing.
- **Spend** them on buildings (Router ₵30, Firewall ₵60, Border Router ₵80…), building levels, and Core upgrades.
- **Selling** (deleting) a building returns half of what it cost, levels included. Undo puts it all back as it was.

## Winning a raid
- **Dark** means destroyed, *or* cut off from every Border Router for **10 seconds in total**. You don't have to destroy things; cutting them off works too.
- Three stars, each its own goal: ★ 50% outage (weighted by building size: the NOC and Border Routers count for more, so more than half the buildings can be dark at under 50%) · ★ the NOC dark · ★ everything dark (100%). They don't stack in order: you can take the NOC star without the 50% star. Everything dark means every Border Router destroyed too, since a standing Border Router is never cut off. Squads go for Border Routers last, and a door you never used is often unreachable once its neighbours fall, so on some networks (Star, Ring, Maze, ECMP Split, Fortress, Backbone) the known opening tops out at 2★. That is not always a hard limit: on ECMP Split, Ring and Fortress, a Ping squad held back and sent straight into a dead-end Border Router (below) takes it down for the third star. During the raid the star panel names the Border Routers still standing.
- **Your army.** On a Map network the army builder opens with that network's **known opening** already selected, whatever you sent last time, and says how many stars it reaches (e.g. "Known opening (reaches 2★)"). The **capacity meter** is the only limit: there is no cap on squad counts beyond it, and each row shows "up to N squads" for that payload alone. When a **More** button is greyed out, the line under it says what to remove to make room (e.g. "Capacity full: remove 1 Amplifier to fit another Ping squad.").
- **Starting.** Pick a network, build your army within your Core's attack capacity, then **Start raid**. You get 30 seconds to scout (click a Border Router to see where each payload would go), or press **Begin attack** (Enter) to skip ahead. The attack lasts **90 seconds**.
- **The army bar.** The bottom of a raid shows one card per attack: its icon, how many squads are left, and its size in Gbps. The meter says how much of your army you've sent. Press **1–9** (or click a card) to pick the attack you send next; hover a card to see what it does and why it fits this network ("SYN first: Firewall 20 is the only way in"). **Recommended** marks what the network's known opening uses. When an attack runs out, the next card with squads is picked for you.
- **Deploying.** Hover a Border Router to see where the selected attack would go and what it would hit ("→ NOC"). Click it to send a squad. **Shift+click** sends five. From the keyboard, **Tab** to a Border Router button, then **Enter** sends a squad and **Shift+Enter** sends five. **Space** pauses, **F** speeds up.
- **Ops** (Core 4 and up) sit to the right of the attacks. They're charges you cast, not squads. Pick them in the army builder (Core 4 has 1 slot, Core 5 has 3). In the raid press **Q / W / E** (or click the card) to arm one, then click the map: a point for Port Scan and DNS Amp Burst, a cable for LSA Injection (choose cost **1** or **100** first). **Esc** or right-click disarms. A cast the game can't make (no DNS Server near the point) costs nothing.
- **Sound.** The speaker button in the top bar mutes and unmutes; the game remembers your choice. Sound starts after your first click or key press.
- **Dead ends.** A Border Router whose every neighbouring building is destroyed still stands, with nothing left behind it. Its button says **dead end**. A Ping squad sent there attacks the door itself and takes it down ("Nothing is left behind Border Router 3: a Ping squad sent here attacks the door itself."), which is how you finish it off for everything dark. A SYN Flood sent there attacks the door too but barely scratches it, nowhere near enough to destroy it before the raid ends ("Nothing is left behind Border Router 3: a SYN Flood sent here only scratches the door; send a Ping squad to take it down."). Amplifiers can't leave such a door, so the game won't send them and names the building that fell ("No way in from Border Router 2: Firewall 20 behind it is destroyed. Amplifiers sent there would sit at the door; pick another Border Router."); pick another Border Router. A Border Router that has itself been knocked out says **destroyed**.
- **When it ends.** The raid ends when everything is dark, when the 90 seconds run out, or when your army is spent and every squad is gone. It does not end early while a building is still on its cut-off clock: that building gets to go dark first.
- **Ending early.** **End raid** (or Back) keeps your result: the stars and outage you've reached are scored and paid as normal. Buildings still on their cut-off clock don't count yet, so the confirm tells you how many there are and what you'd reach by waiting.

### Reading the map
- Blue ring on a building — cut-off clock. Fills while the building can't reach a Border Router. Full (10 s total) = dark. Time adds up; it doesn't reset.
- Bright pulsing cable — jammed: more traffic than it can carry. Routing drops after 2 s jammed.
- Dashed cable — down: jammed long enough, or one end destroyed.
- Dark building — cut off for 10 s total. Dark with ✕ — destroyed.
- Dotted coloured line (scouting) — the path to a payload’s first target (its nearest building), not its whole route.
- Numbered badges (scouting) — route order from the previewed door: 1 = first target (nearest building), "end" = final destination.
- Faint amber circle — a Rate Limiter's aura or an IDS Sensor's range: squads inside are slowed and/or shot.
- Lock — not unlocked yet; earn stars and credits.
- **Stopping your squads** (battle panel) — once a defense destroys something, the top three are listed with how much each has destroyed, most first. Toasts also call out a defense as it passes 5, 15 and 30 kills.

### Scouting and the result
- The **Scout** report predicts the outcome of a plan and names the defenses that will stop squads in it ("Losses in this plan: Rate Limiter 32 stops ≈27 of 50 Pings…", or "No defense touches this plan."). Each door in the door comparison shows its biggest killer, each firewall on the route shows whether it fails open or closed, and where equal-cost paths fork the report says so ("Splits at Router 10: half via Router 12, half via Router 13.").
- The **result** lists what you lost and to whom ("Lost: 15 to Rate Limiter 32 · 5 dropped when the building ahead fell"), any Amplifiers that never left a door with no way in, and one **Try next** suggestion. If only "everything dark" is missing, it names the Border Routers still standing; if one of them is a dead end, it tells you to keep a Ping squad back and send it straight into that Border Router.

---

## The five Cores

| Core | Title | Army (Ping squads) | You gain |
|---|---|---|---|
| 1 | Home Lab | 4 squads (20 Pings) | Ping Flood · copper cables · Auto-Cable |
| 2 | SOHO | 7 squads (35 Pings) | SYN Flood · firewall rules · Traceroute · level 2 buildings |
| 3 | Small ISP | 10 squads (50 Pings) | Amplifier · fiber · cable costs + Route Preview · ECMP · 3rd border |
| 4 | Regional ISP | 12 squads (60 Pings) | HTTP Flood · Slowloris · Op: Port Scan (1 Op slot) · Rate Limiter · level 3 buildings |
| 5 | Metro Carrier | 14 squads (70 Pings) | Frag Storm · Ops: DNS Amp Burst, LSA Injection (3 Op slots) · fail-open / fail-closed firewalls |

Stars needed from the current chapter to unlock the next Core: **5** (Core 1→2), **6** (2→3), **4** (3→4), **5** (4→5), plus the Core's credit cost (Core 2 unlocks at 5★ + ₵250). Stars from earlier chapters still count toward your lifetime total, and replaying with a bigger army is allowed. A SYN Flood or Amplifier uses more army room than a Ping squad.

### Core 1: pace yourself
Ping Flood heads for the nearest service and jams thin cables on the way. One moving squad (5 Pings) already fills a copper cable; stack squads on it and it stays jammed long enough (2 s) to stop routing, cutting off what's behind it, including your own way in. **Send squads one at a time, or split them across both borders.** Only Ping squads load the cables they travel; SYN Floods and Amplifiers are single units that don't, so sending them "at once" is safe.

### Core 2: gates
A firewall that blocks your traffic gets attacked instead, and a SYN Flood breaks it five times faster. If that gate is the only way in, breaking it cuts off everything behind it, and that all goes dark. Rules are hidden until something hits them. **Traceroute (T)** reveals them on one path: for the payload you traced, it says what each firewall on the way does (lets it through, or blocks it so it attacks the gate instead) and whether it fails open or closed when swamped.

### Core 3: weak cables
An Amplifier parks on a cable that has **no backup path** and floods it. Everything beyond goes dark after 10 seconds. On defense, give important routers a second cable: the editor's **Checks** panel lists your weak cables. You can also now set **cable costs** (`[` and `]`) and turn on **Route Preview (R)** to drag attackers past your sensors.

### Cores 4 and 5
New attacks:
- **HTTP Flood** (squads of 3) goes straight for Customer Hubs, DNS Servers and Credit Vaults, and hits Hubs and DNS twice as hard. It loads no cables and takes half damage from Rate Limiters, so it is the answer where every way in is under a Rate Limiter (**Busy Signal**). Pace it: a squad walking toward a building that falls just before it arrives is lost.
- **Slowloris** walks to the nearest IDS Sensor or Rate Limiter and holds it open: while one is attached, that defense fires 60% slower (a Rate Limiter's aura does 60% less damage). It deals no damage itself, and an IDS usually shoots it first, which spares your other squads.
- **Frag Storm** hunts IDS Sensors and Rate Limiters, and walks through firewalls that would stop it, even a swamped fail-closed gate. It still takes the gate's inspection damage.

Ops:
- **Port Scan** reveals every gate's rules within 7 tiles of where you click. Your free Traceroute shows one path; a scan between two gates reads both (**Blind Spot**).
- **DNS Amp Burst** bounces off a live DNS Server: click within 3 tiles of one. Every building within 3 tiles takes 300 damage, and nearby cables carry 4 Gbps more for 6 seconds (enough to jam copper).
- **LSA Injection** rewrites one cable's cost to 1 (pull traffic onto it) or 100 (push it off) for 12 seconds. Routing redraws at once; hover a cable while it's armed to see the new route before you cast. Recast it when it wears off (**Detour**).

Rate Limiters slow and grind whatever passes their aura, and they wear down squads that trickle past one by one. **Keep Ping squads about a second apart** so they arrive as one wave (slower than one every 1.5 seconds and the aura grinds them down). If every door passes the same Rate Limiter, coming in from another border won't help; pace the wave or take the limiter out first. At Core 5 you decide whether each firewall **fails closed** (blocks everything when swamped, cutting off what's behind it) or **fails open** (lets the swarm through uninspected).

---

## Quick reference
| | Attacker | What it does | Stopped by |
|---|---|---|---|
| ● | **Ping Flood** | Heads for the nearest service and jams thin cables on the way | IDS, Rate Limiter, firewall rules |
| ◆ | **SYN Flood** | Breaks firewalls fast | IDS, killing it before it arrives |
| ○ | **Amplifier** | Floods cables that have no backup | Backup paths, defenses near cables |
| ⟨≡⟩ | **HTTP Flood** | Hits Hubs, DNS and storage; ignores cable load | IDS, firewall rules that deny Application |
| ≡· | **Slowloris** | Holds a sensor or Rate Limiter open (−60% fire rate) | Overlapping sensors |
| ⊞ | **Frag Storm** | Hunts defenses; walks through gates | IDS, Rate Limiter |
| Op | **Port Scan** · **DNS Amp Burst** · **LSA Injection** | Reveal rules · reflect off DNS · rewrite a cable's cost | — |

Press **?** in the game for every hotkey.

**Sandbox.** Open the game with `?sandbox` (e.g. `http://localhost:5173/?sandbox`) for the old M0 build: every tool, every preset and every Map network unlocked, with no progression.
