import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { NODE_KINDS, type PayloadKind } from '@peeringwar/sim';
import { game } from '../game';
import { Stage } from '../renderer';
import { ArmyBuilder, EditorLeft, EditorRight } from './EditorPanels';
import { RaidHud, Toasts } from './RaidPanels';

export function App() {
  useSyncExternalStore(game.subscribe, game.getVersion);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [army, setArmy] = useState(false);
  const [help, setHelp] = useState(() => !localStorage.getItem('pw.helpSeen'));

  useEffect(() => {
    const st = new Stage(game);
    stage.current = st;
    st.mount(host.current!);
    // Dev-only handle for debugging and scripted smoke tests.
    if (import.meta.env.DEV) (window as unknown as { __pw: unknown }).__pw = { game, stage: st };
    return () => st.destroy();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === '?') return setHelp((h) => !h);
      if (e.key === 'Home' || e.key === '0') return stage.current?.fit();
      if (game.mode === 'editor') editorKey(e, mod, () => setArmy(true));
      else raidKey(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`app mode-${game.mode}`}>
      <header>
        <div className="brand">PEERING WAR <span>M0 prototype</span></div>
        <div className="title">{game.mode === 'editor' ? `Editing: ${game.ed.name}` : game.raid?.replay ? 'Replay' : `Raid on: ${game.ed.name}`}</div>
        <button className="ghost" onClick={() => setHelp(true)}>Help <kbd>?</kbd></button>
      </header>
      <main>
        {game.mode === 'editor' && <EditorLeft />}
        <div className="stage" ref={host} />
        {game.mode === 'editor' && <EditorRight onAttack={() => setArmy(true)} />}
        {game.mode === 'raid' && game.raid && <RaidHud />}
        <Toasts />
      </main>
      {army && <ArmyBuilder onClose={() => setArmy(false)} />}
      {help && <Help onClose={() => { localStorage.setItem('pw.helpSeen', '1'); setHelp(false); }} />}
    </div>
  );
}

function editorKey(e: KeyboardEvent, mod: boolean, openArmy: () => void) {
  const ed = game.ed;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return e.shiftKey ? game.redo() : game.undo();
  }
  if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault();
    return game.saveLayout(ed.name || 'Untitled');
  }
  if (mod) return;
  const sel = ed.selected;
  switch (e.key) {
    case 'Escape':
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
    case 'Tab':
      e.preventDefault();
      ed.tier = ed.tier === 'copper' ? 'fiber' : 'copper';
      break;
    case 'Delete':
    case 'Backspace':
      return game.deleteSelection();
    case '[':
    case ']':
    case '{':
    case '}': {
      if (sel?.type !== 'link') return;
      const l = game.link(sel.id)!;
      const step = (e.shiftKey ? 10 : 1) * (e.key === '[' || e.key === '{' ? -1 : 1);
      return game.setLinkCost(l.id, l.cost + step);
    }
    case 'r':
    case 'R':
      return game.togglePreview();
    case 'Enter':
      if (!game.hasErrors) openArmy();
      return;
    default: {
      const n = Number(e.key);
      if (n >= 1 && n <= NODE_KINDS.length) ed.tool = { t: 'place', kind: NODE_KINDS[n - 1] };
      else return;
    }
  }
  game.changed();
}

function raidKey(e: KeyboardEvent) {
  const r = game.raid;
  if (!r) return;
  const pay: Record<string, PayloadKind> = { '1': 'ping', '2': 'syn', '3': 'amp' };
  if (pay[e.key]) r.payload = pay[e.key];
  else if (e.key === ' ') {
    e.preventDefault();
    if (r.phase === 'attack') r.paused = !r.paused;
  } else if (e.key === 'f' || e.key === 'F') r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1;
  else if ((e.key === 't' || e.key === 'T') && !r.traceroute.used && !r.replay) r.traceroute.armed = !r.traceroute.armed;
  else if (e.key === 'Enter' && r.phase === 'scout') game.beginAttack();
  else if (e.key === 'Escape') {
    if (r.traceroute.armed) r.traceroute.armed = false;
    else if (r.phase === 'ended') return game.exitRaid();
  } else return;
  game.changed();
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal help" onClick={(e) => e.stopPropagation()}>
        <h2>Peering War — M0 prototype</h2>
        <p><b>The core rule:</b> attack traffic follows the <em>defender’s</em> routing table. Your OSPF link costs are your maze; redundancy is your armor.</p>
        <ul>
          <li><b>Ping Flood</b> swarms hit the nearest service (not routers or firewalls). <b>SYN Floods</b> break firewalls. <b>Amplifiers</b> park on single-point-of-failure links and flood them.</li>
          <li>A building is <b>offline</b> if it’s destroyed, or if it spends <b>10 s in total</b> unable to reach any Border Router (an SLA breach). Hubs also need a DNS Server online.</li>
          <li>Routing takes <b>2 s to reconverge</b> after a link goes down or comes back.</li>
          <li><b>SEV-3</b> = 50% outage · <b>SEV-2</b> = NOC offline · <b>SEV-1</b> = 100% outage.</li>
        </ul>
        <div className="cols">
          <div>
            <h4>Editor</h4>
            <p className="small">
              <kbd>1</kbd>–<kbd>9</kbd> place buildings · <kbd>L</kbd> link tool · <kbd>Tab</kbd> copper/fiber · <kbd>[</kbd> <kbd>]</kbd> link cost (Shift ×10) · <kbd>R</kbd> Route Preview · <kbd>Del</kbd> delete · <kbd>Ctrl/⌘+Z</kbd> undo · <kbd>Ctrl/⌘+S</kbd> save · <kbd>Enter</kbd> attack
            </p>
          </div>
          <div>
            <h4>Raid</h4>
            <p className="small">
              Click a Border Router to deploy (Shift = 5) · <kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> payload · <kbd>T</kbd> Traceroute · <kbd>Space</kbd> pause · <kbd>F</kbd> speed · <kbd>Enter</kbd> begin attack
            </p>
          </div>
        </div>
        <p className="small muted">Right/middle-drag to pan · wheel to zoom · <kbd>0</kbd> re-fit the view.</p>
        <div className="row end"><button className="primary" onClick={onClose}>Got it</button></div>
      </div>
    </div>
  );
}
