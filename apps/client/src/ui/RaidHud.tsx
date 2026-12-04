import { PREVIEW_PROFILES, type PayloadKind, type TargetProfile } from '@peeringwar/sim';
import { BAL, PAYLOAD_NAME, PROFILE_NAME, game } from '../game';
import { ResultPanel } from './RaidResult';
import { Stars, backLabel, fmt, raidTitle } from './raidShared';

const TRACE_LABEL: Record<TargetProfile, string> = { any: 'Ping', firewall_then_any: 'SYN', spof_link: 'Amp' };

export function RaidHud() {
  const r = game.raid!;
  const s = r.sim;
  const outage = s.outageBp / 100;
  const replay = !!r.replay;
  const pays = (['ping', 'syn', 'amp'] as PayloadKind[]).filter((k) => (r.setup.army[k] ?? 0) > 0);
  const trace = game.features.traceroute && !replay;
  const hasFirewall = r.setup.layout.nodes.some((n) => n.kind === 'firewall');
  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hud-title">
          <span className="phase">{replay ? 'Replay' : r.phase === 'scout' ? `Scouting · ${Math.ceil(r.scoutLeftMs / 1000)}s` : r.phase === 'attack' ? 'Attack' : 'Over'}</span>
          <b>{raidTitle()}</b>
        </div>
        <div className="timer" aria-label="Time left">{r.phase === 'scout' ? fmt(BAL.rules.raidTicks) : fmt(BAL.rules.raidTicks - s.tick)}</div>
        <div className="outage">
          <div className="outage-bar" aria-hidden="true">
            <div className="fill" style={{ width: `${outage}%` }} />
            <div className="mark" style={{ left: '50%' }} />
          </div>
          <span><b>{outage.toFixed(0)}%</b> dark</span>
        </div>
        <Stars count={s.stars.count} />
        <div className="sev" aria-label="Star conditions">
          <span className={s.stars.sev3 ? 'on' : ''}>★ half dark</span>
          <span className={s.stars.sev2 ? 'on' : ''}>★ NOC dark</span>
          <span className={s.stars.sev1 ? 'on' : ''}>★ all dark</span>
        </div>
      </div>
      <div className="hud-bottom">
        {!replay && (
          <div className="payloads">
            {pays.map((k) => (
              <button key={k} className={`pay ${r.payload === k ? 'on' : ''}`} onClick={() => { r.payload = k; game.changed(); }} title={`Hotkey ${(['ping', 'syn', 'amp'] as PayloadKind[]).indexOf(k) + 1}`}>
                <i className={`unit u-${k}`} aria-hidden="true" />{PAYLOAD_NAME[k]} <em>×{game.armyLeft(k)}</em>
              </button>
            ))}
          </div>
        )}
        <div className="controls">
          {r.phase === 'scout' && <button className="btn primary sm" onClick={() => { game.beginAttack(); game.changed(); }}>Start now <kbd>⏎</kbd></button>}
          {r.phase === 'attack' && (
            <>
              <button className="btn tool" onClick={() => { r.paused = !r.paused; game.changed(); }}>{r.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd></button>
              <button className="btn tool" onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}× <kbd>F</kbd></button>
            </>
          )}
          {trace && r.phase !== 'ended' && (
            <span className="trace">
              <span className="seg" role="radiogroup" aria-label="Trace the path of">
                {PREVIEW_PROFILES.filter((p) => p !== 'spof_link' || game.core.payloads.includes('amp')).filter((p) => p !== 'firewall_then_any' || game.core.payloads.includes('syn')).map((p) => (
                  <button key={p} role="radio" aria-checked={r.traceroute.profile === p} className={r.traceroute.profile === p ? 'on' : ''} disabled={r.traceroute.used}
                    title={PROFILE_NAME[p]} onClick={() => { r.traceroute.profile = p as TargetProfile; game.changed(); }}>{TRACE_LABEL[p]}</button>
                ))}
              </span>
              <button className={`btn tool ${r.traceroute.armed ? 'on' : ''}`} disabled={r.traceroute.used}
                onClick={() => { r.traceroute.armed = !r.traceroute.armed; game.changed(); }}>
                {r.traceroute.used ? 'Traceroute used' : r.traceroute.armed ? 'Click a border…' : 'Traceroute (1×)'} <kbd>T</kbd>
              </button>
            </span>
          )}
          {!replay && r.phase === 'attack' && <button className="btn tool" onClick={() => game.surrender()}>End raid</button>}
          <button className="btn tool" onClick={() => game.exitRaid()}>{backLabel()}</button>
        </div>
        <p className="hint">
          {replay ? 'Replaying a recorded raid.' : r.phase === 'scout'
            ? `Scouting: click a Border Router to see where each payload would go.${hasFirewall ? ' Firewall rules stay hidden until something hits them.' : ''}`
            : 'Click a Border Router to send a squad. Shift+click sends five.'}
        </p>
      </div>
      {r.replay && <ReplayBar />}
      {r.phase === 'ended' && r.result && <ResultPanel />}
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
  return (
    <div className="toasts" role="status" aria-live="polite">
      {game.toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
    </div>
  );
}
