import { m0Balance, type Layout, type NodeKind } from '@peeringwar/sim';

/**
 * Canvas art for the DOM screens (Map thumbnails, landing page): a real layout drawn as
 * lights at night, the same language as the Pixi stage. Not used inside raids.
 *
 * A layout with hostile traffic is drawn once into two cached layers (everything under the
 * traffic, and the buildings over it); a shared ticker then only blits those and moves the
 * packets along their paths. With reduced motion the packets hold still, evenly spaced.
 *
 * A looping raid adds one "lit patch": the loop nodes' corner of the picture drawn again with them
 * online, cut into one masked sprite per node, so relighting a building is a blit at its lightness.
 */
const AMBER = [255, 197, 107];
const WARM = [255, 233, 196];
const ICE = [168, 220, 255];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** A looping raid. `dark` stays the still (t = 0, and the reduced-motion frame); these ids, all in `dark`, come back on and go out again. */
export interface Loop {
  /** Seconds per loop. */
  period: number;
  /** The border stops admitting traffic over this span of the loop. */
  calm: [number, number];
  /** When each node starts coming back on, and when it is dark again. `flicker` stutters on and overloads off. */
  nodes: { id: number; on: number; off: number; flicker?: boolean }[];
}

export interface ArtOpts {
  /** Node ids that are offline (drawn dark, with their neighbourhood out). */
  dark?: Set<number>;
  /** Hostile traffic: paths of node ids, walked from path[0] to the end by cold packets. */
  attacks?: { path: number[]; units?: number }[];
  /** Packet size and brightness, relative to 1. The hero runs a little hotter. */
  packet?: number;
  /** Where the network sits in the canvas: 0..1 box. Default: centred with padding. */
  box?: { x: number; y: number; w: number; h: number };
  seed?: number;
  ground?: string | null; // null = transparent
  haze?: number;
  homes?: number; // house-lights per hub
  costs?: boolean;
  loop?: Loop;
  /** Idle life while animating: the NOC breathes and a few house-lights twinkle. */
  idle?: boolean;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ---------------------------------------------------------------- the loop's timeline (pure)
const FADE = 0.6;
// [t, lightness] keyframes. The firewall stutters back on (t from `on`), and overloads on the way out
// (t to `off`): three partial dips in its last second, then dark.
const STUTTER = [0, 0, 0.08, 0.7, 0.2, 0.15, 0.5, 1];
const OVERLOAD = [-1, 1, -0.85, 0.45, -0.7, 1, -0.5, 0.35, -0.3, 0.8, 0, 0];
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
function keys(k: number[], x: number) {
  for (let i = 0; i < k.length; i += 2) {
    if (x < k[i]) return i ? k[i - 1] + ((k[i + 1] - k[i - 1]) * (x - k[i - 2])) / (k[i] - k[i - 2]) : k[1];
  }
  return k[k.length - 1];
}
const within = (loop: Loop, t: number) => ((t % loop.period) + loop.period) % loop.period;

/** How lit loop node `id` is at scene time `t` (seconds): 0 = dark, as in the still; 1 = online. */
export function lightness(loop: Loop, id: number, t: number) {
  const n = loop.nodes.find((q) => q.id === id);
  const x = within(loop, t);
  if (!n || x < n.on || x >= n.off) return 0;
  return n.flicker ? Math.min(keys(STUTTER, x - n.on), keys(OVERLOAD, x - n.off)) : Math.min(smooth((x - n.on) / FADE), smooth((n.off - x) / FADE));
}

/** Whether the border lets traffic in at scene time `t`: not during `calm`. */
export function admits(loop: Loop, t: number) {
  const x = within(loop, t);
  return x < loop.calm[0] || x >= loop.calm[1];
}

// ---------------------------------------------------------------- drawing
/** A device-pixel canvas positioned at an integer device offset, so blitting it back is exact. */
type Sprite = [HTMLCanvasElement, number, number];
const layer = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c.getContext('2d')!;
};

export function drawLayout(canvas: HTMLCanvasElement, layout: Layout, o: ArtOpts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!W || !H) return;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  // Moving traffic needs the static picture cached in two layers; still pictures draw straight to the canvas.
  const moving = (o.attacks ?? []).some((a) => a.path.length > 1);
  // The loop and idle life are built only when they will run.
  const live = moving && motion();
  const loop = live ? o.loop : undefined;
  const below = moving ? layer(canvas.width, canvas.height) : canvas.getContext('2d')!;
  let g = below;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = rng(o.seed ?? 7);
  const size = (k: NodeKind) => m0Balance.nodes[k].size;
  const centre = (id: number) => {
    const n = layout.nodes.find((q) => q.id === id)!;
    return P(n.x + size(n.kind) / 2, n.y + size(n.kind) / 2);
  };

  // fit the layout into the box
  const xs = layout.nodes.flatMap((n) => [n.x, n.x + size(n.kind)]);
  const ys = layout.nodes.flatMap((n) => [n.y, n.y + size(n.kind)]);
  const pad = 3.5;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
  const box = o.box ?? { x: 0, y: 0, w: 1, h: 1 };
  const bw = box.w * W, bh = box.h * H;
  const k = Math.min(bw / (maxX - minX), bh / (maxY - minY));
  const ox = box.x * W + (bw - (maxX - minX) * k) / 2 - minX * k;
  const oy = box.y * H + (bh - (maxY - minY) * k) / 2 - minY * k;
  function P(tx: number, ty: number) { return [ox + tx * k, oy + ty * k] as const; }
  const s = Math.max(0.55, Math.min(1.4, k / 18)); // stroke/shape scale relative to a ~18 px tile

  // ground: faint stars, and a haze over the lit part of the network
  const stars: number[][] = [];
  if (o.ground !== null) for (let i = 0; i < (W * H) / 1100; i++) stars.push([0.02 + R() * 0.045, R() * W, R() * H]);
  const dark = o.dark ?? new Set<number>();
  const cs = layout.nodes.filter((n) => !dark.has(n.id)).map((n) => centre(n.id));
  /** The ground over the rect x0..x1, y0..y1 (CSS px; all of it by default). */
  const paintGround = (g: CanvasRenderingContext2D, x0 = 0, y0 = 0, x1 = W, y1 = H) => {
    if (o.ground !== null) {
      g.fillStyle = o.ground ?? '#081426';
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (const [a, x, y] of stars) {
        if (x < x0 - 1 || x > x1 || y < y0 - 1 || y > y1) continue;
        g.fillStyle = rgba(WARM, a);
        g.fillRect(x, y, 1, 1);
      }
    }
    if (!cs.length) return;
    const cx = cs.reduce((a, c) => a + c[0], 0) / cs.length;
    const cy = cs.reduce((a, c) => a + c[1], 0) / cs.length;
    const haze = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(bw, bh) * 0.6 * (o.haze ?? 1));
    haze.addColorStop(0, rgba(AMBER, 0.15));
    haze.addColorStop(0.45, rgba(AMBER, 0.045));
    haze.addColorStop(1, rgba(AMBER, 0));
    g.fillStyle = haze;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  g.clearRect(0, 0, W, H);
  paintGround(g);

  // subscribers: [x, y, size, tint, alpha] per house-light, five draws each whether the hub is lit or dark
  const homes = layout.nodes.filter((q) => q.kind === 'hub').map((n) => {
    const [x, y] = centre(n.id);
    return { id: n.id, lights: Array.from({ length: o.homes ?? 60 + 20 * n.level }, () => {
      const a = R() * Math.PI * 2;
      const r = (1.1 + Math.sqrt(-2 * Math.log(R() + 1e-6)) * 1.25) * k;
      return [x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r, (0.7 + R() * 1.3) * s, R(), R()];
    }) };
  });
  const paths = (o.attacks ?? []).filter((a) => a.path.length > 1).map((a) => ({ ids: a.path, pts: a.path.map(centre), units: a.units ?? 6 }));

  /** Everything under the traffic that depends on which buildings are online; `clip` (x0, y0, x1, y1) skips what can't reach it. */
  const paintNet = (g: CanvasRenderingContext2D, off: Set<number>, clip?: number[]) => {
    const away = (xa: number, ya: number, xb: number, yb: number, m: number) =>
      !!clip && (Math.max(xa, xb) + m < clip[0] || Math.min(xa, xb) - m > clip[2] || Math.max(ya, yb) + m < clip[1] || Math.min(ya, yb) - m > clip[3]);
    for (const h of homes) {
      for (const [x, y, d, tint, a] of h.lights) {
        if (away(x, y, x + d, y + d, 1)) continue;
        g.fillStyle = off.has(h.id) ? rgba([90, 104, 128], 0.16 + a * 0.12) : rgba(tint > 0.8 ? WARM : AMBER, 0.3 + a * 0.65);
        g.fillRect(x, y, d, d);
      }
    }
    for (const l of layout.links) {
      const [x1, y1] = centre(l.a);
      const [x2, y2] = centre(l.b);
      if (away(x1, y1, x2, y2, 40 * s + 30)) continue;
      const fiber = l.tier === 'fiber';
      g.save();
      g.lineCap = 'round';
      if (off.has(l.a) || off.has(l.b)) {
        g.strokeStyle = 'rgba(120,138,168,0.28)';
        g.lineWidth = 1;
        g.setLineDash([3, 5]);
      } else {
        g.shadowColor = rgba(AMBER, 0.9);
        g.shadowBlur = (fiber ? 14 : 8) * s;
        g.strokeStyle = rgba(AMBER, fiber ? 0.88 : 0.58);
        g.lineWidth = (fiber ? 2.4 : 1.3) * s;
      }
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      g.restore();
      if (o.costs) {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        g.font = '600 10px "Host Grotesk Variable"';
        const t = String(l.cost);
        const w = g.measureText(t).width + 10;
        g.fillStyle = '#0e1a2d';
        g.beginPath();
        g.roundRect(mx - w / 2, my - 8, w, 16, 8);
        g.fill();
        g.fillStyle = '#e6e6e5';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(t, mx, my + 0.5);
      }
    }
    // hostile traffic: a quiet track here, the packets per frame (see paintFrame)
    for (const { pts } of paths) {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = rgba(ICE, 0.3);
      g.shadowColor = rgba(ICE, 0.5);
      g.shadowBlur = 4;
      g.lineWidth = 1.1 * s;
      g.beginPath();
      pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.restore();
    }
  };

  // The lit patch: each loop node owns its house-lights and a corridor along each of its cables (to the far
  // end, or to the middle when the far end is another loop node, feathered across it).
  const hw = 22 * s; // wide enough to hold a lit fiber's glow
  const masks = (loop?.nodes ?? []).map(({ id }, i) => {
    const [x1, y1] = centre(id);
    const bars = layout.links.filter((l) => l.a === id || l.b === id).map((l) => {
      const to = l.a === id ? l.b : l.a;
      const j = loop!.nodes.findIndex((q) => q.id === to);
      const [x2, y2] = centre(to);
      const len = Math.hypot(x2 - x1, y2 - y1);
      return { ang: Math.atan2(y2 - y1, x2 - x1), len, reach: j < 0 ? len + hw : 0.65 * len, feather: j > i };
    });
    const dots = (homes.find((h) => h.id === id)?.lights ?? []).map(([x, y, d]) => [x - 1, y - 1, d + 2]);
    const ex = [x1 - hw * 1.5, y1 - hw * 1.5, x1 + hw * 1.5, y1 + hw * 1.5];
    const grow = (x: number, y: number, m: number) => { ex[0] = Math.min(ex[0], x - m); ex[1] = Math.min(ex[1], y - m); ex[2] = Math.max(ex[2], x + m); ex[3] = Math.max(ex[3], y + m); };
    for (const b of bars) grow(x1 + Math.cos(b.ang) * b.reach, y1 + Math.sin(b.ang) * b.reach, hw * 1.5);
    for (const [x, y, d] of dots) { grow(x, y, 0); grow(x + d, y + d, 0); }
    const X = Math.floor(ex[0] * dpr), Y = Math.floor(ex[1] * dpr);
    return { id, x1, y1, bars, dots, X, Y, w: Math.ceil(ex[2] * dpr) - X, h: Math.ceil(ex[3] * dpr) - Y };
  });
  const PX = Math.min(...masks.map((m) => m.X)), PY = Math.min(...masks.map((m) => m.Y));
  const patch = masks.length ? layer(Math.max(...masks.map((m) => m.X + m.w)) - PX, Math.max(...masks.map((m) => m.Y + m.h)) - PY) : null;
  paintNet(below, dark);

  const lamps: Lamp[] = masks.map(({ id }) => ({ id }));
  // What only the relit picture needs is built on the first frame that needs it, not on load (the hero is
  // often drawn twice while loading).
  const later: (() => void)[] = [];
  if (patch) later.push(() => {
    patch.setTransform(dpr, 0, 0, dpr, -PX, -PY);
    const clip = [PX / dpr, PY / dpr, (PX + patch.canvas.width) / dpr, (PY + patch.canvas.height) / dpr];
    paintGround(patch, ...clip);
    paintNet(patch, new Set([...dark].filter((id) => !masks.some((m) => m.id === id))), clip);
    // Each pixel of the patch belongs to at most one node in total (feathered at shared cables), so the
    // per-frame sum of masks at their lightness interpolates exactly between the still and the lit picture.
    const used = layer(patch.canvas.width, patch.canvas.height);
    used.globalCompositeOperation = 'lighter';
    masks.forEach((m, i) => {
      const c = layer(m.w, m.h);
      c.setTransform(dpr, 0, 0, dpr, -m.X, -m.Y);
      c.fillStyle = 'black';
      for (const b of m.bars) {
        c.save();
        c.translate(m.x1, m.y1);
        c.rotate(b.ang);
        if (b.feather) {
          const fade = c.createLinearGradient(0.35 * b.len, 0, 0.65 * b.len, 0);
          fade.addColorStop(0, 'black');
          fade.addColorStop(1, 'transparent');
          c.fillStyle = fade;
        }
        c.fillRect(-hw, -hw, b.reach + hw, 2 * hw);
        c.restore();
      }
      for (const [x, y, d] of m.dots) c.fillRect(x, y, d, d);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(used.canvas, PX - m.X, PY - m.Y);
      used.drawImage(c.canvas, m.X - PX, m.Y - PY);
      c.globalCompositeOperation = 'source-in';
      c.drawImage(patch.canvas, PX - m.X, PY - m.Y);
      lamps[i].mask = [c.canvas, m.X, m.Y];
    });
  });

  // buildings
  const above = moving ? layer(canvas.width, canvas.height) : g;
  g = above;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const paintNode = (g: CanvasRenderingContext2D, kind: NodeKind, x: number, y: number, off: boolean) => {
    const r = size(kind) * k;
    g.save();
    g.shadowColor = off ? 'transparent' : rgba(AMBER, 1);
    g.shadowBlur = off ? 0 : (kind === 'noc' ? 28 : 14) * s;
    g.fillStyle = off ? '#16233a' : '#fff4e2';
    g.strokeStyle = off ? 'rgba(140,156,184,0.55)' : rgba(AMBER, 1);
    g.lineWidth = 1.5 * s;
    const box = (w: number, rad: number) => {
      g.beginPath();
      g.roundRect(x - w / 2, y - w / 2, w, w, rad);
    };
    switch (kind) {
      case 'noc': box(r * 0.6, r * 0.12); g.fill(); if (off) g.stroke(); break;
      case 'border': box(r * 0.6, r * 0.12); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.1, 0, 7); g.fill(); break;
      case 'router': g.beginPath(); g.arc(x, y, r * 0.2, 0, 7); g.fill(); break;
      case 'firewall': g.beginPath(); g.roundRect(x - r * 0.11, y - r * 0.4, r * 0.22, r * 0.8, r * 0.11); g.fill(); break;
      case 'ids': g.beginPath(); g.moveTo(x, y - r * 0.38); g.lineTo(x + r * 0.38, y); g.lineTo(x, y + r * 0.38); g.lineTo(x - r * 0.38, y); g.closePath(); g.stroke(); break;
      case 'ratelimiter': g.beginPath(); g.arc(x, y, r * 0.34, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.17, 0, 7); g.stroke(); break;
      case 'hub': g.beginPath(); g.arc(x, y, r * 0.17, 0, 7); g.fill(); break;
      case 'vault': box(r * 0.48, r * 0.06); g.fill(); break;
      case 'dns': g.beginPath(); g.arc(x, y, r * 0.32, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.12, 0, 7); g.fill(); break;
    }
    g.restore();
  };
  /** A pre-rendered patch of canvas around (x, y), `m` px each way, aligned to device pixels. */
  const sprite = (x: number, y: number, m: number, paint: (g: CanvasRenderingContext2D) => void): Sprite => {
    const X = Math.floor((x - m) * dpr), Y = Math.floor((y - m) * dpr);
    const c = layer(Math.ceil((x + m) * dpr) - X, Math.ceil((y + m) * dpr) - Y);
    c.setTransform(dpr, 0, 0, dpr, -X, -Y);
    paint(c);
    return [c.canvas, X, Y];
  };
  for (const n of layout.nodes) {
    const [x, y] = centre(n.id);
    const lamp = lamps.find((q) => q.id === n.id);
    if (lamp) {
      // A loop building is two sprites, crossfaded per frame, instead of a fixed part of the layer.
      const m = size(n.kind) * k * 0.5 + 30 * s;
      lamp.dark = sprite(x, y, m, (g) => paintNode(g, n.kind, x, y, true));
      later.push(() => (lamp.lit = sprite(x, y, m, (g) => paintNode(g, n.kind, x, y, false))));
    } else paintNode(g, n.kind, x, y, dark.has(n.id));
  }

  if (!moving) {
    stopLayout(canvas);
    return;
  }
  const tracks = paths.map(({ ids, pts, units }, i): Track => {
    const cum = [0];
    for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    const len = cum[cum.length - 1];
    // Roughly constant speed across paths, but every trip takes 2.6–4 s so it stays readable.
    return { ids, pts, cum, len, units, period: Math.max(2.6, Math.min(4, len / 160)), phase: (i * 0.37) % 1 };
  });
  const pr = Math.max(2.4, 2.6 * s) * (o.packet ?? 1); // never smaller than a readable dot

  // Idle life: a breath of light at the NOC, and a few house-lights that twinkle.
  let breath: Sprite | undefined;
  const twinkles: number[][] = [];
  if (live && o.idle) {
    const noc = layout.nodes.find((n) => n.kind === 'noc' && !dark.has(n.id));
    if (noc) {
      const [x, y] = centre(noc.id);
      const m = size('noc') * k;
      breath = sprite(x, y, m, (g) => {
        const glow = g.createRadialGradient(x, y, 0, x, y, m);
        glow.addColorStop(0, rgba(AMBER, 1));
        glow.addColorStop(0.3, rgba(AMBER, 0.35));
        glow.addColorStop(1, rgba(AMBER, 0));
        g.fillStyle = glow;
        g.fillRect(x - m, y - m, 2 * m, 2 * m);
      });
    }
    const T = rng((o.seed ?? 7) + 101);
    const pool = homes.filter((h) => !dark.has(h.id) || lamps.some((q) => q.id === h.id)).flatMap((h) => h.lights.map((l) => [h.id, ...l]));
    for (let i = 0; i < 18 && pool.length; i++) {
      const [id, x, y, d] = pool.splice(Math.floor(T() * pool.length), 1)[0];
      twinkles.push([id, x, y, d, 2.4 + T() * 2.4, T() * Math.PI * 2]);
    }
  }

  const prev = scenes.get(canvas);
  const scene: Scene = {
    below: below.canvas, above: above.canvas, tracks, dpr, sprite: packetSprite(pr, dpr, o.packet ?? 1), r: pr,
    visible: prev?.visible ?? true, clock: prev?.clock ?? 0, redraw: () => drawLayout(canvas, layout, o),
    loop, lamps, fill: later.length ? () => later.forEach((f) => f()) : undefined, overlay: patch && [patch, PX, PY], breath, twinkles,
    nodes: layout.nodes.map((n) => [n.id, ...centre(n.id), size(n.kind) * k * 0.3]), links: layout.links.map((l) => [l.a, l.b]),
    dark, s, noc: layout.nodes.find((n) => n.kind === 'noc')?.id,
  };
  scenes.set(canvas, scene);
  io?.observe(canvas);
  paintFrame(canvas, scene, live ? scene.clock : null);
  wake();
}

// ---------------------------------------------------------------- traffic in motion
/** A loop node: its share of the lit patch, and its building dark and lit. */
interface Lamp { id: number; mask?: Sprite; dark?: Sprite; lit?: Sprite }
interface Track { ids: readonly number[]; pts: (readonly [number, number])[]; cum: number[]; len: number; units: number; period: number; phase: number }
interface Scene {
  below: HTMLCanvasElement;
  above: HTMLCanvasElement;
  tracks: Track[];
  dpr: number;
  /** One glowing packet head, pre-rendered so a frame is blits, not shadow blurs. */
  sprite: HTMLCanvasElement;
  r: number;
  visible: boolean;
  /** Scene time in seconds: it only runs while the canvas is on screen and motion is allowed. */
  clock: number;
  /** Build the scene again (the reduced-motion preference changed what it needs). */
  redraw: () => void;
  loop?: Loop;
  lamps: Lamp[];
  /** Builds the lamps' masks and lit buildings; dropped once run. */
  fill?: () => void;
  /** The fill is queued for idle time. */
  queued?: boolean;
  /** Scratch canvas the size of the lit patch, where the masks are summed at their lightness... */
  overlay: [CanvasRenderingContext2D, number, number] | null;
  /** ...which were these, last time. */
  summed?: string;
  breath?: Sprite;
  /** [hub id, x, y, size, period, phase] */
  twinkles: number[][];
  /** For pointing at the art: [id, x, y, glyph radius] per building (CSS px), [a, b] per cable. */
  nodes: number[][];
  links: number[][];
  dark: Set<number>;
  s: number;
  noc?: number;
  /** The building pointed at, since scene time `at`, let go at `out`. */
  hover?: { id: number; at: number; out?: number };
  /** [building id, scene time it started] */
  pulse?: number[];
}

/** Every animated canvas on the page, driven by one shared requestAnimationFrame loop. */
const scenes = new Map<HTMLCanvasElement, Scene>();
const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const motion = () => !reduced?.matches;
const io = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((es) => {
      for (const e of es) {
        const sc = scenes.get(e.target as HTMLCanvasElement);
        if (sc) sc.visible = e.isIntersecting;
      }
      wake();
    })
  : null;
let raf = 0;
let last = 0;

/** Run the loop only while something animated is on screen, in a visible tab, with motion allowed. */
function wake() {
  if (raf) return;
  if (motion() && document.visibilityState === 'visible' && [...scenes.values()].some((sc) => sc.visible)) raf = requestAnimationFrame(tick);
  else last = 0;
}
function tick(now: number) {
  raf = 0;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  for (const [c, sc] of scenes) {
    if (!c.isConnected) { stopLayout(c); continue; }
    if (sc.visible) paintFrame(c, sc, (sc.clock += dt));
  }
  wake();
}
reduced?.addEventListener('change', () => {
  cancelAnimationFrame(raf);
  raf = 0;
  for (const sc of [...scenes.values()]) sc.redraw();
});
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') return wake();
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  });
}

/** Stop animating a canvas (it keeps its last frame). Safe to call on any canvas. */
export function stopLayout(canvas: HTMLCanvasElement) {
  scenes.delete(canvas);
  io?.unobserve(canvas);
}

function packetSprite(r: number, dpr: number, heat: number) {
  const blur = r * 3;
  const S = Math.ceil((r + blur) * 2 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.shadowColor = rgba(ICE, Math.min(1, 0.85 * heat));
  g.shadowBlur = blur * dpr;
  g.fillStyle = rgba(ICE, 1);
  g.beginPath();
  g.arc(S / 2, S / 2, r * dpr, 0, Math.PI * 2);
  g.fill();
  return c;
}

/** Point `d` pixels along a track. */
function along(tr: Track, d: number): readonly [number, number] {
  let j = 1;
  while (j < tr.cum.length - 1 && tr.cum[j] < d) j++;
  const a = tr.pts[j - 1], b = tr.pts[j];
  const f = (d - tr.cum[j - 1]) / Math.max(1e-6, tr.cum[j] - tr.cum[j - 1]);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

const TRAIL = [[0.72, 0.5], [0.52, 0.28], [0.36, 0.13]]; // [size, alpha] behind the head

/** One frame. `time` in seconds of scene time, or null for the still, evenly spaced picture. */
function paintFrame(canvas: HTMLCanvasElement, sc: Scene, time: number | null) {
  const g = canvas.getContext('2d')!;
  const blit = ([c, x, y]: Sprite, alpha: number) => {
    g.globalAlpha = alpha;
    g.drawImage(c, x, y);
  };
  const lights = sc.lamps.map((q) => (time === null || !sc.loop ? 0 : lightness(sc.loop, q.id, time)));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(sc.below, 0, 0);
  if (sc.fill && time !== null && !sc.queued) {
    // Build it while the browser is idle during the hold, not in the frame where the gate shuts;
    // the check below still builds it in-frame if idle time never came.
    sc.queued = true;
    const build = () => { if (scenes.get(canvas) !== sc) return; sc.fill?.(); sc.fill = undefined; };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(build, { timeout: 3000 });
    else setTimeout(build, 1000);
  }
  if (sc.fill && time !== null && (!admits(sc.loop!, time) || lights.some((l) => l > 0))) {
    sc.fill();
    sc.fill = undefined;
  }
  if (sc.overlay && !sc.fill && lights.some((l) => l > 0)) {
    const [o, X, Y] = sc.overlay;
    const key = lights.join();
    if (key !== sc.summed) {
      sc.summed = key;
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.clearRect(0, 0, o.canvas.width, o.canvas.height);
      o.globalCompositeOperation = 'lighter';
      sc.lamps.forEach(({ mask }, i) => {
        if (!lights[i] || !mask) return;
        o.globalAlpha = lights[i];
        o.drawImage(mask[0], mask[1] - X, mask[2] - Y);
      });
    }
    g.drawImage(o.canvas, X, Y);
  }
  if (time !== null && sc.breath) blit(sc.breath, 0.2 - 0.08 * Math.cos((time * Math.PI) / 2));
  g.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  if (time !== null && sc.twinkles.length) {
    g.fillStyle = rgba(WARM, 1);
    for (const [id, x, y, d, p, phase] of sc.twinkles) {
      const i = sc.lamps.findIndex((q) => q.id === id);
      g.globalAlpha = 0.35 * (0.5 + 0.5 * Math.sin((2 * Math.PI * time) / p + phase)) * (i < 0 ? 1 : lights[i]);
      g.fillRect(x - d * 0.3, y - d * 0.3, d * 1.6, d * 1.6);
    }
  }
  if (time !== null) paintHover(g, sc, time);
  const S = sc.sprite.width / sc.dpr;
  const dot = (x: number, y: number, size: number, alpha: number) => {
    g.globalAlpha = alpha;
    g.drawImage(sc.sprite, x - (S * size) / 2, y - (S * size) / 2, S * size, S * size);
  };
  const gap = sc.r * 1.9;
  for (const tr of sc.tracks) {
    for (let u = 0; u < tr.units; u++) {
      const f = time === null ? (u + 0.5) / tr.units : (((time / tr.period + tr.phase + (u + 0.5) / tr.units) % 1) + 1) % 1;
      // While the border is shut nothing new comes in; what is already inside finishes its trip.
      if (time !== null && sc.loop && !admits(sc.loop, time - f * tr.period)) continue;
      // Fade in at the door and out at the far end, so a packet never pops.
      const fade = Math.max(0, Math.min(1, f / 0.07, (1 - f) / 0.07));
      if (!fade) continue;
      const d = f * tr.len;
      TRAIL.forEach(([size, alpha], j) => {
        const back = d - gap * (j + 1);
        if (back > 0) dot(...along(tr, back), size, alpha * fade);
      });
      dot(...along(tr, d), 1, fade);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  // Loop buildings: dark until the lit one is nearly opaque over it, so nothing shows through mid-fade.
  // They sit where `above` is empty, so they can go first: `above` stays the frame's last draw, which keeps
  // a canvas without a GPU from flushing the frame synchronously once both full-size layers are recorded.
  sc.lamps.forEach(({ dark, lit }, i) => {
    if (dark && lights[i] < 1) blit(dark, Math.min(1, 4 * (1 - lights[i])));
    if (lit && lights[i] > 0) blit(lit, lights[i]);
  });
  blit([sc.above, 0, 0], 1);
}

// ---------------------------------------------------------------- hover
const RING = 1.2; // a pointed-at building sends out a ring this often (s)
const PULSE = 0.9;

/**
 * Point at the art with client coordinates (null: the pointer left). A lit building within 18 px lights
 * its cables to lit neighbours and sends out a slow ring; a dark one doesn't answer. Only while the scene
 * is animating (on screen, tab visible, motion allowed); letting go always works.
 */
export function pointAt(canvas: HTMLCanvasElement, x: number | null, y: number) {
  const sc = scenes.get(canvas);
  if (!sc) return;
  let id: number | undefined;
  if (x !== null && raf && sc.visible) {
    const r = canvas.getBoundingClientRect();
    let best = 18;
    for (const [n, nx, ny] of sc.nodes) {
      const d = Math.hypot(nx + r.left - x, ny + r.top - y);
      if (d < best) [best, id] = [d, n];
    }
  }
  const h = sc.hover;
  if (id !== undefined) {
    if (h?.id !== id || h.out !== undefined) sc.hover = { id, at: sc.clock };
  } else if (h && h.out === undefined) h.out = sc.clock;
}

/** One ring out of building `id` (the NOC by default), as the Play button is hovered or focused. */
export function pulse(canvas: HTMLCanvasElement, id?: number) {
  const sc = scenes.get(canvas);
  const at = id ?? sc?.noc;
  if (sc?.visible && raf && at !== undefined && !(sc.pulse && sc.clock - sc.pulse[1] < PULSE)) sc.pulse = [at, sc.clock];
}

/** Drawn under the traffic and the buildings, with no shadows, so it stays a few strokes a frame. */
function paintHover(g: CanvasRenderingContext2D, sc: Scene, t: number) {
  const node = (id: number) => sc.nodes.find((n) => n[0] === id);
  const lit = (id: number) => (sc.dark.has(id) ? (sc.loop ? lightness(sc.loop, id, t) : 0) : 1) >= 0.5;
  const ring = (n: number[], p: number, alpha: number) => {
    g.globalAlpha = alpha * (1 - p);
    g.lineWidth = 1.2 * sc.s;
    g.beginPath();
    g.arc(n[1], n[2], n[3] + 22 * sc.s * (1 - (1 - p) ** 2), 0, 7);
    g.stroke();
  };
  g.strokeStyle = rgba(AMBER, 1);
  g.lineCap = 'round';
  const h = sc.hover;
  const n = h && node(h.id);
  if (h && n) {
    // Fades in fast and out a little slower, so passing over a building never pops.
    const a = Math.min(1, (t - h.at) / 0.15, h.out === undefined ? 1 : 1 - (t - h.out) / 0.25);
    if (a <= 0) sc.hover = undefined;
    else if (lit(h.id)) {
      const ends: number[] = [];
      g.globalAlpha = 0.85 * a;
      g.lineWidth = 2.6 * sc.s;
      g.beginPath();
      for (const [p, q] of sc.links) {
        const m = p === h.id ? node(q) : q === h.id ? node(p) : undefined;
        if (!m || !lit(m[0])) continue;
        g.moveTo(n[1], n[2]);
        g.lineTo(m[1], m[2]);
        ends.push(m[0]);
      }
      g.stroke();
      // The attack track stays on top of a lit cable: cold light over warm.
      const end = (u: number, v: number) => u === h.id && ends.includes(v);
      g.globalAlpha = a;
      g.strokeStyle = rgba(ICE, 0.3);
      g.lineWidth = 1.1 * sc.s;
      g.beginPath();
      for (const { ids, pts } of sc.tracks) {
        for (let j = 1; j < pts.length; j++) {
          if (!end(ids[j - 1], ids[j]) && !end(ids[j], ids[j - 1])) continue;
          g.moveTo(...pts[j - 1]);
          g.lineTo(...pts[j]);
        }
      }
      g.stroke();
      g.strokeStyle = rgba(AMBER, 1);
      ring(n, ((t - h.at) % RING) / RING, 0.6 * a);
    }
  }
  if (sc.pulse) {
    const p = (t - sc.pulse[1]) / PULSE;
    const m = node(sc.pulse[0]);
    if (p >= 1) sc.pulse = undefined;
    else if (m && lit(m[0])) ring(m, p, 0.6);
  }
}
