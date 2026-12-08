import { useRef, useState } from 'react';
import { CAMPAIGN, type PayloadKind } from '@peeringwar/sim';
import { addBlockedReason, initialArmy, maxSquads, suggestedArmy } from '../armyPick';
import { BAL, PAYLOAD_NAME, game, housingOf, type RaidCtx } from '../game';
import { borderIds, predictFlood, starText } from '../predict';
import { REPEAT_STAR_PCT, coreDef } from '../progress';
import { nodeName } from '../raidToasts';
import { useModal } from './modal';
import { PAYLOAD_META } from '../payloads';

const PAYLOAD_DESC: Record<PayloadKind, string> = {
  ping: 'Heads for the nearest service and jams thin cables on the way.',
  syn: 'Gate breaker: five times the damage against firewalls.',
  amp: 'Cable breaker: parks on a cable with no backup and floods it.',
  http: PAYLOAD_META.http.desc,
  slowloris: PAYLOAD_META.slowloris.desc,
  frag: PAYLOAD_META.frag.desc,
};
const ARMY_KEY = 'pw.army.v1';
const UNIT_PLURAL: Record<PayloadKind, string> = { ping: 'Pings', syn: 'SYN Floods', amp: 'Amplifiers', http: 'HTTP Floods', slowloris: 'Slowloris', frag: 'Frag Storms' };

/** "4 squads (20 Pings)" for squads of several units; "3 SYN Floods" when a squad is one unit. */
export function squadsLabel(k: PayloadKind, n: number): string {
  const per = BAL.payloads[k].squad;
  if (per === 1) return `${n} ${n === 1 ? PAYLOAD_NAME[k] : UNIT_PLURAL[k]}`;
  return `${n} squad${n === 1 ? '' : 's'} (${n * per} ${UNIT_PLURAL[k]})`;
}

export function ArmyBuilder({ ctx, onClose }: { ctx: RaidCtx; onClose: () => void }) {
  const budget = game.core.armyMbps;
  const pays = game.core.payloads;
  const per = (k: PayloadKind) => BAL.payloads[k].housing * BAL.payloads[k].squad;
  const net = ctx.kind === 'campaign' ? CAMPAIGN.find((c) => c.key === ctx.key) : null;
  const best = net ? game.profile.best[net.key] ?? 0 : 0;
  // B7: the network's known opening, if this Core can field it (payloads unlocked, fits the budget).
  const suggested = suggestedArmy(net, game.core);
  // T3: a campaign network always opens on its known opening (never the last level's army carried
  // over); test attacks and networks without one start from the last army you used (armyPick.ts).
  const [army, setArmy] = useState<Record<PayloadKind, number>>(() => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(ARMY_KEY) ?? 'null'); } catch { return null; } })();
    return initialArmy({ net, core: game.core, saved });
  });
  const box = useRef<HTMLDivElement>(null);
  // Escape closes, focus moves to the first stepper, Tab is trapped, focus returns to the card.
  useModal(box, onClose);
  const used = housingOf(army);
  const isSuggested = !!suggested && (Object.keys(army) as PayloadKind[]).every((k) => army[k] === suggested[k]);
  // What the default door does with these Pings (real sim, see predict.ts): one a second, from the first Border Router.
  const layout = net ? net.layout : game.ed.layout;
  const door = borderIds(layout)[0];
  const doors = borderIds(layout).length;
  const pred = door !== undefined && army.ping > 0 ? predictFlood(layout, door, { payload: 'ping', squads: army.ping, gap: 10 }) : null;
  // Replays pay REPEAT_STAR_PCT% for stars you already have (game.ts award()); new stars pay in full.
  const perStar = net ? coreDef(net.core).starCredits : 0;
  const repeatPay = Math.floor((best * perStar * REPEAT_STAR_PCT) / 100);
  const start = () => {
    localStorage.setItem(ARMY_KEY, JSON.stringify(army));
    game.startRaid(army, ctx);
    onClose();
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div ref={box} className="modal army" role="dialog" aria-modal="true" aria-labelledby="army-h" onClick={(e) => e.stopPropagation()}>
        {net ? (
          <>
            <p className="eyebrow">Network {net.num} · Core {net.core}</p>
            <h2 id="army-h">{net.name}</h2>
            <p className="lede">{net.idea}</p>
            <p className="muted small">Tip: {net.hint}{best > 0 && <> · Your best: {'★'.repeat(best)}</>}</p>
            {best > 0 && (
              <p className="muted small repeat-pay">
                {best >= 3
                  ? <>Already cleared: a repeat 3★ pays ₵{repeatPay} ({REPEAT_STAR_PCT}% of ₵{perStar} a star).</>
                  : <>Repeat pay: your {best}★ pays ₵{repeatPay} again ({REPEAT_STAR_PCT}%); each new star pays ₵{perStar}.</>}
              </p>
            )}
            {suggested && net.opening && (
              <div className="opening">
                <p className="small"><b>Known opening (reaches {net.opening.stars}★):</b> {net.opening.text}</p>
                <button className="btn secondary small" disabled={isSuggested} onClick={() => setArmy({ ...suggested })}>
                  {isSuggested ? 'Suggested army selected' : 'Use suggested army'}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="eyebrow">Test attack · no rewards</p>
            <h2 id="army-h">Attack your own network</h2>
          </>
        )}
        <div className="capacity">
          <span>Attack capacity</span>
          <b>{Math.round((100 * used) / budget)}% used</b>
        </div>
        <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={used} aria-label="Attack capacity used"><div style={{ width: `${(100 * used) / budget}%` }} /></div>
        {pays.map((k) => {
          // T3: a disabled "More" always says why, and what to remove to make room.
          const blocked = addBlockedReason(army, k, game.core);
          const reasonId = `army-full-${k}`;
          const max = maxSquads(k, budget);
          return (
            <div key={k} className="army-row">
              <div>
                <b>{PAYLOAD_NAME[k]}</b> <span className="muted small">{BAL.payloads[k].squad > 1 ? `${BAL.payloads[k].squad} ${UNIT_PLURAL[k]} per squad` : 'one per squad'} · {Math.round((100 * per(k)) / budget)}% of capacity each · up to {max}{BAL.payloads[k].squad > 1 ? ` squad${max === 1 ? '' : 's'}` : ''}</span>
                <div className="small">{squadsLabel(k, army[k])}</div>
                <div className="muted small">{PAYLOAD_DESC[k]}</div>
                <div id={reasonId} className="muted small army-full" aria-live="polite">{blocked ?? ''}</div>
              </div>
              <div className="stepper">
                <button aria-label={`Fewer ${PAYLOAD_NAME[k]}`} onClick={() => setArmy({ ...army, [k]: Math.max(0, army[k] - 1) })}>−</button>
                <span aria-live="polite">{army[k]}</span>
                <button aria-label={`More ${PAYLOAD_NAME[k]}`} aria-describedby={blocked ? reasonId : undefined} disabled={!!blocked} onClick={() => setArmy({ ...army, [k]: army[k] + 1 })}>+</button>
              </div>
            </div>
          );
        })}
        {/* The naive prediction only models all Pings into the first door; it would contradict a mixed known opening. */}
        {pred && door !== undefined && !isSuggested && (
          <p className="small prediction">
            <b>Pings only, all into {nodeName(layout, door)}, one a second →</b> ≈{pred.pctDark}% dark, {starText(pred)}.
            {doors > 1 && <> Compare all {doors} doors while scouting.</>}
          </p>
        )}
        {pays.length < 3 && <p className="muted small">{pays.length === 1 ? 'SYN Flood unlocks at Core 2, Amplifier at Core 3.' : 'Amplifier unlocks at Core 3.'}</p>}
        <div className="row end">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={used === 0} onClick={start}>Start raid</button>
        </div>
      </div>
    </div>
  );
}
