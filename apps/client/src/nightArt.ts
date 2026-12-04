import { m0Balance, type Layout, type NodeKind } from '@peeringwar/sim';

/**
 * Canvas art for the DOM screens (Map thumbnails, landing page): a real layout drawn as
 * lights at night, the same language as the Pixi stage. Not used inside raids.
 */
const AMBER = [255, 197, 107];
const WARM = [255, 233, 196];
const ICE = [168, 220, 255];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export interface ArtOpts {
  /** Node ids that are offline (drawn dark, with their neighbourhood out). */
  dark?: Set<number>;
  /** Hostile traffic: paths of node ids, drawn as cold comets. */
  attacks?: { path: number[]; units?: number }[];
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
  const g = canvas.getContext('2d')!;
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

  // hostile traffic
  for (const tr of o.attacks ?? []) {
    const pts = tr.path.map((id) => P(...centre(id)));
    g.save();
    g.strokeStyle = rgba(ICE, 0.75);
    g.shadowColor = rgba(ICE, 0.9);
    g.shadowBlur = 10;
    g.lineWidth = 1.5 * s;
    g.setLineDash([2, 7]);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.setLineDash([]);
    const units = tr.units ?? 6;
    for (let u = 0; u < units; u++) {
      const t = (u + 0.5) / units;
      const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const f = t * (pts.length - 1) - seg;
      const x = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f;
      const y = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f;
      g.fillStyle = rgba(ICE, 1);
      g.shadowBlur = 12;
      g.beginPath();
      g.arc(x, y, 2.6 * s, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  // buildings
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
}
