import type { KeyboardEvent } from 'react';
import { findNetwork, type OpKind, type PayloadKind } from '@peeringwar/sim';
import { BAL, game } from '../game';
import { adviceFor } from '../advice';
import { capacitySent, opCards, opHint, payCards, recommendedKinds, type PayCard } from '../armyBar';
import { OP_META, PAYLOAD_META } from '../payloads';
import { roveRadio, squadsLeft } from '../raidControls';
import { ATTACK_TINT, AttackIcon } from './AttackIcon';

/**
 * The in-raid army bar (CoC-style): one card per payload in the army with its icon, squads left,
 * housing and short name, a meter of what has been sent, and the Ops row to the right. A proper
 * radiogroup (arrow keys rove, 1–9 pick); Ops are toggle buttons (Q/W/E arm, Esc disarms).
 * Each card's tooltip says what it does and why you'd pick it on this network right now.
 */
/** The advice under a card's own name drops the repeated "HTTP Flood: " lead-in. */
function whyLine(text: string, name: string): string {
  const lead = `${name}: `;
  const t = text.startsWith(lead) ? text.slice(lead.length) : text;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function ArmyBar() {
  const r = game.raid!;
  const scout = r.phase === 'scout';
  const attack = r.phase === 'attack';
  const left = (k: PayloadKind) => game.armyLeft(k);
  const cards = payCards(r.setup.army, left);
  const cap = capacitySent(r.setup.army, left);
  const ops = opCards(r.setup.ops, (o) => game.opsLeft(o));
  const net = r.ctx.kind === 'campaign' ? findNetwork(r.ctx.key) : null;
  const rec = recommendedKinds(net);
  const recTip = net?.opening ? `Known opening: ${net.opening.text}` : net?.teaches?.length ? `${net.name} is built to teach this.` : '';
  const usable = (c: PayCard) => scout || !c.empty;
  const choose = (k: PayloadKind) => { r.payload = k; game.changed(); };
  const onPayKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = roveRadio(cards, usable, cards.find((c) => c.kind === r.payload) ?? cards[0], e.key);
    if (!next) return;
    e.preventDefault();
    choose(next.kind);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.army-bar .ab-card[data-kind="${next.kind}"]`)?.focus());
  };
  const toggleOp = (op: OpKind) => game.armOp(r.op === op ? null : op);
  return (
    <div className="army-bar">
      <div className="ab-cap">
        <span className="ab-cap-text">{cap.text}</span>
        <div className="ab-meter" role="meter" aria-label="Army sent" aria-valuemin={0} aria-valuemax={cap.cap} aria-valuenow={cap.sent} aria-valuetext={cap.text}>
          <div style={{ width: `${cap.cap > 0 ? (100 * cap.sent) / cap.cap : 0}%` }} />
        </div>
      </div>
      <div className="ab-cards" role="radiogroup" aria-label="Attack to send" onKeyDown={onPayKey}>
        {cards.map((c) => {
          const meta = PAYLOAD_META[c.kind];
          const on = r.payload === c.kind;
          const empty = !scout && c.empty;
          const tipId = `ab-tip-${c.kind}`;
          const advice = adviceFor(r.sim, c.kind);
          const recd = rec.has(c.kind);
          const size = BAL.payloads[c.kind].squad;
          return (
            <div key={c.kind} className="ab-slot" style={{ ['--tint' as string]: ATTACK_TINT[c.kind] }}>
              <button type="button" role="radio" data-kind={c.kind} aria-checked={on} aria-disabled={empty || undefined}
                tabIndex={on ? 0 : -1} aria-keyshortcuts={c.hotkey ?? undefined} aria-describedby={tipId}
                aria-label={`${meta.name}, ${squadsLeft(c.kind, c.left, size)}, ${c.gbps} Gbps a squad${recd ? ', recommended' : ''}`}
                className={`ab-card ${on ? 'on' : ''} ${empty ? 'empty' : ''}`}
                onClick={() => { if (!empty) choose(c.kind); }}>
                {recd && <span className="ab-rec" aria-hidden="true">Recommended</span>}
                <AttackIcon kind={c.kind} size={30} variant={on ? 'filled' : 'outline'} />
                <b className="ab-count" aria-hidden="true">×{c.left}</b>
                <span className="ab-name" aria-hidden="true">{meta.short}</span>
                <span className="ab-gbps" aria-hidden="true">{empty ? '0 left' : `${c.gbps} Gbps`}</span>
                {c.hotkey && <kbd className="ab-key" aria-hidden="true">{c.hotkey}</kbd>}
              </button>
              <span id={tipId} role="tooltip" className="ab-tip">
                <b>{meta.name}</b> {meta.desc} <span className="ab-why">{whyLine(advice.text, meta.name)}.</span>
                {recd && recTip && <span className="ab-why">Recommended. {recTip}</span>}
              </span>
            </div>
          );
        })}
      </div>
      {ops.length > 0 && (
        <div className="ab-ops" role="group" aria-label="Ops">
          {ops.map((c) => {
            const meta = OP_META[c.op];
            const on = r.op === c.op;
            const off = !attack || c.empty;
            const tipId = `ab-tip-${c.op}`;
            const recd = rec.has(c.op);
            return (
              <div key={c.op} className="ab-slot" style={{ ['--tint' as string]: ATTACK_TINT[c.op] }}>
                <button type="button" data-op={c.op} aria-pressed={on} aria-disabled={off || undefined} aria-keyshortcuts={c.hotkey ?? undefined}
                  aria-describedby={tipId}
                  aria-label={`${meta.name}, ${c.left} left${!attack ? ', casts once the attack starts' : ''}${recd ? ', recommended' : ''}`}
                  className={`ab-card ab-op ${on ? 'on' : ''} ${off ? 'empty' : ''}`}
                  onClick={() => { if (!off) toggleOp(c.op); }}>
                  {recd && <span className="ab-rec" aria-hidden="true">Recommended</span>}
                  <AttackIcon kind={c.op} size={26} variant={on ? 'filled' : 'outline'} />
                  <b className="ab-count" aria-hidden="true">×{c.left}</b>
                  <span className="ab-name" aria-hidden="true">{meta.short}</span>
                  {c.empty && <span className="ab-gbps" aria-hidden="true">0 left</span>}
                  {c.hotkey && <kbd className="ab-key" aria-hidden="true">{c.hotkey}</kbd>}
                </button>
                <span id={tipId} role="tooltip" className="ab-tip">
                  <b>{meta.name}</b> {meta.desc} <span className="ab-why">{whyLine(adviceFor(r.sim, c.op).text, meta.name)}.</span>
                  {!attack && <span className="ab-why">Ops cast once the attack starts.</span>}
                  {recd && recTip && <span className="ab-why">Recommended. {recTip}</span>}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {r.op && attack && (
        <div className="ab-armed" style={{ ['--tint' as string]: ATTACK_TINT[r.op] }}>
          <AttackIcon kind={r.op} size={16} variant="filled" />
          <p role="status">{OP_META[r.op].name} armed. {opHint(r.op, r.lsaCost)}</p>
          {r.op === 'lsa' && (
            <span className="ab-lsa" role="group" aria-label="LSA Injection cost">
              {([1, 100] as const).map((c) => (
                <button key={c} type="button" className={`ab-pill ${r.lsaCost === c ? 'on' : ''}`} aria-pressed={r.lsaCost === c}
                  aria-label={c === 1 ? 'Cost 1: draw traffic onto the cable' : 'Cost 100: push traffic off the cable'}
                  onClick={() => { r.lsaCost = c; game.changed(); }}>
                  {c}
                </button>
              ))}
            </span>
          )}
          <button type="button" className="ab-pill" onClick={() => game.armOp(null)}>Cancel <kbd>Esc</kbd></button>
        </div>
      )}
    </div>
  );
}
