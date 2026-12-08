import { Application, BlurFilter, Container, Graphics, Text, TextStyle } from 'pixi.js';
import { unitXY, type NodeKind, type PreviewPath, type TargetProfile } from '@peeringwar/sim';
import { BAL, KIND_LABEL, MAP, TILE, game, nodeSize, type Game } from './game';
import { linkLoad, nodeStatus, shortName, type NodeStatusKind } from './combatView';
import { nodeName } from './raidToasts';
import { getScoutOverlay } from './scoutOverlay';

// "Lights on": your network is amber light on a night ground; attackers are cold light;
// anything offline goes dark. See docs/design/PROGRESSION.md §6.
const GROUND = 0x081426;
const SURFACE = 0x0e1a2d;
const HAIR = 0x1d2b3e;
const AMBER = 0xffc56b;
const WARM = 0xffe9c4;
const LAMP = 0xfff4e2;
const ICE = 0xa8dcff;
const CORAL = 0xff8a7a; // editor errors only
const DARK_FILL = 0x16233a;
const DARK_LINE = 0x3a4a66;
const INK = 0xe6e6e5;
const CREAM = 0xf3e6cc; // building names in a raid
const DEAD_LINE = 0x2a3446; // a cable with a destroyed end: gone for good

/** Hostile path colours for Route Preview / Traceroute, one per targeting profile. */
export const PROFILE_COLOR: Record<TargetProfile, number> = {
  any: ICE, firewall_then_any: 0xf2f7ff, spof_link: 0x6f9dff, hub_dns_storage: 0xc6efff, attach_defense: 0x7fb2d9, defense_then_any: 0xdcf6ff,
};
const CLASS_SHORT = { volumetric: 'VOL', protocol: 'PRO', application: 'APP', intrusion: 'INT' } as const;
const FONT = '"Host Grotesk Variable", "Host Grotesk", system-ui, sans-serif';

interface RNode {
  id: number;
  idx: number; // sim index (raid) or -1
  kind: NodeKind;
  level: number;
  x: number; // top-left px
  y: number;
  s: number; // size px
  cx: number;
  cy: number;
}
interface RLink {
  id: number;
  idx: number;
  a: number;
  b: number;
  tier: 'copper' | 'fiber';
  cost: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

class LabelPool {
  private pool = new Map<string, Text>();
  private used = new Set<string>();
  constructor(private parent: Container, private scale: () => number) {}
  begin() {
    this.used.clear();
  }
  put(key: string, text: string, x: number, y: number, opts: { size?: number; color?: number; anchor?: [number, number]; alpha?: number; weight?: '500' | '600' } = {}) {
    let t = this.pool.get(key);
    // Sizes are in screen pixels: divide by the camera scale so labels stay readable at any zoom.
    const size = (opts.size ?? 10) / this.scale();
    if (!t) {
      t = new Text({
        text,
        style: new TextStyle({ fontFamily: FONT, fontSize: size, fill: opts.color ?? INK, fontWeight: opts.weight ?? '600', letterSpacing: 0.6 }),
        resolution: 3,
      });
      this.parent.addChild(t);
      this.pool.set(key, t);
    }
    if (t.text !== text) t.text = text;
    if (opts.color !== undefined && t.style.fill !== opts.color) t.style.fill = opts.color;
    if (t.style.fontSize !== size) t.style.fontSize = size;
    const [ax, ay] = opts.anchor ?? [0.5, 0.5];
    t.anchor.set(ax, ay);
    t.position.set(x, y);
    t.alpha = opts.alpha ?? 1;
    t.visible = true;
    this.used.add(key);
  }
  end() {
    for (const [k, t] of this.pool) if (!this.used.has(k)) t.visible = false;
  }
}

/** Deterministic house-lights around a hub: its subscribers. Positions in tile units, relative to the hub centre. */
const homesCache = new Map<string, { dx: number; dy: number; s: number; a: number; warm: boolean }[]>();
function homesFor(id: number, level: number) {
  const key = `${id}:${level}`;
  let h = homesCache.get(key);
  if (h) return h;
  let seed = (id * 2654435761) >>> 0 || 1;
  const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  h = [];
  const count = 34 + 14 * level;
  for (let i = 0; i < count; i++) {
    const ang = R() * Math.PI * 2;
    const r = 1.2 + Math.sqrt(-2 * Math.log(R() + 1e-6)) * 1.25;
    h.push({ dx: Math.cos(ang) * r * 1.25, dy: Math.sin(ang) * r, s: 1 + R() * 1.4, a: 0.35 + R() * 0.6, warm: R() > 0.8 });
  }
  homesCache.set(key, h);
  return h;
}

export class Stage {
  app = new Application();
  world = new Container();
  glow = new Graphics();
  g = new Graphics();
  fx = new Graphics();
  labels!: LabelPool;
  cam = { x: 0, y: 0, scale: 1 };
  mouse = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false };
  private pan: { sx: number; sy: number; cx: number; cy: number; right: boolean } | null = null;
  private drag: { id: number; dx: number; dy: number; moved: boolean } | null = null;
  private last = performance.now();
  private destroyed = false;
  private observer: ResizeObserver | null = null;
  private fitKey = '';
  /** True under prefers-reduced-motion: reduce. The ambient pulse is then a constant. */
  reducedMotion = false;
  private motionQuery: MediaQueryList | null = null;
  private onMotionChange = (e: MediaQueryListEvent) => {
    this.reducedMotion = e.matches;
  };

  constructor(private game: Game) {}

  async mount(el: HTMLElement) {
    await this.app.init({ resizeTo: el, background: GROUND, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    el.appendChild(this.app.canvas);
    this.app.stage.addChild(this.world);
    // One light: everything lit also draws into a blurred layer underneath.
    this.glow.filters = [new BlurFilter({ strength: 10, quality: 3 })];
    this.glow.blendMode = 'add';
    this.world.addChild(this.glow);
    this.world.addChild(this.g);
    this.world.addChild(this.fx);
    const labelLayer = new Container();
    this.world.addChild(labelLayer);
    this.labels = new LabelPool(labelLayer, () => this.cam.scale);
    this.fit();
    // Pixi's resizeTo only reacts to window resizes; panels appearing/disappearing resize the host.
    this.observer = new ResizeObserver(() => {
      this.app.resize();
      this.fit();
    });
    this.observer.observe(el);
    this.bindInput(this.app.canvas);
    // prefers-reduced-motion (playtest D10): pulses and flickers hold still; followed live.
    this.motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reducedMotion = this.motionQuery?.matches ?? false;
    this.motionQuery?.addEventListener('change', this.onMotionChange);
    this.app.ticker.add(() => {
      const now = performance.now();
      const dt = Math.min(250, now - this.last);
      this.last = now;
      this.game.update(dt);
      this.draw(now);
    });
  }
  destroy() {
    this.destroyed = true;
    this.observer?.disconnect();
    this.motionQuery?.removeEventListener('change', this.onMotionChange);
    try {
      this.app.destroy(true);
    } catch {
      /* not initialised yet */
    }
  }

  /** Screen-space margins the HTML overlays need on each screen. */
  private insets() {
    const w = this.app.screen.width;
    switch (this.game.screen) {
      case 'home':
        return w >= 1200 ? { l: 440, r: 400, t: 96, b: 150 } : { l: 380, r: 40, t: 96, b: 150 };
      case 'raid':
        // Wide screens: keep the board clear of the 300px .hud-side column (map key, at-risk list).
        return { l: w > 900 ? 332 : 40, r: 40, t: 110, b: this.app.screen.height > 700 ? 250 : 170 };
      default:
        return { l: 24, r: 24, t: 24, b: 24 };
    }
  }

  /** Dev-only: canvas-local CSS pixel for a world-space point. */
  toScreen(wx: number, wy: number) {
    return { x: this.cam.x + wx * this.cam.scale, y: this.cam.y + wy * this.cam.scale };
  }
  /** Dev-only: canvas-local CSS pixel for the centre of tile (tx, ty). */
  tileScreen(tx: number, ty: number) {
    return this.toScreen(tx * TILE, ty * TILE);
  }
  /** Dev-only: canvas-local CSS pixel for the centre of node `id` (editor or raid). */
  nodeScreen(id: number) {
    const n = this.model().nodes.find((q) => q.id === id);
    return n ? this.toScreen(n.cx, n.cy) : null;
  }

  fit() {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const ins = this.insets();
    const editing = this.game.screen === 'editor';
    // Frame the network itself (the editor too, with room to build around it); an empty lot shows the whole map.
    let bx = 0, by = 0, bw = MAP * TILE, bh = MAP * TILE;
    const { nodes } = this.model();
    if (nodes.length) {
      const pad = (editing ? 5 : 4) * TILE;
      bx = Math.min(...nodes.map((n) => n.x)) - pad;
      by = Math.min(...nodes.map((n) => n.y)) - pad;
      bw = Math.max(...nodes.map((n) => n.x + n.s)) + pad - bx;
      bh = Math.max(...nodes.map((n) => n.y + n.s)) + pad - by;
      if (editing) {
        // Never zoom in so far that a tiny network leaves no room to place the next building.
        const min = 24 * TILE;
        if (bw < min) { bx -= (min - bw) / 2; bw = min; }
        if (bh < min) { by -= (min - bh) / 2; bh = min; }
      }
    }
    const aw = Math.max(200, w - ins.l - ins.r);
    const ah = Math.max(200, h - ins.t - ins.b);
    this.cam.scale = Math.min(aw / bw, ah / bh, editing ? 2.5 : this.game.screen === 'home' ? 2.4 : 1.8);
    this.cam.x = ins.l + (aw - bw * this.cam.scale) / 2 - bx * this.cam.scale;
    this.cam.y = ins.t + (ah - bh * this.cam.scale) / 2 - by * this.cam.scale;
    this.applyCam();
  }
  private applyCam() {
    this.world.position.set(this.cam.x, this.cam.y);
    this.world.scale.set(this.cam.scale);
  }

  // ------------------------------------------------------------ model
  private model(): { nodes: RNode[]; links: RLink[] } {
    const r = this.game.mode === 'raid' ? this.game.raid : null;
    if (r) {
      const w = r.sim.world;
      const nodes = w.ids.map((id, i) => {
        const s = w.size[i] * TILE;
        const cx = (w.cx[i] / 1000) * TILE;
        const cy = (w.cy[i] / 1000) * TILE;
        return { id, idx: i, kind: w.kind[i], level: w.level[i], x: cx - s / 2, y: cy - s / 2, s, cx, cy };
      });
      const links = w.links.map((l, i) => ({
        id: l.id, idx: i, a: w.ids[l.a], b: w.ids[l.b], tier: l.tier, cost: l.cost,
        ax: nodes[l.a].cx, ay: nodes[l.a].cy, bx: nodes[l.b].cx, by: nodes[l.b].cy,
      }));
      return { nodes, links };
    }
    const L = this.game.ed.layout;
    const nodes: RNode[] = L.nodes.map((n) => {
      const s = nodeSize(n.kind) * TILE;
      return { id: n.id, idx: -1, kind: n.kind, level: n.level, x: n.x * TILE, y: n.y * TILE, s, cx: n.x * TILE + s / 2, cy: n.y * TILE + s / 2 };
    });
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const links: RLink[] = [];
    for (const l of L.links) {
      const a = byId.get(l.a);
      const b = byId.get(l.b);
      if (!a || !b) continue;
      links.push({ id: l.id, idx: -1, a: l.a, b: l.b, tier: l.tier, cost: l.cost, ax: a.cx, ay: a.cy, bx: b.cx, by: b.cy });
    }
    return { nodes, links };
  }

  // ------------------------------------------------------------ drawing
  draw(now: number) {
    if (!this.labels) return;
    const game = this.game;
    const key = `${game.screen}|${game.raid?.setup.layout.nodes.length ?? 0}|${game.raid ? game.raid.setup.layout.nodes[0]?.x : ''}|${game.screen === 'editor' ? '' : game.ed.layout.nodes.length}`;
    if (key !== this.fitKey) {
      this.fitKey = key;
      this.fit();
    }
    const g = this.g;
    const fx = this.fx;
    const glow = this.glow;
    g.clear();
    fx.clear();
    glow.clear();
    this.labels.begin();
    const editing = game.screen === 'editor';
    const raid = game.mode === 'raid' ? game.raid : null;
    const sim = raid?.sim;
    const { nodes, links } = this.model();
    // Ambient pulse/flicker/glow breathing. Reduced motion: held at full, so the board is static
    // apart from the squads themselves (game state, not decoration).
    const pulse = this.reducedMotion ? 1 : 0.5 + 0.5 * Math.sin(now / 160);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const showCosts = game.features.costs;

    // ground: in the editor, the buildable lot with a tile grid you can actually see at default zoom
    this.drawGrid(editing);

    // node state helpers
    const offline = (n: RNode) => {
      if (!sim) return false;
      const ns = sim.nodes[n.idx];
      return !ns.alive || ns.breached;
    };
    // Flicker only while a building is cut off right now (its clock is running), not after it reconnects.
    const status = (n: RNode): NodeStatusKind => (sim ? nodeStatus(sim, n.idx).status : 'lit');
    const flicker = (n: RNode) => status(n) === 'cut';

    // subscribers: house-lights around every hub
    for (const n of nodes) {
      if (n.kind !== 'hub') continue;
      const out = offline(n);
      const fl = flicker(n) ? 0.45 + 0.55 * pulse : 1;
      for (const h of homesFor(n.id, n.level)) {
        const x = n.cx + h.dx * TILE;
        const y = n.cy + h.dy * TILE;
        if (out) g.rect(x, y, h.s, h.s).fill({ color: 0x5a6880, alpha: 0.25 });
        else g.rect(x, y, h.s, h.s).fill({ color: h.warm ? WARM : AMBER, alpha: h.a * fl });
      }
      if (!out) glow.circle(n.cx, n.cy, 2.6 * TILE).fill({ color: AMBER, alpha: 0.12 * fl });
    }

    // links
    for (const l of links) {
      const fiber = l.tier === 'fiber';
      const width = fiber ? 3 : 1.6;
      const sel = editing && game.ed.selected?.type === 'link' && game.ed.selected.id === l.id;
      if (!raid && game.ed.spofLinks.has(l.id) && game.screen !== 'landing')
        this.dashed(fx, l.ax, l.ay, l.bx, l.by, width + 5, ICE, 0.18 + (editing ? 0.12 * pulse : 0), 6);
      if (editing && game.ed.problemLinks.has(l.id)) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 6, color: CORAL, alpha: 0.45 });
      if (sel) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 5, color: LAMP, alpha: 0.5 });
      let color = AMBER;
      let alpha = fiber ? 0.92 : 0.62;
      let lit = true;
      let dashed = false;
      let meter: ReturnType<typeof linkLoad> | null = null;
      if (sim) {
        const ll = linkLoad(sim, l.idx);
        meter = ll;
        if (ll.dead) {
          // One end destroyed: dashed dark grey, no light.
          color = DEAD_LINE;
          lit = false;
          dashed = true;
          alpha = 0.75;
        } else if (ll.routingDown) {
          // Jammed long enough that routing dropped it: dashed cold light (pulsing while still jammed).
          color = ICE;
          lit = false;
          dashed = true;
          alpha = ll.saturated ? 0.45 + 0.35 * pulse : 0.45;
        } else if (ll.saturated) {
          color = ICE;
          alpha = 0.55 + 0.45 * pulse;
          glow.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 10, color: ICE, alpha: 0.35 * pulse });
          lit = false;
        } else if (ll.ratio >= 0.5) color = LAMP;
      }
      if (dashed) this.dashed(g, l.ax, l.ay, l.bx, l.by, Math.max(1.2, width - 0.5), color, alpha, 4);
      else g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width, color, alpha, cap: 'round' });
      if (lit) glow.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width * 3, color: AMBER, alpha: fiber ? 0.45 : 0.25 });
      if (meter && !meter.dead && (meter.ratio > 0 || meter.routingDown)) this.loadMeter(l, meter, showCosts && game.screen !== 'home');
      if (showCosts && game.screen !== 'home') {
        const mx = (l.ax + l.bx) / 2;
        const my = (l.ay + l.by) / 2;
        const custom = l.cost !== BAL.linkTiers[l.tier].defaultCost;
        g.roundRect(mx - 10, my - 7, 20, 14, 7).fill({ color: SURFACE, alpha: 0.95 }).stroke({ width: 1, color: custom ? AMBER : HAIR, alpha: 0.9 });
        this.labels.put(`lc${l.id}`, String(l.cost), mx, my + 0.5, { size: 9 * Math.min(1.4, Math.max(0.8, this.cam.scale)), color: custom ? LAMP : 0xc4ccd8 });
      }
    }

    // preview (editor or raid)
    // Raid scout preview: hidden while Traceroute is armed (it is about to replace it) and
    // never drawn once the attack starts (it describes the pre-attack network).
    const preview = raid ? (raid.phase === 'scout' && !raid.traceroute.armed ? raid.preview : null) : game.ed.preview;
    if (preview) this.drawPreview(preview.paths, byId, links, preview.border);
    if (raid?.traceroute.path) this.drawPreview([raid.traceroute.path], byId, links, -1, 0xffffff);
    // Scout prediction (ScoutPanel): the cable a flood would jam and the buildings it would cut off.
    if (raid?.phase === 'scout') {
      const o = getScoutOverlay();
      if (o) this.drawScoutOverlay(o, byId, links, pulse);
    }

    const hover = raid ? this.focusNode(nodes) : undefined;
    const manyNames = nodes.length > 14;

    // buildings
    for (const n of nodes) {
      const ns = sim ? sim.nodes[n.idx] : null;
      const out = offline(n);
      const defDark = ns?.dark ?? false;
      const st = status(n);
      const fl = st === 'cut' ? 0.5 + 0.5 * pulse : 1;
      const sel = editing && game.ed.selected?.type === 'node' && game.ed.selected.id === n.id;
      this.building(g, glow, n, out ? 'dark' : defDark ? 'dim' : 'lit', fl);
      if (st === 'destroyed') {
        // Destroyed (HP 0) reads differently from dark (cut off 10 s): a cross through it.
        const m = n.s * 0.28;
        g.moveTo(n.cx - m, n.cy - m).lineTo(n.cx + m, n.cy + m).moveTo(n.cx + m, n.cy - m).lineTo(n.cx - m, n.cy + m)
          .stroke({ width: Math.max(1.6, n.s * 0.07), color: 0x8a98b0, alpha: 0.9, cap: 'round' });
      }
      // selection / problems / link source
      if (sel) g.roundRect(n.x - 3, n.y - 3, n.s + 6, n.s + 6, 8).stroke({ width: 1.5, color: LAMP, alpha: 0.9 });
      else if (editing && game.ed.problemNodes.has(n.id)) g.roundRect(n.x - 3, n.y - 3, n.s + 6, n.s + 6, 8).stroke({ width: 1.5, color: CORAL });
      else if (editing && game.ed.linkFrom === n.id) g.roundRect(n.x - 3, n.y - 3, n.s + 6, n.s + 6, 8).stroke({ width: 2, color: AMBER, alpha: 0.6 + 0.4 * pulse });
      if (ns && sim && sim.world.fw[n.idx] && ns.fwOverloadedUntil > sim.tick)
        fx.circle(n.cx, n.cy, n.s * 0.75).stroke({ width: 2, color: ICE, alpha: 0.5 + 0.5 * pulse });
      // label: what it is (and its level in the editor)
      const showLabel = n.kind === 'noc' || n.kind === 'border' || n.kind === 'dns' || n.kind === 'vault' || editing;
      if (raid) {
        // Every building in a raid is named, matching the HUD ("Customer Hub 40"). Busy maps use the
        // short form; hovering a building always shows its full name.
        const hot = hover?.id === n.id;
        const txt = hot || !manyNames ? nodeName(raid.setup.layout, n.id) : shortName(n.kind, n.id);
        this.labels.put(`nk${n.id}`, txt, n.cx, n.cy + n.s * 0.8 + 3, { size: hot ? 12 : 9.5, color: out ? 0x8a98b0 : CREAM, anchor: [0.5, 0], alpha: hot ? 1 : out ? 0.6 : 0.8, weight: hot ? '600' : '500' });
      } else if (showLabel) {
        const txt = `${KIND_LABEL[n.kind]}${editing && n.level > 1 ? ' · L' + n.level : ''}`;
        this.labels.put(`nk${n.id}`, txt, n.cx, n.y + n.s + 4, { size: 11, color: out ? 0x8a98b0 : INK, anchor: [0.5, 0], alpha: out ? 0.75 : 0.9 });
      }
      if (ns && sim && !out) {
        const max = sim.world.maxHp[n.idx];
        if (ns.hp < max) {
          const w = n.s;
          const frac = Math.max(0, ns.hp) / max;
          g.roundRect(n.x, n.y - 6, w, 3, 1.5).fill(HAIR);
          g.roundRect(n.x, n.y - 6, w * frac, 3, 1.5).fill(frac > 0.35 ? AMBER : CORAL);
        }
        // the cut-off clock: cold light eating the ring. Cumulative; it holds still (dimmer) once reconnected.
        if (ns.unreachableTicks > 0) {
          const frac = Math.min(1, ns.unreachableTicks / BAL.rules.breachTicks);
          const r = n.s * 0.78;
          const cut = st === 'cut';
          if (cut) fx.circle(n.cx, n.cy, r).stroke({ width: 1, color: ICE, alpha: 0.2 });
          fx.moveTo(n.cx, n.cy - r).arc(n.cx, n.cy, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2).stroke({ width: 2.5, color: ICE, alpha: cut ? 0.6 + 0.4 * pulse : 0.4 });
        }
        if (st === 'cut') {
          const left = nodeStatus(sim, n.idx).secsLeft;
          const lift = n.kind === 'firewall' && game.screen !== 'home' ? 14 / this.cam.scale : 0;
          this.labels.put(`cd${n.id}`, `cut off · ${left}s`, n.cx, n.cy - n.s * 0.78 - 4 - lift, { size: 10.5, color: ICE, anchor: [0.5, 1] });
        }
      }
      // firewall rules: always in the editor; in a raid only once revealed
      if (n.kind === 'firewall' && game.screen !== 'home') {
        const cfg = raid ? raid.setup.layout.nodes.find((x) => x.id === n.id)?.firewall : game.ed.layout.nodes.find((x) => x.id === n.id)?.firewall;
        const shown = !raid || raid.traceroute.revealed.has(n.id) || (ns?.revealed ?? false);
        const failWord = cfg?.failMode === 'open' ? 'FAIL-OPEN' : 'FAIL-CLOSED';
        const fail = game.features.failMode || raid ? ` · ${failWord}` : '';
        // Unrevealed gates in a raid still show how they fail (the scouting lesson); the rules stay hidden.
        const txt = !cfg ? '' : shown ? `${cfg.deny.length ? 'DENY ' + cfg.deny.map((c) => CLASS_SHORT[c]).join('+') : 'NO RULES'}${fail}` : failWord;
        this.labels.put(`fw${n.id}`, txt, n.cx, n.y - 9, { size: 10, color: shown ? LAMP : 0xb8c2d2, anchor: [0.5, 1] });
      }
    }

    // defense ranges: hovered/selected defense, and live auras during a raid
    const focus = raid ? hover : this.focusNode(nodes);
    if (focus && (focus.kind === 'ids' || focus.kind === 'ratelimiter') && game.screen !== 'home') {
      const range = (BAL.nodes[focus.kind].range / 1000) * TILE;
      g.circle(focus.cx, focus.cy, range).fill({ color: AMBER, alpha: 0.05 }).stroke({ width: 1, color: AMBER, alpha: 0.5 });
    }
    if (sim) {
      for (const n of nodes) {
        if ((n.kind !== 'ratelimiter' && n.kind !== 'ids') || offline(n) || sim.nodes[n.idx].dark) continue;
        const range = (BAL.nodes[n.kind].range / 1000) * TILE;
        g.circle(n.cx, n.cy, range).stroke({ width: 1, color: AMBER, alpha: n.kind === 'ratelimiter' ? 0.28 : 0.14 });
      }
    }

    // attackers: cold light
    if (raid && sim) {
      const alpha = raid.phase === 'attack' && !raid.paused ? Math.min(1, raid.acc / BAL.rules.tickMs) : 1;
      const pos = new Map<number, [number, number]>();
      for (const u of sim.units) {
        const [x1, y1] = unitXY(sim, u);
        const [x0, y0] = raid.prevPos.get(u.id) ?? [x1, y1];
        // deterministic visual jitter so squads don't stack into one dot
        const jx = ((u.id * 37) % 7) - 3;
        const jy = ((u.id * 53) % 7) - 3;
        const x = ((x0 + (x1 - x0) * alpha) / 1000) * TILE + (u.pos.at === 'node' ? jx : jx * 0.4);
        const y = ((y0 + (y1 - y0) * alpha) / 1000) * TILE + (u.pos.at === 'node' ? jy : jy * 0.4);
        pos.set(u.id, [x, y]);
        if (u.kind === 'ping') {
          g.circle(x, y, 2.6).fill({ color: ICE });
          glow.circle(x, y, 5).fill({ color: ICE, alpha: 0.6 });
        } else if (u.kind === 'syn') {
          g.poly([x, y - 4.5, x + 4.5, y, x, y + 4.5, x - 4.5, y]).fill({ color: 0xf2f7ff });
          glow.circle(x, y, 7).fill({ color: ICE, alpha: 0.6 });
        } else {
          if (u.mode === 'parked') g.circle(x, y, 10 + 4 * pulse).stroke({ width: 1.5, color: ICE, alpha: 0.5 });
          g.circle(x, y, 6).fill({ color: GROUND }).stroke({ width: 2.5, color: ICE });
          glow.circle(x, y, 12).fill({ color: ICE, alpha: 0.55 });
        }
        if (u.hp < u.maxHp) g.rect(x - 5, y - 9, (10 * Math.max(0, u.hp)) / u.maxHp, 1.5).fill({ color: ICE, alpha: 0.9 });
      }
      for (const sh of raid.shots) {
        const p = pos.get(sh.unit);
        const n = nodes[sh.from];
        if (!p || !n) continue;
        fx.moveTo(n.cx, n.cy).lineTo(p[0], p[1]).stroke({ width: 1.2, color: LAMP, alpha: 0.9 });
      }
    }

    if (editing) this.drawEditorGhost(byId);
    this.labels.end();
  }

  /** One building, in the night style. `state`: lit (yours, on), dim (a defense that's lost power), dark (offline). */
  private building(g: Graphics, glow: Graphics, n: RNode, state: 'lit' | 'dim' | 'dark', fl: number) {
    const { cx, cy, s } = n;
    const lit = state === 'lit';
    const fill = state === 'dark' ? DARK_FILL : state === 'dim' ? 0x6b6f78 : LAMP;
    const line = state === 'dark' ? DARK_LINE : state === 'dim' ? 0x8a8f99 : AMBER;
    const a = lit ? fl : 1;
    const halo = (r: number, k = 0.55) => lit && glow.circle(cx, cy, r).fill({ color: AMBER, alpha: k * fl });
    switch (n.kind) {
      case 'noc':
        halo(s * 0.62, 0.8);
        g.roundRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6, s * 0.12).fill({ color: fill, alpha: a });
        if (state === 'dark') g.roundRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6, s * 0.12).stroke({ width: 1.2, color: line });
        break;
      case 'border':
        halo(s * 0.42);
        g.roundRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6, s * 0.12).fill({ color: GROUND }).stroke({ width: 1.8, color: line, alpha: a });
        g.circle(cx, cy, s * 0.1).fill({ color: fill, alpha: a });
        break;
      case 'router':
        halo(s * 0.35);
        g.circle(cx, cy, s * 0.2).fill({ color: fill, alpha: a });
        if (state === 'dark') g.circle(cx, cy, s * 0.2).stroke({ width: 1, color: line });
        break;
      case 'firewall':
        halo(s * 0.4);
        g.roundRect(cx - s * 0.11, cy - s * 0.4, s * 0.22, s * 0.8, s * 0.11).fill({ color: fill, alpha: a });
        if (state === 'dark') g.roundRect(cx - s * 0.11, cy - s * 0.4, s * 0.22, s * 0.8, s * 0.11).stroke({ width: 1, color: line });
        break;
      case 'ids':
        halo(s * 0.35);
        g.poly([cx, cy - s * 0.38, cx + s * 0.38, cy, cx, cy + s * 0.38, cx - s * 0.38, cy]).fill({ color: GROUND }).stroke({ width: 1.8, color: line, alpha: a });
        g.circle(cx, cy, s * 0.08).fill({ color: fill, alpha: a });
        break;
      case 'ratelimiter':
        halo(s * 0.4);
        g.circle(cx, cy, s * 0.34).fill({ color: GROUND }).stroke({ width: 1.6, color: line, alpha: a });
        g.circle(cx, cy, s * 0.17).stroke({ width: 1.6, color: line, alpha: a });
        break;
      case 'hub':
        halo(s * 0.3, 0.7);
        g.circle(cx, cy, s * 0.17).fill({ color: fill, alpha: a });
        break;
      case 'vault':
        halo(s * 0.4);
        g.roundRect(cx - s * 0.24, cy - s * 0.24, s * 0.48, s * 0.48, s * 0.06).fill({ color: fill, alpha: a });
        g.rect(cx - s * 0.24, cy - s * 0.03, s * 0.48, s * 0.06).fill({ color: GROUND });
        break;
      case 'dns':
        halo(s * 0.36);
        g.circle(cx, cy, s * 0.32).fill({ color: GROUND }).stroke({ width: 1.8, color: line, alpha: a });
        g.circle(cx, cy, s * 0.12).fill({ color: fill, alpha: a });
        break;
    }
  }

  /** Live load on a raid cable: a small bar at the midpoint (full = jammed) and, while jammed or down, what happens next. */
  private loadMeter(l: RLink, ll: ReturnType<typeof linkLoad>, costsShown: boolean) {
    const g = this.fx;
    const px = 1 / this.cam.scale;
    const t = costsShown ? 0.3 : 0.5;
    const mx = l.ax + (l.bx - l.ax) * t;
    const my = l.ay + (l.by - l.ay) * t;
    const w = 22 * px;
    const h = 4 * px;
    const frac = Math.min(1, ll.ratio);
    const color = ll.saturated ? ICE : ll.ratio >= 0.5 ? LAMP : AMBER;
    g.roundRect(mx - w / 2 - px, my - h / 2 - px, w + 2 * px, h + 2 * px, 3 * px).fill({ color: GROUND, alpha: 0.9 }).stroke({ width: px, color: HAIR, alpha: 1 });
    if (frac > 0) g.roundRect(mx - w / 2, my - h / 2, w * frac, h, 2 * px).fill({ color, alpha: 0.95 });
    let txt = '';
    if (ll.saturated && ll.secsUntilDown !== null) txt = `jammed · drops in ${ll.secsUntilDown}s`;
    else if (ll.routingDown) txt = ll.saturated ? 'jammed · down' : ll.secsUntilUp !== null ? `down · back in ${ll.secsUntilUp}s` : 'down';
    else if (ll.saturated) txt = 'jammed';
    if (txt) this.labels.put(`lm${l.id}`, txt, mx, my - h / 2 - 3 * px, { size: 9.5, color: ICE, anchor: [0.5, 1], weight: '500' });
  }

  /** Scouting: the predicted jam cable(s), the buildings that would be cut off, and the door it comes in by. */
  private drawScoutOverlay(o: { border: number; jamLinks: number[]; cutNodes: number[]; route?: number[] }, byId: Map<number, RNode>, links: RLink[], pulse: number) {
    const g = this.fx;
    // The first jam is the one the scout report names: bright and labelled. Later jams in the
    // same run stay quiet so a multi-cable path doesn't stack "jams here" labels on top of names.
    o.jamLinks.forEach((lid, i) => {
      const l = links.find((x) => x.id === lid);
      if (!l) return;
      if (i === 0) {
        this.glow.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 12, color: ICE, alpha: 0.25 + 0.15 * pulse });
        g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 3, color: ICE, alpha: 0.85, cap: 'round' });
        this.labels.put(`sj${lid}`, 'jams first', (l.ax + l.bx) / 2, (l.ay + l.by) / 2 - 6, { size: 10, color: ICE, anchor: [0.5, 1] });
      } else {
        g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 2, color: ICE, alpha: 0.4, cap: 'round' });
      }
    });
    for (const id of o.cutNodes) {
      const n = byId.get(id);
      if (!n) continue;
      const r = n.s * 0.78;
      // Dashed blue ring: "this cut-off clock would run".
      const seg = 16;
      for (let i = 0; i < seg; i += 2) {
        const a0 = (i / seg) * Math.PI * 2;
        const a1 = ((i + 1) / seg) * Math.PI * 2;
        g.moveTo(n.cx + Math.cos(a0) * r, n.cy + Math.sin(a0) * r).arc(n.cx, n.cy, r, a0, a1);
      }
      g.stroke({ width: 2, color: ICE, alpha: 0.85 });
    }
    const b = byId.get(o.border);
    if (b) g.circle(b.cx, b.cy, b.s * 0.8).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
    // Route chain badges: "1" on the first target, then 2, 3 …; the final destination reads "end".
    (o.route ?? []).forEach((id, i, all) => {
      const n = byId.get(id);
      if (!n) return;
      const last = i === all.length - 1;
      const x = n.x + n.s + 2;
      const y = n.y - 2;
      g.circle(x, y, last && all.length > 1 ? 9 : 7).fill({ color: 0x0e1a2d, alpha: 0.9 }).stroke({ width: 1.5, color: last ? AMBER : 0xffffff, alpha: 0.9 });
      this.labels.put(`sr${id}`, last && all.length > 1 ? 'end' : String(i + 1), x, y, { size: last && all.length > 1 ? 8 : 9.5, color: last ? AMBER : 0xffffff, anchor: [0.5, 0.5], weight: '600' });
    });
  }

  private focusNode(nodes: RNode[]): RNode | undefined {
    const sel = this.game.ed.selected;
    if (this.game.screen === 'editor' && sel?.type === 'node') return nodes.find((n) => n.id === sel.id);
    if (!this.mouse.inside) return undefined;
    return nodes.find((n) => this.mouse.wx >= n.x && this.mouse.wx < n.x + n.s && this.mouse.wy >= n.y && this.mouse.wy < n.y + n.s);
  }

  private drawPreview(paths: PreviewPath[], byId: Map<number, RNode>, links: RLink[], border: number, override?: number) {
    const g = this.fx;
    paths.forEach((p, k) => {
      const color = override ?? PROFILE_COLOR[p.profile];
      const off = override ? 0 : (k - 1) * 4;
      for (const e of p.edges) {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) continue;
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;
        const len = Math.hypot(dx, dy) || 1;
        const ox = (-dy / len) * off;
        const oy = (dx / len) * off;
        this.dashed(g, a.cx + ox, a.cy + oy, b.cx + ox, b.cy + oy, 2, color, 0.9, 5);
        // arrowhead at 60%
        const mx = a.cx + dx * 0.6 + ox;
        const my = a.cy + dy * 0.6 + oy;
        const ux = dx / len;
        const uy = dy / len;
        g.poly([mx + ux * 6, my + uy * 6, mx - uy * 4, my + ux * 4, mx + uy * 4, my - ux * 4]).fill({ color, alpha: 0.95 });
      }
      for (const t of p.targetNodes) {
        const n = byId.get(t);
        if (n) g.circle(n.cx, n.cy, n.s * 0.7 + 3).stroke({ width: 2, color, alpha: 0.9 });
      }
      for (const lid of p.targetLinks) {
        const l = links.find((x) => x.id === lid);
        if (l) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 10, color, alpha: 0.3 });
      }
    });
    const b = byId.get(border);
    if (b) g.circle(b.cx, b.cy, b.s * 0.8).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  }

  /** The editor's lot and tile grid, on its own layer and only redrawn when the zoom changes a lot. */
  private gridG: Graphics | null = null;
  private gridScale = 0;
  private drawGrid(editing: boolean) {
    if (!this.gridG) {
      this.gridG = new Graphics();
      this.world.addChildAt(this.gridG, this.world.getChildIndex(this.g)); // same depth the ground always had
    }
    const gg = this.gridG;
    gg.visible = editing;
    if (!editing) return;
    const scale = this.cam.scale;
    if (this.gridScale && Math.abs(scale / this.gridScale - 1) < 0.15) return;
    this.gridScale = scale;
    gg.clear();
    const size = MAP * TILE;
    const px = 1 / scale; // one screen pixel, in world units
    gg.roundRect(0, 0, size, size, 18).fill({ color: 0x0a1830 }).stroke({ width: 1.5 * px, color: DARK_LINE, alpha: 0.9 });
    // Faint lines every 4 tiles, a dot on every tile, brighter dots every 2.
    for (let i = 4; i < MAP; i += 4) {
      gg.moveTo(i * TILE, 0).lineTo(i * TILE, size);
      gg.moveTo(0, i * TILE).lineTo(size, i * TILE);
    }
    gg.stroke({ width: px, color: INK, alpha: 0.08 });
    const d = Math.max(1.5, 1.8 * px);
    for (const major of [false, true]) {
      for (let x = 1; x < MAP; x++) for (let y = 1; y < MAP; y++) {
        if ((x % 2 === 0 && y % 2 === 0) === major) gg.rect(x * TILE - d / 2, y * TILE - d / 2, d, d);
      }
      gg.fill({ color: INK, alpha: major ? 0.28 : 0.11 });
    }
  }

  private drawEditorGhost(byId: Map<number, RNode>) {
    const ed = this.game.ed;
    const g = this.fx;
    if (!this.mouse.inside) return;
    if (ed.tool.t === 'place') {
      const s = nodeSize(ed.tool.kind);
      const [tx, ty] = this.ghostTile(ed.tool.kind);
      const refusal = this.game.placementRefusal(ed.tool.kind, tx, ty);
      const ok = refusal === null;
      const px = 1 / this.cam.scale;
      const [x0, y0, w] = [tx * TILE, ty * TILE, s * TILE];
      const color = ok ? AMBER : CORAL;
      // Footprint: an outline with its tile cells marked, not a filled block.
      if (ok) g.roundRect(x0, y0, w, w, 6).fill({ color: AMBER, alpha: 0.08 });
      for (let i = 1; i < s; i++) {
        g.moveTo(x0 + i * TILE, y0 + 3).lineTo(x0 + i * TILE, y0 + w - 3);
        g.moveTo(x0 + 3, y0 + i * TILE).lineTo(x0 + w - 3, y0 + i * TILE);
      }
      if (s > 1) g.stroke({ width: px, color, alpha: 0.35 });
      if (ok) g.roundRect(x0, y0, w, w, 6).stroke({ width: 2 * px, color: AMBER, alpha: 0.95 });
      else this.dashedRect(g, x0, y0, w, w, 2 * px, CORAL, 0.95, 5 * px);
      if (!ok) {
        // A cross in the footprint, and the reason beside the cursor.
        const m = Math.min(TILE * 0.6, w * 0.3);
        g.moveTo(x0 + m, y0 + m).lineTo(x0 + w - m, y0 + w - m).moveTo(x0 + w - m, y0 + m).lineTo(x0 + m, y0 + w - m)
          .stroke({ width: 2 * px, color: CORAL, alpha: 0.8 });
        this.labels.put('ghostRefusal', refusal, x0 + w / 2, y0 - 6 * px, { size: 12, color: CORAL, anchor: [0.5, 1] });
      }
      if (ed.tool.kind === 'ids' || ed.tool.kind === 'ratelimiter') {
        const range = (BAL.nodes[ed.tool.kind].range / 1000) * TILE;
        g.circle((tx + s / 2) * TILE, (ty + s / 2) * TILE, range).stroke({ width: 1, color: AMBER, alpha: 0.4 });
      }
    }
    if (ed.tool.t === 'link' && ed.linkFrom !== null) {
      const a = byId.get(ed.linkFrom);
      if (!a) return;
      const hover = this.game.nodeAtTile(Math.floor(this.mouse.wx / TILE), Math.floor(this.mouse.wy / TILE));
      const problem = hover ? this.game.linkProblem(a.id, hover.id, ed.tier) : null;
      const bx = hover ? byId.get(hover.id)!.cx : this.mouse.wx;
      const by = hover ? byId.get(hover.id)!.cy : this.mouse.wy;
      g.moveTo(a.cx, a.cy).lineTo(bx, by).stroke({ width: ed.tier === 'fiber' ? 3 : 1.6, color: problem ? CORAL : AMBER, alpha: 0.85 });
      if (hover && problem) this.labels.put('linkProblem', problem, this.mouse.wx, this.mouse.wy - 14, { size: 12, color: CORAL });
    }
  }

  private dashedRect(g: Graphics, x: number, y: number, w: number, h: number, width: number, color: number, alpha: number, dash: number) {
    this.dashed(g, x, y, x + w, y, width, color, alpha, dash);
    this.dashed(g, x + w, y, x + w, y + h, width, color, alpha, dash);
    this.dashed(g, x + w, y + h, x, y + h, width, color, alpha, dash);
    this.dashed(g, x, y + h, x, y, width, color, alpha, dash);
  }

  private dashed(g: Graphics, x1: number, y1: number, x2: number, y2: number, width: number, color: number, alpha: number, dash: number) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1) return;
    const n = Math.max(1, Math.floor(len / dash));
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      g.moveTo(x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0).lineTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1).stroke({ width, color, alpha });
    }
  }

  // ------------------------------------------------------------ input
  private ghostTile(kind: NodeKind): [number, number] {
    const s = nodeSize(kind);
    return [Math.floor(this.mouse.wx / TILE - s / 2 + 0.5), Math.floor(this.mouse.wy / TILE - s / 2 + 0.5)];
  }
  private toWorld(sx: number, sy: number) {
    return [(sx - this.cam.x) / this.cam.scale, (sy - this.cam.y) / this.cam.scale] as const;
  }
  private linkAt(wx: number, wy: number) {
    const tol = 6 / this.cam.scale + 3;
    let best: { id: number; d: number } | null = null;
    for (const l of this.model().links) {
      const dx = l.bx - l.ax;
      const dy = l.by - l.ay;
      const t = Math.max(0, Math.min(1, ((wx - l.ax) * dx + (wy - l.ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(wx - (l.ax + dx * t), wy - (l.ay + dy * t));
      if (d < tol && (!best || d < best.d)) best = { id: l.id, d };
    }
    return best?.id;
  }
  private nodeAtWorld(wx: number, wy: number) {
    return this.model().nodes.find((n) => wx >= n.x && wx < n.x + n.s && wy >= n.y && wy < n.y + n.s);
  }

  private bindInput(canvas: HTMLCanvasElement) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerleave', () => (this.mouse.inside = false));
    canvas.addEventListener('wheel', (e) => {
      if (this.game.screen === 'home') return;
      e.preventDefault();
      this.game.closeMenu();
      const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
      const factor = Math.exp(-e.deltaY * 0.0015);
      this.cam.scale = Math.max(0.3, Math.min(4, this.cam.scale * factor));
      this.cam.x = e.offsetX - wx * this.cam.scale;
      this.cam.y = e.offsetY - wy * this.cam.scale;
      this.applyCam();
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      if (this.game.screen === 'home') return;
      canvas.setPointerCapture(e.pointerId);
      this.game.closeMenu();
      if (e.button === 1 || e.button === 2) {
        this.pan = { sx: e.offsetX, sy: e.offsetY, cx: this.cam.x, cy: this.cam.y, right: e.button === 2 };
        return;
      }
      if (e.button !== 0) return;
      const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
      if (this.game.mode === 'raid') this.raidClick(wx, wy, e.shiftKey);
      else if (this.game.screen === 'editor') this.editorDown(wx, wy);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.mouse.sx = e.offsetX;
      this.mouse.sy = e.offsetY;
      const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
      this.mouse.wx = wx;
      this.mouse.wy = wy;
      this.mouse.inside = true;
      if (this.pan) {
        this.cam.x = this.pan.cx + (e.offsetX - this.pan.sx);
        this.cam.y = this.pan.cy + (e.offsetY - this.pan.sy);
        this.applyCam();
        return;
      }
      if (this.drag && this.game.screen === 'editor') {
        const n = this.game.node(this.drag.id);
        if (!n) return;
        const tx = Math.round(wx / TILE - this.drag.dx);
        const ty = Math.round(wy / TILE - this.drag.dy);
        if (tx !== n.x || ty !== n.y) {
          if (!this.drag.moved && this.game.canPlace(n.kind, tx, ty, n.id)) {
            this.game.pushUndoSnapshot();
            this.drag.moved = true;
          }
          this.game.moveNode(n.id, tx, ty);
        }
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      // A right-click that didn't drag opens the editor's context menu on what's under it.
      const p = this.pan;
      if (p?.right && this.game.screen === 'editor' && Math.hypot(e.offsetX - p.sx, e.offsetY - p.sy) < 5) {
        const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
        const node = this.nodeAtWorld(wx, wy);
        const link = node ? undefined : this.linkAt(wx, wy);
        if (node) this.game.openMenu(e.clientX, e.clientY, { type: 'node', id: node.id });
        else if (link !== undefined) this.game.openMenu(e.clientX, e.clientY, { type: 'link', id: link });
      }
      this.pan = null;
      this.drag = null;
    });
  }

  private editorDown(wx: number, wy: number) {
    const game = this.game;
    const ed = game.ed;
    const node = this.nodeAtWorld(wx, wy);
    if (ed.tool.t === 'place') {
      const [tx, ty] = this.ghostTile(ed.tool.kind);
      game.placeNode(ed.tool.kind, tx, ty);
      return;
    }
    if (ed.tool.t === 'link') {
      if (!node) {
        ed.linkFrom = null;
      } else if (ed.linkFrom === null) {
        ed.linkFrom = node.id;
      } else if (ed.linkFrom === node.id) {
        ed.linkFrom = null;
      } else {
        if (game.addLink(ed.linkFrom, node.id)) ed.linkFrom = node.id; // chain links from the last node
      }
      game.changed();
      return;
    }
    if (ed.previewOn && node?.kind === 'border') {
      game.computeEditorPreview(node.id);
      game.changed();
    }
    if (node) {
      ed.selected = { type: 'node', id: node.id };
      const n = game.node(node.id)!;
      this.drag = { id: n.id, dx: wx / TILE - n.x, dy: wy / TILE - n.y, moved: false };
    } else {
      const l = this.linkAt(wx, wy);
      ed.selected = l !== undefined ? { type: 'link', id: l } : null;
    }
    game.changed();
  }

  private raidClick(wx: number, wy: number, shift: boolean) {
    const game = this.game;
    const r = game.raid;
    if (!r) return;
    const node = this.nodeAtWorld(wx, wy);
    if (!node || node.kind !== 'border') return;
    if (r.traceroute.armed) {
      game.runTraceroute(node.id);
      return;
    }
    if (r.phase === 'attack' && !r.replay) game.deploy(node.id, shift ? 5 : 1);
    else game.raidPreview(node.id);
  }
}

export const createStage = () => new Stage(game);
