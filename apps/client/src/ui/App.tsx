import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type Layout, type PayloadKind, type ValidationIssue, validateLayout } from '@peeringwar/sim';
import { BAL, game, type RaidCtx } from '../game';
import { totalStars } from '../progress';
import { Stage } from '../renderer';
import { ArmyBuilder } from './ArmyBuilder';
import { EditorLeft, EditorRight } from './EditorPanels';
import { Home } from './Home';
import { Landing } from './Landing';
import { MapScreen } from './MapScreen';
import { RaidHud, Toasts } from './RaidHud';
import { Reveal } from './Reveal';
import { Help } from './Help';
import { BattleLog } from './BattleLog';
import { ContextMenu } from './ContextMenu';
import { focusScreen, isModalOpen } from './modal';
import { boardSummary } from './BoardA11y';

export function App() {
  useSyncExternalStore(game.subscribe, game.getVersion);
  // On every screen change, move focus to the new screen's h1 (or main). Child effects
  // (e.g. a dialog opening with the screen) run first, so focusScreen() sees open modals.
  useEffect(() => {
    if (!game.reveal) focusScreen();
  }, [game.screen]);
  if (game.screen === 'landing') return <Landing />;
  return <GameShell />;
}

function GameShell() {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [attack, setAttack] = useState<RaidCtx | null>(null);
  const [help, setHelp] = useState(() => !localStorage.getItem('pw.helpSeen') && game.sandbox);

  useEffect(() => {
    const st = new Stage(game);
    stage.current = st;
    // The board is an image with a text summary (B11); its label is kept current below.
    void st.mount(host.current!).then(() => {
      const c = host.current?.querySelector('canvas');
      if (!c) return;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', currentBoardLabel());
    });
    // Dev-only handle for debugging and scripted smoke tests.
    if (import.meta.env.DEV) (window as unknown as { __pw: unknown }).__pw = { game, stage: st };
    return () => st.destroy();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      // Now that Tab reaches controls (A1): Enter/Space activate the focused control, not a screen shortcut.
      if ((tag === 'BUTTON' || tag === 'A') && (e.key === 'Enter' || e.key === ' ')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === '?') return setHelp((h) => !h);
      // A dialog is open: screen shortcuts are suspended. Escape/Tab are handled by the modal manager.
      if (isModalOpen() || game.reveal) return;
      if (e.key === 'Home' || e.key === '0') return stage.current?.fit();
      if (game.screen === 'editor') editorKey(e, mod, () => setAttack({ kind: 'range' }));
      else if (game.screen === 'raid') raidKey(e);
      else if ((game.screen === 'map' || game.screen === 'log') && e.key === 'Escape') game.go('home');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Runs on each game.changed() render (not per frame); setAttribute only when the text changes.
  useEffect(() => {
    const c = host.current?.querySelector('canvas');
    if (!c) return;
    const label = currentBoardLabel();
    if (c.getAttribute('aria-label') !== label) c.setAttribute('aria-label', label);
  });

  const s = game.screen;
  return (
    <div className={`app screen-${s}`}>
      <TopBar onHelp={() => setHelp(true)} />
      <main tabIndex={-1}>
        {s === 'editor' && <EditorLeft />}
        <div className="stage" ref={host} />
        {s === 'editor' && <EditorRight onAttack={() => setAttack({ kind: 'range' })} />}
        {s === 'home' && <Home onAttack={(ctx) => setAttack(ctx)} />}
        {s === 'map' && <MapScreen onAttack={(ctx) => setAttack(ctx)} />}
        {s === 'log' && <BattleLog />}
        {s === 'raid' && game.raid && <RaidHud />}
        <Toasts />
      </main>
      {s === 'editor' && game.ed.menu && <ContextMenu />}
      {attack && <ArmyBuilder ctx={attack} onClose={() => setAttack(null)} />}
      {game.reveal && <Reveal />}
      {help && <Help onClose={() => { localStorage.setItem('pw.helpSeen', '1'); setHelp(false); }} />}
    </div>
  );
}

// A raid's layout is fixed for the raid, so its validation (weak cables) is computed once.
let raidIssues: { layout: Layout; issues: ValidationIssue[] } | null = null;

/** The board canvas's accessible name for the current screen. */
function currentBoardLabel(): string {
  const r = game.mode === 'raid' ? game.raid : null;
  if (!r) return boardSummary(game.ed.layout, game.ed.issues, null, game.screen === 'editor' ? 'Network being edited' : 'Your network');
  const layout = r.setup.layout;
  if (raidIssues?.layout !== layout) raidIssues = { layout, issues: validateLayout(layout, BAL) };
  const dark = r.sim.nodes.filter((n) => !n.alive || n.breached).length;
  return boardSummary(layout, raidIssues.issues, { dark, pct: r.sim.outageBp / 100 }, r.replay ? 'Replay of the defending network' : 'Defending network');
}

function TopBar({ onHelp }: { onHelp: () => void }) {
  const s = game.screen;
  const p = game.profile;
  const title = s === 'editor' ? (game.sandbox ? `Sandbox · ${game.ed.name}` : 'Editing your network') : s === 'map' ? 'The Map' : s === 'log' ? 'Battle log' : null;
  return (
    <header className="topbar">
      <button className="mark" onClick={() => game.go('landing')} aria-label="Peering War: back to the front page"><i />Peering War</button>
      {title && <span className="crumb">{title}</span>}
      <div className="spacer" />
      {!game.sandbox && s !== 'raid' && (
        <>
          <span className="chip" title="Credits: spend on Core upgrades and building levels">₵ {p.credits.toLocaleString()} <small>credits</small></span>
          <span className="chip" title="Best stars across the Map"><b className="star">★</b> {totalStars(p)} <small>stars</small></span>
        </>
      )}
      {s === 'home' && !game.sandbox && <RevenueChip />}
      {s === 'editor' && !game.sandbox && <button className="btn primary sm" onClick={() => game.go('home')}>Done</button>}
      <button className="round" onClick={onHelp} aria-label="Help and controls">?</button>
    </header>
  );
}

/** Uptime revenue waiting to be collected. It ticks up while you watch. */
function RevenueChip() {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => { game.accrueRevenue(); tick((x) => x + 1); }, 5000);
    return () => clearInterval(t);
  }, []);
  const pending = Math.floor(game.profile.revenue.pending);
  const cap = game.storage;
  const rate = game.incomeRate;
  const full = pending >= cap;
  return (
    <button className={`chip revenue ${full ? 'full' : ''}`} disabled={pending <= 0} onClick={() => game.collectRevenue()}
      title={rate > 0 ? `Uptime revenue: +₵${rate}/h from your buildings. Storage holds ₵${cap}; Credit Vaults hold more.` : 'No revenue while your network has problems. Fix them in the editor.'}>
      <i className="rev-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * game.profile.revenue.pending) / cap)}%` }} /></i>
      {pending > 0 ? <>Collect ₵{pending}</> : rate > 0 ? <>+₵{rate}/h</> : <>No revenue</>}
      <small>{full ? 'full' : `of ${cap}`}</small>
    </button>
  );
}

function editorKey(e: KeyboardEvent, mod: boolean, openArmy: () => void) {
  const ed = game.ed;
  const f = game.features;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return e.shiftKey ? game.redo() : game.undo();
  }
  if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (game.sandbox) game.saveLayout(ed.name || 'Untitled');
    else game.toast('Your network saves automatically', 'good');
    return;
  }
  if (mod) return;
  const sel = ed.selected;
  switch (e.key) {
    case 'Escape':
      if (ed.tool.t === 'select' && !ed.selected && !game.sandbox) return game.go('home');
      ed.tool = { t: 'select' };
      ed.linkFrom = null;
      break;
    case 'l':
    case 'L':
      ed.tool = { t: 'link' };
      ed.linkFrom = sel?.type === 'node' ? sel.id : null;
      break;
    case 'v':
    case 'V':
      ed.tool = { t: 'select' };
      break;
    // Tab is left alone so it moves focus (playtest A1); the cable tier toggle is T.
    case 't':
    case 'T':
      if (!f.fiber) return;
      ed.tier = ed.tier === 'copper' ? 'fiber' : 'copper';
      break;
    case 'Delete':
    case 'Backspace':
      return game.deleteSelection();
    case '[':
    case ']':
    case '{':
    case '}': {
      if (sel?.type !== 'link' || !f.costs) return;
      const l = game.link(sel.id)!;
      const step = (e.shiftKey ? 10 : 1) * (e.key === '[' || e.key === '{' ? -1 : 1);
      return game.setLinkCost(l.id, l.cost + step);
    }
    case 'r':
    case 'R':
      if (f.preview) game.togglePreview();
      return;
    case 'Enter':
      if (!game.hasErrors) openArmy();
      return;
    default: {
      const kinds = game.placeableKinds();
      const n = Number(e.key);
      if (n >= 1 && n <= kinds.length) ed.tool = { t: 'place', kind: kinds[n - 1] };
      else return;
    }
  }
  game.changed();
}

function raidKey(e: KeyboardEvent) {
  const r = game.raid;
  if (!r) return;
  const pay: Record<string, PayloadKind> = { '1': 'ping', '2': 'syn', '3': 'amp' };
  if (pay[e.key] && (r.setup.army[pay[e.key]] ?? 0) > 0) r.payload = pay[e.key];
  else if (e.key === ' ') {
    e.preventDefault();
    if (r.phase === 'attack') r.paused = !r.paused;
  } else if (e.key === 'f' || e.key === 'F') r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1;
  else if ((e.key === 't' || e.key === 'T') && game.features.traceroute) return game.toggleTraceroute();
  else if (e.key === 'Enter' && r.phase === 'scout') game.beginAttack();
  else if (e.key === 'Escape') {
    if (r.traceroute.armed) r.traceroute.armed = false;
    else if (r.phase === 'ended') return game.exitRaid();
  } else return;
  game.changed();
}
