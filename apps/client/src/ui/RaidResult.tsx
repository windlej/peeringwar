import { useEffect, useMemo, useRef, useState } from 'react';
import { findNetwork, type Layout } from '@peeringwar/sim';
import { PAYLOAD_NAME, game, type RaidReward } from '../game';
import { starProgress } from '../combatView';
import { endMomentPending, prefersReducedMotion } from '../fx';
import { OP_META } from '../payloads';
import {
  ampCutLinks, attackerEffect, darkEntryText, darkTimeline, fmtDamage, lossBreakdown, lossLine, opEffect, opStats, postmortem, raidEvents,
  slowlorisHolds, starSlots, strandedAtDoor, topDefenseOnEveryDoor,
} from '../postmortem';
import { REPEAT_STAR_PCT, type CoreLevel } from '../progress';
import { fmtImpact, pingHealth, repeatPayout, squadsLabel, unitsLabel, unitsToSquads } from '../progressCopy';
import { noWayIn } from '../raidControls';
import { nodeName } from '../raidToasts';
import { END_WAIT_MAX_MS, newStarFlags, revealAt, revealCues, revealPlan } from '../resultReveal';
import { sfx } from '../sfx';
import { AttackIcon } from './AttackIcon';
import { useModal } from './modal';
import { BigStars, END, backLabel, fmt, raidTitle } from './raidShared';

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
const pacingTip = (key: string | null) => (key ? findNetwork(key)?.opening?.tip : undefined);

/**
 * Holds the result back while the renderer plays the end-of-raid moment (slow-mo and the blackout
 * wave, `endMoment` in fx.ts). Waits two frames so the renderer has seen the end, then while the
 * moment is pending, and never longer than END_WAIT_MAX_MS.
 */
function useEndMomentDone(): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t0 = performance.now();
    let frames = 0;
    let raf = 0;
    const tick = (now: number) => {
      frames++;
      if ((frames >= 2 && !endMomentPending(now)) || now - t0 >= END_WAIT_MAX_MS) setDone(true);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return done;
}

/** Milliseconds since the reveal started, ticking each frame until `until`; Infinity under reduced motion. */
function useRevealClock(until: number): number {
  const [reduced] = useState(prefersReducedMotion);
  const [elapsed, setElapsed] = useState(reduced ? Infinity : 0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const e = now - t0;
      setElapsed(e >= until ? Infinity : e);
      if (e < until) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, until]);
  return elapsed;
}

export function ResultPanel() {
  const ready = useEndMomentDone();
  // Until then the raid's end plays on the board; the marker keeps the deploy tray hidden.
  if (!ready) return <div className="raid-ended result-wait" aria-hidden="true" />;
  return <ResultDialog />;
}

function ResultDialog() {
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
      openingStars: campaignKey ? findNetwork(campaignKey)?.opening?.stars : undefined,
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
  const net = campaignKey ? findNetwork(campaignKey) : undefined;
  const netCore = net?.core;
  const note = rw ? rewardNote(rw, netCore) : '';
  const defenses = res.perDefense.filter((d) => d.damageDealt > 0).sort((a, b) => b.damageDealt - a.damageDealt);
  const restartLabel = r.replay ? (r.ctx.kind === 'overnight' ? 'Watch the replay' : 'Watch again') : 'Attack again';
  // Slowloris and Ops deal no damage of their own: say what they did instead.
  const holds = useMemo(
    () => (res.perPayload.some((p) => p.kind === 'slowloris' && p.deployed > 0) ? slowlorisHolds(r.setup, inputs) : []),
    [res], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ops = useMemo(() => opStats(events), [events]);
  const opsUsed = (res.opsUsed ?? []).filter((o) => o.used > 0);

  // The reveal: stars one by one, then the outage, then the credits into the balance.
  const lit = starSlots(res.stars);
  const fresh = newStarFlags(lit, rw?.prevBest ?? 3);
  const credits = rw?.credits ?? 0;
  const celebrate = !!rw?.firstThreeStar;
  const plan = useMemo(() => revealPlan(lit, { credits: credits > 0, celebrate }), [res, rw]); // eslint-disable-line react-hooks/exhaustive-deps
  const elapsed = useRevealClock(plan.doneAt);
  const frame = revealAt(plan, elapsed, { outageBp: res.outageBp, credits });
  const fired = useRef(0);
  useEffect(() => {
    const cues = revealCues(plan);
    if (elapsed === Infinity && fired.current === 0) {
      // Reduced motion (or a reveal that ended before a frame): one cue for the whole result.
      fired.current = cues.length;
      if (celebrate) sfx.play('fanfare');
      else if (lit.some(Boolean)) sfx.play('star');
      return;
    }
    while (fired.current < cues.length && cues[fired.current].at <= elapsed) sfx.play(cues[fired.current++].cue);
  }, [elapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  const balanceAfter = Math.floor(game.profile.credits);
  const balanceBefore = balanceAfter - credits;
  return (
    <div className="result-scrim raid-ended">
      <div ref={box} className={`result t-${tone}`} role="dialog" aria-modal="true" aria-labelledby="result-h">
        <p className="eyebrow">{raidTitle()}</p>
        <h2 id="result-h" ref={head} tabIndex={-1}>{title}</h2>
        <div className="result-head">
          <BigStars stars={res.stars} shown={frame.shown} fresh={fresh} />
          {rw && (
            <p className={`payout${frame.done ? ' landed' : ''}`}>
              {rw.credits > 0 ? (
                <>
                  <b aria-hidden="true">+₵{frame.credits}</b>
                  <span className="sr-only">+₵{rw.credits}</span>
                  <span className="balance">Balance <span aria-hidden="true">₵{balanceBefore + frame.credits}</span><span className="sr-only">₵{balanceAfter}</span></span>
                </>
              ) : <b className="none">No credits</b>}
              {note && <small>{note}</small>}
            </p>
          )}
        </div>
        {rw?.firstThreeStar && (
          <div className={`first-three${frame.celebrate ? ' on' : ''}`} aria-hidden={frame.celebrate ? undefined : true}>
            <p className="eyebrow">Your first 3★</p>
            {net && <p className="learned">You just learned: <b>{net.idea}</b></p>}
            <p className="bonus">+₵{rw.bonus} first 3★ bonus, counted in the payout above.</p>
          </div>
        )}
        <p className="result-line">
          <b className="outage-num" aria-hidden="true">{(frame.outageBp / 100).toFixed(1)}%</b>
          <span className="sr-only">{(res.outageBp / 100).toFixed(1)}%</span> outage (weighted) · {timeline.length} of {layout.nodes.length} buildings dark · {END[res.endReason] ?? res.endReason} at {fmt(res.ticks)}
        </p>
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
                  <td><span className="atk-name"><AttackIcon kind={p.kind} size={18} />{PAYLOAD_NAME[p.kind]}</span></td>
                  <td className="num">{squadsLabel(p.kind, unitsToSquads(p.kind, p.deployed))} sent</td>
                  <td className="num">{unitsLabel(p.kind, p.lost)} lost</td>
                  <td className="num" title={p.kind === 'amp' ? 'Cables flooded and cut' : p.kind === 'slowloris' ? 'Defenses held open: they fire 60% slower while one is attached' : 'Damage dealt to buildings, in the health points building cards show'}>
                    {(p.kind === 'amp' || p.kind === 'slowloris') && p.damageDealt === 0 ? attackerEffect(p.kind, p.damageDealt, ampCuts, { holds, layout }) : fmtImpact(p.damageDealt, layout)}
                  </td>
                </tr>
              ))}
              {opsUsed.map((o) => (
                <tr key={o.op} className="op-row">
                  <td><span className="atk-name"><AttackIcon kind={o.op} size={18} />{OP_META[o.op].name}</span></td>
                  <td className="num">{o.used} cast</td>
                  <td className="num" />
                  <td className="num">{opEffect(o.op, ops[o.op])}</td>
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
