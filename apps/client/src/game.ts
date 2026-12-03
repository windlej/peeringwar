import {
  PRESETS,
  SIM_VERSION,
  armyHousing,
  createRaid,
  linkGeometry,
  m0Balance,
  previewPaths,
  previewProfile,
  raidResult,
  step,
  unitXY,
  validateLayout,
  type FirewallConfig,
  type Input,
  type Layout,
  type LinkTier,
  type NodeKind,
  type PayloadKind,
  type PreviewPath,
  type RaidResult,
  type RaidSetup,
  type SimEvent,
  type SimState,
  type TargetProfile,
  type ValidationIssue,
} from '@peeringwar/sim';
import { autoCable } from './autocable';
import { loadLayouts, saveLayouts, saveReplay, type ReplayFile } from './storage';

export const BAL = m0Balance;
export const TILE = 20; // pixels per tile at zoom 1
export const MAP = BAL.rules.mapTiles;

/** Sandbox caps (Core-3-like, M0 spec §9.2). */
export const CAPS: Record<NodeKind, number> = {
  noc: 1, border: 3, router: 6, firewall: 4, ids: 2, ratelimiter: 1, hub: 4, vault: 2, dns: 1,
};

export const KIND_LABEL: Record<NodeKind, string> = {
  noc: 'NOC', border: 'BR', router: 'R', firewall: 'FW', ids: 'IDS', ratelimiter: 'RL', hub: 'HUB', vault: 'VLT', dns: 'DNS',
};
export const KIND_NAME: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};
export const PAYLOAD_NAME: Record<PayloadKind, string> = { ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier' };
export const PROFILE_NAME: Record<TargetProfile, string> = {
  any: 'Ping (nearest service)', firewall_then_any: 'SYN (firewalls)', spof_link: 'Amplifier (SPOF links)',
};
export const PROFILE_PAYLOAD: Record<TargetProfile, PayloadKind> = { any: 'ping', firewall_then_any: 'syn', spof_link: 'amp' };

export type Tool = { t: 'select' } | { t: 'place'; kind: NodeKind } | { t: 'link' };
export type Mode = 'editor' | 'raid';
export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'bad' | 'good' | 'star';
  at: number;
}

export interface EditorState {
  layout: Layout;
  name: string;
  tool: Tool;
  selected: { type: 'node' | 'link'; id: number } | null;
  linkFrom: number | null;
  tier: LinkTier;
  undo: Layout[];
  redo: Layout[];
  issues: ValidationIssue[];
  spofLinks: Set<number>;
  problemNodes: Set<number>;
  problemLinks: Set<number>;
  previewOn: boolean;
  preview: { border: number; paths: PreviewPath[] } | null;
  hoverTile: [number, number] | null;
}

export interface RaidSession {
  setup: RaidSetup;
  sim: SimState;
  inputs: Input[];
  phase: 'scout' | 'attack' | 'ended';
  scoutLeftMs: number;
  speed: 1 | 2 | 4;
  paused: boolean;
  acc: number;
  payload: PayloadKind;
  prevPos: Map<number, [number, number]>;
  shots: { from: number; unit: number; until: number }[];
  traceroute: { used: boolean; armed: boolean; profile: TargetProfile; revealed: Set<number>; path: PreviewPath | null };
  preview: { border: number; paths: PreviewPath[] } | null;
  result: RaidResult | null;
  replay: { file: ReplayFile; byTick: Map<number, Input[]>; totalTicks: number } | null;
  hash: string | null;
}

const cloneLayout = (l: Layout): Layout => JSON.parse(JSON.stringify(l));

export function nodeSize(kind: NodeKind) {
  return BAL.nodes[kind].size;
}

export function blankLayout(): Layout {
  return {
    schema: 1,
    ecmp: true,
    nodes: [
      { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
      { id: 2, kind: 'border', level: 1, x: 3, y: 20 },
      { id: 3, kind: 'border', level: 1, x: 38, y: 20 },
    ],
    links: [],
  };
}

export class Game {
  version = 0;
  private listeners = new Set<() => void>();
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;
  changed() {
    this.version++;
    for (const l of this.listeners) l();
  }

  mode: Mode = 'editor';
  ed: EditorState;
  raid: RaidSession | null = null;
  toasts: Toast[] = [];
  private toastId = 1;
  saved: Record<string, Layout> = loadLayouts();

  constructor() {
    const preset = PRESETS.find((p) => p.key === 'ring')!;
    this.ed = {
      layout: cloneLayout(preset.layout),
      name: preset.name,
      tool: { t: 'select' },
      selected: null,
      linkFrom: null,
      tier: 'copper',
      undo: [],
      redo: [],
      issues: [],
      spofLinks: new Set(),
      problemNodes: new Set(),
      problemLinks: new Set(),
      previewOn: false,
      preview: null,
      hoverTile: null,
    };
    this.revalidate();
  }

  // ------------------------------------------------------------ toasts
  toast(text: string, tone: Toast['tone'] = 'info') {
    this.toasts.push({ id: this.toastId++, text, tone, at: performance.now() });
    if (this.toasts.length > 6) this.toasts.shift();
    this.changed();
  }
  pruneToasts(now: number) {
    const before = this.toasts.length;
    this.toasts = this.toasts.filter((t) => now - t.at < 4000);
    if (this.toasts.length !== before) this.changed();
  }

  // ------------------------------------------------------------ editor: queries
  node(id: number) {
    return this.ed.layout.nodes.find((n) => n.id === id);
  }
  link(id: number) {
    return this.ed.layout.links.find((l) => l.id === id);
  }
  count(kind: NodeKind) {
    return this.ed.layout.nodes.filter((n) => n.kind === kind).length;
  }
  portsUsed(id: number) {
    return this.ed.layout.links.filter((l) => l.a === id || l.b === id).length;
  }
  maxPorts(id: number) {
    const n = this.node(id)!;
    return BAL.nodes[n.kind].ports[n.level - 1];
  }
  nodeAtTile(tx: number, ty: number) {
    return this.ed.layout.nodes.find((n) => {
      const s = nodeSize(n.kind);
      return tx >= n.x && tx < n.x + s && ty >= n.y && ty < n.y + s;
    });
  }
  canPlace(kind: NodeKind, x: number, y: number, ignoreId?: number): boolean {
    const s = nodeSize(kind);
    if (x < 0 || y < 0 || x + s > MAP || y + s > MAP) return false;
    return !this.ed.layout.nodes.some((n) => {
      if (n.id === ignoreId) return false;
      const ns = nodeSize(n.kind);
      return x < n.x + ns && n.x < x + s && y < n.y + ns && n.y < y + s;
    });
  }
  /** Why a link a—b of `tier` can't be added (or null if it can). */
  linkProblem(a: number, b: number, tier: LinkTier): string | null {
    if (a === b) return 'Pick two different buildings';
    const na = this.node(a);
    const nb = this.node(b);
    if (!na || !nb) return 'Missing node';
    if (this.ed.layout.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return 'Already linked';
    if (!BAL.nodes[na.kind].transit && !BAL.nodes[nb.kind].transit) return 'Two non-forwarding buildings can’t be linked directly';
    if (this.portsUsed(a) >= this.maxPorts(a)) return `${KIND_NAME[na.kind]} ${a} has no free ports`;
    if (this.portsUsed(b) >= this.maxPorts(b)) return `${KIND_NAME[nb.kind]} ${b} has no free ports`;
    const g = linkGeometry(nodeSize(na.kind), na.x, na.y, nodeSize(nb.kind), nb.x, nb.y);
    const max = BAL.linkTiers[tier].maxLength;
    if (g.cableLength > max) return `Too long for ${tier}: ${(g.cableLength / 1000).toFixed(1)} tiles (max ${max / 1000})`;
    return null;
  }

  // ------------------------------------------------------------ editor: mutations
  private nextId(list: { id: number }[], min: number) {
    return Math.max(min, ...list.map((x) => x.id)) + 1;
  }
  /** Record the current layout for undo, then mutate via `fn`. */
  edit(fn: (l: Layout) => void, opts: { record?: boolean } = {}) {
    if (opts.record !== false) {
      this.ed.undo.push(cloneLayout(this.ed.layout));
      if (this.ed.undo.length > 200) this.ed.undo.shift();
      this.ed.redo = [];
    }
    fn(this.ed.layout);
    this.revalidate();
    this.changed();
  }
  pushUndoSnapshot() {
    this.ed.undo.push(cloneLayout(this.ed.layout));
    this.ed.redo = [];
  }
  undo() {
    const prev = this.ed.undo.pop();
    if (!prev) return;
    this.ed.redo.push(cloneLayout(this.ed.layout));
    this.ed.layout = prev;
    this.ed.selected = null;
    this.revalidate();
    this.changed();
  }
  redo() {
    const next = this.ed.redo.pop();
    if (!next) return;
    this.ed.undo.push(cloneLayout(this.ed.layout));
    this.ed.layout = next;
    this.ed.selected = null;
    this.revalidate();
    this.changed();
  }
  loadLayout(l: Layout, name: string) {
    this.pushUndoSnapshot();
    this.ed.layout = cloneLayout(l);
    this.ed.name = name;
    this.ed.selected = null;
    this.ed.preview = null;
    this.revalidate();
    this.changed();
  }
  placeNode(kind: NodeKind, x: number, y: number): boolean {
    if (this.count(kind) >= CAPS[kind]) {
      this.toast(`${KIND_NAME[kind]} limit reached (${CAPS[kind]})`, 'bad');
      return false;
    }
    if (!this.canPlace(kind, x, y)) return false;
    const id = this.nextId(this.ed.layout.nodes, 0);
    this.edit((l) => {
      l.nodes.push({
        id, kind, level: 1, x, y,
        ...(kind === 'firewall' ? { firewall: { deny: [], failMode: 'closed' as const } } : {}),
      });
    });
    this.ed.selected = { type: 'node', id };
    return true;
  }
  moveNode(id: number, x: number, y: number) {
    const n = this.node(id);
    if (!n || (n.x === x && n.y === y) || !this.canPlace(n.kind, x, y, id)) return;
    this.edit((l) => {
      const m = l.nodes.find((q) => q.id === id)!;
      m.x = x;
      m.y = y;
    }, { record: false });
  }
  addLink(a: number, b: number): boolean {
    const problem = this.linkProblem(a, b, this.ed.tier);
    if (problem) {
      this.toast(problem, 'bad');
      return false;
    }
    const id = this.nextId(this.ed.layout.links, 99);
    const tier = this.ed.tier;
    this.edit((l) => l.links.push({ id, a, b, tier, cost: BAL.linkTiers[tier].defaultCost }));
    this.ed.selected = { type: 'link', id };
    return true;
  }
  deleteSelection() {
    const sel = this.ed.selected;
    if (!sel) return;
    this.edit((l) => {
      if (sel.type === 'link') l.links = l.links.filter((x) => x.id !== sel.id);
      else {
        l.nodes = l.nodes.filter((x) => x.id !== sel.id);
        l.links = l.links.filter((x) => x.a !== sel.id && x.b !== sel.id);
      }
    });
    this.ed.selected = null;
  }
  setLinkCost(id: number, cost: number) {
    const c = Math.max(1, Math.min(100, Math.round(cost)));
    if (this.link(id)?.cost === c) return;
    this.edit((l) => (l.links.find((x) => x.id === id)!.cost = c));
  }
  setLinkTier(id: number, tier: LinkTier) {
    const lk = this.link(id)!;
    const na = this.node(lk.a)!;
    const nb = this.node(lk.b)!;
    const g = linkGeometry(nodeSize(na.kind), na.x, na.y, nodeSize(nb.kind), nb.x, nb.y);
    if (g.cableLength > BAL.linkTiers[tier].maxLength) {
      this.toast(`Too long for ${tier}`, 'bad');
      return;
    }
    this.edit((l) => {
      const x = l.links.find((q) => q.id === id)!;
      if (x.cost === BAL.linkTiers[x.tier].defaultCost) x.cost = BAL.linkTiers[tier].defaultCost;
      x.tier = tier;
    });
  }
  setNodeLevel(id: number, level: 1 | 2 | 3) {
    this.edit((l) => {
      const n = l.nodes.find((x) => x.id === id)!;
      n.level = level;
      if (n.firewall) n.firewall.deny = n.firewall.deny.slice(0, BAL.nodes.firewall.aclSlots[level - 1]);
    });
  }
  setFirewall(id: number, cfg: FirewallConfig) {
    this.edit((l) => (l.nodes.find((x) => x.id === id)!.firewall = cfg));
  }
  setEcmp(on: boolean) {
    this.edit((l) => (l.ecmp = on));
  }
  runAutoCable() {
    this.edit((l) => {
      const added = autoCable(l, BAL);
      this.toast(added > 0 ? `Auto-Cable added ${added} link(s)` : 'Auto-Cable: nothing to add', 'info');
    });
  }
  saveLayout(name: string) {
    this.saved[name] = cloneLayout(this.ed.layout);
    saveLayouts(this.saved);
    this.ed.name = name;
    this.toast(`Saved “${name}”`, 'good');
  }
  deleteSaved(name: string) {
    delete this.saved[name];
    saveLayouts(this.saved);
    this.changed();
  }

  revalidate() {
    const issues = validateLayout(this.ed.layout, BAL);
    this.ed.issues = issues;
    this.ed.spofLinks = new Set(issues.filter((i) => i.code === 'spof').flatMap((i) => i.links ?? []));
    this.ed.problemNodes = new Set(issues.filter((i) => i.severity === 'error').flatMap((i) => i.nodes ?? []));
    this.ed.problemLinks = new Set(issues.filter((i) => i.severity === 'error').flatMap((i) => i.links ?? []));
    if (this.ed.preview) this.computeEditorPreview(this.ed.preview.border);
  }
  get hasErrors() {
    return this.ed.issues.some((i) => i.severity === 'error');
  }
  computeEditorPreview(border: number) {
    if (this.hasErrors) {
      this.ed.preview = null;
      return;
    }
    const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: BAL.version, layout: this.ed.layout, army: {}, seed: 1 }, BAL);
    this.ed.preview = { border, paths: previewPaths(s, border) };
  }
  togglePreview() {
    this.ed.previewOn = !this.ed.previewOn;
    if (!this.ed.previewOn) this.ed.preview = null;
    else {
      const b = this.ed.layout.nodes.find((n) => n.kind === 'border');
      if (b) this.computeEditorPreview(b.id);
      this.toast('Route Preview: click a Border Router to see where each payload type would go', 'info');
    }
    this.changed();
  }

  // ------------------------------------------------------------ raid
  startRaid(army: Partial<Record<PayloadKind, number>>) {
    if (this.hasErrors) {
      this.toast('Fix the layout errors before attacking it', 'bad');
      return;
    }
    const setup: RaidSetup = { simVersion: SIM_VERSION, balanceVersion: BAL.version, layout: cloneLayout(this.ed.layout), army, seed: 1 };
    this.raid = this.newSession(setup, null);
    this.mode = 'raid';
    this.toasts = [];
    this.changed();
  }
  private newSession(setup: RaidSetup, replay: RaidSession['replay']): RaidSession {
    const sim = createRaid(setup, BAL);
    return {
      setup,
      sim,
      inputs: [],
      phase: replay ? 'attack' : 'scout',
      scoutLeftMs: BAL.rules.scoutTicks * BAL.rules.tickMs,
      speed: 1,
      paused: false,
      acc: 0,
      payload: 'ping',
      prevPos: new Map(),
      shots: [],
      traceroute: { used: false, armed: false, profile: 'any', revealed: new Set(), path: null },
      preview: null,
      result: null,
      replay,
      hash: null,
    };
  }
  beginAttack() {
    if (!this.raid || this.raid.phase !== 'scout') return;
    this.raid.phase = 'attack';
    this.toast('Attack started — click a Border Router to deploy', 'info');
  }
  exitRaid() {
    this.raid = null;
    this.mode = 'editor';
    this.toasts = [];
    this.changed();
  }
  /** Squads still deployable (sim count minus inputs queued for the next tick). */
  armyLeft(kind: PayloadKind): number {
    const r = this.raid!;
    const queued = r.inputs.filter((i) => i.kind === 'deploy' && i.tick >= r.sim.tick && i.payload === kind).length;
    return r.sim.armyLeft[kind] - queued;
  }
  deploy(border: number, count: number) {
    const r = this.raid;
    if (!r || r.replay || r.phase !== 'attack') return;
    const n = Math.min(count, this.armyLeft(r.payload));
    if (n <= 0) {
      this.toast(`No ${PAYLOAD_NAME[r.payload]} left`, 'bad');
      return;
    }
    for (let i = 0; i < n; i++) r.inputs.push({ tick: r.sim.tick, kind: 'deploy', payload: r.payload, border });
    this.changed();
  }
  surrender() {
    const r = this.raid;
    if (!r || r.replay || r.phase !== 'attack') return;
    r.inputs.push({ tick: r.sim.tick, kind: 'surrender' });
  }
  runTraceroute(border: number) {
    const r = this.raid!;
    if (r.traceroute.used) return;
    const path = previewProfile(r.sim, border, r.traceroute.profile);
    r.traceroute.used = true;
    r.traceroute.armed = false;
    r.traceroute.path = path;
    for (const f of path.firewalls) r.traceroute.revealed.add(f);
    for (const t of path.targetNodes) if (this.raid!.sim.world.kind[this.raid!.sim.world.idx.get(t)!] === 'firewall') r.traceroute.revealed.add(t);
    this.toast(`Traceroute revealed ${path.firewalls.length} firewall(s) on the ${PROFILE_NAME[r.traceroute.profile]} path`, 'info');
  }
  raidPreview(border: number) {
    const r = this.raid!;
    r.preview = { border, paths: previewPaths(r.sim, border) };
    this.changed();
  }

  /** Advance the active raid by real time (fixed 100 ms ticks, scaled by speed). */
  update(dtMs: number) {
    const r = this.raid;
    this.pruneToasts(performance.now());
    if (!r) return;
    if (r.phase === 'scout') {
      r.scoutLeftMs -= dtMs;
      if (r.scoutLeftMs <= 0) this.beginAttack();
      else if (Math.floor((r.scoutLeftMs + dtMs) / 1000) !== Math.floor(r.scoutLeftMs / 1000)) this.changed();
      return;
    }
    if (r.phase !== 'attack' || r.paused) return;
    r.acc += dtMs * r.speed;
    let steps = 0;
    while (r.acc >= BAL.rules.tickMs && r.phase === 'attack' && steps++ < 40) {
      r.acc -= BAL.rules.tickMs;
      this.tick(r);
    }
  }
  private tick(r: RaidSession) {
    const s = r.sim;
    r.prevPos.clear();
    for (const u of s.units) r.prevPos.set(u.id, unitXY(s, u));
    const inputs = r.replay ? r.replay.byTick.get(s.tick) ?? [] : r.inputs.filter((i) => i.tick === s.tick);
    step(s, inputs);
    this.handleEvents(r, s.events);
    if (s.ended) {
      r.phase = 'ended';
      r.result = raidResult(s);
      r.acc = 0;
    }
    this.changed();
  }
  private nodeLabel(s: SimState, id: number) {
    const i = s.world.idx.get(id)!;
    return `${KIND_NAME[s.world.kind[i]]} ${id}`;
  }
  private handleEvents(r: RaidSession, events: SimEvent[]) {
    const s = r.sim;
    const now = performance.now();
    for (const e of events) {
      switch (e.t) {
        case 'shot':
          r.shots.push({ from: s.world.idx.get(e.from)!, unit: e.unit, until: now + 120 });
          break;
        case 'linkSaturated':
          this.toast(`LINK ${e.link} SATURATED`, 'bad');
          break;
        case 'routingChanged':
          this.toast(`ROUTING RECONVERGED (${e.links.length} link${e.links.length > 1 ? 's' : ''})`, 'info');
          break;
        case 'breach':
          this.toast(`${this.nodeLabel(s, e.node)} BREACHED`, 'bad');
          break;
        case 'nodeDestroyed':
          this.toast(`${this.nodeLabel(s, e.node)} DESTROYED`, 'bad');
          break;
        case 'fwOverload':
          this.toast(`${this.nodeLabel(s, e.node)} OVERLOADED`, 'info');
          break;
        case 'fwReveal':
          r.traceroute.revealed.add(e.node);
          break;
        case 'star':
          this.toast(e.which === 'sev1' ? 'SEV-1 — TOTAL OUTAGE' : e.which === 'sev2' ? 'SEV-2 — NOC DOWN' : 'SEV-3 — 50% OUTAGE', 'star');
          break;
        case 'end':
          this.toast(`Raid over (${e.reason})`, 'info');
          break;
      }
    }
    r.shots = r.shots.filter((x) => x.until > now);
  }

  // ------------------------------------------------------------ replays
  saveCurrentReplay() {
    const r = this.raid;
    if (!r || !r.result) return;
    const file: ReplayFile = {
      kind: 'peeringwar-replay',
      simVersion: SIM_VERSION,
      balanceVersion: BAL.version,
      setup: r.setup,
      inputs: r.inputs.filter((i) => i.tick < r.sim.tick),
      ticks: r.sim.tick,
      savedAt: new Date().toISOString(),
      summary: `${r.result.stars.count}★ ${(r.result.outageBp / 100).toFixed(0)}% on ${this.ed.name}`,
    };
    saveReplay(file);
    this.toast('Replay saved', 'good');
    return file;
  }
  openReplay(file: ReplayFile) {
    if (file.balanceVersion !== BAL.version) this.toast(`Replay was recorded on balance ${file.balanceVersion}; it may play differently`, 'bad');
    const byTick = new Map<number, Input[]>();
    for (const i of file.inputs) byTick.set(i.tick, [...(byTick.get(i.tick) ?? []), i]);
    this.raid = this.newSession(file.setup, { file, byTick, totalTicks: file.ticks });
    this.mode = 'raid';
    this.toasts = [];
    this.changed();
  }
  /** Re-simulate the replay from tick 0 up to `tick` (cheap: < 100 ms for a whole raid). */
  seekReplay(tick: number) {
    const r = this.raid;
    if (!r || !r.replay) return;
    const replay = r.replay;
    const fresh = this.newSession(r.setup, replay);
    fresh.speed = r.speed;
    fresh.paused = true;
    while (!fresh.sim.ended && fresh.sim.tick < tick) step(fresh.sim, replay.byTick.get(fresh.sim.tick) ?? []);
    for (const u of fresh.sim.units) fresh.prevPos.set(u.id, unitXY(fresh.sim, u));
    if (fresh.sim.ended) {
      fresh.phase = 'ended';
      fresh.result = raidResult(fresh.sim);
    }
    this.raid = fresh;
    this.changed();
  }
  restartRaid() {
    const r = this.raid;
    if (!r) return;
    if (r.replay) this.seekReplay(0);
    else this.startRaid(r.setup.army);
  }
}

export function housingOf(army: Partial<Record<PayloadKind, number>>) {
  return armyHousing(army, BAL);
}

export const game = new Game();
