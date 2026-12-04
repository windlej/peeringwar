# How to Play Peering War

You run an ISP's network: buildings joined by cables. Attackers get in through Border Routers, and the twist is:

> **Attack traffic follows *your* routing.** It always takes the cheapest path through your cables. Change the paths and you change where attackers go.

Your network is **light**: amber cables and lit buildings, with house-lights around every Customer Hub. Attackers are **cold light**. Anything knocked offline goes **dark**.

You don't learn everything at once. You climb five **Core levels**, and each one adds an idea.

---

## The loop
1. **Home** shows your network, your Core level, what the next Core unlocks, your **Overnight** log, and a **Global attack log** of raids elsewhere (simulated until multiplayer).
2. **The Map** has 15 networks, 3 per Core. Each one teaches one idea. Attack them for **stars** and **credits**.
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
- ★ half the network dark · ★ the NOC dark · ★ everything dark.
- **Starting.** Pick a network, build your army within your Core's attack capacity, then **Start raid**. The attack lasts **90 seconds**. Before it, you get 30 seconds to scout: click a Border Router to see where each payload would go.
- **Deploying.** Click a Border Router to send a squad. **Shift+click** sends five. **Space** pauses, **F** speeds up.

---

## The five Cores

| Core | Title | Army | You gain |
|---|---|---|---|
| 1 | Home Lab | 20 Gbps | Ping Flood · copper cables · Auto-Cable |
| 2 | SOHO | 35 Gbps | SYN Flood · firewall rules · Traceroute · level 2 buildings |
| 3 | Small ISP | 50 Gbps | Amplifier · fiber · cable costs + Route Preview · ECMP · 3rd border |
| 4 | Regional ISP | 60 Gbps | Rate Limiter · level 3 buildings |
| 5 | Metro Carrier | 70 Gbps | Fail-open / fail-closed firewalls |

Stars needed from a chapter to unlock the next Core: **5** (Core 1→2), **6** (2→3), **4** (3→4), **5** (4→5). Stars from earlier chapters still count toward your total, and replaying with a bigger army is allowed.

### Core 1: pace yourself
Ping Floods swarm the nearest service. A thin copper cable can only carry so much: send a whole swarm at once and it jams its own entry cable. **Send squads one at a time, or split them across both borders.**

### Core 2: gates
A firewall that blocks your traffic gets attacked instead, and a SYN Flood breaks it five times faster. If that gate is the only way in, breaking it cuts off everything behind it, and that all goes dark. Rules are hidden until something hits them. **Traceroute (T)** reveals them on one path.

### Core 3: weak cables
An Amplifier parks on a cable that has **no backup path** and floods it. Everything beyond goes dark after 10 seconds. On defense, give important routers a second cable: the editor's **Checks** panel lists your weak cables. You can also now set **cable costs** (`[` and `]`) and turn on **Route Preview (R)** to drag attackers past your sensors.

### Cores 4 and 5
Rate Limiters slow and grind whatever passes their aura. At Core 5 you decide whether each firewall **fails closed** (blocks everything when swamped, cutting off what's behind it) or **fails open** (lets the swarm through uninspected).

---

## Quick reference
| | Attacker | What it does | Stopped by |
|---|---|---|---|
| ● | **Ping Flood** | Swarms the nearest service | IDS, Rate Limiter, firewall rules |
| ◆ | **SYN Flood** | Breaks firewalls fast | IDS, killing it before it arrives |
| ○ | **Amplifier** | Floods cables that have no backup | Backup paths, defenses near cables |

Press **?** in the game for every hotkey.

**Sandbox.** Open the game with `?sandbox` (e.g. `http://localhost:5173/?sandbox`) for the old M0 build: every tool, every preset and every Map network unlocked, with no progression.
