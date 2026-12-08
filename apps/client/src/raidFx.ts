/**
 * Raid effects: the state machine behind everything transient on the board (spawn flourishes, hit
 * rings, gate cracks, cable snaps, cut-off cascades, house-light waves, Op visuals, shake, slow-mo,
 * the end-of-raid blackout) and the sounds that go with them.
 *
 * It only ever *reads* the sim: it hears each tick's events on the effects bus (`fxBus`) and looks
 * at the sim state then. Randomness is seeded from unit id + tick, so a replay looks the same each
 * time. `reset()` (wired to `fxBus.onReset`) drops every in-flight effect.
 *
 * Times: effects run on their own clock `t` (ms), which slows down during the end-of-raid slow-mo.
 * Positions are world pixels (milli-tiles / 1000 × tile).
 */
import type { Graphics } from 'pixi.js';
import type { OpKind, PayloadKind, PreviewPath, SimState, TargetProfile } from '@peeringwar/sim';
import { previewProfile } from '@peeringwar/sim';
import { endMoment, type FxEvent } from './fx';
import { sfx } from './sfx';
import {
  ALPHA_BUCKETS, CASCADE_HOP_MS, PARTICLE_CAP, PARTICLE_CAP_REDUCED, ParticlePool, alphaBucket, cascadeDelays, clamp01,
  easeOut, nudgeOffset, seeded, shakeOffset,
} from './fxParticles';

// Cold light only for attackers ("Lights on", D24). Impact is white.
export const FX = {
  ICE: 0xa8dcff,
  CYAN_WHITE: 0xe8f7ff,
  HOT: 0xdffaff,
  PALE_CYAN: 0xc6efff,
  DIM_ICE: 0x7fb2d9,
  BRIGHT_ICE: 0xd8f4ff,
  VIOLET_BLUE: 0x8f9dff,
  PALE_VIOLET: 0xb9b2ff,
  SYN_TICK: 0xc9b8ff,
  WHITE: 0xffffff,
  GROUND: 0x081426,
} as const;

/** Per-kind spawn tint (mirrors ui/AttackIcon.tsx's ATTACK_TINT; kept here so this module stays DOM-free). */
export const KIND_TINT: Record<PayloadKind | OpKind, number> = {
  ping: 0xa8dcff, syn: 0xe8f7ff, amp: 0xdffaff, http: 0xc6efff, frag: 0xd8f4ff, slowloris: 0x7fb2d9,
  portscan: 0xf2f5fa, dnsamp: 0x8f9dff, lsa: 0xb9b2ff,
};

type MarkKind =
  | 'ring' // generic expanding ring
  | 'synHit' // concentric rings + ✕ tick over a gate
  | 'httpHit' // quick rhythmic pulse
  | 'cutPulse' // a building's cut-off clock starts (cascade)
  | 'ripple' // dimming ripple when a building goes dark
  | 'flash' // white impact flash
  | 'reveal'; // a gate's rules fade in
interface Mark {
  kind: MarkKind;
  x: number;
  y: number;
  s: number; // size (px): building size or ring radius
  at: number; // fx time it starts (may be in the future: cascades)
  dur: number;
  color: number;
}
interface SpawnFx {
  kind: PayloadKind;
  x: number;
  y: number;
  s: number;
  at: number;
  /** Direction into the network (unit vector), for the handshake arcs. */
  dx: number;
  dy: number;
}
interface GateFx {
  node: number; // id
  x: number;
  y: number;
  s: number;
  at: number;
  path: PreviewPath | null;
  pathDone: boolean;
}
interface SnapFx {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  at: number;
  big: boolean;
}
interface OpFx {
  op: OpKind;
  x: number;
  y: number;
  at: number;
  /** DNS Amp: the reflector it bounced off (px). */
  rx?: number;
  ry?: number;
  link?: number;
  cost?: number;
  /** LSA: the redrawn routes (computed lazily, once). */
  paths?: PreviewPath[] | null;
}

const LIFE = { mark: 600, spawn: 700, gate: 2100, snap: 600, op: 1600, lsa: 2600 };

export class RaidFx {
  /** Effects clock (ms). Slows during the end-of-raid slow-mo. */
  t = 0;
  private lastNow = -1;
  reduced = false;
  readonly pool = new ParticlePool(PARTICLE_CAP);

  marks: Mark[] = [];
  spawns: SpawnFx[] = [];
  gates: GateFx[] = [];
  snaps: SnapFx[] = [];
  ops: OpFx[] = [];
  /** Building id → fx time its house-lights start going out (the wave). */
  darkAt = new Map<number, number>();
  /** Building id → fx time its cut-off shows (cascade from a cut cable). Absent: shows at once. */
  cutAt = new Map<number, number>();
  /** Firewall id → fx time its rules were revealed (fade-in). */
  revealAt = new Map<number, number>();
  /** Amplifier unit id → fx time it parked (the 500 ms lock-on). */
  parkedAt = new Map<number, number>();

  /** Real-time camera effects (performance.now()). */
  shake: { at: number; amp: number; dur: number; seed: number } | null = null;
  nudge: { at: number; x: number; y: number } | null = null;
  slowmo: { from: number; until: number } | null = null;
  blackout: { at: number; x: number; y: number; dur: number } | null = null;
  private lastShake = -1e9;

  /** Targeting profile of the selected payload (set by the renderer), for the LSA route redraw. */
  profile: () => TargetProfile = () => 'any';

  private prevReach: Uint8Array | null = null;
  private prevNode = new Map<number, number>(); // unit id → node index it stood on last tick
  private attached = new Set<number>(); // Slowloris unit ids attached last tick

  constructor(readonly tile: number) {}

  // ------------------------------------------------------------ clock

  /** Advance the effects clock and the particles. Call once per frame with performance.now(). */
  frame(now: number) {
    this.pool.setCap(this.reduced ? PARTICLE_CAP_REDUCED : PARTICLE_CAP);
    if (this.lastNow < 0) this.lastNow = now;
    const dt = Math.max(0, Math.min(100, now - this.lastNow));
    this.lastNow = now;
    const slow = this.slowmo && now >= this.slowmo.from && now < this.slowmo.until ? 0.25 : 1;
    this.t += dt * slow;
    this.pool.update(dt * slow);
    // Drop finished effects.
    const t = this.t;
    if (this.marks.length) this.marks = this.marks.filter((m) => t < m.at + m.dur);
    if (this.spawns.length) this.spawns = this.spawns.filter((s) => t < s.at + LIFE.spawn);
    if (this.gates.length) this.gates = this.gates.filter((g) => t < g.at + LIFE.gate);
    if (this.snaps.length) this.snaps = this.snaps.filter((s) => t < s.at + LIFE.snap);
    if (this.ops.length) this.ops = this.ops.filter((o) => t < o.at + (o.op === 'lsa' ? LIFE.lsa : LIFE.op));
  }

  /** Particle count to use for an effect: a quarter under reduced motion. */
  n(count: number) {
    return this.reduced ? Math.max(1, Math.ceil(count / 4)) : count;
  }

  /** Camera offset right now (shake + deploy nudge), given the screen direction to the nudge target. */
  cameraOffset(now: number, nudgeDir: (wx: number, wy: number) => { x: number; y: number }): { x: number; y: number } {
    if (this.reduced) return { x: 0, y: 0 };
    let x = 0;
    let y = 0;
    if (this.shake) {
      const o = shakeOffset(now, this.shake.at, this.shake.amp, this.shake.dur, this.shake.seed);
      x += o.x;
      y += o.y;
    }
    if (this.nudge) {
      const d = nudgeDir(this.nudge.x, this.nudge.y);
      const o = nudgeOffset(now, this.nudge.at, d.x, d.y);
      x += o.x;
      y += o.y;
    }
    return { x, y };
  }

  reset() {
    this.pool.clear();
    this.marks = [];
    this.spawns = [];
    this.gates = [];
    this.snaps = [];
    this.ops = [];
    this.darkAt.clear();
    this.cutAt.clear();
    this.revealAt.clear();
    this.parkedAt.clear();
    this.shake = null;
    this.nudge = null;
    this.slowmo = null;
    this.blackout = null;
    this.prevReach = null;
    this.prevNode.clear();
    this.attached.clear();
  }

  // ------------------------------------------------------------ events

  private px(milli: number) {
    return (milli / 1000) * this.tile;
  }
  private nodeXY(s: SimState, i: number) {
    const w = s.world;
    return { x: this.px(w.cx[i]), y: this.px(w.cy[i]), s: w.size[i] * this.tile };
  }

  private mark(kind: MarkKind, x: number, y: number, s: number, dur: number, color: number, delay = 0) {
    if (this.marks.length > 400) return; // runaway guard
    this.marks.push({ kind, x, y, s, at: this.t + delay, dur, color });
  }

  /** Burst of particles from a point (seeded). */
  burst(x: number, y: number, count: number, color: number, speed: number, life: number, seed: [number, number], size = 1.6) {
    const R = seeded(seed[0], seed[1], count);
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2;
      const v = speed * (0.35 + R() * 0.65);
      this.pool.spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + R() * 0.4), color, size: size * (0.7 + R() * 0.6), drag: 0.08, alpha: 0.9 });
    }
  }

  private doShake(now: number, amp: number, dur: number, seed: number) {
    if (this.reduced || now - this.lastShake < 900) return;
    this.lastShake = now;
    this.shake = { at: now, amp, dur, seed };
  }

  /** One sim tick's events (fxBus listener). `now` is performance.now(). */
  onEvents(events: FxEvent[], s: SimState, now: number) {
    const w = s.world;
    const tick = s.tick;
    const spawnSeen = new Set<string>();
    const downLinks: number[] = [];
    const fallen: number[] = [];
    let ampCut = false;
    let finalStar = false;
    for (const e of events) {
      switch (e.t) {
        case 'spawn': {
          const key = `${e.border}:${e.kind}`;
          if (spawnSeen.has(key)) break;
          spawnSeen.add(key);
          const b = w.idx.get(e.border);
          if (b === undefined) break;
          this.onSpawn(s, b, e.kind, e.unit, now);
          break;
        }
        case 'nodeDestroyed': {
          const i = w.idx.get(e.node);
          if (i === undefined) break;
          fallen.push(i);
          const p = this.nodeXY(s, i);
          if (w.kind[i] === 'firewall') {
            // Gate open: white flash, crack-open, then the path it opens.
            this.mark('flash', p.x, p.y, p.s * 1.6, 380, FX.WHITE);
            this.gates.push({ node: e.node, x: p.x, y: p.y, s: p.s, at: this.t, path: null, pathDone: false });
            this.burst(p.x, p.y, 36, FX.WHITE, 140, 700, [e.node, tick], 2);
            this.burst(p.x, p.y, 18, FX.HOT, 90, 900, [e.node, tick + 1], 1.6);
            sfx.play('gateBreak');
            this.doShake(now, 6, 240, e.node);
          } else {
            this.goDark(s, i, now);
          }
          break;
        }
        case 'breach': {
          const i = w.idx.get(e.node);
          if (i !== undefined) this.goDark(s, i, now);
          break;
        }
        case 'dark': {
          const i = w.idx.get(e.node);
          if (i === undefined || !e.dark) break;
          const p = this.nodeXY(s, i);
          this.mark('ripple', p.x, p.y, p.s * 2.2, 650, FX.GROUND);
          sfx.play('powerDown', { gain: 0.6 });
          break;
        }
        case 'routingChanged':
          for (const id of e.links) {
            const l = w.linkIdx.get(id);
            if (l === undefined) continue;
            const L = w.links[l];
            if (s.links[l].routingUp || !s.nodes[L.a].alive || !s.nodes[L.b].alive) continue;
            downLinks.push(l);
            const amp = s.units.some((u) => u.kind === 'amp' && u.hp > 0 && u.targetLink === l);
            if (amp) ampCut = true;
            const a = this.nodeXY(s, L.a);
            const b = this.nodeXY(s, L.b);
            this.snaps.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, at: this.t, big: amp });
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            this.burst(mx, my, amp ? 30 : 12, FX.HOT, amp ? 130 : 80, 600, [id, tick]);
            sfx.play('cableCut', { gain: amp ? 1 : 0.5 });
          }
          break;
        case 'fwReveal': {
          const i = w.idx.get(e.node);
          if (i === undefined) break;
          this.revealAt.set(e.node, this.t);
          const p = this.nodeXY(s, i);
          this.mark('reveal', p.x, p.y, p.s, 700, FX.CYAN_WHITE);
          break;
        }
        case 'cast':
          this.onCast(s, e, now);
          break;
        case 'opEnd':
          if (e.op === 'lsa' && e.link !== undefined) {
            const l = w.linkIdx.get(e.link);
            if (l !== undefined) {
              const L = w.links[l];
              const a = this.nodeXY(s, L.a);
              const b = this.nodeXY(s, L.b);
              this.mark('ring', (a.x + b.x) / 2, (a.y + b.y) / 2, 14, 500, FX.PALE_VIOLET);
            }
          }
          break;
        case 'star':
          sfx.play('star');
          if (e.which === 'sev1') finalStar = true;
          break;
        case 'end':
          this.onEnd(s, e.reason === 'total' || finalStar, now);
          break;
        default:
          break;
      }
    }
    this.cascade(s, downLinks, fallen, ampCut, now);
    this.unitTick(s);
    sfx.tension(s.ended ? 0 : s.outageBp / 10000);
  }

  private onSpawn(s: SimState, b: number, kind: PayloadKind, unit: number, now: number) {
    const p = this.nodeXY(s, b);
    // Into the network: toward the average of the border's neighbours.
    const w = s.world;
    let dx = 0;
    let dy = 0;
    for (const e of w.adj[b]) {
      dx += w.cx[e.o] - w.cx[b];
      dy += w.cy[e.o] - w.cy[b];
    }
    const len = Math.hypot(dx, dy) || 1;
    this.spawns.push({ kind, x: p.x, y: p.y, s: p.s, at: this.t, dx: dx / len, dy: dy / len });
    const tint = KIND_TINT[kind];
    if (kind === 'ping') this.burst(p.x, p.y, 22, tint, 110, 500, [unit, s.tick], 1.4);
    else if (kind === 'frag') this.burst(p.x, p.y, 16, tint, 150, 420, [unit, s.tick], 2);
    else if (kind === 'amp') this.burst(p.x, p.y, 12, FX.HOT, 60, 700, [unit, s.tick], 2.2);
    else if (kind === 'http') this.burst(p.x, p.y, 9, tint, 90, 380, [unit, s.tick], 1.4);
    sfx.play(kind);
    if (!this.reduced) this.nudge = { at: now, x: p.x, y: p.y };
  }

  /** A building went dark: dimming ripple; a hub's house-lights blink out in a wave. */
  private goDark(s: SimState, i: number, _now: number) {
    const id = s.world.ids[i];
    const p = this.nodeXY(s, i);
    if (!this.darkAt.has(id)) this.darkAt.set(id, this.t);
    this.mark('ripple', p.x, p.y, p.s * (s.world.kind[i] === 'hub' ? 3.5 : 2.4), 700, FX.GROUND);
    sfx.play('powerDown');
  }

  private onCast(s: SimState, e: Extract<FxEvent, { t: 'cast' }>, _now: number) {
    const x = this.px(e.x);
    const y = this.px(e.y);
    const fx: OpFx = { op: e.op, x, y, at: this.t };
    if (e.op === 'dnsamp') {
      // The reflector: the nearest live DNS Server within range (what the sim bounced off).
      const w = s.world;
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < w.n; i++) {
        if (w.kind[i] !== 'dns') continue;
        const d = (w.cx[i] - e.x) ** 2 + (w.cy[i] - e.y) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0) {
        const r = this.nodeXY(s, best);
        fx.rx = r.x;
        fx.ry = r.y;
      }
      this.burst(x, y, 40, FX.VIOLET_BLUE, 120, 800, [e.x, e.y], 2);
    } else if (e.op === 'lsa') {
      fx.link = e.link;
      fx.cost = e.cost;
      fx.paths = null;
    }
    this.ops.push(fx);
    sfx.play(e.op);
  }

  private onEnd(s: SimState, big: boolean, now: number) {
    const w = s.world;
    const noc = w.noc >= 0 ? this.nodeXY(s, w.noc) : { x: this.px(w.cx[0] ?? 0), y: this.px(w.cy[0] ?? 0) };
    if (big) {
      sfx.play('powerDown', { gain: 1.2 });
      if (this.reduced) {
        this.blackout = { at: now, x: noc.x, y: noc.y, dur: 400 };
        endMoment.until = now + 420;
      } else {
        this.slowmo = { from: now, until: now + 800 };
        this.blackout = { at: now + 800, x: noc.x, y: noc.y, dur: 600 };
        this.doShake(now + 0, 5, 250, 7);
        endMoment.until = now + 1400;
      }
    } else {
      endMoment.until = now + 500;
    }
  }

  /**
   * Cut-off cascade: buildings newly cut off this tick start showing as cut in BFS order from the
   * cut (120 ms a hop). A cut that leaves a weighted building cut off shakes the screen.
   */
  private cascade(s: SimState, downLinks: number[], fallen: number[], ampCut: boolean, now: number) {
    const w = s.world;
    const reach = new Uint8Array(w.n);
    for (let i = 0; i < w.n; i++) reach[i] = s.nodes[i].reachable ? 1 : 0;
    const prev = this.prevReach;
    this.prevReach = reach;
    if (!prev) return;
    const cut = new Set<number>();
    for (let i = 0; i < w.n; i++) if (prev[i] && !reach[i] && s.nodes[i].alive && !s.nodes[i].breached) cut.add(i);
    if (!cut.size) return;
    const sources: number[] = [...fallen];
    for (const l of downLinks) sources.push(w.links[l].a, w.links[l].b);
    const delays = cascadeDelays(w.adj, sources, cut, CASCADE_HOP_MS);
    let weighted = false;
    for (const [i, d] of delays) {
      const id = w.ids[i];
      const at = this.t + (this.reduced ? 0 : d);
      this.cutAt.set(id, at);
      const p = this.nodeXY(s, i);
      this.mark('cutPulse', p.x, p.y, p.s, 520, FX.ICE, at - this.t);
      if (w.weight[i] > 0) weighted = true;
    }
    if (weighted && downLinks.length) this.doShake(now, ampCut ? 6 : 4, ampCut ? 240 : 180, downLinks[0] + 11);
  }

  /** Per-tick unit checks: Amplifier lock-on, SYN/HTTP hits, Slowloris attach, Frag passing a gate. */
  private unitTick(s: SimState) {
    const w = s.world;
    const tick = s.tick;
    let pingHits = 0;
    const nextAttached = new Set<number>();
    for (const u of s.units) {
      if (u.hp <= 0) continue;
      if (u.kind === 'amp' && u.mode === 'parked' && !this.parkedAt.has(u.id)) {
        this.parkedAt.set(u.id, this.t);
        sfx.play('amp');
      }
      const at = u.pos.at === 'node' ? u.pos.node : -1;
      if (u.mode === 'attacking' && at >= 0 && u.targetNode === at) {
        const p = this.nodeXY(s, at);
        const k = w.kind[at];
        if (u.kind === 'syn' && k === 'firewall' && (tick + u.id) % 3 === 0) {
          this.mark('synHit', p.x, p.y, p.s, 420, FX.SYN_TICK);
          sfx.play('syn', { gain: 0.6 });
        } else if (u.kind === 'http' && (tick + u.id) % 3 === 0) {
          this.mark('httpHit', p.x, p.y, p.s, 300, FX.PALE_CYAN);
          if (k === 'hub' || k === 'dns') sfx.play('http', { gain: 0.7 });
        } else if (u.kind === 'ping') {
          pingHits++;
        } else if (u.kind === 'frag' && (tick + u.id) % 4 === 0) {
          this.mark('ring', p.x, p.y, p.s * 0.7, 300, FX.BRIGHT_ICE);
        } else if (u.kind === 'slowloris' && (k === 'ids' || k === 'ratelimiter')) {
          nextAttached.add(u.id);
          if (!this.attached.has(u.id)) sfx.play('slowloris');
        }
      }
      if (u.kind === 'frag' && at >= 0 && w.fw[at] && this.prevNode.get(u.id) !== at) {
        const p = this.nodeXY(s, at);
        this.burst(p.x, p.y, 10, FX.BRIGHT_ICE, 120, 380, [u.id, tick], 1.8);
        sfx.play('frag', { gain: 0.7 });
      }
      if (at >= 0) this.prevNode.set(u.id, at);
      else this.prevNode.delete(u.id);
    }
    this.attached = nextAttached;
    if (pingHits) sfx.play('ping', { gain: Math.min(1, 0.4 + pingHits / 20) });
    // Forget lock-ons of units that are gone.
    if (this.parkedAt.size > 32) {
      const alive = new Set(s.units.map((u) => u.id));
      for (const id of this.parkedAt.keys()) if (!alive.has(id)) this.parkedAt.delete(id);
    }
  }

  // ------------------------------------------------------------ drawing

  /** House-light `delay` ms into the wave: still on? (No wave recorded: the building is simply dark.) */
  lightOn(id: number, delay: number) {
    const at = this.darkAt.get(id);
    return at !== undefined && this.t < at + delay;
  }
  /** Is building `id`'s cut-off showing yet (cascade)? */
  cutShowing(id: number) {
    const at = this.cutAt.get(id);
    return at === undefined || this.t >= at;
  }
  /** 0..1 fade-in of a revealed gate's rules (1 when no reveal is animating). */
  revealFade(id: number) {
    const at = this.revealAt.get(id);
    return at === undefined ? 1 : clamp01((this.t - at) / 500);
  }
  /** 0..1 of an Amplifier's lock-on (1 = locked). */
  lockOn(unit: number) {
    const at = this.parkedAt.get(unit);
    return at === undefined ? 1 : clamp01((this.t - at) / 500);
  }
  /** LSA casts still glitching their cost label (link id → 0..1 of the glitch). */
  lsaGlitch(link: number): number | null {
    for (const o of this.ops) if (o.op === 'lsa' && o.link === link && this.t - o.at < 600) return (this.t - o.at) / 600;
    return null;
  }

  /**
   * Draw every transient effect. `fx` is the crisp overlay, `glow` the blurred additive light layer,
   * `parts` the one particle Graphics. `edgeXY` maps a preview edge to pixels.
   */
  draw(
    fx: Graphics,
    glow: Graphics,
    parts: Graphics,
    s: SimState | null,
    now: number,
    nodePx: (id: number) => { x: number; y: number; s: number } | null,
    mapPx: { w: number; h: number },
  ) {
    const t = this.t;
    const R = this.reduced;
    for (const m of this.marks) {
      const e = (t - m.at) / m.dur;
      if (e < 0 || e >= 1) continue;
      const fade = 1 - e;
      switch (m.kind) {
        case 'ring': {
          const r = R ? m.s * 1.4 : m.s * (0.8 + 1.2 * easeOut(e));
          fx.circle(m.x, m.y, r).stroke({ width: 1.5, color: m.color, alpha: 0.8 * fade });
          break;
        }
        case 'synHit': {
          // Concentric rings + a brief cold ✕ over the ACL glyph.
          for (let k = 0; k < 2; k++) {
            const ek = clamp01(e * 1.4 - k * 0.3);
            if (ek <= 0 || ek >= 1) continue;
            const r = R ? m.s * (0.6 + 0.25 * k) : m.s * (0.35 + 0.75 * easeOut(ek));
            fx.circle(m.x, m.y, r).stroke({ width: 1.6, color: FX.CYAN_WHITE, alpha: 0.75 * (1 - ek) });
          }
          if (e < 0.55) {
            const c = m.s * 0.2;
            const y = m.y - m.s * 0.62;
            fx.moveTo(m.x - c, y - c).lineTo(m.x + c, y + c).moveTo(m.x + c, y - c).lineTo(m.x - c, y + c)
              .stroke({ width: 2, color: m.color, alpha: 1 - e / 0.55, cap: 'round' });
          }
          break;
        }
        case 'httpHit': {
          const r = R ? m.s * 0.55 : m.s * (0.4 + 0.3 * e);
          fx.roundRect(m.x - r, m.y - r, r * 2, r * 2, r * 0.35).stroke({ width: 1.2, color: m.color, alpha: 0.7 * fade });
          break;
        }
        case 'cutPulse': {
          const r = R ? m.s * 0.95 : m.s * (0.78 + 0.6 * easeOut(e));
          fx.circle(m.x, m.y, r).stroke({ width: 2, color: m.color, alpha: 0.85 * fade });
          glow.circle(m.x, m.y, m.s * 0.6).fill({ color: m.color, alpha: 0.3 * fade });
          break;
        }
        case 'ripple': {
          // Dimming ripple: a dark wash spreading out from the building.
          const r = R ? m.s : m.s * easeOut(e);
          fx.circle(m.x, m.y, r).fill({ color: FX.GROUND, alpha: 0.35 * fade });
          if (!R) fx.circle(m.x, m.y, r).stroke({ width: 1, color: 0x3a4a66, alpha: 0.6 * fade });
          break;
        }
        case 'flash': {
          fx.circle(m.x, m.y, m.s * (R ? 1 : 0.6 + 0.4 * e)).fill({ color: FX.WHITE, alpha: 0.75 * fade * fade });
          glow.circle(m.x, m.y, m.s * 1.4).fill({ color: FX.WHITE, alpha: 0.6 * fade });
          break;
        }
        case 'reveal': {
          const r = m.s * (R ? 0.9 : 0.6 + 0.5 * e);
          fx.circle(m.x, m.y, r).stroke({ width: 1.5, color: m.color, alpha: 0.7 * fade });
          break;
        }
      }
    }

    for (const sp of this.spawns) this.drawSpawn(fx, glow, sp);
    for (const g of this.gates) this.drawGate(fx, glow, g, s, nodePx);
    for (const sn of this.snaps) {
      const e = (t - sn.at) / LIFE.snap;
      const mx = (sn.ax + sn.bx) / 2;
      const my = (sn.ay + sn.by) / 2;
      const fade = 1 - e;
      // The cable whips apart from the middle: two bright ends pulling back.
      const gap = R ? 0.12 : 0.04 + 0.16 * easeOut(e);
      const ax = mx + (sn.ax - mx) * gap * 2;
      const ay = my + (sn.ay - my) * gap * 2;
      const bx = mx + (sn.bx - mx) * gap * 2;
      const by = my + (sn.by - my) * gap * 2;
      fx.circle(ax, ay, 2.2).fill({ color: FX.WHITE, alpha: fade });
      fx.circle(bx, by, 2.2).fill({ color: FX.WHITE, alpha: fade });
      if (e < 0.35) glow.circle(mx, my, sn.big ? 26 : 14).fill({ color: FX.WHITE, alpha: (sn.big ? 0.9 : 0.55) * (1 - e / 0.35) });
    }
    for (const o of this.ops) this.drawOp(fx, glow, o, s, nodePx);

    if (this.blackout) {
      const b = this.blackout;
      const e = (now - b.at) / b.dur;
      if (e >= 0) {
        const diag = Math.hypot(mapPx.w, mapPx.h);
        if (R) {
          // Reduced motion: a plain fade down and back.
          const a = e < 1 ? e : Math.max(0, 1 - (e - 1) / 2);
          if (a > 0) fx.rect(-mapPx.w, -mapPx.h, mapPx.w * 3, mapPx.h * 3).fill({ color: FX.GROUND, alpha: 0.55 * a });
        } else {
          const r = diag * easeOut(Math.min(1, e));
          const after = e > 1 ? Math.max(0, 1 - (e - 1) / 1.5) : 1;
          if (after > 0) {
            fx.circle(b.x, b.y, r).fill({ color: FX.GROUND, alpha: 0.6 * after });
            if (e < 1) fx.circle(b.x, b.y, r).stroke({ width: 2, color: FX.CYAN_WHITE, alpha: 0.7 * (1 - e) });
          }
        }
        if (e > 3) this.blackout = null;
      }
    }

    this.drawParticles(parts);
  }

  private drawSpawn(fx: Graphics, glow: Graphics, sp: SpawnFx) {
    const e = (this.t - sp.at) / LIFE.spawn;
    if (e < 0 || e >= 1) return;
    const R = this.reduced;
    const tint = KIND_TINT[sp.kind];
    const fade = 1 - e;
    const { x, y, s } = sp;
    // Border edge flash, every kind.
    if (e < 0.45) fx.roundRect(x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, s * 0.14).stroke({ width: 2, color: tint, alpha: 1 - e / 0.45 });
    switch (sp.kind) {
      case 'ping': // swarm burst
        glow.circle(x, y, s * 0.6).fill({ color: tint, alpha: 0.5 * fade });
        break;
      case 'syn': {
        // Sharp flash, then the three-arc handshake: SYN → SYN-ACK → ACK (~300 ms).
        if (e < 0.25) {
          const k = s * (0.6 + (R ? 0 : 0.6 * e));
          fx.moveTo(x - k, y).lineTo(x + k, y).moveTo(x, y - k).lineTo(x, y + k).stroke({ width: 1.5, color: FX.WHITE, alpha: 1 - e / 0.25 });
        }
        const ms = e * LIFE.spawn;
        const ox = sp.dx * s * 0.55;
        const oy = sp.dy * s * 0.55;
        const base = Math.atan2(sp.dy, sp.dx);
        for (let k = 0; k < 3; k++) {
          const t0 = k * 100;
          if (ms < t0) continue;
          const a = clamp01(1 - (ms - t0) / 400);
          if (a <= 0) continue;
          const cx = x + ox + sp.dx * k * 6;
          const cy = y + oy + sp.dy * k * 6;
          // Alternate sides: out (SYN), back (SYN-ACK), out (ACK).
          const side = k % 2 === 0 ? 1 : -1;
          const start = base - Math.PI / 2 * side;
          fx.moveTo(cx + Math.cos(start) * 6, cy + Math.sin(start) * 6).arc(cx, cy, 6, start, start + Math.PI * side, side < 0)
            .stroke({ width: 1.6, color: k === 1 ? FX.ICE : FX.CYAN_WHITE, alpha: a });
        }
        break;
      }
      case 'amp': {
        // Heavy drop-in: a ring slamming down, then a thud ring.
        const k = e < 0.35 ? e / 0.35 : 1;
        const r = R ? s * 0.6 : s * (1.8 - 1.2 * easeOut(k));
        if (e < 0.35) fx.circle(x, y, r).stroke({ width: 3, color: FX.HOT, alpha: 0.4 + 0.6 * k });
        else {
          const e2 = (e - 0.35) / 0.65;
          fx.circle(x, y, s * (0.6 + (R ? 0.3 : 1.1 * easeOut(e2)))).stroke({ width: 2, color: FX.HOT, alpha: 0.8 * (1 - e2) });
          glow.circle(x, y, s * 0.8).fill({ color: FX.HOT, alpha: 0.6 * (1 - e2) });
        }
        break;
      }
      case 'http': {
        // Three stacked request bars flashing in turn.
        for (let k = 0; k < 3; k++) {
          const a = clamp01(1 - Math.abs(e * 4 - k * 0.6 - 0.5));
          if (a <= 0) continue;
          const by = y - s * 0.55 - k * 4;
          fx.roundRect(x - 7, by, 14, 2.4, 1.2).fill({ color: tint, alpha: a });
        }
        break;
      }
      case 'slowloris': {
        const r = s * (R ? 0.8 : 0.4 + 0.7 * e);
        fx.circle(x, y, r).stroke({ width: 1, color: tint, alpha: 0.6 * fade });
        glow.circle(x, y, s * 0.5).fill({ color: tint, alpha: 0.25 * fade });
        break;
      }
      case 'frag':
        glow.circle(x, y, s * 0.5).fill({ color: tint, alpha: 0.45 * fade });
        break;
    }
  }

  private drawGate(fx: Graphics, glow: Graphics, g: GateFx, s: SimState | null, nodePx: (id: number) => { x: number; y: number; s: number } | null) {
    const ms = this.t - g.at;
    const R = this.reduced;
    // Crack open: the gate's bar splits and the halves swing apart (0–450 ms).
    if (ms < 650) {
      const k = R ? 1 : easeOut(ms / 450);
      const a = ms < 450 ? 1 : 1 - (ms - 450) / 200;
      const off = g.s * 0.08 + k * g.s * 0.22;
      const hw = g.s * 0.11;
      const hh = g.s * 0.2;
      for (const side of [-1, 1]) {
        const cx = g.x + side * off;
        const cy = g.y + side * k * g.s * 0.05;
        fx.roundRect(cx - hw / 2, cy - hh, hw, hh * 2, hw / 2).fill({ color: FX.WHITE, alpha: 0.9 * a });
      }
      if (ms < 220) glow.circle(g.x, g.y, g.s * 1.2).fill({ color: FX.WHITE, alpha: 0.8 * (1 - ms / 220) });
    }
    // Then the path it opens, for ~1.5 s.
    if (ms > 300 && s) {
      if (!g.pathDone) {
        g.pathDone = true;
        try {
          g.path = previewProfile(s, g.node, 'any');
        } catch {
          g.path = null;
        }
      }
      if (!g.path) return;
      const e = (ms - 300) / 1500;
      if (e >= 1) return;
      const fade = e < 0.75 ? 1 : 1 - (e - 0.75) / 0.25;
      g.path.edges.forEach((edge, i) => {
        const a = nodePx(edge.from);
        const b = nodePx(edge.to);
        if (!a || !b) return;
        // Edges light up in order (a sweep); reduced motion fades them all in together.
        const k = R ? clamp01(e * 4) : clamp01(e * 3 - i * 0.18);
        if (k <= 0) return;
        const ex = a.x + (b.x - a.x) * k;
        const ey = a.y + (b.y - a.y) * k;
        fx.moveTo(a.x, a.y).lineTo(ex, ey).stroke({ width: 2.5, color: FX.CYAN_WHITE, alpha: 0.85 * fade, cap: 'round' });
        glow.moveTo(a.x, a.y).lineTo(ex, ey).stroke({ width: 9, color: FX.ICE, alpha: 0.5 * fade });
      });
      for (const id of g.path.targetNodes) {
        const n = nodePx(id);
        if (n) fx.circle(n.x, n.y, n.s * 0.75 + 3).stroke({ width: 2, color: FX.CYAN_WHITE, alpha: 0.8 * fade * clamp01(e * 3) });
      }
    }
  }

  private drawOp(fx: Graphics, glow: Graphics, o: OpFx, s: SimState | null, nodePx: (id: number) => { x: number; y: number; s: number } | null) {
    const ms = this.t - o.at;
    const R = this.reduced;
    const T = this.tile;
    if (o.op === 'portscan') {
      const rad = (s ? s.bal.ops.portscan.radius / 1000 : 7) * T;
      const e = ms / LIFE.op;
      const fade = e < 0.7 ? 1 : 1 - (e - 0.7) / 0.3;
      fx.circle(o.x, o.y, rad).stroke({ width: 1.2, color: KIND_TINT.portscan, alpha: 0.6 * fade });
      if (R) {
        fx.circle(o.x, o.y, rad).fill({ color: KIND_TINT.portscan, alpha: 0.12 * fade });
      } else if (ms < 1000) {
        // Radar cone sweeping once round, with a fading tail.
        const a = -Math.PI / 2 + (ms / 1000) * Math.PI * 2;
        for (let k = 0; k < 6; k++) {
          const a1 = a - k * 0.09;
          const a0 = a1 - 0.09;
          fx.moveTo(o.x, o.y).arc(o.x, o.y, rad, a0, a1).lineTo(o.x, o.y).fill({ color: KIND_TINT.portscan, alpha: 0.22 * (1 - k / 6) });
        }
        fx.moveTo(o.x, o.y).lineTo(o.x + Math.cos(a) * rad, o.y + Math.sin(a) * rad).stroke({ width: 1.5, color: FX.WHITE, alpha: 0.8 });
      }
      return;
    }
    if (o.op === 'dnsamp') {
      const rad = (s ? s.bal.ops.dnsamp.radius / 1000 : 3) * T;
      const rx = o.rx ?? o.x;
      const ry = o.ry ?? o.y;
      // 0–350 ms: rings bouncing off the reflector. Then the burst at the point.
      if (ms < 450) {
        for (let k = 0; k < 3; k++) {
          const e = clamp01((ms - k * 90) / 260);
          if (e <= 0 || e >= 1) continue;
          fx.circle(rx, ry, R ? 14 : 6 + 22 * e).stroke({ width: 1.5, color: FX.VIOLET_BLUE, alpha: 1 - e });
        }
        if (rx !== o.x || ry !== o.y) {
          const e = clamp01(ms / 350);
          fx.moveTo(rx, ry).lineTo(rx + (o.x - rx) * e, ry + (o.y - ry) * e).stroke({ width: 1.5, color: FX.PALE_VIOLET, alpha: 0.8 });
        }
      }
      if (ms >= 300) {
        const e = clamp01((ms - 300) / 900);
        const r = R ? rad : rad * easeOut(e * 1.6);
        fx.circle(o.x, o.y, r).fill({ color: FX.VIOLET_BLUE, alpha: 0.28 * (1 - e) }).stroke({ width: 2, color: FX.VIOLET_BLUE, alpha: 0.9 * (1 - e) });
        glow.circle(o.x, o.y, rad).fill({ color: FX.VIOLET_BLUE, alpha: 0.45 * (1 - e) });
      }
      return;
    }
    // LSA: the redrawn route in pale violet (the label glitch and cost tag are drawn on the cable).
    if (o.op === 'lsa' && s && ms > 450) {
      if (o.paths === null) {
        o.paths = [];
        const prof = this.profile();
        try {
          for (const b of s.world.borders) if (s.nodes[b].alive) o.paths.push(previewProfile(s, s.world.ids[b], prof));
        } catch {
          o.paths = [];
        }
      }
      const e = (ms - 450) / (LIFE.lsa - 450);
      const fade = e < 0.7 ? 1 : 1 - (e - 0.7) / 0.3;
      const k = R ? 1 : clamp01(e * 2.5);
      for (const p of o.paths ?? []) {
        for (const edge of p.edges) {
          const a = nodePx(edge.from);
          const b = nodePx(edge.to);
          if (!a || !b) continue;
          fx.moveTo(a.x, a.y).lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k).stroke({ width: 2, color: FX.PALE_VIOLET, alpha: 0.8 * fade, cap: 'round' });
        }
      }
    }
  }

  /** All live particles into one Graphics: one fill per (colour, alpha bucket). */
  private drawParticles(parts: Graphics) {
    const p = this.pool;
    if (!p.count) return;
    const buckets = new Map<number, number[]>();
    for (let i = 0; i < p.count; i++) {
      const a = p.alpha[i] * p.fade(i);
      if (a <= 0.02) continue;
      const key = p.color[i] * ALPHA_BUCKETS + alphaBucket(a);
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = []));
      list.push(i);
    }
    for (const [key, list] of buckets) {
      const color = Math.floor(key / ALPHA_BUCKETS);
      const b = key % ALPHA_BUCKETS;
      for (const i of list) {
        const sz = p.size[i];
        parts.rect(p.x[i] - sz / 2, p.y[i] - sz / 2, sz, sz);
      }
      parts.fill({ color, alpha: (b + 0.75) / ALPHA_BUCKETS });
    }
  }
}
