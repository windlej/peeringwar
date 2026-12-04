import { useRef, useState } from 'react';
import { CAMPAIGN, type PayloadKind } from '@peeringwar/sim';
import { BAL, PAYLOAD_NAME, game, housingOf, type RaidCtx } from '../game';
import { useModal } from './modal';

const PAYLOAD_DESC: Record<PayloadKind, string> = {
  ping: 'Swarm of five. Hits the nearest service. Too many at once jam a thin cable.',
  syn: 'Gate breaker: five times the damage against firewalls.',
  amp: 'Cable breaker: parks on a cable with no backup and floods it.',
};
const ARMY_KEY = 'pw.army.v1';

export function ArmyBuilder({ ctx, onClose }: { ctx: RaidCtx; onClose: () => void }) {
  const budget = game.core.armyMbps;
  const pays = game.core.payloads;
  const per = (k: PayloadKind) => BAL.payloads[k].housing * BAL.payloads[k].squad;
  const net = ctx.kind === 'campaign' ? CAMPAIGN.find((c) => c.key === ctx.key) : null;
  const best = net ? game.profile.best[net.key] ?? 0 : 0;
  // B7: the network's known opening, if this Core can field it (payloads unlocked, fits the budget).
  const suggested = (() => {
    if (!net?.opening) return null;
    const a: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0 };
    for (const [k, n] of Object.entries(net.opening.army) as [PayloadKind, number][]) {
      if (n > 0 && !pays.includes(k)) return null;
      a[k] = n;
    }
    return housingOf(a) <= budget ? a : null;
  })();
  const [army, setArmy] = useState<Record<PayloadKind, number>>(() => {
    // Last army you used, trimmed to what this Core allows; otherwise all Pings.
    const saved = (() => { try { return JSON.parse(localStorage.getItem(ARMY_KEY) ?? 'null'); } catch { return null; } })();
    const a: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0 };
    if (saved) for (const k of pays) a[k] = saved[k] ?? 0;
    if (!saved || housingOf(a) > budget || housingOf(a) === 0) return { ping: Math.floor(budget / per('ping')), syn: 0, amp: 0 };
    return a;
  });
  const box = useRef<HTMLDivElement>(null);
  // Escape closes, focus moves to the first stepper, Tab is trapped, focus returns to the card.
  useModal(box, onClose);
  const used = housingOf(army);
  const isSuggested = !!suggested && (Object.keys(army) as PayloadKind[]).every((k) => army[k] === suggested[k]);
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
            {suggested && net.opening && (
              <div className="opening">
                <p className="small"><b>Known opening:</b> {net.opening.text}</p>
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
          <b>{used / 1000} / {budget / 1000} Gbps</b>
        </div>
        <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={used} aria-label="Attack capacity used"><div style={{ width: `${(100 * used) / budget}%` }} /></div>
        {pays.map((k) => (
          <div key={k} className="army-row">
            <div>
              <b>{PAYLOAD_NAME[k]}</b> <span className="muted small">{per(k) / 1000} Gbps per {BAL.payloads[k].squad > 1 ? 'squad' : 'unit'}</span>
              <div className="muted small">{PAYLOAD_DESC[k]}</div>
            </div>
            <div className="stepper">
              <button aria-label={`Fewer ${PAYLOAD_NAME[k]}`} onClick={() => setArmy({ ...army, [k]: Math.max(0, army[k] - 1) })}>−</button>
              <span aria-live="polite">{army[k]}</span>
              <button aria-label={`More ${PAYLOAD_NAME[k]}`} disabled={used + per(k) > budget} onClick={() => setArmy({ ...army, [k]: army[k] + 1 })}>+</button>
            </div>
          </div>
        ))}
        {pays.length < 3 && <p className="muted small">{pays.length === 1 ? 'SYN Flood unlocks at Core 2, Amplifier at Core 3.' : 'Amplifier unlocks at Core 3.'}</p>}
        <div className="row end">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={used === 0} onClick={start}>Start raid</button>
        </div>
      </div>
    </div>
  );
}
