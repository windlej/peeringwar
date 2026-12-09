import {
  ALL_PROFILES,
  CAMPAIGN,
  NODE_KINDS,
  OP_KINDS,
  PAYLOAD_KINDS,
  PREVIEW_PROFILES,
  findNetwork,
  opCharges,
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
  type OpKind,
  type PayloadKind,
  type PreviewPath,
  type RaidResult,
  type RaidSetup,
  type SimEvent,
  type SimState,
  type TargetProfile,
  type ValidationIssue,
} from '@peeringwar/sim';
import { autoCable, autoCableMessage } from './autocable';
import { fxBus } from './fx';
import { nextWithSquads } from './armyBar';
import { fixTarget, overnightCount, overnightRaid, overnightStamps, pickOf, type FixTarget, type RaidPick } from './overnight';
import { recordBattle } from './battles';
import { isOnlyNoc, makeRefusalGate, placementRefusal } from './placement';
import {
  BUILD_COST, BUILDING_LEVEL_COST, FIRST_THREE_STAR_BONUS, REPEAT_STAR_PCT, SANDBOX, SANDBOX_CORE, coreDef, incomePerHour, loadProfile, newProfile,
  saveProfile, sellValue, storageCap, upgradeBlock, type CoreDef, type CoreLevel, type Profile,
} from './progress';
import { EARLIER_VERSION_NOTE, balanceVersionNote, loadLayouts, saveLayouts, saveReplay, simVersionNote, type ReplayFile } from './storage';
import { OverlapDetector, PAYLOAD_PROFILE, RAID_MARKER, RaidFeedback, ToastGate, cableName, defenseAdvice, jamText, mergeToast, nodeName } from './raidToasts';
import { ATTACK_TOAST, UNIT_NAME, defenseMilestone, defenseToastText, noWayInText, tracerouteText, wouldHold } from './raidControls';

export const BAL = m0Balance;
export const TILE = 20; // pixels per tile at zoom 1
export const MAP = BAL.rules.mapTiles;


export const KIND_LABEL: Record<NodeKind, string> = {
  noc: 'NOC', border: 'BR', router: 'R', firewall: 'FW', ids: 'IDS', ratelimiter: 'RL', hub: 'HUB', vault: 'VLT', dns: 'DNS',
};
export const KIND_NAME: Record<NodeKind, string> = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall', ids: 'IDS Sensor',
  ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};
export const PAYLOAD_NAME: Record<PayloadKind, string> = {
  ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier', http: 'HTTP Flood', slowloris: 'Slowloris', frag: 'Frag Storm',
};
export const PROFILE_NAME: Record<TargetProfile, string> = {
  any: 'Ping (nearest service)', firewall_then_any: 'SYN (firewalls)', spof_link: 'Amplifier (SPOF links)',
  hub_dns_storage: 'HTTP (Hubs, DNS, storage)', attach_defense: 'Slowloris (nearest defense)', defense_then_any: 'Frag (defenses)',
};
export const PROFILE_PAYLOAD: Record<TargetProfile, PayloadKind> = {
  any: 'ping', firewall_then_any: 'syn', spof_link: 'amp', hub_dns_storage: 'http', attach_defense: 'slowloris', defense_then_any: 'frag',
};

export type Tool = { t: 'select' } | { t: 'place'; kind: NodeKind } | { t: 'link' };
export type Mode = 'editor' | 'raid';
/** Which screen is showing. Home and the editor both show `ed.layout` (your network); a raid shows its own. */
export type Screen = 'landing' | 'home' | 'map' | 'editor' | 'raid' | 'log';
/** Why a raid is running: decides rewards and where "back" goes. */
export type RaidCtx =
  | { kind: 'campaign'; key: string }
  | { kind: 'range' } // attacking your own network from the editor: no rewards
  | { kind: 'overnight'; id: string }
  | { kind: 'saved'; from?: 'log' }; // a saved or imported replay, or one opened from the battle log
export interface RaidReward {
  stars: number;
  prevBest: number;
  credits: number;
  firstClear: boolean;
  /** The first time this player ever 3-starred any network: `bonus` credits are included in `credits`. */
  firstThreeStar: boolean;
  bonus: number;
}
export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'bad' | 'good' | 'star';
  at: number;
  /** The attack or Op the toast is about: shown as its icon. */
  icon?: PayloadKind | OpKind;
}

/** One undoable edit: the layout before it, and the credits it cost (negative for a sale's refund). */
export interface UndoEntry {
  layout: Layout;
  spent: number;
}
/** The right-click menu: screen position and what was clicked. */
export interface ContextMenu {
  x: number;
  y: number;
  target: { type: 'node' | 'link'; id: number };
}

export interface EditorState {
  layout: Layout;
  name: string;
  tool: Tool;
  selected: { type: 'node' | 'link'; id: number } | null;
  linkFrom: number | null;
  tier: LinkTier;
  undo: UndoEntry[];
  redo: UndoEntry[];
  issues: ValidationIssue[];
  spofLinks: Set<number>;
  problemNodes: Set<number>;
  problemLinks: Set<number>;
  previewOn: boolean;
  preview: { border: number; paths: PreviewPath[] } | null;
  hoverTile: [number, number] | null;
  menu: ContextMenu | null;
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
  /** The Op armed for casting (the next board click casts it), or null. */
  op: OpKind | null;
  /** LSA Injection's cost choice: 1 draws traffic onto the cable, 100 pushes it off. */
  lsaCost: 1 | 100;
  prevPos: Map<number, [number, number]>;
  shots: { from: number; unit: number; until: number }[];
  traceroute: { used: boolean; armed: boolean; profile: TargetProfile; revealed: Set<number>; path: PreviewPath | null; border: number | null };
  preview: { border: number; paths: PreviewPath[] } | null;
  /** Which End-raid / Back confirm is open, and whether the raid was paused before it. */
  confirm: { why: 'back' | 'end'; wasPaused: boolean } | null;
  /** Payload kind of each unit on the board (from spawn events), so a death can be named. */
  unitKind: Map<number, PayloadKind>;
  /** Kills per defense and payload kind ("32:ping"), for the defense milestone toasts. */
  defKills: Map<string, number>;
  /** Entry-cable overlap ("jam") detection: the same rule the postmortem uses. */
  jam: OverlapDetector;
  gate: ToastGate;
  result: RaidResult | null;
  replay: { file: ReplayFile; byTick: Map<number, Input[]>; totalTicks: number } | null;
  hash: string | null;
  ctx: RaidCtx;
  reward: RaidReward | null;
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
  screen: Screen;
  sandbox = SANDBOX;
  profile: Profile;
  /** Core level whose reveal screen is showing, if any. */
  reveal: CoreLevel | null = null;
  ed: EditorState;
  raid: RaidSession | null = null;
  toasts: Toast[] = [];
  private toastId = 1;
  saved: Record<string, Layout> = loadLayouts();

  constructor() {
    const stored = loadProfile();
    this.profile = stored ?? newProfile();
    const preset = PRESETS.find((p) => p.key === 'ring')!;
    const start = this.sandbox ? preset.layout : this.profile.home;
    // First visit: the landing page. Returning players go straight to their network.
    this.screen = this.sandbox ? 'editor' : location.hash === '#landing' || !stored ? 'landing' : 'home';
    this.ed = {
      layout: cloneLayout(start),
      name: this.sandbox ? preset.name : 'Your network',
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
      menu: null,
    };
    this.revalidate();
    if (!this.sandbox && stored) {
      this.accrueRevenue();
      this.checkOvernight();
    }
  }

  // ------------------------------------------------------------ progression
  get core(): CoreDef {
    return this.sandbox ? SANDBOX_CORE : coreDef(this.profile.core);
  }
  get features() {
    return this.core.features;
  }
  caps(kind: NodeKind) {
    return this.core.caps[kind];
  }
  /** Building kinds this Core can place, in hotkey order. */
  placeableKinds(): NodeKind[] {
    return NODE_KINDS.filter((k) => this.caps(k) > 0);
  }
  persist() {
    if (this.sandbox) return;
    saveProfile(this.profile);
  }
  go(screen: Screen) {
    if (screen === 'landing') history.replaceState(null, '', '#landing');
    else if (location.hash === '#landing') history.replaceState(null, '', location.pathname + location.search);
    if (screen !== 'landing' && !loadProfile() && !this.sandbox) this.persist(); // "Play" creates the profile
    this.screen = screen;
    this.mode = screen === 'raid' ? 'raid' : 'editor';
    this.ed.menu = null;
    if (screen === 'home') this.accrueRevenue();
    if (screen !== 'editor') {
      this.ed.tool = { t: 'select' };
      this.ed.selected = null;
      this.ed.linkFrom = null;
      this.ed.previewOn = false;
      this.ed.preview = null;
    }
    this.toasts = [];
    this.changed();
  }
  upgradeCore() {
    const p = this.profile;
    if (upgradeBlock(p)) return;
    const next = (p.core + 1) as CoreLevel;
    p.credits -= coreDef(next).upgradeCost;
    p.core = next;
    p.revealed = next;
    this.reveal = next;
    this.persist();
    this.changed();
  }
  closeReveal() {
    this.reveal = null;
    this.changed();
  }
  /** Ghost ASNs raid your saved network while you're away (see overnight.ts). */
  checkOvernight(force = 0) {
    const p = this.profile;
    const now = Date.now();
    const n = force || (p.raidsPlayed > 0 ? overnightCount(p.lastOvernightAt, now) : 0);
    // Raids land across the absence (the helper pretends a whole night passed), oldest first,
    // and each avoids the tactic + border of the ones before it so a night isn't two clones.
    const from = force ? now - 8 * 3_600_000 * force : p.lastOvernightAt;
    const stamps = overnightStamps(from, now, n, now >>> 0);
    p.lastOvernightAt = now;
    const avoid = [p.overnight[0] && pickOf(p.overnight[0])].filter((x): x is RaidPick => !!x);
    for (let i = 0; i < n; i++) {
      const raid = overnightRaid(p.home, p.core, (now ^ (i * 2654435761)) >>> 0, stamps[i], avoid);
      if (!raid) break;
      const shape = pickOf(raid);
      if (shape) avoid.push(shape);
      p.credits += raid.credits;
      p.overnight = [raid, ...p.overnight].slice(0, 6);
      recordBattle({
        id: raid.id, at: raid.at, role: 'defense', opponent: raid.attacker, title: 'Your network',
        replay: raid.replay, tactic: raid.tactic,
      });
    }
    // The playtest helper fast-forwards a whole night, revenue included.
    if (force) this.accrueRevenue(8 * 3_600_000 * force);
    this.persist();
  }

  // ------------------------------------------------------------ economy
  /** Revenue per hour from your network right now (nothing while it has errors: no service, no pay). */
  get incomeRate() {
    return this.hasErrors ? 0 : incomePerHour(this.profile.home);
  }
  get storage() {
    return storageCap(this.profile.home);
  }
  /** Bring uncollected revenue up to date (optionally pretending `extraMs` more passed). */
  accrueRevenue(extraMs = 0) {
    if (this.sandbox) return;
    const rv = this.profile.revenue;
    const now = Date.now();
    const hours = (now - rv.at + extraMs) / 3_600_000;
    rv.pending = Math.min(this.storage, rv.pending + Math.max(0, hours) * this.incomeRate);
    rv.at = now;
  }
  collectRevenue() {
    this.accrueRevenue();
    const rv = this.profile.revenue;
    const amount = Math.floor(rv.pending);
    if (amount <= 0) return;
    rv.pending -= amount;
    this.profile.credits += amount;
    this.persist();
    this.toast(`Collected ₵${amount} in uptime revenue`, 'good');
  }
  /** Credits to place one `kind` (free in the sandbox). */
  buildCost(kind: NodeKind) {
    return this.sandbox ? 0 : BUILD_COST[kind];
  }
  /** Credits back for selling node `id` (none in the sandbox). */
  refundFor(id: number) {
    const n = this.node(id);
    return !n || this.sandbox ? 0 : sellValue(n.kind, n.level);
  }
  markOvernightSeen() {
    if (!this.profile.overnight.some((r) => !r.seen)) return;
    for (const r of this.profile.overnight) r.seen = true;
    this.persist();
  }
  /**
   * What "Fix my network" would point at in your network right now, or null when the editor
   * has nothing honest to show (e.g. weak cables before Core 3). Pass a raid result to prefer
   * the weaknesses next to what that raid destroyed. Use it to label the button.
   */
  fixTargetFor(result?: Pick<RaidResult, 'breaches'>): FixTarget | null {
    return fixTarget(this.ed.layout, this.ed.issues, {
      spofVisible: this.core.payloads.includes('amp'),
      breached: result?.breaches.map((b) => b.node),
    });
  }
  /**
   * "Fix my network" (Home overnight panel, overnight raid result): leave any raid, open the
   * editor with the weakest relevant building or cable selected, and toast why. Returns false
   * and does nothing when there is no actionable issue; callers then offer the replay instead
   * ("Watch the replay"). Check `fixTargetFor(result)` first to choose the button's label.
   */
  fixMyNetwork(result?: Pick<RaidResult, 'breaches'>): boolean {
    const t = this.fixTargetFor(result);
    if (!t) return false;
    this.raid = null;
    this.go('editor');
    this.ed.selected = { type: t.type, id: t.id };
    this.toast(t.message, 'info');
    return true;
  }

  // ------------------------------------------------------------ toasts
  toast(text: string, tone: Toast['tone'] = 'info', icon?: Toast['icon']) {
    this.toasts.push({ id: this.toastId++, text, tone, at: performance.now(), ...(icon ? { icon } : {}) });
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
  /** Footprint only (lot edge and overlaps): used for moves, which don't cost or count. */
  canPlace(kind: NodeKind, x: number, y: number, ignoreId?: number): boolean {
    return placementRefusal(this.ed.layout, kind, x, y, { mapTiles: MAP, size: nodeSize, name: (k) => KIND_NAME[k], ignoreId }) === null;
  }
  /** Why placing a new `kind` at (x, y) would be refused (cap, lot edge, overlap, credits), or null. */
  placementRefusal(kind: NodeKind, x: number, y: number): string | null {
    return placementRefusal(this.ed.layout, kind, x, y, {
      mapTiles: MAP, size: nodeSize, name: (k) => KIND_NAME[k],
      cap: this.caps(kind), cost: this.buildCost(kind), credits: this.profile.credits,
    });
  }
  private refusalGate = makeRefusalGate(1500);
  /** Toast a refused placement, once per reason while the player keeps trying the same thing. */
  private refuse(text: string) {
    if (this.refusalGate(text, performance.now())) this.toast(text, 'bad');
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
  /**
   * Record the current layout for undo, then mutate via `fn`. `spent` is charged now (negative
   * refunds), and undo/redo give it back or charge it again, so undo can't mint or eat credits.
   */
  edit(fn: (l: Layout) => void, opts: { record?: boolean; spent?: number } = {}) {
    const spent = this.sandbox ? 0 : opts.spent ?? 0;
    this.accrueRevenue(); // elapsed time earns at the rate from before this edit
    if (opts.record !== false) {
      this.ed.undo.push({ layout: cloneLayout(this.ed.layout), spent });
      if (this.ed.undo.length > 200) this.ed.undo.shift();
      this.ed.redo = [];
    }
    this.profile.credits -= spent;
    fn(this.ed.layout);
    this.revalidate();
    this.saveHome();
    this.changed();
  }
  /** Your network is the one layout that matters: every edit saves it. */
  private saveHome() {
    if (this.sandbox) return;
    this.profile.home = cloneLayout(this.ed.layout);
    this.persist();
  }
  pushUndoSnapshot() {
    this.ed.undo.push({ layout: cloneLayout(this.ed.layout), spent: 0 });
    this.ed.redo = [];
  }
  undo() {
    const prev = this.ed.undo[this.ed.undo.length - 1];
    if (!prev) return;
    // Undoing a sale takes its refund back: only possible if you still have it.
    if (-prev.spent > this.profile.credits) {
      this.toast(`Can’t undo: that sale’s ₵${-prev.spent} is already spent`, 'bad');
      return;
    }
    this.ed.undo.pop();
    this.accrueRevenue();
    this.profile.credits += prev.spent;
    this.ed.redo.push({ layout: cloneLayout(this.ed.layout), spent: prev.spent });
    this.ed.layout = prev.layout;
    this.ed.selected = null;
    this.ed.menu = null;
    this.revalidate();
    this.saveHome();
    this.changed();
  }
  redo() {
    const next = this.ed.redo[this.ed.redo.length - 1];
    if (!next) return;
    if (next.spent > this.profile.credits) {
      this.toast(`Can’t redo: needs ₵${next.spent}`, 'bad');
      return;
    }
    this.ed.redo.pop();
    this.accrueRevenue();
    this.profile.credits -= next.spent;
    this.ed.undo.push({ layout: cloneLayout(this.ed.layout), spent: next.spent });
    this.ed.layout = next.layout;
    this.ed.selected = null;
    this.ed.menu = null;
    this.revalidate();
    this.saveHome();
    this.changed();
  }
  loadLayout(l: Layout, name: string) {
    this.pushUndoSnapshot();
    this.ed.menu = null;
    this.ed.layout = cloneLayout(l);
    this.ed.name = name;
    this.ed.selected = null;
    this.ed.preview = null;
    this.revalidate();
    this.saveHome();
    this.changed();
  }
  placeNode(kind: NodeKind, x: number, y: number): boolean {
    const refusal = this.placementRefusal(kind, x, y);
    const cost = this.buildCost(kind);
    if (refusal) {
      this.refuse(refusal.startsWith('Needs ₵')
        ? `${KIND_NAME[kind]} costs ₵${cost}. Collect revenue or earn credits on the Map.`
        : refusal);
      return false;
    }
    const id = this.nextId(this.ed.layout.nodes, 0);
    this.edit((l) => {
      l.nodes.push({
        id, kind, level: 1, x, y,
        ...(kind === 'firewall' ? { firewall: { deny: [], failMode: 'closed' as const } } : {}),
      });
    }, { spent: cost });
    if (cost > 0) this.toast(`${KIND_NAME[kind]} built · −₵${cost}`, 'info');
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
    this.remove(sel);
  }
  /** The only NOC, waiting on "Sell anyway?" before it goes (see EditorPanels' SellConfirm). */
  pendingSell: number | null = null;
  /**
   * Delete a cable, or sell a building (and its cables) for part of what it cost. Selling the only
   * NOC asks first (`confirmed` skips that); it can still be undone afterwards.
   */
  remove(target: { type: 'node' | 'link'; id: number }, confirmed = false) {
    this.pendingSell = null;
    if (target.type === 'node' && !confirmed && isOnlyNoc(this.ed.layout, target.id)) {
      this.pendingSell = target.id;
      this.ed.menu = null;
      this.changed();
      return;
    }
    const refund = target.type === 'node' ? this.refundFor(target.id) : 0;
    const label = target.type === 'node' ? `${KIND_NAME[this.node(target.id)?.kind ?? 'router']} ${target.id}` : '';
    this.edit((l) => {
      if (target.type === 'link') l.links = l.links.filter((x) => x.id !== target.id);
      else {
        l.nodes = l.nodes.filter((x) => x.id !== target.id);
        l.links = l.links.filter((x) => x.a !== target.id && x.b !== target.id);
      }
    }, { spent: -refund });
    if (refund > 0) this.toast(`Sold ${label} · +₵${refund}`, 'good');
    if (confirmed) this.toast('NOC removed. Undo (Ctrl+Z) or place a new one from the palette.', 'info');
    if (this.ed.selected?.type === target.type && this.ed.selected.id === target.id) this.ed.selected = null;
    this.ed.menu = null;
  }
  cancelSell = () => {
    if (this.pendingSell === null) return;
    this.pendingSell = null;
    this.changed();
  };
  openMenu(x: number, y: number, target: ContextMenu['target']) {
    this.ed.selected = target;
    this.ed.tool = { t: 'select' };
    this.ed.linkFrom = null;
    this.ed.menu = { x, y, target };
    this.changed();
  }
  closeMenu = () => {
    if (!this.ed.menu) return;
    this.ed.menu = null;
    this.changed();
  };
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
  /** Credits to raise a building from its current level to `level` (lowering is free, with no refund). */
  levelCost(id: number, level: 1 | 2 | 3): number {
    const n = this.node(id);
    if (!n || this.sandbox) return 0;
    let cost = 0;
    for (let lv = n.level + 1; lv <= level; lv++) cost += BUILDING_LEVEL_COST[lv as 2 | 3];
    return cost;
  }
  setNodeLevel(id: number, level: 1 | 2 | 3) {
    if (level > this.core.maxLevel) return;
    const cost = this.levelCost(id, level);
    if (cost > this.profile.credits) {
      this.toast(`Needs ₵${cost}. Earn credits on the Map.`, 'bad');
      return;
    }
    this.edit((l) => {
      const n = l.nodes.find((x) => x.id === id)!;
      n.level = level;
      if (n.firewall) n.firewall.deny = n.firewall.deny.slice(0, BAL.nodes.firewall.aclSlots[level - 1]);
    }, { spent: cost });
  }
  setFirewall(id: number, cfg: FirewallConfig) {
    this.edit((l) => (l.nodes.find((x) => x.id === id)!.firewall = cfg));
  }
  setEcmp(on: boolean) {
    this.edit((l) => (l.ecmp = on));
  }
  runAutoCable() {
    let added = 0;
    this.edit((l) => {
      added = autoCable(l, BAL, this.features.fiber);
    });
    this.toast(autoCableMessage(added, this.ed.issues), added > 0 ? 'good' : 'info');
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
  /** Target layout for a raid context (a campaign network, or your own network on the range). */
  private raidLayout(ctx: RaidCtx): Layout | null {
    if (ctx.kind === 'campaign') return findNetwork(ctx.key)?.layout ?? null;
    return this.ed.layout;
  }
  startRaid(army: Partial<Record<PayloadKind, number>>, ctx: RaidCtx = { kind: 'range' }, ops?: Partial<Record<OpKind, number>>) {
    if (ctx.kind === 'range' && this.hasErrors) {
      this.toast('Fix the layout errors before attacking it', 'bad');
      return;
    }
    const layout = this.raidLayout(ctx);
    if (!layout) return;
    // Ops ride along only when there are some, so an Op-less raid's setup (and hash) is the M0 shape.
    const charges = opCharges(ops) > 0 ? Object.fromEntries(OP_KINDS.filter((k) => (ops?.[k] ?? 0) > 0).map((k) => [k, ops![k]!])) : undefined;
    const setup: RaidSetup = { simVersion: SIM_VERSION, balanceVersion: BAL.version, layout: cloneLayout(layout), army, ...(charges ? { ops: charges } : {}), seed: 1 };
    this.raid = this.newSession(setup, null, ctx);
    this.go('raid');
  }
  private newSession(setup: RaidSetup, replay: RaidSession['replay'], ctx: RaidCtx): RaidSession {
    const sim = createRaid(setup, BAL);
    fxBus.reset();
    return {
      setup,
      sim,
      inputs: [],
      phase: replay ? 'attack' : 'scout',
      scoutLeftMs: BAL.rules.scoutTicks * BAL.rules.tickMs,
      speed: 1,
      paused: false,
      acc: 0,
      payload: PAYLOAD_KINDS.find((k) => (setup.army[k] ?? 0) > 0) ?? 'ping',
      op: null,
      lsaCost: 100,
      prevPos: new Map(),
      shots: [],
      traceroute: { used: false, armed: false, profile: 'any', revealed: new Set(), path: null, border: null },
      preview: null,
      confirm: null,
      unitKind: new Map(),
      defKills: new Map(),
      jam: new OverlapDetector(setup.layout, BAL),
      gate: new ToastGate(),
      result: null,
      replay,
      hash: null,
      ctx,
      reward: null,
    };
  }
  beginAttack() {
    const r = this.raid;
    if (!r || r.phase !== 'scout') return;
    r.phase = 'attack';
    // Scout overlays describe the pre-attack network; drop them once squads can change it.
    r.preview = null;
    r.traceroute.armed = false;
    if (!r.replay) this.markRaid(true);
    this.toast(ATTACK_TOAST, 'info');
  }
  /** Persist (or clear) the "a live attack is running" marker, so a reload can say it was abandoned. */
  private markRaid(on: boolean) {
    if (this.sandbox) return;
    try {
      if (on) localStorage.setItem(RAID_MARKER, String(Date.now()));
      else localStorage.removeItem(RAID_MARKER);
    } catch { /* storage unavailable: nothing to report later */ }
  }
  /** After a reload: say once that the previous live raid was abandoned. */
  checkAbandonedRaid() {
    let was = false;
    try {
      was = localStorage.getItem(RAID_MARKER) !== null;
      if (was) localStorage.removeItem(RAID_MARKER);
    } catch { return; }
    if (was && !this.raid) this.toast('Your last raid was abandoned when the page closed. It earned nothing.', 'bad');
  }
  /**
   * Leave the raid screen. During a live attack this first asks "Abandon this raid?";
   * confirming surrenders, and the result dialog then offers the single exit.
   */
  exitRaid() {
    const live = this.raid;
    if (live && live.phase === 'attack' && !live.replay) return this.askConfirm('back');
    if (live && live.phase === 'scout') this.markRaid(false);
    const ctx = this.raid?.ctx;
    this.raid = null;
    this.go(
      this.sandbox ? 'editor'
        : ctx?.kind === 'campaign' ? 'map'
        : ctx?.kind === 'range' ? 'editor'
        : ctx?.kind === 'saved' && ctx.from === 'log' ? 'log'
        : 'home',
    );
  }
  /** Pay out a finished campaign raid: first-time stars pay in full, repeats pay a little. */
  private award(r: RaidSession) {
    if (r.ctx.kind !== 'campaign' || r.replay || !r.result || this.sandbox) return;
    const net = findNetwork((r.ctx as { key: string }).key)!;
    const p = this.profile;
    const stars = r.result.stars.count;
    const prevBest = p.best[net.key] ?? 0;
    const per = coreDef(net.core).starCredits;
    const fresh = Math.max(0, stars - prevBest);
    const firstThreeStar = stars === 3 && !Object.values(p.best).some((b) => b >= 3);
    const bonus = firstThreeStar ? FIRST_THREE_STAR_BONUS : 0;
    const credits = fresh * per + Math.floor(((stars - fresh) * per * REPEAT_STAR_PCT) / 100) + bonus;
    p.best[net.key] = Math.max(prevBest, stars);
    p.credits += credits;
    p.raidsPlayed++;
    r.reward = { stars, prevBest, credits, firstClear: prevBest === 0 && stars > 0, firstThreeStar, bonus };
    this.persist();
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
      this.toast(`No ${PAYLOAD_NAME[r.payload]} left: pick another attack in the army bar`, 'bad', r.payload);
      return;
    }
    // Dead-end door and this payload finds no target from it (Amplifiers): it would hold there forever.
    // Pings and SYN Floods sent there attack the door itself, so they go.
    if (wouldHold(r.sim, border, r.payload)) {
      if (this.refusalGate(`nowayin${border}`, performance.now())) this.toast(noWayInText(r.setup.layout, r.sim, border, r.payload), 'bad', r.payload);
      return;
    }
    for (let i = 0; i < n; i++) r.inputs.push({ tick: r.sim.tick, kind: 'deploy', payload: r.payload, border });
    // Spent the last of this attack: select the next card that still has squads (army bar order).
    if (this.armyLeft(r.payload) <= 0) r.payload = nextWithSquads(r.payload, (k) => (r.setup.army[k] ?? 0) > 0 && this.armyLeft(k) > 0);
    this.changed();
  }
  /** Op charges still castable (sim count minus casts queued for the next tick). */
  opsLeft(op: OpKind): number {
    const r = this.raid;
    if (!r) return 0;
    const queued = r.inputs.filter((i) => i.kind === 'cast' && i.tick >= r.sim.tick && i.op === op).length;
    return r.sim.opsLeft[op] - queued;
  }
  /** Arm an Op (or disarm it with null): the next click on the board casts it. */
  armOp(op: OpKind | null) {
    const r = this.raid;
    if (!r || r.replay || r.phase === 'ended') return;
    r.op = op && this.opsLeft(op) > 0 ? op : null;
    if (r.op) r.traceroute.armed = false;
    this.changed();
  }
  /**
   * Cast the armed Op at a point (milli-tiles, for Port Scan and DNS Amp Burst) or on a link (LSA
   * Injection, with the chosen cost). Returns false, and says why, when the sim would refuse it.
   */
  cast(target: { x: number; y: number } | { link: number }): boolean {
    const r = this.raid;
    if (!r || r.replay || r.phase !== 'attack' || !r.op) return false;
    const op = r.op;
    if (this.opsLeft(op) <= 0) return false;
    if (op === 'lsa') {
      if (!('link' in target)) return false;
      const li = r.sim.world.linkIdx.get(target.link);
      const L = li === undefined ? null : r.sim.world.links[li];
      if (!L || !r.sim.nodes[L.a].alive || !r.sim.nodes[L.b].alive) {
        this.toast('LSA Injection needs a cable with both ends standing', 'bad');
        return false;
      }
      r.inputs.push({ tick: r.sim.tick, kind: 'cast', op, link: target.link, cost: r.lsaCost });
    } else {
      if (!('x' in target)) return false;
      const x = Math.round(target.x);
      const y = Math.round(target.y);
      if (op === 'dnsamp' && !dnsReflectorNear(r.sim, x, y)) {
        this.toast('DNS Amp Burst needs a live DNS Server within 3 tiles to bounce off', 'bad');
        return false;
      }
      r.inputs.push({ tick: r.sim.tick, kind: 'cast', op, x, y });
    }
    if (this.opsLeft(op) <= 0) r.op = null;
    this.changed();
    return true;
  }
  surrender() {
    const r = this.raid;
    if (!r || r.replay || r.phase !== 'attack') return;
    if (r.inputs.some((i) => i.kind === 'surrender')) return;
    r.inputs.push({ tick: r.sim.tick, kind: 'surrender' });
    // A paused raid would never reach the surrender tick.
    r.paused = false;
    r.confirm = null;
    this.changed();
  }
  /** Open the End-raid / Back confirm (result is kept and scored), pausing while it is up. */
  askConfirm(why: 'back' | 'end') {
    const r = this.raid;
    if (!r || r.replay || r.phase !== 'attack' || r.confirm) return;
    r.confirm = { why, wasPaused: r.paused };
    r.paused = true;
    this.changed();
  }
  cancelConfirm() {
    const r = this.raid;
    if (!r?.confirm) return;
    r.paused = r.confirm.wasPaused;
    r.confirm = null;
    this.changed();
  }
  /** Arm (or disarm) Traceroute; arming clears the previous border's scout preview. */
  toggleTraceroute() {
    const r = this.raid;
    if (!r || r.replay || r.traceroute.used || r.phase === 'ended') return;
    r.traceroute.armed = !r.traceroute.armed;
    if (r.traceroute.armed) r.preview = null;
    this.changed();
  }
  runTraceroute(border: number) {
    const r = this.raid!;
    if (r.traceroute.used) return;
    // The trace follows the payload you have selected (one picker, not two).
    r.traceroute.profile = PAYLOAD_PROFILE[r.payload];
    const path = previewProfile(r.sim, border, r.traceroute.profile);
    r.traceroute.used = true;
    r.traceroute.armed = false;
    r.traceroute.path = path;
    r.traceroute.border = border;
    r.preview = null;
    const fws = new Set(path.firewalls);
    for (const t of path.targetNodes) if (r.sim.world.kind[r.sim.world.idx.get(t)!] === 'firewall') fws.add(t);
    for (const f of fws) r.traceroute.revealed.add(f);
    this.toast(tracerouteText(r.setup.layout, r.traceroute.profile, fws), 'info');
  }
  raidPreview(border: number) {
    const r = this.raid!;
    // Only the payloads in this army; the three M0 profiles if it is somehow empty.
    const have = PAYLOAD_KINDS.filter((k) => (r.setup.army[k] ?? 0) > 0).map((k) => PAYLOAD_PROFILE[k]);
    r.preview = { border, paths: previewPaths(r.sim, border, have.length ? ALL_PROFILES.filter((p) => have.includes(p)) : PREVIEW_PROFILES) };
    this.changed();
  }
  /** Raid feedback toast: debounced per key, and an identical toast already showing is refreshed, not stacked. */
  private raidToast(r: RaidSession, key: string, text: string, tone: Toast['tone'], now: number, icon?: Toast['icon']) {
    if (!r.gate.allow(key, now)) return;
    this.toasts = mergeToast(this.toasts, { id: this.toastId++, text, tone, at: now, ...(icon ? { icon } : {}) });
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
    fxBus.emit(s, s.events, s.tick - 1, performance.now());
    this.handleEvents(r, s.events);
    if (s.ended) {
      r.phase = 'ended';
      r.result = raidResult(s);
      r.acc = 0;
      r.confirm = null;
      r.preview = null;
      r.traceroute.armed = false;
      if (!r.replay) this.markRaid(false);
      this.award(r);
      if (!r.replay && (r.ctx.kind === 'campaign' || r.ctx.kind === 'range')) {
        const net = r.ctx.kind === 'campaign' ? findNetwork((r.ctx as { key: string }).key) : null;
        recordBattle({
          id: `${Date.now()}-${r.ctx.kind}`, at: Date.now(), role: r.ctx.kind === 'campaign' ? 'attack' : 'test',
          opponent: net ? `${net.num}. ${net.name}` : 'Your network', title: net?.name ?? 'Test attack',
          replay: this.replayFile(r), credits: r.reward?.credits,
        });
      }
    }
    this.changed();
  }
  private handleEvents(r: RaidSession, events: SimEvent[]) {
    const s = r.sim;
    const layout = r.setup.layout;
    const now = performance.now();
    const have = PAYLOAD_KINDS.filter((k) => (r.setup.army[k] ?? 0) > 0);
    for (const e of events) {
      // One squad saturating copper, or squads a second apart, is normal pacing: stay quiet.
      // Only squads clumped onto one entry cable that then saturates toast (OverlapDetector).
      const jam = r.jam.push(s.tick, e);
      if (jam) this.raidToast(r, `jam${jam.link}`, jamText(layout, jam.link), 'bad', now, 'ping');
      switch (e.t) {
        case 'spawn':
          r.unitKind.set(e.unit, e.kind);
          break;
        case 'unitDied': {
          const kind = r.unitKind.get(e.unit);
          r.unitKind.delete(e.unit);
          if (e.by === 'drop' || !kind) break;
          const key = `${e.by}:${kind}`;
          const prev = r.defKills.get(key) ?? 0;
          r.defKills.set(key, prev + 1);
          const m = defenseMilestone(prev, prev + 1);
          if (m !== null) {
            // The milestone says who is stopping you; the advice says what to do about it.
            const defKind = layout.nodes.find((n) => n.id === e.by)?.kind;
            const text = defenseToastText(layout, e.by, m, UNIT_NAME[kind][m === 1 ? 0 : 1]) + '.' + defenseAdvice(defKind, kind, have);
            this.raidToast(r, `def${e.by}`, text, 'info', now, kind);
          }
          break;
        }
        case 'shot':
          r.shots.push({ from: s.world.idx.get(e.from)!, unit: e.unit, until: now + 120 });
          break;
        case 'routingChanged':
          this.raidToast(r, 'routing', e.links.length === 1
            ? `Routing changed around the ${cableName(layout, e.links[0])}`
            : `Routing changed around ${e.links.length} cables`, 'info', now);
          // The traceroute line follows live routing instead of going stale.
          if (r.traceroute.path && r.traceroute.border !== null) r.traceroute.path = previewProfile(s, r.traceroute.border, r.traceroute.profile);
          break;
        case 'breach':
          this.raidToast(r, `breach${e.node}`, `${nodeName(layout, e.node)} cut off: went dark`, 'bad', now);
          break;
        case 'nodeDestroyed':
          this.raidToast(r, `destroyed${e.node}`, `${nodeName(layout, e.node)} destroyed`, 'bad', now);
          break;
        case 'fwOverload': {
          // One toast per swamped gate. A fail-closed one shares its key with the "nothing passes"
          // feedback toast, so the two never stack; a fail-open one says the swarm walks through.
          const closed = layout.nodes.find((n) => n.id === e.node)?.firewall?.failMode !== 'open';
          if (closed) this.raidToast(r, `closed${e.node}`, `${nodeName(layout, e.node)} swamped: it fails closed, so nothing passes and what's behind it is cut off`, 'info', now);
          else this.raidToast(r, `fw${e.node}`, `${nodeName(layout, e.node)} swamped: it fails open, so your squads walk through uninspected`, 'good', now);
          break;
        }
        case 'fwReveal':
          r.traceroute.revealed.add(e.node);
          break;
        case 'star':
          this.toast(e.which === 'sev1' ? '★ Everything dark' : e.which === 'sev2' ? '★ The NOC went dark' : '★ 50% outage reached', 'star');
          break;
        case 'cast':
          this.raidToast(r, `cast${e.op}${s.tick}`, castText(layout, e), 'info', now, e.op);
          if (r.traceroute.path && r.traceroute.border !== null && e.op === 'lsa') r.traceroute.path = previewProfile(s, r.traceroute.border, r.traceroute.profile);
          break;
        case 'opEnd':
          if (e.op === 'lsa' && e.link !== undefined) this.raidToast(r, `lsaEnd${e.link}`, `LSA Injection wore off: the ${cableName(layout, e.link)} is back to its own cost`, 'info', now, 'lsa');
          break;
        case 'end':
          this.toast(`Raid over (${e.reason})`, 'info');
          break;
      }
    }
    // Once a tick: why squads are stuck at a gate, and what a Slowloris or Frag Storm just did
    // (each said once a raid; RaidFeedback keeps the record).
    let fb = raidFeedback.get(r);
    if (!fb) raidFeedback.set(r, (fb = new RaidFeedback(layout)));
    for (const t of fb.scan(s, have)) this.raidToast(r, t.key, t.text, t.tone, now, t.icon);
    r.shots = r.shots.filter((x) => x.until > now);
  }

  // ------------------------------------------------------------ replays
  saveCurrentReplay() {
    const r = this.raid;
    if (!r || !r.result) return;
    const file = this.replayFile(r);
    saveReplay(file);
    this.toast('Replay saved', 'good');
    return file;
  }
  private replayFile(r: RaidSession): ReplayFile {
    return {
      kind: 'peeringwar-replay',
      simVersion: SIM_VERSION,
      balanceVersion: BAL.version,
      setup: r.setup,
      inputs: r.inputs.filter((i) => i.tick < r.sim.tick),
      ticks: r.sim.tick,
      savedAt: new Date().toISOString(),
      summary: `${r.result!.stars.count}★ ${(r.result!.outageBp / 100).toFixed(0)}% on ${r.ctx.kind === 'campaign' ? findNetwork((r.ctx as { key: string }).key)?.name : this.ed.name}`,
    };
  }
  openReplay(file: ReplayFile, ctx: RaidCtx = { kind: 'saved' }) {
    const balNote = balanceVersionNote(file.balanceVersion, BAL.version);
    if (balNote) this.toast(balNote, 'bad');
    const simNote = simVersionNote(file.simVersion, SIM_VERSION);
    if (simNote) this.toast(simNote, simNote === EARLIER_VERSION_NOTE ? 'info' : 'bad');
    const byTick = new Map<number, Input[]>();
    for (const i of file.inputs) byTick.set(i.tick, [...(byTick.get(i.tick) ?? []), i]);
    this.raid = this.newSession(file.setup, { file, byTick, totalTicks: file.ticks }, ctx);
    this.go('raid');
  }
  /** Re-simulate the replay from tick 0 up to `tick` (cheap: < 100 ms for a whole raid). */
  seekReplay(tick: number) {
    const r = this.raid;
    if (!r || !r.replay) return;
    const replay = r.replay;
    const fresh = this.newSession(r.setup, replay, r.ctx);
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
    else this.startRaid(r.setup.army, r.ctx, r.setup.ops);
  }
}

/** Per raid session: which "why is this happening" toasts were already said (handleEvents). */
const raidFeedback = new WeakMap<RaidSession, RaidFeedback>();

/** A live (alive, not dark) DNS Server within DNS Amp Burst's reflector range of (x, y) milli-tiles. */
export function dnsReflectorNear(sim: SimState, x: number, y: number): boolean {
  const w = sim.world;
  const r = BAL.ops.dnsamp.reflectorRange;
  for (let i = 0; i < w.n; i++) {
    if (w.kind[i] !== 'dns' || !sim.nodes[i].alive || sim.nodes[i].breached) continue;
    const dx = w.cx[i] - x;
    const dy = w.cy[i] - y;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/** Toast for a cast Op. */
export function castText(layout: Layout, e: Extract<SimEvent, { t: 'cast' }>): string {
  if (e.op === 'lsa') return `LSA Injection: the ${e.link !== undefined ? cableName(layout, e.link) : 'cable'} now costs ${e.cost} for 12 s. Routing redrew`;
  if (e.op === 'dnsamp') return 'DNS Amp Burst: reflected off their DNS. Nearby cables jammed for 6 s';
  return 'Port Scan: gate rules within 7 tiles are revealed';
}

export function housingOf(army: Partial<Record<PayloadKind, number>>) {
  return armyHousing(army, BAL);
}

export const game = new Game();
