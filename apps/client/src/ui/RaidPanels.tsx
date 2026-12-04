import { useMemo } from 'react';
import { CAMPAIGN, PREVIEW_PROFILES, type PayloadKind, type TargetProfile } from '@peeringwar/sim';
import { BAL, KIND_NAME, PAYLOAD_NAME, PROFILE_NAME, game } from '../game';
import { raidEvents, rootCause } from '../postmortem';

const END: Record<string, string> = { time: 'time ran out', total: 'everything went dark', exhausted: 'the army was spent', surrender: 'you called it off' };
const fmt = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const TRACE_LABEL: Record<TargetProfile, string> = { any: 'Ping', firewall_then_any: 'SYN', spof_link: 'Amp' };

function Stars({ count, label }: { count: number; label?: string }) {
  return (
    <span className="stars" role="img" aria-label={label ?? `${count} of 3 stars`}>
      {[0, 1, 2].map((i) => <i key={i} className={i < count ? 'on' : ''}>★</i>)}
    </span>
  );
}

/** Where "back" goes from this raid, in words. */
function backLabel() {
  const k = game.raid?.ctx.kind;
  return game.sandbox ? 'Back to editor' : k === 'campaign' ? 'Back to the Map' : k === 'range' ? 'Back to editor' : 'Back home';
}
function raidTitle() {
  const r = game.raid!;
  if (r.ctx.kind === 'campaign') {
    const key = r.ctx.key;
    const n = CAMPAIGN.find((c) => c.key === key);
    return n ? `${n.num}. ${n.name}` : 'Raid';
  }
  if (r.ctx.kind === 'overnight') return 'Overnight raid on your network';
  if (r.ctx.kind === 'range') return 'Test attack on your network';
  return 'Replay';
}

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

function ResultPanel() {
  const r = game.raid!;
  const res = r.result!;
  const s = r.sim;
  const label = (id: number) => `${KIND_NAME[s.world.kind[s.world.idx.get(id)!]]} ${id}`;
  const yours = r.ctx.kind === 'overnight' || r.ctx.kind === 'range';
  const cause = useMemo(
    () => rootCause(raidEvents(r.setup, r.replay ? r.replay.file.inputs : r.inputs), r.setup.layout),
    [res],
  );
  const title = yours
    ? res.stars.count === 0 ? 'Your network held' : res.stars.sev1 ? 'Your network went fully dark' : 'Your network was hit'
    : res.stars.sev1 ? 'Total blackout' : res.stars.count === 2 ? 'Major outage' : res.stars.count === 1 ? 'Outage caused' : 'Attack repelled';
  const rw = r.reward;
  return (
    <div className="result" role="dialog" aria-labelledby="result-h">
      <p className="eyebrow">{raidTitle()}</p>
      <h2 id="result-h">{title}</h2>
      <Stars count={res.stars.count} />
      {cause.length > 0 && <p className="result-line">{cause.join(' ')}</p>}
      <p className="result-line"><b>{(res.outageBp / 100).toFixed(1)}%</b> dark · {END[res.endReason] ?? res.endReason} at {fmt(res.ticks)}</p>
      {rw && (
        <p className="reward">
          {rw.credits > 0 ? <b>+₵{rw.credits}</b> : <b>No credits</b>}
          {rw.stars > rw.prevBest ? ` · new best on this network` : rw.stars > 0 ? ' · repeat clear' : ''}
        </p>
      )}
      <div className="cols">
        <div>
          <h4>Attackers</h4>
          <table><tbody>
            {res.perPayload.filter((p) => p.deployed > 0).map((p) => (
              <tr key={p.kind}><td>{PAYLOAD_NAME[p.kind]}</td><td className="num">{p.deployed} sent</td><td className="num">{p.lost} lost</td></tr>
            ))}
          </tbody></table>
        </div>
        <div>
          <h4>Defenses</h4>
          <table><tbody>
            {res.perDefense.filter((d) => d.damageDealt > 0).map((d) => (
              <tr key={d.node}><td>{label(d.node)}</td><td className="num">{d.kills} kills</td></tr>
            ))}
            {res.perDefense.every((d) => d.damageDealt === 0) && <tr><td className="muted">None fired</td></tr>}
          </tbody></table>
        </div>
      </div>
      {res.breaches.length > 0 && (
        <>
          <h4>Cut off and went dark</h4>
          <p className="muted small">{res.breaches.map((b) => `${label(b.node)} at ${fmt(b.tick)}`).join(' · ')}</p>
        </>
      )}
      <div className="row end">
        {!r.replay && <button className="btn secondary" onClick={() => game.saveCurrentReplay()}>Save replay</button>}
        {r.ctx.kind === 'overnight' && <button className="btn secondary" onClick={() => { game.exitRaid(); game.go('editor'); }}>Fix my network</button>}
        <button className="btn secondary" onClick={() => game.restartRaid()}>{r.replay ? 'Watch again' : 'Attack again'}</button>
        <button className="btn primary" onClick={() => game.exitRaid()}>{backLabel()}</button>
      </div>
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
