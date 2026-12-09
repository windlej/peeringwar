import { useEffect, useRef } from 'react';
import { BAL, PAYLOAD_NAME, game } from '../game';
import { PAYLOAD_PROFILE, PROFILE_SHORT } from '../raidToasts';
import { abandonCopy, phaseBanner, type AbandonFacts } from '../raidControls';
import { opCards, payCards } from '../armyBar';
import { ArmyBar } from './ArmyBar';
import { AttackIcon } from './AttackIcon';
import { OutagePops, useTicking } from './OutagePops';
import { nodeStatus, starProgress } from '../combatView';
import { ScoutPanel } from './ScoutPanel';
import { AtRiskList, MapLegend, OutageGap, StarChecklist } from './CombatPanel';
import { useModal } from './modal';
import { BorderList } from './BoardA11y';
import { ResultPanel } from './RaidResult';
import { backLabel, fmt, raidTitle } from './raidShared';

/**
 * After "Begin attack", put keyboard focus on the first Border Router button: that is the next
 * thing to press, and the Begin attack button itself is gone.
 */
export function focusFirstBorder() {
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.hud .border-list .border-btn')?.focus());
}

export function RaidHud() {
  const r = game.raid!;
  const s = r.sim;
  const outage = s.outageBp / 100;
  const replay = !!r.replay;
  const ended = r.phase === 'ended';
  const scout = r.phase === 'scout';
  const attack = r.phase === 'attack';
  const trace = game.features.traceroute && !replay;
  const hasFirewall = r.setup.layout.nodes.some((n) => n.kind === 'firewall');
  const scoutTicks = r.scoutLeftMs / BAL.rules.tickMs;
  const cards = payCards(r.setup.army, (k) => (replay ? 0 : game.armyLeft(k)));
  const ops = opCards(r.setup.ops, (o) => game.opsLeft(o));
  const banner = phaseBanner({
    phase: r.phase, replay, paused: r.paused, tracing: r.traceroute.armed,
    autoStartIn: fmt(scoutTicks),
    totalLeft: cards.reduce((n, c) => n + c.left, 0),
    selectedLeft: replay ? 0 : Math.max(0, game.armyLeft(r.payload)), selectedName: PAYLOAD_NAME[r.payload],
    payloadKeys: cards.length,
  });
  const shownOutage = useTicking(outage);
  const keysHint = `${cards.length > 1 ? `1–${Math.min(9, cards.length)} or ←/→ picks an attack` : ''}${ops.length ? `${cards.length > 1 ? ' · ' : ''}${ops.map((c) => c.hotkey).join('/')} arms an Op, Esc cancels` : ''}`;
  const begin = () => { game.beginAttack(); game.changed(); focusFirstBorder(); };
  return (
    <div className="hud">
      <h1 className="sr-only">{replay ? 'Replay' : 'Raid'}: {raidTitle()}</h1>
      <div className="hud-top">
        <div className="hud-title">
          <span className="phase">{replay ? 'Replay' : scout ? 'Scouting' : attack ? (r.paused ? 'Paused' : 'Attack') : 'Over'}</span>
          <b>{raidTitle()}</b>
        </div>
        {scout
          ? <div className="timer scout-clock" role="timer"><span className="sr-only">Attack auto-starts in </span><span aria-hidden="true">Auto-start in </span>{fmt(scoutTicks)}</div>
          : <div className="timer" role="timer"><span className="sr-only">Time left </span>{fmt(BAL.rules.raidTicks - s.tick)}</div>}
        <div className="outage">
          <div className="outage-bar" aria-hidden="true">
            <div className="fill" style={{ width: `${outage}%` }} />
            <div className="mark" style={{ left: '50%' }} />
          </div>
          <span title="Outage is weighted by building size: the NOC and Border Routers count most."><b className="num">{Math.floor(Math.min(outage, shownOutage))}%</b> outage</span>
        </div>
        <StarChecklist />
        <OutageGap />
      </div>
      {!ended && (
        <aside className="hud-side" aria-label={scout ? 'Scouting report' : 'Battle report'}>
          {scout && <ScoutPanel />}
          {attack && <AtRiskList />}
          <MapLegend />
        </aside>
      )}
      {!ended && (
        <div className="hud-bottom">
          <p id="raid-banner" className={`phase-banner ${banner.tone}`}>{banner.text}</p>
          {!replay && <ArmyBar />}
          <BorderList game={game} />
          <div className="controls">
            {scout && (
              <button className="btn primary sm begin" aria-describedby="raid-banner" onClick={begin}
                title="Starts the attack. Squads move only when you send them from a Border Router.">
                Begin attack <kbd>⏎</kbd>
              </button>
            )}
            {attack && (
              <>
                <button className="btn tool" onClick={() => { r.paused = !r.paused; game.changed(); }}>{r.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd></button>
                <button className="btn tool" aria-label={`Speed ${r.speed}×, change speed`} onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}× <kbd>F</kbd></button>
              </>
            )}
            {trace && (
              <button className={`btn tool ${r.traceroute.armed ? 'on' : ''}`} disabled={r.traceroute.used} onClick={() => game.toggleTraceroute()}
                title={r.traceroute.used ? undefined : `Traces the ${PAYLOAD_NAME[r.payload]} path from the border you click`}>
                {r.traceroute.used ? 'Traceroute used' : r.traceroute.armed ? 'Click a border…' : `Trace ${PROFILE_SHORT[PAYLOAD_PROFILE[r.payload]]} (1×)`} <kbd>T</kbd>
              </button>
            )}
            <span className="hud-exit">
              {!replay && attack && <button className="btn tool danger" onClick={() => game.askConfirm('end')}>End raid</button>}
              <button className="btn tool" onClick={() => game.exitRaid()}>{backLabel()}</button>
            </span>
          </div>
          <p className="hint">
            {replay ? 'Replaying a recorded raid.' : scout
              ? `Preview shows where each payload would go; nothing moves until you Begin attack.${hasFirewall ? ' Firewall rules stay hidden; each gate shows how it fails.' : ''}`
              : `Click a Border Router (or Enter on its button) sends one squad · Shift+click or Shift+Enter sends five${keysHint ? ` · ${keysHint}` : ''}.`}
          </p>
        </div>
      )}
      <OutagePops />
      {r.replay && <ReplayBar />}
      {r.confirm && <AbandonConfirm />}
      {ended && r.result && <ResultPanel />}
    </div>
  );
}

/** What ending the raid right now keeps, and what is still on a cut-off clock (read from the live sim). */
function abandonFacts(why: AbandonFacts['why']): AbandonFacts {
  const s = game.raid!.sim;
  const w = s.world;
  const p = starProgress(s);
  let cutCount = 0;
  let cutSecsMax = 0;
  for (let i = 0; i < w.n; i++) {
    if (w.weight[i] <= 0) continue;
    const st = nodeStatus(s, i);
    if (st.status !== 'cut') continue;
    cutCount++;
    cutSecsMax = Math.max(cutSecsMax, st.secsLeft);
  }
  const stars = [s.stars.sev3, s.stars.sev2, s.stars.sev1].filter(Boolean).length;
  return { why, stars, outagePct: p.half.pct, cutCount, cutSecsMax, ifCutGoDarkPct: p.half.ifCutGoDark };
}

/** Back during an attack and End raid: ending early is scored like any ending, so say what is kept. */
function AbandonConfirm() {
  const r = game.raid!;
  const why = r.confirm!.why;
  const copy = abandonCopy(abandonFacts(why));
  const keep = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useModal(box, () => game.cancelConfirm(), { initialFocus: keep });
  return (
    <div className="modal-bg" onPointerDown={(e) => { if (e.target === e.currentTarget) game.cancelConfirm(); }}>
      <div ref={box} className="modal abandon-confirm" role="alertdialog" aria-modal="true" aria-labelledby="abandon-title" aria-describedby="abandon-body">
        <h2 id="abandon-title">{copy.title}</h2>
        <p id="abandon-body" className="lede">{copy.body}</p>
        <div className="row">
          <button ref={keep} className="btn primary" onClick={() => game.cancelConfirm()}>Keep raiding</button>
          <button className="btn tool danger" onClick={() => game.surrender()}>{copy.confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function ReplayBar() {
  const r = game.raid!;
  const total = r.replay!.totalTicks;
  return (
    <div className="replay-bar">
      <button className="btn tool" aria-label={r.paused || r.phase === 'ended' ? 'Play' : 'Pause'} onClick={() => {
        if (r.phase === 'ended') {
          game.seekReplay(0);
          game.raid!.paused = false;
        } else r.paused = !r.paused;
        game.changed();
      }}>{r.paused || r.phase === 'ended' ? '▶' : '❚❚'}</button>
      <input type="range" aria-label="Replay position" min={0} max={total} value={r.sim.tick} onChange={(e) => game.seekReplay(Number(e.target.value))} />
      <span className="num">{fmt(r.sim.tick)} / {fmt(total)}</span>
      <button className="btn tool" onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}×</button>
    </div>
  );
}

export function Toasts() {
  // Once per page load: a live raid interrupted by a reload or closed tab is reported, not silently dropped.
  useEffect(() => game.checkAbandonedRaid(), []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {game.toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone} ${t.icon ? 'has-icon' : ''}`}>
          {t.icon && <AttackIcon kind={t.icon} size={16} />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
