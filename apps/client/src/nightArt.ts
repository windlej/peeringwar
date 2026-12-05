import { m0Balance, type Layout, type NodeKind } from '@peeringwar/sim';

/**
 * Canvas art for the DOM screens (Map thumbnails, landing page): a real layout drawn as
 * lights at night, the same language as the Pixi stage. Not used inside raids.
 *
 * A layout with hostile traffic is drawn once into two cached layers (everything under the
 * traffic, and the buildings over it); a shared ticker then only blits those and moves the
 * packets along their paths. With reduced motion the packets hold still, evenly spaced.
 */
const AMBER = [255, 197, 107];
const WARM = [255, 233, 196];
const ICE = [168, 220, 255];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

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
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function drawLayout(canvas: HTMLCanvasElement, layout: Layout, o: ArtOpts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!W || !H) return;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  // Moving traffic needs the static picture cached in two layers; still pictures draw straight to the canvas.
  const moving = (o.attacks ?? []).some((a) => a.path.length > 1);
  const layer = () => {
    if (!moving) return canvas.getContext('2d')!;
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    return c.getContext('2d')!;
  };
  const below = layer();
  let g = below;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = rng(o.seed ?? 7);
  const size = (k: NodeKind) => m0Balance.nodes[k].size;
  const centre = (id: number) => {
    const n = layout.nodes.find((q) => q.id === id)!;
    return [n.x + size(n.kind) / 2, n.y + size(n.kind) / 2] as const;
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
  const P = (tx: number, ty: number) => [ox + tx * k, oy + ty * k] as const;
  const s = Math.max(0.55, Math.min(1.4, k / 18)); // stroke/shape scale relative to a ~18 px tile

  // ground
  g.clearRect(0, 0, W, H);
  if (o.ground !== null) {
    g.fillStyle = o.ground ?? '#081426';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 1100; i++) {
      g.fillStyle = rgba(WARM, 0.02 + R() * 0.045);
      g.fillRect(R() * W, R() * H, 1, 1);
    }
  }
  const dark = o.dark ?? new Set<number>();
  const lit = layout.nodes.filter((n) => !dark.has(n.id));
  if (lit.length) {
    const cs = lit.map((n) => P(...centre(n.id)));
    const cx = cs.reduce((a, c) => a + c[0], 0) / cs.length;
    const cy = cs.reduce((a, c) => a + c[1], 0) / cs.length;
    const haze = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(bw, bh) * 0.6 * (o.haze ?? 1));
    haze.addColorStop(0, rgba(AMBER, 0.15));
    haze.addColorStop(0.45, rgba(AMBER, 0.045));
    haze.addColorStop(1, rgba(AMBER, 0));
    g.fillStyle = haze;
    g.fillRect(0, 0, W, H);
  }

  // subscribers
  for (const n of layout.nodes.filter((q) => q.kind === 'hub')) {
    const [x, y] = P(...centre(n.id));
    const off = dark.has(n.id);
    const count = o.homes ?? 60 + 20 * n.level;
    for (let i = 0; i < count; i++) {
      const a = R() * Math.PI * 2;
      const r = (1.1 + Math.sqrt(-2 * Math.log(R() + 1e-6)) * 1.25) * k;
      const px = x + Math.cos(a) * r * 1.25;
      const py = y + Math.sin(a) * r;
      const d = (0.7 + R() * 1.3) * s;
      g.fillStyle = off ? rgba([90, 104, 128], 0.16 + R() * 0.12) : rgba(R() > 0.8 ? WARM : AMBER, 0.3 + R() * 0.65);
      g.fillRect(px, py, d, d);
    }
  }

  // links
  for (const l of layout.links) {
    const [x1, y1] = P(...centre(l.a));
    const [x2, y2] = P(...centre(l.b));
    const off = dark.has(l.a) || dark.has(l.b);
    const fiber = l.tier === 'fiber';
    g.save();
    g.lineCap = 'round';
    if (off) {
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
  const tracks: Track[] = [];
  const pr = Math.max(2.4, 2.6 * s) * (o.packet ?? 1); // never smaller than a readable dot
  for (const [i, tr] of (o.attacks ?? []).entries()) {
    if (tr.path.length < 2) continue;
    const pts = tr.path.map((id) => P(...centre(id)));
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
    const cum = [0];
    for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    const len = cum[cum.length - 1];
    // Roughly constant speed across paths, but every trip takes 2.6–4 s so it stays readable.
    const period = Math.max(2.6, Math.min(4, len / 160));
    tracks.push({ pts, cum, len, units: tr.units ?? 6, period, phase: (i * 0.37) % 1 });
  }

  // buildings
  const above = moving ? layer() : g;
  g = above;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const n of layout.nodes) {
    const [x, y] = P(...centre(n.id));
    const off = dark.has(n.id);
    const r = size(n.kind) * k;
    g.save();
    g.shadowColor = off ? 'transparent' : rgba(AMBER, 1);
    g.shadowBlur = off ? 0 : (n.kind === 'noc' ? 28 : 14) * s;
    g.fillStyle = off ? '#16233a' : '#fff4e2';
    g.strokeStyle = off ? 'rgba(140,156,184,0.55)' : rgba(AMBER, 1);
    g.lineWidth = 1.5 * s;
    const box = (w: number, rad: number) => {
      g.beginPath();
      g.roundRect(x - w / 2, y - w / 2, w, w, rad);
    };
    switch (n.kind) {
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
  }

  if (!moving) {
    stopLayout(canvas);
    return;
  }
  const prev = scenes.get(canvas);
  const scene: Scene = { below: below.canvas, above: above.canvas, tracks, dpr, sprite: packetSprite(pr, dpr, o.packet ?? 1), r: pr, visible: prev?.visible ?? true };
  scenes.set(canvas, scene);
  io?.observe(canvas);
  paintFrame(canvas, scene, motion() ? performance.now() / 1000 : null);
  if (motion()) wake();
}

// ---------------------------------------------------------------- traffic in motion
interface Track { pts: (readonly [number, number])[]; cum: number[]; len: number; units: number; period: number; phase: number }
interface Scene {
  below: HTMLCanvasElement;
  above: HTMLCanvasElement;
  tracks: Track[];
  dpr: number;
  /** One glowing packet head, pre-rendered so a frame is blits, not shadow blurs. */
  sprite: HTMLCanvasElement;
  r: number;
  visible: boolean;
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

function wake() {
  if (!raf && scenes.size && motion()) raf = requestAnimationFrame(tick);
}
function tick(now: number) {
  raf = 0;
  for (const [c, sc] of scenes) {
    if (!c.isConnected) { stopLayout(c); continue; }
    if (sc.visible) paintFrame(c, sc, now / 1000);
  }
  wake();
}
reduced?.addEventListener('change', () => {
  for (const [c, sc] of scenes) paintFrame(c, sc, motion() ? performance.now() / 1000 : null);
  wake();
});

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

/** One frame. `time` in seconds, or null for the still, evenly spaced picture. */
function paintFrame(canvas: HTMLCanvasElement, sc: Scene, time: number | null) {
  const g = canvas.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(sc.below, 0, 0);
  g.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  const S = sc.sprite.width / sc.dpr;
  const dot = (x: number, y: number, size: number, alpha: number) => {
    g.globalAlpha = alpha;
    g.drawImage(sc.sprite, x - (S * size) / 2, y - (S * size) / 2, S * size, S * size);
  };
  const gap = sc.r * 1.9;
  for (const tr of sc.tracks) {
    for (let u = 0; u < tr.units; u++) {
      const f = time === null ? (u + 0.5) / tr.units : (((time / tr.period + tr.phase + u / tr.units) % 1) + 1) % 1;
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
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(sc.above, 0, 0);
}
