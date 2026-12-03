# How to Play Peering War (M0)

You run an ISP's network: buildings joined by cables. Attackers flood into it through your **Border Routers** (the blue **BR** squares). The twist:

> **Attack traffic follows *your* routing.** It always takes the cheapest path through your cables, and the number on each cable is its cost. Change the costs and you change where attackers go.

Don't try to learn everything at once. Play the five lessons below in order. Each one adds one idea, using one of the preset bases (left panel → **Bases**).

---

## The basics (1 minute)
- **Win condition.** Knock the network offline.
  - ★ **SEV-3**: 50% outage.
  - ★ **SEV-2**: the NOC (big gold square) goes down.
  - ★ **SEV-1**: everything is down.
- **"Offline"** means destroyed, *or* cut off from every Border Router for **10 seconds in total**. You don't always need to destroy things. Cutting them off works too.
- **Starting a raid.**
  1. Click **Attack this base**.
  2. Pick your army (70 Gbps budget). One Ping squad is 5 pings.
  3. Click **Start raid**.
  4. Scout, then press **Enter** to begin.
- **Deploying.** Click a Border Router to send one squad. **Shift+click** sends 5.
- **Pacing.** **Space** pauses and **F** speeds things up.

---

## Lesson 1 — Pings follow the cheapest path
**Base:** Ring · **Army:** 14 Ping squads, nothing else

1. During scouting, click each Border Router. The **orange line** shows where Pings will go: always to the *nearest building that provides a service*. They skip routers and firewalls.
2. Trickle them in: one squad from the **west** border every few seconds. The IDS sensors (purple) pick them off one by one. You'll get nothing.
3. **Attack again** and **Shift+click the north border** until all 14 squads are out at once. A swarm this big overwhelms the defenses and takes down the NOC: **SEV-2**.

**Lesson:** where you enter decides where you go, and swarms beat trickles.

---

## Lesson 2 — Firewalls are gates; SYN Floods break them
**Base:** Fortress · **Army:** 5 SYN Floods + 12 Ping squads

1. Try Pings alone from any border. They pile up on the red **FW** gates and stall. Look at the label above the firewall: once a unit hits it, you see its rule (e.g. `DENY VOL`, "block volumetric traffic").
2. **Attack again** from the **east or north** border:
   1. Select SYN with **2** and send all 5 SYNs.
   2. Wait about 3 seconds.
   3. Select Pings with **1** and Shift+click the rest.

   The SYNs break the gate and the Pings pour into the network: about **72% outage, 2★**.

**Lesson:** open the door first, then send the crowd.

---

## Lesson 3 — Cut the cable, not the building
**Base:** Star · **Army:** 4 Amplifiers

1. Select Amplifiers (**3**) and send all four from the **east** border.
2. Watch them **park on cables**. Those cables are *single points of failure*: links with no backup path. Each one turns **red** (flooded). After about 2 seconds the dashed line means routing has given up on it.
3. Watch the **orange rings** fill around the cut-off buildings. At 10 seconds they **breach** and count as offline. You'll knock out roughly a third of the network without damaging a single building.
4. Try the same thing from the **west** border. The defenses there kill the Amplifiers before they get set up.

**Lesson:** networks without backup paths are fragile, and Amplifiers find the weak spots for you.

---

## Lesson 4 — Put it together
**Base:** Ring, then Maze · **Army:** your choice (try 10 SYN + 10 Ping)

1. **Scout properly.**
   - Click every border and compare the preview lines.
   - Use your one free **Traceroute** (**T**, then click a border). It reveals the hidden firewall rules along one path.
2. Pick the border whose path dodges the most defenses, and run a combined attack:
   - *Ring:* SYN + Pings from the **west** reaches **2★**.
   - *Maze:* the same mix works from the **north**, but not from the west. The Maze's link costs drag western traffic past the defenses.

**Lesson:** the same army can win or fail depending on which path you take.

---

## Lesson 5 — Now defend
**Base:** Star (or your own) · Goal: survive your own Lesson 3 attack

The same tools now work for you:
- **Add backup paths.** Use the **Link** tool (**L**) to give important routers a second cable. Orange-glowing cables are your single points of failure, and fewer of them means fewer Amplifier targets.
- **Bend the routes.** Select a cable and press **[** or **]** to change its cost, then turn on **Route Preview** (**R**) to watch attacker paths move past your IDS sensors.
- **Configure firewalls.** Select one to set which traffic it blocks, and whether it **fails closed** (blocks everything when swamped, but cuts off whatever is behind it) or **fails open** (lets the swarm through).
- **Test your changes.** Click **Attack this base** and replay the attack that beat you. Save the replay and compare.

When you can stop all of Lessons 1–4 on your own base, hand the layout (**Export**) to a friend and have them attack it.

---

### Quick reference
| | Attackers | What they do | Stopped by |
|---|---|---|---|
| 🟠 | **Ping Flood** | Swarms the nearest service | IDS, Rate Limiter, firewall rules |
| 🟡 | **SYN Flood** | Breaks firewalls fast | IDS, killing it before it arrives |
| 🩷 | **Amplifier** | Floods cables that have no backup | Backup paths, defenses near cables |

Press **?** in the game for every hotkey.
