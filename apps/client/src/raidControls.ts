/**
 * Words for the raid's start and deploy controls (clarity pass, implementer C). Pure: no game
 * singleton, no DOM (some helpers read a SimState passed in), so every sentence a player reads
 * about "what happens when I click" is unit-tested (apps/client/test/raidControls.test.ts).
 *
 * The facts behind the copy (packages/sim/src/sim.ts):
 * - Scouting sends nothing. The attack starts on "Begin attack" (⏎) or when the scout clock runs out.
 * - Squads move only when a Border Router is clicked (or its button activated) during the attack.
 * - The raid ends early with reason 'exhausted' once every squad is sent AND none is still on the
 *   board AND no building is still on its cut-off clock (sim m0-sim-2); otherwise when the network
 *   is fully dark ('total') or the raid clock runs out ('time').
 */
import { chooseTarget, destroyForPreview, m0Balance, type Balance, type Layout, type PayloadKind, type SimState, type TargetProfile } from '@peeringwar/sim';
import { nodeName } from './raidToasts';

export type RaidPhase = 'scout' | 'attack' | 'ended';

/** Singular / plural unit names for one member of a squad ("5 Pings" in a Ping Flood squad). */
export const UNIT_NAME: Record<PayloadKind, [string, string]> = {
  ping: ['Ping', 'Pings'],
  syn: ['SYN', 'SYNs'],
  amp: ['Amplifier', 'Amplifiers'],
  http: ['HTTP Flood', 'HTTP Floods'],
  slowloris: ['Slowloris', 'Slowloris'],
  frag: ['Frag Storm', 'Frag Storms'],
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "4 squads left (20 Pings)", "1 squad left", "0 squads left". Unit count only when a squad is more than one unit. */
export function squadsLeft(kind: PayloadKind, left: number, squadSize: number): string {
  const n = Math.max(0, left);
  const base = `${plural(n, 'squad', 'squads')} left`;
  if (n === 0 || squadSize <= 1) return base;
  return `${base} (${plural(n * squadSize, ...UNIT_NAME[kind])})`;
}

/** Visible text of a payload button: "Ping Flood — 4 squads left (20 Pings)". */
export function payloadLabel(name: string, kind: PayloadKind, left: number, squadSize: number): string {
  return `${name} — ${squadsLeft(kind, left, squadSize)}`;
}

/** What activating a Border Router button does right now, as its visible label. */
export function borderAction(phase: RaidPhase, tracing: boolean, name: string, squadsLeft = 1): string {
  if (tracing) return `Trace from ${name}`;
  if (phase !== 'attack') return `Preview ${name}`;
  return squadsLeft > 0 ? `Send squad from ${name}` : `${name} · no squads left`;
}

export interface BannerState {
  phase: RaidPhase;
  replay: boolean;
  paused: boolean;
  /** Traceroute armed: the next border click traces instead of sending. */
  tracing: boolean;
  /** Scout clock, already formatted ("0:24"). */
  autoStartIn: string;
  /** Squads left across every payload. */
  totalLeft: number;
  /** Squads left of the selected payload, and its name. */
  selectedLeft: number;
  selectedName: string;
  /** Payload cards in the army bar (number keys 1–N pick them). Defaults to 3. */
  payloadKeys?: number;
}

export interface Banner {
  tone: 'scout' | 'go' | 'spent' | 'idle';
  text: string;
}

/** The one sentence that says what phase the raid is in and what a click will do. */
export function phaseBanner(s: BannerState): Banner {
  if (s.replay) return { tone: 'idle', text: 'Replaying a recorded raid.' };
  if (s.phase === 'ended') return { tone: 'idle', text: 'Raid over.' };
  if (s.phase === 'scout') {
    return { tone: 'scout', text: `Scouting — nothing is sent yet. Click a Border Router to preview. Attack auto-starts in ${s.autoStartIn}.` };
  }
  if (s.totalLeft <= 0) {
    return { tone: 'spent', text: '0 squads left — watch the network; the raid ends once your last squads are gone and no cut-off building is still counting down, or when time runs out.' };
  }
  if (s.paused) return { tone: 'idle', text: 'Paused — press Space or Resume to carry on.' };
  if (s.tracing) return { tone: 'go', text: 'Traceroute armed — click a Border Router to trace its path. Esc cancels.' };
  if (s.selectedLeft <= 0) {
    const n = s.payloadKeys ?? 3;
    const keys = n > 1 ? ` (keys 1–${Math.min(9, n)})` : '';
    return { tone: 'go', text: `No ${s.selectedName} squads left — pick another payload${keys} to keep sending.` };
  }
  return { tone: 'go', text: 'Attack started — click a Border Router (or Tab to its button) to send a squad. Shift+click sends five.' };
}

/** Toast shown the moment the attack begins (game.beginAttack). */
export const ATTACK_TOAST = 'Attack started — click a Border Router to send a squad. Shift+click sends five.';

/**
 * Arrow-key roving within a radiogroup: the next enabled option after `current` in the
 * direction of `key`, wrapping. Returns null for keys it doesn't handle or when nothing else is enabled.
 */
export function roveRadio<T>(options: readonly T[], enabled: (o: T) => boolean, current: T, key: string): T | null {
  const dir = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (dir === 0 || options.length === 0) return null;
  const start = Math.max(0, options.indexOf(current));
  for (let step = 1; step <= options.length; step++) {
    const o = options[(start + dir * step + options.length * step) % options.length];
    if (enabled(o) && o !== current) return o;
  }
  return null;
}

// ------------------------------------------------------------ End-raid confirm (G5)

export interface AbandonFacts {
  why: 'back' | 'end';
  /** Stars already earned this raid. */
  stars: number;
  /** Outage right now, percent. */
  outagePct: number;
  /** Alive, weighted buildings cut off and still on their cut-off clock. */
  cutCount: number;
  /** Longest cut-off clock left among them, seconds. */
  cutSecsMax: number;
  /** Outage if every cut-off building runs out its clock (StarProgress.half.ifCutGoDark). */
  ifCutGoDarkPct: number;
}

export interface AbandonCopy {
  title: string;
  body: string;
  confirmLabel: string;
}

/**
 * Words for the Back / End-raid confirm. Ending early is scored like any other ending: the stars
 * and outage already reached are kept and paid (game.award). What is lost is anything still on a
 * cut-off clock, so that is said with numbers.
 */
export function abandonCopy(f: AbandonFacts): AbandonCopy {
  const pct = Math.floor(f.outagePct);
  const parts: string[] = [];
  parts.push(f.stars > 0
    ? `You keep what you’ve done: ${f.stars}★ and ${pct}% outage.`
    : `No stars yet, so it pays nothing (${pct}% outage so far).`);
  if (f.cutCount > 0) {
    const secs = Math.max(1, Math.ceil(f.cutSecsMax));
    const n = f.cutCount === 1 ? '1 building is' : `${f.cutCount} buildings are`;
    parts.push(`${n} cut off and go${f.cutCount === 1 ? 'es' : ''} dark within ${secs} s (≈${Math.floor(f.ifCutGoDarkPct)}% if you wait). Ending now, they don’t count.`);
  }
  parts.push('The raid stops here and you’ll see the result.');
  return {
    title: f.why === 'back' ? 'Leave this raid?' : 'End this raid now?',
    body: parts.join(' '),
    confirmLabel: f.why === 'back' ? 'Leave and keep result' : 'End raid and keep result',
  };
}

// ------------------------------------------------------------ Dead-end doors (G9, F1)

/**
 * A dead-end door: the Border Router stands, but every building cabled to it is destroyed, so a
 * squad spawned there cannot move on. Permanent (destroyed buildings never come back); a jammed or
 * routing-down cable does not count. What a squad does there depends on its payload: see `wouldHold`.
 */
export function noWayIn(sim: SimState, borderId: number): boolean {
  const w = sim.world;
  const i = w.idx.get(borderId);
  if (i === undefined || w.kind[i] !== 'border' || !sim.nodes[i].alive) return false;
  return w.adj[i].every(({ o }) => !sim.nodes[o].alive);
}

/**
 * True when a squad of `payload` sent into this dead-end door would find nothing to do and hold
 * there forever. Asks the sim's own target choice from the door (`chooseTarget`, the call a unit
 * makes on arrival): no node and no link means the unit holds. Today that is Amplifiers (no usable
 * cable is reachable); Pings and SYN Floods fall through to "Border Routers last" and attack the door.
 *
 * The question is put to a private copy with the door's fallen neighbours converged down
 * (`destroyForPreview`, as the Route Preview does). On the live state the cables to a building that
 * just fell stay routed for the convergence delay, so `chooseTarget` would still see a cable to cut,
 * yet an Amplifier sent then cannot cross the rubble and holds all the same. The live raid is never touched.
 */
export function wouldHold(sim: SimState, borderId: number, payload: PayloadKind): boolean {
  if (!noWayIn(sim, borderId)) return false;
  const w = sim.world;
  const door = w.idx.get(borderId)!;
  const c: SimState = {
    ...sim,
    nodes: sim.nodes.map((n) => ({ ...n })),
    links: sim.links.map((l) => ({ ...l })),
    rows: [],
    aliveCache: null,
    upCache: null,
  };
  for (const o of new Set(w.adj[door].map((e) => e.o))) destroyForPreview(c, o);
  const t = chooseTarget(c, sim.bal.payloads[payload].target as TargetProfile, door, -1);
  return t.node < 0 && t.link < 0;
}

/** Names of the (destroyed) buildings cabled to a border, as a phrase for "… behind it is/are destroyed". */
function fallenBehind(layout: Layout, sim: SimState, borderId: number): string {
  const w = sim.world;
  const i = w.idx.get(borderId);
  const fallen = i === undefined ? [] : [...new Set(w.adj[i].map(({ o }) => w.ids[o]))].map((id) => nodeName(layout, id));
  return fallen.length === 0 ? 'nothing is cabled to it'
    : fallen.length === 1 ? `${fallen[0]} behind it is destroyed`
    : `${fallen.slice(0, -1).join(', ')} and ${fallen[fallen.length - 1]} behind it are destroyed`;
}

/**
 * Why a send was refused (only when `wouldHold`):
 * "No way in from Border Router 2: Firewall 20 behind it is destroyed. Amplifiers sent there would sit at the door; pick another Border Router."
 */
export function noWayInText(layout: Layout, sim: SimState, borderId: number, payload: PayloadKind = 'amp'): string {
  return `No way in from ${nodeName(layout, borderId)}: ${fallenBehind(layout, sim, borderId)}. ${UNIT_NAME[payload][1]} sent there would sit at the door; pick another Border Router.`;
}

/**
 * A dead-end door that a squad of `payload` does not hold at: "Nothing is left behind Border Router 3: a Ping squad sent here attacks the door itself."
 * A SYN Flood attacks the door too, but only at a few health points a second, far too slow to take it down within a raid, so its text says to send a Ping squad.
 */
export function deadEndText(layout: Layout, borderId: number, payload: PayloadKind): string {
  if (payload === 'syn') {
    return `Nothing is left behind ${nodeName(layout, borderId)}: a SYN Flood sent here only scratches the door; send a Ping squad to take it down.`;
  }
  return `Nothing is left behind ${nodeName(layout, borderId)}: a ${UNIT_NAME[payload][0]} squad sent here attacks the door itself.`;
}

/** The small status tag after a border button: a Border Router only goes offline by being destroyed. */
export function borderTag(sim: SimState, borderId: number): string | null {
  const i = sim.world.idx.get(borderId);
  if (i === undefined) return null;
  if (!sim.nodes[i].alive) return 'destroyed';
  if (noWayIn(sim, borderId)) return 'dead end';
  return null;
}

// ------------------------------------------------------------ Traceroute (CONF-005)

const PROFILE_KIND: Record<TargetProfile, PayloadKind> = {
  any: 'ping', firewall_then_any: 'syn', spof_link: 'amp', hub_dns_storage: 'http', attach_defense: 'slowloris', defense_then_any: 'frag',
};

/**
 * What each traced firewall does to the traced payload and how it fails when swamped:
 * "Traceroute (Ping path): Firewall 20 lets Pings through · fails closed when swamped. Firewall 21
 * blocks Pings (they attack it instead) · fails closed when swamped."
 */
export function tracerouteText(layout: Layout, profile: TargetProfile, firewallIds: Iterable<number>, bal: Balance = m0Balance): string {
  const kind = PROFILE_KIND[profile];
  const [one, many] = UNIT_NAME[kind];
  const cls = bal.payloads[kind].class;
  const head = `Traceroute (${one} path):`;
  const lines: string[] = [];
  for (const id of firewallIds) {
    const n = layout.nodes.find((x) => x.id === id);
    if (!n || n.kind !== 'firewall') continue;
    const blocks = (n.firewall?.deny ?? []).includes(cls);
    const open = n.firewall?.failMode === 'open';
    const does = blocks ? `blocks ${many} (they attack it instead)` : `lets ${many} through`;
    const fails = open ? 'fails open when swamped (lets everything through)' : 'fails closed when swamped (cuts off what’s behind it)';
    lines.push(`${nodeName(layout, id)} ${does} · ${fails}.`);
  }
  if (lines.length === 0) return `${head} no firewalls on this path.`;
  return `${head} ${lines.join(' ')}`;
}

// ------------------------------------------------------------ Defense milestones (BUG-014)

export const DEFENSE_MILESTONES = [5, 15, 30] as const;

/** The highest milestone crossed going from `prevKills` to `nextKills`, or null. */
export function defenseMilestone(prevKills: number, nextKills: number): number | null {
  let hit: number | null = null;
  for (const m of DEFENSE_MILESTONES) if (prevKills < m && nextKills >= m) hit = m;
  return hit;
}

/** "Rate Limiter 32 has stopped 15 Pings: its aura grinds everything that passes close". */
export function defenseToastText(layout: Layout, nodeId: number, kills: number, noun: string): string {
  const n = layout.nodes.find((x) => x.id === nodeId);
  const name = nodeName(layout, nodeId);
  switch (n?.kind) {
    case 'ratelimiter': return `${name} has stopped ${kills} ${noun}: its aura grinds everything that passes close`;
    case 'ids': return `${name} has shot down ${kills} ${noun}`;
    case 'firewall': return `${name} has stopped ${kills} ${noun} at the gate`;
    default: return `${name} has stopped ${kills} ${noun}`;
  }
}
