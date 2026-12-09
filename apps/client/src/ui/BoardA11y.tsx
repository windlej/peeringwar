/**
 * Accessibility for the network board (playtest A1/B11): a text summary for the canvas's
 * accessible name, and a DOM list of Border Routers so a raid can be played by keyboard.
 * The pure helpers take no game state, so they are unit-tested directly
 * (apps/client/test/boardA11y.test.ts); the component receives the game as a prop.
 */
import type { KeyboardEvent, MouseEvent } from 'react';
import type { Layout, NodeKind, SimState, ValidationIssue } from '@peeringwar/sim';
import type { Game } from '../game';
import { cableName, nodeName } from '../raidToasts';
import { borderAction, borderTag, deadEndText, noWayInText, wouldHold } from '../raidControls';
import { linkLoad } from '../combatView';
import { PAYLOAD_META } from '../payloads';
import { ATTACK_TINT, AttackIcon } from './AttackIcon';

const PLURAL: Record<NodeKind, [string, string]> = {
  noc: ['NOC', 'NOCs'],
  border: ['Border Router', 'Border Routers'],
  router: ['Router', 'Routers'],
  firewall: ['Firewall', 'Firewalls'],
  ids: ['IDS Sensor', 'IDS Sensors'],
  ratelimiter: ['Rate Limiter', 'Rate Limiters'],
  hub: ['Customer Hub', 'Customer Hubs'],
  vault: ['Credit Vault', 'Credit Vaults'],
  dns: ['DNS Server', 'DNS Servers'],
};
const ORDER: NodeKind[] = ['noc', 'border', 'router', 'firewall', 'ids', 'ratelimiter', 'hub', 'vault', 'dns'];
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Raid state for the summary: buildings offline and the outage percentage. */
export interface BoardOutage {
  dark: number;
  pct: number;
}

/**
 * One-sentence-per-fact description of the board, used as the canvas's aria-label:
 * "Your network: 7 buildings (1 NOC, 2 Border Routers, …), 6 cables. 2 weak cables have no backup path."
 */
export function boardSummary(layout: Layout, issues: readonly ValidationIssue[], outage: BoardOutage | null, title = 'Your network'): string {
  const byKind = new Map<NodeKind, number>();
  for (const n of layout.nodes) byKind.set(n.kind, (byKind.get(n.kind) ?? 0) + 1);
  const kinds = ORDER.filter((k) => byKind.has(k)).map((k) => count(byKind.get(k)!, ...PLURAL[k]));
  const total = layout.nodes.length;
  let s = `${title}: ${count(total, 'building', 'buildings')}${kinds.length ? ` (${kinds.join(', ')})` : ''}, ${count(layout.links.length, 'cable', 'cables')}.`;
  if (outage) s += ` ${outage.dark} of ${total} dark, ${Math.round(outage.pct)}% of the network dark.`;
  const weak = new Set(issues.filter((i) => i.code === 'spof').flatMap((i) => i.links ?? [])).size;
  if (weak > 0) s += ` ${weak === 1 ? '1 weak cable has' : `${weak} weak cables have`} no backup path.`;
  const errors = issues.filter((i) => i.severity === 'error').length;
  if (errors > 0) s += ` ${count(errors, 'problem', 'problems')} to fix.`;
  return s;
}

export interface BorderEntry {
  id: number;
  /** Same name the raid toasts and Route Preview legend use: "Border Router 2". */
  name: string;
  /** Where it sits relative to the NOC, so sighted keyboard users can match it to the board. */
  side: string;
}

/** Border Routers in reading order (left to right, then top to bottom). */
export function borderList(layout: Layout): BorderEntry[] {
  const noc = layout.nodes.find((n) => n.kind === 'noc');
  const borders = layout.nodes.filter((n) => n.kind === 'border').sort((a, b) => a.x - b.x || a.y - b.y || a.id - b.id);
  return borders.map((n) => ({ id: n.id, name: nodeName(layout, n.id), side: noc ? sideOf(n.x - noc.x, n.y - noc.y) : '' }));
}

export interface CableStress {
  id: number;
  /** "NOC–Router 3 cable: jammed, drops in 2s" */
  text: string;
}

/**
 * Cables under stress, for the keyboard/screen-reader board list: jammed (with the seconds until
 * routing drops it), down (and when it comes back), or busy (at least half full). Most urgent first.
 */
export function stressedCables(s: SimState, layout: Layout): CableStress[] {
  const w = s.world;
  const out: (CableStress & { urgency: number })[] = [];
  for (let l = 0; l < w.links.length; l++) {
    const ll = linkLoad(s, l);
    if (ll.dead) continue;
    let state: string | null = null;
    let urgency = 100;
    if (ll.saturated && ll.secsUntilDown !== null) {
      state = `jammed, drops in ${ll.secsUntilDown}s`;
      urgency = ll.secsUntilDown;
    } else if (ll.saturated && ll.routingDown) {
      state = 'jammed, routing down';
      urgency = 20;
    } else if (ll.routingDown) {
      state = ll.secsUntilUp !== null ? `down, back in ${ll.secsUntilUp}s` : 'down';
      urgency = 30;
    } else if (ll.saturated) {
      state = 'jammed';
      urgency = 10;
    } else if (ll.ratio >= 0.5) {
      state = `busy, ${Math.round(ll.ratio * 100)}% full`;
      urgency = 200 - Math.round(ll.ratio * 100);
    }
    if (state) out.push({ id: w.links[l].id, text: `${cableName(layout, w.links[l].id)}: ${state}`, urgency });
  }
  out.sort((a, b) => a.urgency - b.urgency || a.id - b.id);
  return out.map(({ id, text }) => ({ id, text }));
}

function sideOf(dx: number, dy: number): string {
  const v = dy < -Math.abs(dx) / 2 ? 'top' : dy > Math.abs(dx) / 2 ? 'bottom' : '';
  const h = dx < -Math.abs(dy) / 2 ? 'left' : dx > Math.abs(dy) / 2 ? 'right' : '';
  return v && h ? `${v} ${h}` : v || h || 'centre';
}

/**
 * Keyboard-operable Border Router targets for a live raid. Activating one does exactly what
 * clicking that border on the canvas does (Stage.raidClick): run an armed Traceroute, send a
 * squad during the attack (Shift sends five), or show the scout Route Preview. The visible label
 * says which ("Send squad from Border Router 2" / "Preview Border Router 2"), so these read as the
 * deploy controls they are, not a screen-reader-only list.
 */
export function BorderList({ game }: { game: Game }) {
  const r = game.raid;
  if (!r || r.replay || r.phase === 'ended') return null;
  const layout = r.setup.layout;
  const activate = (id: number, shift: boolean) => {
    if (r.traceroute.armed) {
      game.runTraceroute(id);
      game.changed();
    } else if (r.phase === 'attack') game.deploy(id, shift ? 5 : 1);
    else game.raidPreview(id);
  };
  const onKey = (id: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    // Handle Enter here (with Shift for five) and keep it from the raid's global Enter shortcut.
    e.preventDefault();
    e.stopPropagation();
    activate(id, e.shiftKey);
  };
  const tracing = r.traceroute.armed;
  const attack = r.phase === 'attack';
  const sending = attack && !tracing;
  const left = attack ? game.armyLeft(r.payload) : 1;
  // Attack started but nothing sent yet: the border buttons glow so the next step is obvious.
  const waiting = sending && !r.sim.stats.deployedAny && !r.inputs.some((i) => i.kind === 'deploy');
  const group = tracing ? 'Trace from a Border Router' : attack ? `Send a ${PAYLOAD_META[r.payload].name} squad from a Border Router` : 'Preview a Border Router';
  const stress = attack ? stressedCables(r.sim, layout) : [];
  return (
    <>
      <div className={`border-list ${attack ? 'deploy' : 'preview'} ${waiting ? 'waiting' : ''}`} role="group" aria-label={group}
        style={{ ['--accent' as string]: ATTACK_TINT[r.payload] }}>
        {borderList(layout).map((b) => {
          // A Border Router is only ever offline by being destroyed; "dead end" = alive but everything behind it fell.
          // Only payloads that would hold there (Amplifiers) are refused; Pings and SYN Floods attack the door itself.
          const tag = borderTag(r.sim, b.id);
          const deadEnd = sending && tag === 'dead end';
          const gone = sending && tag === 'destroyed';
          const blocked = deadEnd && wouldHold(r.sim, b.id, r.payload);
          const live = sending && !tag && left > 0;
          const sel = r.phase === 'scout' && r.preview?.border === b.id;
          return (
            <button key={b.id} type="button"
              className={`btn tool sm border-btn ${sel ? 'on' : ''} ${live ? 'live' : ''} ${deadEnd || gone ? 'dead' : ''}`}
              aria-pressed={r.phase === 'scout' ? sel : undefined}
              aria-disabled={(sending && left <= 0) || blocked || gone ? true : undefined}
              onClick={(e: MouseEvent) => activate(b.id, e.shiftKey)} onKeyDown={onKey(b.id)}
              title={blocked ? noWayInText(layout, r.sim, b.id, r.payload) : deadEnd ? deadEndText(layout, b.id, r.payload) : sending ? 'Click or Enter sends a squad; Shift+click or Shift+Enter sends five' : undefined}>
              {sending && left > 0 && !gone && <AttackIcon kind={r.payload} size={14} variant="filled" className="border-kind" />}
              {borderAction(r.phase, tracing, b.name, left)}{b.side && !(sending && left <= 0) && <small> · {b.side}</small>}
              {tag && <small className={`border-tag ${tag === 'dead end' ? 'dead-end' : ''}`}>{tag}</small>}
            </button>
          );
        })}
      </div>
      {attack && (
        <ul className="sr-only" aria-label="Cables under stress">
          {stress.length === 0 ? <li>No cable is jammed, down or busy.</li> : stress.map((c) => <li key={c.id}>{c.text}</li>)}
        </ul>
      )}
    </>
  );
}
