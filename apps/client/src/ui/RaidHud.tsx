import { useEffect, useRef } from 'react';
import type { PayloadKind } from '@peeringwar/sim';
import { BAL, PAYLOAD_NAME, game } from '../game';
import { PROFILE_COLOR } from '../renderer';
import { PAYLOAD_PROFILE, PROFILE_SHORT, nodeName, previewTarget } from '../raidToasts';
import { useModal } from './modal';
import { BorderList } from './BoardA11y';
import { ResultPanel } from './RaidResult';
import { backLabel, fmt, raidTitle } from './raidShared';

const ALL_PAYLOADS: PayloadKind[] = ['ping', 'syn', 'amp'];
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function RaidHud() {
  const r = game.raid!;
  const s = r.sim;
  const outage = s.outageBp / 100;
  const replay = !!r.replay;
  const ended = r.phase === 'ended';
  const pays = ALL_PAYLOADS.filter((k) => (r.setup.army[k] ?? 0) > 0);
  const trace = game.features.traceroute && !replay;
  const hasFirewall = r.setup.layout.nodes.some((n) => n.kind === 'firewall');
  const scoutTicks = r.scoutLeftMs / BAL.rules.tickMs;
  return (
    <div className="hud">
      <h1 className="sr-only">{replay ? 'Replay' : 'Raid'}: {raidTitle()}</h1>
      <div className="hud-top">
        <div className="hud-title">
          <span className="phase">{replay ? 'Replay' : r.phase === 'scout' ? 'Scouting' : r.phase === 'attack' ? (r.paused ? 'Paused' : 'Attack') : 'Over'}</span>
          <b>{raidTitle()}</b>
        </div>
        {r.phase === 'scout'
          ? <div className="timer scout-clock" role="timer">Auto-start in {fmt(scoutTicks)}</div>
          : <div className="timer" role="timer"><span className="sr-only">Time left </span>{fmt(BAL.rules.raidTicks - s.tick)}</div>}
        <div className="outage">
          <div className="outage-bar" aria-hidden="true">
            <div className="fill" style={{ width: `${outage}%` }} />
            <div className="mark" style={{ left: '50%' }} />
          </div>
          <span><b>{outage.toFixed(0)}%</b> dark</span>
        </div>
        {/* Each pill is one star condition, lit when earned: no separate star row to disagree with it. */}
        <div className="sev" role="group" aria-label={`Stars: ${s.stars.count} of 3 earned`}>
          <span className={s.stars.sev3 ? 'on' : ''}>★ half dark</span>
          <span className={s.stars.sev2 ? 'on' : ''}>★ NOC dark</span>
          <span className={s.stars.sev1 ? 'on' : ''}>★ all dark</span>
        </div>
      </div>
      {!ended && (
        <div className="hud-bottom">
          {r.phase === 'scout' && r.preview && <ScoutLegend />}
          {!replay && (
            <div className="payloads" role="radiogroup" aria-label="Payload to send">
              {pays.map((k) => (
                <button key={k} role="radio" aria-checked={r.payload === k} className={`pay ${r.payload === k ? 'on' : ''}`} onClick={() => { r.payload = k; game.changed(); }}>
                  <i className={`unit u-${k}`} aria-hidden="true" />{PAYLOAD_NAME[k]} <em>×{game.armyLeft(k)}</em>
                  <kbd aria-label={`hotkey ${ALL_PAYLOADS.indexOf(k) + 1}`}>{ALL_PAYLOADS.indexOf(k) + 1}</kbd>
                </button>
              ))}
            </div>
          )}
          <BorderList game={game} />
          <div className="controls">
            {r.phase === 'scout' && <button className="btn primary sm" onClick={() => { game.beginAttack(); game.changed(); }}>Start now <kbd>⏎</kbd></button>}
            {r.phase === 'attack' && (
              <>
                <button className="btn tool" onClick={() => { r.paused = !r.paused; game.changed(); }}>{r.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd></button>
                <button className="btn tool" onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}× <kbd>F</kbd></button>
              </>
            )}
            {trace && (
              <button className={`btn tool ${r.traceroute.armed ? 'on' : ''}`} disabled={r.traceroute.used} onClick={() => game.toggleTraceroute()}
                title={r.traceroute.used ? undefined : `Traces the ${PAYLOAD_NAME[r.payload]} path from the border you click`}>
                {r.traceroute.used ? 'Traceroute used' : r.traceroute.armed ? 'Click a border…' : `Trace ${PROFILE_SHORT[PAYLOAD_PROFILE[r.payload]]} (1×)`} <kbd>T</kbd>
              </button>
            )}
            <span className="hud-exit">
              {!replay && r.phase === 'attack' && <button className="btn tool danger" onClick={() => game.askConfirm('end')}>End raid</button>}
              <button className="btn tool" onClick={() => game.exitRaid()}>{backLabel()}</button>
            </span>
          </div>
          <p className="hint">
            {replay ? 'Replaying a recorded raid.' : r.phase === 'scout'
              ? `Scouting: click a Border Router to see where each payload would go.${hasFirewall ? ' Firewall rules stay hidden; each gate shows how it fails.' : ''}`
              : 'Click a Border Router to send a squad. Shift+click sends five.'}
          </p>
        </div>
      )}
      {r.replay && <ReplayBar />}
      {r.confirm && <AbandonConfirm />}
      {ended && r.result && <ResultPanel />}
    </div>
  );
}

/** Route Preview legend for scouting, same shape as the editor's: "Ping → NOC". */
function ScoutLegend() {
  const r = game.raid!;
  const p = r.preview!;
  const layout = r.setup.layout;
  return (
    <div className="scout-legend" aria-label="Route preview">
      <span className="from">From {nodeName(layout, p.border)}:</span>
      {p.paths.map((path) => (
        <span key={path.profile} className="legend">
          <i style={{ background: hex(PROFILE_COLOR[path.profile]) }} aria-hidden="true" />
          {PROFILE_SHORT[path.profile]} → <b>{previewTarget(layout, path)}</b>
        </span>
      ))}
    </div>
  );
}

/** "This counts as a loss": shown for Back during an attack and for End raid. */
function AbandonConfirm() {
  const r = game.raid!;
  const why = r.confirm!.why;
  const keep = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useModal(box, () => game.cancelConfirm(), { initialFocus: keep });
  return (
    <div className="modal-bg" onPointerDown={(e) => { if (e.target === e.currentTarget) game.cancelConfirm(); }}>
      <div ref={box} className="modal abandon-confirm" role="alertdialog" aria-modal="true" aria-labelledby="abandon-title" aria-describedby="abandon-body">
        <h2 id="abandon-title">{why === 'back' ? 'Abandon this raid?' : 'End this raid now?'}</h2>
        <p id="abandon-body" className="lede">It counts as a loss. The raid stops here and you’ll see the result with whatever you’ve already done.</p>
        <div className="row">
          <button ref={keep} className="btn primary" onClick={() => game.cancelConfirm()}>Keep raiding</button>
          <button className="btn tool danger" onClick={() => game.surrender()}>{why === 'back' ? 'Abandon raid' : 'End raid'}</button>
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
      {game.toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
    </div>
  );
}
