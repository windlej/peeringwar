import { PREVIEW_PROFILES, type PayloadKind, type TargetProfile } from '@peeringwar/sim';
import { BAL, KIND_NAME, PAYLOAD_NAME, PROFILE_NAME, game } from '../game';

const fmt = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Stars({ count }: { count: number }) {
  return <span className="stars">{[0, 1, 2].map((i) => <i key={i} className={i < count ? 'on' : ''}>★</i>)}</span>;
}

export function RaidHud() {
  const r = game.raid!;
  const s = r.sim;
  const outage = s.outageBp / 100;
  const replay = !!r.replay;
  return (
    <div className="hud">
      <div className="hud-top">
        <div className="phase">
          {replay ? 'REPLAY' : r.phase === 'scout' ? `SCOUT ${Math.ceil(r.scoutLeftMs / 1000)}s` : r.phase === 'attack' ? 'ATTACK' : 'ENDED'}
        </div>
        <div className="timer">{r.phase === 'scout' ? fmt(BAL.rules.raidTicks) : fmt(BAL.rules.raidTicks - s.tick)}</div>
        <div className="outage">
          <div className="outage-bar">
            <div className="fill" style={{ width: `${outage}%` }} />
            <div className="mark" style={{ left: '50%' }} />
          </div>
          <span>{outage.toFixed(0)}% outage</span>
        </div>
        <Stars count={s.stars.count} />
        <div className="sev">
          <span className={s.stars.sev3 ? 'on' : ''}>SEV-3 ≥50%</span>
          <span className={s.stars.sev2 ? 'on' : ''}>SEV-2 NOC</span>
          <span className={s.stars.sev1 ? 'on' : ''}>SEV-1 100%</span>
        </div>
      </div>
      <div className="hud-bottom">
        {!replay && (
          <div className="payloads">
            {(['ping', 'syn', 'amp'] as PayloadKind[]).map((k, i) => (
              <button key={k} className={`pay p-${k} ${r.payload === k ? 'on' : ''}`} onClick={() => { r.payload = k; game.changed(); }} title={`Hotkey ${i + 1}`}>
                {PAYLOAD_NAME[k]} <em>×{game.armyLeft(k)}</em>
              </button>
            ))}
          </div>
        )}
        <div className="controls">
          {r.phase === 'scout' && <button className="primary" onClick={() => { game.beginAttack(); game.changed(); }}>Begin attack ⏎</button>}
          {r.phase === 'attack' && (
            <>
              <button onClick={() => { r.paused = !r.paused; game.changed(); }}>{r.paused ? '▶ Resume' : '❚❚ Pause'} <kbd>Space</kbd></button>
              <button onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}× <kbd>F</kbd></button>
            </>
          )}
          {!replay && r.phase !== 'ended' && (
            <span className="trace">
              <select value={r.traceroute.profile} disabled={r.traceroute.used} onChange={(e) => { r.traceroute.profile = e.target.value as TargetProfile; game.changed(); }}>
                {PREVIEW_PROFILES.map((p) => <option key={p} value={p}>{PROFILE_NAME[p]}</option>)}
              </select>
              <button className={r.traceroute.armed ? 'on' : ''} disabled={r.traceroute.used}
                onClick={() => { r.traceroute.armed = !r.traceroute.armed; game.changed(); }}>
                {r.traceroute.used ? 'Traceroute used' : r.traceroute.armed ? 'Click a border…' : 'Traceroute (1×)'} <kbd>T</kbd>
              </button>
            </span>
          )}
          {!replay && r.phase === 'attack' && <button onClick={() => game.surrender()}>End raid</button>}
          <button onClick={() => game.exitRaid()}>Back to editor</button>
        </div>
        <div className="hint muted">
          {replay ? 'Replaying a recorded raid.' : r.phase === 'scout'
            ? 'Scouting: click a Border Router to preview where each payload would go. ACLs are hidden until revealed.'
            : 'Click a Border Router to deploy (Shift+click = 5). 1/2/3 switch payloads.'}
        </div>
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
      <button onClick={() => {
        if (r.phase === 'ended') {
          game.seekReplay(0);
          game.raid!.paused = false;
        } else r.paused = !r.paused;
        game.changed();
      }}>{r.paused || r.phase === 'ended' ? '▶' : '❚❚'}</button>
      <input type="range" min={0} max={total} value={r.sim.tick} onChange={(e) => game.seekReplay(Number(e.target.value))} />
      <span>{fmt(r.sim.tick)} / {fmt(total)}</span>
      <button onClick={() => { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; game.changed(); }}>{r.speed}×</button>
    </div>
  );
}

function ResultPanel() {
  const r = game.raid!;
  const res = r.result!;
  const s = r.sim;
  const label = (id: number) => `${KIND_NAME[s.world.kind[s.world.idx.get(id)!]]} ${id}`;
  const title = res.stars.sev1 ? 'SEV-1: Total outage' : res.stars.count === 2 ? 'Major incident' : res.stars.count === 1 ? 'Incident caused' : 'Attack repelled';
  return (
    <div className="result">
      <h2>{title}</h2>
      <Stars count={res.stars.count} />
      <p><b>{(res.outageBp / 100).toFixed(1)}%</b> outage · ended by <b>{res.endReason}</b> at {fmt(res.ticks)}</p>
      <div className="cols">
        <div>
          <h4>Payloads</h4>
          <table><tbody>
            {res.perPayload.filter((p) => p.deployed > 0).map((p) => (
              <tr key={p.kind}><td>{PAYLOAD_NAME[p.kind]}</td><td>{p.deployed} sent</td><td>{p.lost} lost</td><td>{Math.round(p.damageDealt / 1000)} dmg</td></tr>
            ))}
          </tbody></table>
        </div>
        <div>
          <h4>Defenses</h4>
          <table><tbody>
            {res.perDefense.filter((d) => d.damageDealt > 0).map((d) => (
              <tr key={d.node}><td>{label(d.node)}</td><td>{d.kills} kills</td><td>{Math.round(d.damageDealt / 1000)} dmg</td></tr>
            ))}
          </tbody></table>
        </div>
      </div>
      {res.breaches.length > 0 && (
        <>
          <h4>SLA breaches</h4>
          <p className="muted small">{res.breaches.map((b) => `${label(b.node)} @ ${fmt(b.tick)}`).join(' · ')}</p>
        </>
      )}
      <div className="row end">
        {!r.replay && <button onClick={() => game.saveCurrentReplay()}>Save replay</button>}
        <button onClick={() => game.restartRaid()}>{r.replay ? 'Watch again' : 'Attack again'}</button>
        <button className="primary" onClick={() => game.exitRaid()}>Back to editor</button>
      </div>
    </div>
  );
}

export function Toasts() {
  return (
    <div className="toasts">
      {game.toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
    </div>
  );
}
