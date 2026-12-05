import { useMemo, useRef } from 'react';
import { CAMPAIGN, type Layout } from '@peeringwar/sim';
import { PAYLOAD_NAME, game, type RaidReward } from '../game';
import { starProgress } from '../combatView';
import {
  ampCutLinks, attackerEffect, darkEntryText, darkTimeline, fmtDamage, lossBreakdown, lossLine, postmortem, raidEvents, strandedAtDoor, topDefenseOnEveryDoor,
} from '../postmortem';
import { REPEAT_STAR_PCT, type CoreLevel } from '../progress';
import { fmtImpact, pingHealth, repeatPayout, squadsLabel, unitsLabel, unitsToSquads } from '../progressCopy';
import { noWayIn } from '../raidControls';
import { nodeName } from '../raidToasts';
import { useModal } from './modal';
import { END, Stars, backLabel, fmt, raidTitle } from './raidShared';

/**
 * The words after the payout: first clear, new best, or a repeat at the reduced rate. With the
 * network's Core it also says what a repeat star pays, so the rule is visible, not just the sum.
 */
export function rewardNote(rw: RaidReward, core?: CoreLevel): string {
  if (rw.stars === 0) return '';
  const each = core ? ` (₵${repeatPayout(core, 1)} each)` : '';
  if (rw.stars > rw.prevBest) {
    if (rw.prevBest === 0) return 'first clear: every star pays in full';
    const n = rw.stars - rw.prevBest;
    return `new best: ${n} new star${n === 1 ? '' : 's'} at full pay, ${rw.prevBest} already earned at ${REPEAT_STAR_PCT}%`;
  }
  return `repeat clear: stars you already had pay ${REPEAT_STAR_PCT}%${each}`;
}

/** Does this layout have anything that shoots or inspects attackers? */
const hasDefenseBuildings = (layout: Layout) => layout.nodes.some((n) => n.kind === 'firewall' || n.kind === 'ids' || n.kind === 'ratelimiter');

/**
 * C7: 3★ pacing advice (the network's `opening.tip`, kept beside its Known opening in campaign.ts so
 * the two agree; windows from packages/sim/test/pacing-sweep.test.ts). Shown below 3★.
 */
const pacingTip = (key: string | null) => (key ? CAMPAIGN.find((c) => c.key === key)?.opening?.tip : undefined);

export function ResultPanel() {
  const r = game.raid!;
  const res = r.result!;
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useModal(box, () => game.exitRaid(), { initialFocus: head });
  const layout = r.setup.layout;
  const label = (id: number) => nodeName(layout, id);
  // Raids on your own network (overnight Ghost raids, test attacks) speak as the defender.
  const yours = r.ctx.kind === 'overnight' || r.ctx.kind === 'range';
  const inputs = r.replay ? r.replay.file.inputs : r.inputs;
  const events = useMemo(() => raidEvents(r.setup, inputs), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const campaignKey = r.ctx.kind === 'campaign' ? r.ctx.key : null;
  const pm = useMemo(() => {
    // What "all dark" still needs: the Border Routers left standing in the final sim state.
    const standing = starProgress(r.sim).all.standing;
    return postmortem(events, layout, {
      voice: yours ? 'defender' : 'attacker', defenses: res.perDefense, stars: res.stars, outageBp: res.outageBp,
      standingBorders: standing,
      // Standing doors with nothing left behind them: a Ping squad sent there attacks the door itself.
      deadEndBorders: standing.filter((b) => noWayIn(r.sim, b)),
      openingStars: campaignKey ? CAMPAIGN.find((c) => c.key === campaignKey)?.opening?.stars : undefined,
      // Only worth measuring when "another border" advice could come up (attacker, below 3★).
      topDefenseOnEveryDoor: !yours && res.stars.count < 3 && topDefenseOnEveryDoor(layout, res.perDefense, r.setup.army.ping ?? 0),
    });
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where each lost unit went (defense kills and drops), and Amplifiers stuck at a door with no way in.
  const losses = useMemo(() => {
    const stranded = res.perPayload.some((p) => p.kind === 'amp' && p.deployed > 0) ? strandedAtDoor(r.setup, inputs) : [];
    return lossLine(layout, lossBreakdown(events), stranded);
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  // Amplifiers deal no damage; they cut cables. Count those so the table doesn't read "0 dmg".
  const ampCuts = useMemo(
    () => (res.perPayload.some((p) => p.kind === 'amp' && p.deployed > 0) ? ampCutLinks(r.setup, inputs).length : 0),
    [res], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Everything that went dark, in order (destroyed and cut off alike), so the summary can't contradict the live status.
  const timeline = useMemo(() => darkTimeline(r.setup, inputs), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const fix = useMemo(() => (yours ? game.fixTargetFor(res) : null), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const won = res.stars.count > 0;
  const title = yours
    ? !won ? 'Your network held' : res.stars.sev1 ? 'Your network went fully dark' : 'Your network was hit'
    : res.stars.sev1 ? 'Total blackout' : res.stars.count === 2 ? 'Major outage' : won ? 'Outage caused' : 'The lights stayed on';
  const tone = yours ? (won ? 'bad' : 'good') : won ? 'good' : 'cold';
  const rw = r.reward;
  const netCore = campaignKey ? CAMPAIGN.find((c) => c.key === campaignKey)?.core : undefined;
  const note = rw ? rewardNote(rw, netCore) : '';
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
        <p className="result-line"><b>{(res.outageBp / 100).toFixed(1)}%</b> outage (weighted) · {timeline.length} of {layout.nodes.length} buildings dark · {END[res.endReason] ?? res.endReason} at {fmt(res.ticks)}</p>
        {pm.key.length > 0 && <p className="result-line key-event"><b>Key event:</b> {pm.key.join(' ')}</p>}
        {pm.cause.length > pm.key.length && <p className="result-line">{pm.cause.slice(pm.key.length).join(' ')}</p>}
        {pm.tryNext && <p className="try-next">{pm.tryNext}</p>}
        {pacingTip(campaignKey) && res.stars.count < 3 && <p className="pacing-tip">{pacingTip(campaignKey)}</p>}
        {campaignKey === 'porch' && <p className="next-net"><b>Next: Two Doors</b>, where the door you pick changes the path.</p>}
        {r.ctx.kind === 'overnight' && <p className="muted small">This happened overnight. The damage was repaired by morning.</p>}
        <div className="cols">
          <div>
            <h4>{yours ? 'Their attackers' : 'Attackers'}</h4>
            <table><tbody>
              {res.perPayload.filter((p) => p.deployed > 0).map((p) => (
                <tr key={p.kind}>
                  <td>{PAYLOAD_NAME[p.kind]}</td>
                  <td className="num">{squadsLabel(p.kind, unitsToSquads(p.kind, p.deployed))} sent</td>
                  <td className="num">{unitsLabel(p.kind, p.lost)} lost</td>
                  <td className="num" title={p.kind === 'amp' ? 'Cables flooded and cut' : 'Damage dealt to buildings, in the health points building cards show'}>
                    {p.kind === 'amp' && p.damageDealt === 0 ? attackerEffect(p.kind, p.damageDealt, ampCuts) : fmtImpact(p.damageDealt, layout)}
                  </td>
                </tr>
              ))}
            </tbody></table>
            {losses && <p className="loss-line muted small">{losses}</p>}
          </div>
          <div>
            <h4>{yours ? 'Your defenses' : 'Defenses'}</h4>
            <table><tbody>
              {defenses.map((d) => (
                <tr key={d.node}>
                  <td>{label(d.node)}</td><td className="num">{d.kills} kills</td>
                  <td className="num" title={`Damage dealt to attackers. One Ping has ${pingHealth()} health.`}>{fmtDamage(d.damageDealt)} damage</td>
                </tr>
              ))}
              {defenses.length === 0 && (
                <tr><td className="muted">{hasDefenseBuildings(layout) ? 'Defenses never hit anything' : 'No defenses on this network'}</td></tr>
              )}
            </tbody></table>
          </div>
        </div>
        {timeline.length > 0 && (
          <>
            <h4>What went dark, in order ({timeline.length})</h4>
            <ol className="dark-timeline muted small">
              {timeline.map((d) => <li key={d.node}>{darkEntryText(layout, d)}</li>)}
            </ol>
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
