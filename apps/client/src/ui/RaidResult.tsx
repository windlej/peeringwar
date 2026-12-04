import { useMemo, useRef } from 'react';
import { KIND_NAME, PAYLOAD_NAME, game, type RaidReward } from '../game';
import { ampCutLinks, attackerEffect, fmtDamage, postmortem, raidEvents } from '../postmortem';
import { REPEAT_STAR_PCT } from '../progress';
import { useModal } from './modal';
import { END, Stars, backLabel, fmt, raidTitle } from './raidShared';

/** The words after the payout: first clear, new best, or a repeat at the reduced rate. */
export function rewardNote(rw: RaidReward): string {
  if (rw.stars === 0) return '';
  if (rw.stars > rw.prevBest) return rw.prevBest === 0 ? 'first clear' : 'new best on this network';
  return `repeat clear · ${REPEAT_STAR_PCT}% pay`;
}

/**
 * C7: pacing for 3★ on the Core 1 split-door networks, from the deterministic sweep in
 * packages/sim/test/pacing-sweep.test.ts (Two Doors: left-door spacing 0–3.6 s; Night Watch:
 * 2.1–4.2 s between the two squads at each door). Shown below 3★.
 */
const PACING_TIP: Record<string, string> = {
  doors: 'For 3★: two squads through each door, and send the left door’s second squad within 3.5 seconds of its first.',
  watch: 'For 3★: two squads through each door, about 3 seconds apart at each door (2.5–4 s is safe). The gap between the doors doesn’t matter.',
};

export function ResultPanel() {
  const r = game.raid!;
  const res = r.result!;
  const s = r.sim;
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useModal(box, () => game.exitRaid(), { initialFocus: head });
  const label = (id: number) => `${KIND_NAME[s.world.kind[s.world.idx.get(id)!]]} ${id}`;
  // Raids on your own network (overnight Ghost raids, test attacks) speak as the defender.
  const yours = r.ctx.kind === 'overnight' || r.ctx.kind === 'range';
  const pm = useMemo(
    () => postmortem(raidEvents(r.setup, r.replay ? r.replay.file.inputs : r.inputs), r.setup.layout, {
      voice: yours ? 'defender' : 'attacker', defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp,
    }),
    [res], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Amplifiers deal no damage; they cut cables. Count those so the table doesn't read "0 dmg".
  const ampCuts = useMemo(
    () => (res.perPayload.some((p) => p.kind === 'amp' && p.deployed > 0) ? ampCutLinks(r.setup, r.replay ? r.replay.file.inputs : r.inputs).length : 0),
    [res], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const fix = useMemo(() => (yours ? game.fixTargetFor(res) : null), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const won = res.stars.count > 0;
  const campaignKey = r.ctx.kind === 'campaign' ? r.ctx.key : null;
  const title = yours
    ? !won ? 'Your network held' : res.stars.sev1 ? 'Your network went fully dark' : 'Your network was hit'
    : res.stars.sev1 ? 'Total blackout' : res.stars.count === 2 ? 'Major outage' : won ? 'Outage caused' : 'The lights stayed on';
  const tone = yours ? (won ? 'bad' : 'good') : won ? 'good' : 'cold';
  const rw = r.reward;
  const note = rw ? rewardNote(rw) : '';
  const defenses = res.perDefense.filter((d) => d.damageDealt > 0).sort((a, b) => b.damageDealt - a.damageDealt);
  const restartLabel = r.replay ? (r.ctx.kind === 'overnight' ? 'Watch the replay' : 'Watch again') : 'Attack again';
  return (
    <div className="result-scrim raid-ended">
      <div ref={box} className={`result t-${tone}`} role="dialog" aria-modal="true" aria-labelledby="result-h">
        <p className="eyebrow">{raidTitle()}</p>
        <h2 id="result-h" ref={head} tabIndex={-1}>{title}</h2>
        <div className="result-head">
          <Stars stars={res.stars} animate />
          {rw && (
            <p className="payout">
              {rw.credits > 0 ? <b>+₵{rw.credits}</b> : <b className="none">No credits</b>}
              {note && <small>{note}</small>}
            </p>
          )}
        </div>
        <p className="result-line"><b>{(res.outageBp / 100).toFixed(1)}%</b> dark · {END[res.endReason] ?? res.endReason} at {fmt(res.ticks)}</p>
        {pm.cause.length > 0 && <p className="result-line">{pm.cause.join(' ')}</p>}
        {pm.tryNext && <p className="try-next">{pm.tryNext}</p>}
        {campaignKey && PACING_TIP[campaignKey] && res.stars.count < 3 && <p className="pacing-tip">{PACING_TIP[campaignKey]}</p>}
        {campaignKey === 'porch' && <p className="next-net"><b>Next: Two Doors</b>, where the door you pick changes the path.</p>}
        {r.ctx.kind === 'overnight' && <p className="muted small">This happened overnight. The damage was repaired by morning.</p>}
        <div className="cols">
          <div>
            <h4>{yours ? 'Their attackers' : 'Attackers'}</h4>
            <table><tbody>
              {res.perPayload.filter((p) => p.deployed > 0).map((p) => (
                <tr key={p.kind}>
                  <td>{PAYLOAD_NAME[p.kind]}</td><td className="num">{p.deployed} sent</td><td className="num">{p.lost} lost</td>
                  <td className="num" title={p.kind === 'amp' ? 'Cables flooded and cut' : 'Damage dealt'}>{attackerEffect(p.kind, p.damageDealt, ampCuts)}</td>
                </tr>
              ))}
            </tbody></table>
          </div>
          <div>
            <h4>{yours ? 'Your defenses' : 'Defenses'}</h4>
            <table><tbody>
              {defenses.map((d) => (
                <tr key={d.node}>
                  <td>{label(d.node)}</td><td className="num">{d.kills} kills</td>
                  <td className="num" title="Damage dealt">{fmtDamage(d.damageDealt)} dmg</td>
                </tr>
              ))}
              {defenses.length === 0 && <tr><td className="muted">None fired</td></tr>}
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
          <button className="btn secondary" onClick={() => game.restartRaid()}>{restartLabel}</button>
          {fix && <button className="btn primary" onClick={() => { if (!game.fixMyNetwork(res)) game.exitRaid(); }}>Fix my network</button>}
          <button className={`btn ${fix ? 'secondary' : 'primary'}`} onClick={() => game.exitRaid()}>{backLabel()}</button>
        </div>
      </div>
    </div>
  );
}
