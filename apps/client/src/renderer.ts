import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import { unitXY, type NodeKind, type PreviewPath, type TargetProfile } from '@peeringwar/sim';
import { BAL, KIND_LABEL, MAP, TILE, game, nodeSize, type Game } from './game';

const KIND_COLOR: Record<NodeKind, number> = {
  noc: 0xf5c542, border: 0x4fc3f7, router: 0x90a4ae, firewall: 0xef5350, ids: 0xab47bc,
  ratelimiter: 0x7e57c2, hub: 0x66bb6a, vault: 0xffa726, dns: 0x26c6da,
};
const TIER_COLOR = { copper: 0xb87333, fiber: 0x4dd0e1 } as const;
const CLASS_COLOR = { volumetric: 0xff9800, protocol: 0xffeb3b, application: 0x00e5ff, intrusion: 0xe040fb } as const;
export const PROFILE_COLOR: Record<TargetProfile, number> = { any: 0xff9800, firewall_then_any: 0xffeb3b, spof_link: 0xff4081 };
const UNIT_RADIUS = { ping: 3, syn: 4, amp: 6.5 } as const;
const CLASS_SHORT = { volumetric: 'VOL', protocol: 'PRO', application: 'APP', intrusion: 'INT' } as const;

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
  constructor(private parent: Container) {}
  begin() {
    this.used.clear();
  }
  put(key: string, text: string, x: number, y: number, opts: { size?: number; color?: number; anchor?: number; alpha?: number } = {}) {
    let t = this.pool.get(key);
    const size = opts.size ?? 10;
    if (!t) {
      t = new Text({
        text,
        style: new TextStyle({ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: size, fill: opts.color ?? 0xffffff, fontWeight: '600' }),
        resolution: 3,
      });
      this.parent.addChild(t);
      this.pool.set(key, t);
    }
    if (t.text !== text) t.text = text;
    if (opts.color !== undefined && t.style.fill !== opts.color) t.style.fill = opts.color;
    if (t.style.fontSize !== size) t.style.fontSize = size;
    t.anchor.set(opts.anchor ?? 0.5);
    t.position.set(x, y);
    t.alpha = opts.alpha ?? 1;
    t.visible = true;
    this.used.add(key);
  }
  end() {
    for (const [k, t] of this.pool) if (!this.used.has(k)) t.visible = false;
  }
}

export class Stage {
  app = new Application();
  world = new Container();
  g = new Graphics();
  fx = new Graphics();
  labels!: LabelPool;
  cam = { x: 0, y: 0, scale: 1 };
  mouse = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false };
  private pan: { sx: number; sy: number; cx: number; cy: number } | null = null;
  private drag: { id: number; dx: number; dy: number; moved: boolean } | null = null;
  private last = performance.now();
  private destroyed = false;
  private observer: ResizeObserver | null = null;

  constructor(private game: Game) {}

  async mount(el: HTMLElement) {
    await this.app.init({ resizeTo: el, background: 0x070b16, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    el.appendChild(this.app.canvas);
    this.app.stage.addChild(this.world);
    this.world.addChild(this.g);
    this.world.addChild(this.fx);
    const labelLayer = new Container();
    this.world.addChild(labelLayer);
    this.labels = new LabelPool(labelLayer);
    this.fit();
    // Pixi's resizeTo only reacts to window resizes; panels appearing/disappearing resize the host.
    this.observer = new ResizeObserver(() => {
      this.app.resize();
      this.fit();
    });
    this.observer.observe(el);
    this.bindInput(this.app.canvas);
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
    try {
      this.app.destroy(true);
    } catch {
      /* not initialised yet */
    }
  }

  fit() {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const size = MAP * TILE;
    const padY = this.game.mode === 'raid' ? 110 : 20; // leave room for the raid HUD bars
    this.cam.scale = Math.min(w / (size + 40), (h - 2 * padY) / size);
    this.cam.x = (w - size * this.cam.scale) / 2;
    this.cam.y = (h - size * this.cam.scale) / 2;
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
    const g = this.g;
    const fx = this.fx;
    g.clear();
    fx.clear();
    this.labels.begin();
    const game = this.game;
    const raid = game.mode === 'raid' ? game.raid : null;
    const sim = raid?.sim;
    const { nodes, links } = this.model();
    const pulse = 0.5 + 0.5 * Math.sin(now / 120);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    // map + grid
    const size = MAP * TILE;
    g.rect(0, 0, size, size).fill(0x0c1324);
    for (let i = 0; i <= MAP; i++) {
      const a = i % 4 === 0 ? 0.07 : 0.03;
      g.moveTo(i * TILE, 0).lineTo(i * TILE, size).stroke({ width: 1, color: 0x8899cc, alpha: a });
      g.moveTo(0, i * TILE).lineTo(size, i * TILE).stroke({ width: 1, color: 0x8899cc, alpha: a });
    }

    // links
    for (const l of links) {
      const width = l.tier === 'fiber' ? 4 : 2.5;
      const sel = !raid && game.ed.selected?.type === 'link' && game.ed.selected.id === l.id;
      if (!raid && game.ed.spofLinks.has(l.id)) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 7, color: 0xff9100, alpha: 0.22 });
      if (!raid && game.ed.problemLinks.has(l.id)) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 6, color: 0xff1744, alpha: 0.45 });
      if (sel) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 5, color: 0xffffff, alpha: 0.8 });
      let color: number = TIER_COLOR[l.tier];
      let alpha = 0.85;
      let dashed = false;
      if (sim) {
        const ls = sim.links[l.idx];
        const cap = sim.world.links[l.idx].capacity;
        const ratio = ls.load / cap;
        if (ls.saturated) {
          color = 0xff1744;
          alpha = 0.55 + 0.45 * pulse;
          g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: width + 8, color: 0xff1744, alpha: 0.25 * pulse });
        } else if (ratio >= 0.5) color = 0xffc107;
        else if (ratio > 0) color = 0x4caf50;
        if (!ls.routingUp) dashed = true;
        const na = sim.nodes[sim.world.links[l.idx].a];
        const nb = sim.nodes[sim.world.links[l.idx].b];
        if (!na.alive || !nb.alive) {
          color = 0x444a55;
          dashed = true;
        }
      }
      if (dashed) this.dashed(g, l.ax, l.ay, l.bx, l.by, width, dashed && color === TIER_COLOR[l.tier] ? 0x667085 : color, alpha);
      else g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width, color, alpha });
      // cost label
      const mx = (l.ax + l.bx) / 2;
      const my = (l.ay + l.by) / 2;
      g.circle(mx, my, 7).fill({ color: 0x0c1324, alpha: 0.9 });
      this.labels.put(`lc${l.id}`, String(l.cost), mx, my, { size: 8, color: l.cost === BAL.linkTiers[l.tier].defaultCost ? 0x9aa4b8 : 0xffffff });
    }

    // preview (editor or raid)
    const preview = raid ? raid.preview : game.ed.preview;
    if (preview) this.drawPreview(preview.paths, byId, links, preview.border);
    if (raid?.traceroute.path) this.drawPreview([raid.traceroute.path], byId, links, -1, 0xffffff);

    // nodes
    for (const n of nodes) {
      const ns = sim ? sim.nodes[n.idx] : null;
      const alive = ns ? ns.alive : true;
      const dark = ns?.dark ?? false;
      const sel = !raid && game.ed.selected?.type === 'node' && game.ed.selected.id === n.id;
      const base = KIND_COLOR[n.kind];
      const a = !alive ? 0.25 : dark ? 0.35 : 0.95;
      g.roundRect(n.x + 1, n.y + 1, n.s - 2, n.s - 2, 4).fill({ color: alive ? base : 0x333844, alpha: a });
      let stroke = 0x0c1324;
      let sw = 1.5;
      if (sel) {
        stroke = 0xffffff;
        sw = 2.5;
      } else if (!raid && game.ed.problemNodes.has(n.id)) {
        stroke = 0xff1744;
        sw = 2.5;
      } else if (!raid && game.ed.linkFrom === n.id) {
        stroke = 0x00e676;
        sw = 3;
      }
      if (ns && sim && sim.world.fw[n.idx] && ns.fwOverloadedUntil > sim.tick) {
        stroke = 0xff1744;
        sw = 2 + 2 * pulse;
      }
      g.roundRect(n.x + 1, n.y + 1, n.s - 2, n.s - 2, 4).stroke({ width: sw, color: stroke });
      this.labels.put(`nk${n.id}`, KIND_LABEL[n.kind], n.cx, n.cy - (n.s > 40 ? 6 : 3), { size: n.s > 40 ? 12 : 9, color: 0x0c1324, alpha: alive ? 1 : 0.6 });
      this.labels.put(`ni${n.id}`, `${n.id}${n.level > 1 ? ' L' + n.level : ''}`, n.cx, n.cy + (n.s > 40 ? 8 : 6), { size: 7, color: 0x0c1324, alpha: alive ? 0.9 : 0.5 });
      if (!alive) {
        g.moveTo(n.x + 4, n.y + 4).lineTo(n.x + n.s - 4, n.y + n.s - 4).stroke({ width: 2, color: 0xff1744, alpha: 0.8 });
        g.moveTo(n.x + n.s - 4, n.y + 4).lineTo(n.x + 4, n.y + n.s - 4).stroke({ width: 2, color: 0xff1744, alpha: 0.8 });
      }
      if (ns && sim && alive) {
        const max = sim.world.maxHp[n.idx];
        if (ns.hp < max) {
          const w = n.s - 4;
          g.rect(n.x + 2, n.y + n.s + 2, w, 3).fill(0x222633);
          g.rect(n.x + 2, n.y + n.s + 2, (w * Math.max(0, ns.hp)) / max, 3).fill(ns.hp / max > 0.5 ? 0x76ff03 : ns.hp / max > 0.25 ? 0xffc107 : 0xff1744);
        }
        // breach ring
        if (ns.unreachableTicks > 0) {
          const frac = Math.min(1, ns.unreachableTicks / BAL.rules.breachTicks);
          const r = n.s * 0.72;
          g.moveTo(n.cx, n.cy - r).arc(n.cx, n.cy, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2).stroke({ width: 3, color: ns.breached ? 0xff1744 : 0xff9100, alpha: ns.breached ? 0.9 : 0.6 + 0.4 * pulse });
        }
      }
      // firewall ACL chips (always in editor; in raid only once revealed)
      if (n.kind === 'firewall') {
        const cfg = raid ? raid.setup.layout.nodes.find((x) => x.id === n.id)?.firewall : game.ed.layout.nodes.find((x) => x.id === n.id)?.firewall;
        const shown = !raid || raid.traceroute.revealed.has(n.id) || (ns?.revealed ?? false);
        const txt = !cfg ? '' : shown ? `${cfg.deny.length ? 'DENY ' + cfg.deny.map((c) => CLASS_SHORT[c]).join('+') : 'NO ACL'} · ${cfg.failMode === 'open' ? 'OPEN' : 'CLOSED'}` : 'ACL ?';
        this.labels.put(`fw${n.id}`, txt, n.cx, n.y - 6, { size: 7, color: shown ? 0xffcdd2 : 0x9aa4b8 });
      }
    }

    // defense ranges for hovered/selected defense
    const focus = this.focusNode(nodes);
    if (focus && (focus.kind === 'ids' || focus.kind === 'ratelimiter')) {
      const range = (BAL.nodes[focus.kind].range / 1000) * TILE;
      g.circle(focus.cx, focus.cy, range).fill({ color: KIND_COLOR[focus.kind], alpha: 0.07 }).stroke({ width: 1, color: KIND_COLOR[focus.kind], alpha: 0.6 });
    }
    // rate limiter auras during a raid
    if (sim) {
      for (const n of nodes) {
        if (n.kind !== 'ratelimiter' || !sim.nodes[n.idx].alive || sim.nodes[n.idx].dark) continue;
        const range = (BAL.nodes.ratelimiter.range / 1000) * TILE;
        g.circle(n.cx, n.cy, range).stroke({ width: 1, color: KIND_COLOR.ratelimiter, alpha: 0.25 });
      }
    }

    // units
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
        const cls = BAL.payloads[u.kind].class;
        const r = UNIT_RADIUS[u.kind];
        if (u.mode === 'parked') g.circle(x, y, r + 6 + 3 * pulse).fill({ color: 0xff1744, alpha: 0.18 });
        g.circle(x, y, r).fill({ color: CLASS_COLOR[cls], alpha: 0.95 }).stroke({ width: 1, color: 0x000000, alpha: 0.6 });
        if (u.hp < u.maxHp) g.rect(x - r, y - r - 3, (2 * r * Math.max(0, u.hp)) / u.maxHp, 1.5).fill(0x76ff03);
      }
      for (const sh of raid.shots) {
        const p = pos.get(sh.unit);
        const n = nodes[sh.from];
        if (!p || !n) continue;
        fx.moveTo(n.cx, n.cy).lineTo(p[0], p[1]).stroke({ width: 1.5, color: 0xe1bee7, alpha: 0.9 });
      }
    }

    // editor ghosts
    if (!raid) this.drawEditorGhost(byId);

    this.labels.end();
  }

  private focusNode(nodes: RNode[]): RNode | undefined {
    const sel = this.game.ed.selected;
    if (this.game.mode === 'editor' && sel?.type === 'node') return nodes.find((n) => n.id === sel.id);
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
        g.moveTo(a.cx + ox, a.cy + oy).lineTo(b.cx + ox, b.cy + oy).stroke({ width: 2.5, color, alpha: 0.85 });
        // arrowhead at 60%
        const mx = a.cx + dx * 0.6 + ox;
        const my = a.cy + dy * 0.6 + oy;
        const ux = dx / len;
        const uy = dy / len;
        g.poly([mx + ux * 6, my + uy * 6, mx - uy * 4, my + ux * 4, mx + uy * 4, my - ux * 4]).fill({ color, alpha: 0.95 });
      }
      for (const t of p.targetNodes) {
        const n = byId.get(t);
        if (n) g.circle(n.cx, n.cy, n.s * 0.7 + 3).stroke({ width: 2.5, color, alpha: 0.9 });
      }
      for (const lid of p.targetLinks) {
        const l = links.find((x) => x.id === lid);
        if (l) g.moveTo(l.ax, l.ay).lineTo(l.bx, l.by).stroke({ width: 10, color, alpha: 0.35 });
      }
    });
    const b = byId.get(border);
    if (b) g.circle(b.cx, b.cy, b.s * 0.8).stroke({ width: 2, color: 0xffffff, alpha: 0.7 });
  }

  private drawEditorGhost(byId: Map<number, RNode>) {
    const ed = this.game.ed;
    const g = this.fx;
    if (!this.mouse.inside) return;
    if (ed.tool.t === 'place') {
      const s = nodeSize(ed.tool.kind);
      const [tx, ty] = this.ghostTile(ed.tool.kind);
      const ok = this.game.canPlace(ed.tool.kind, tx, ty);
      g.roundRect(tx * TILE, ty * TILE, s * TILE, s * TILE, 4).fill({ color: ok ? KIND_COLOR[ed.tool.kind] : 0xff1744, alpha: 0.35 }).stroke({ width: 1.5, color: ok ? 0xffffff : 0xff1744, alpha: 0.7 });
      if (ed.tool.kind === 'ids' || ed.tool.kind === 'ratelimiter') {
        const range = (BAL.nodes[ed.tool.kind].range / 1000) * TILE;
        g.circle((tx + s / 2) * TILE, (ty + s / 2) * TILE, range).stroke({ width: 1, color: KIND_COLOR[ed.tool.kind], alpha: 0.5 });
      }
    }
    if (ed.tool.t === 'link' && ed.linkFrom !== null) {
      const a = byId.get(ed.linkFrom);
      if (!a) return;
      const hover = this.game.nodeAtTile(Math.floor(this.mouse.wx / TILE), Math.floor(this.mouse.wy / TILE));
      const problem = hover ? this.game.linkProblem(a.id, hover.id, ed.tier) : null;
      const bx = hover ? byId.get(hover.id)!.cx : this.mouse.wx;
      const by = hover ? byId.get(hover.id)!.cy : this.mouse.wy;
      g.moveTo(a.cx, a.cy).lineTo(bx, by).stroke({ width: ed.tier === 'fiber' ? 4 : 2.5, color: hover ? (problem ? 0xff1744 : 0x00e676) : TIER_COLOR[ed.tier], alpha: 0.8 });
      if (hover && problem) this.labels.put('linkProblem', problem, this.mouse.wx, this.mouse.wy - 14, { size: 9, color: 0xff8a80 });
    }
  }

  private dashed(g: Graphics, x1: number, y1: number, x2: number, y2: number, width: number, color: number, alpha: number) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.floor(len / 8));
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
      e.preventDefault();
      const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
      const factor = Math.exp(-e.deltaY * 0.0015);
      this.cam.scale = Math.max(0.3, Math.min(4, this.cam.scale * factor));
      this.cam.x = e.offsetX - wx * this.cam.scale;
      this.cam.y = e.offsetY - wy * this.cam.scale;
      this.applyCam();
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (e.button === 1 || e.button === 2) {
        this.pan = { sx: e.offsetX, sy: e.offsetY, cx: this.cam.x, cy: this.cam.y };
        return;
      }
      if (e.button !== 0) return;
      const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
      if (this.game.mode === 'raid') this.raidClick(wx, wy, e.shiftKey);
      else this.editorDown(wx, wy);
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
      if (this.drag && this.game.mode === 'editor') {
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
    canvas.addEventListener('pointerup', () => {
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
