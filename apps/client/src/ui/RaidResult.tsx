import { useMemo } from 'react';
import { KIND_NAME, PAYLOAD_NAME, game } from '../game';
import { raidEvents, rootCause } from '../postmortem';
import { END, Stars, backLabel, fmt, raidTitle } from './raidShared';

export function ResultPanel() {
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
