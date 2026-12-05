import { game } from '../game';
import { LEGEND, atRisk, defenseTally, outageBreakdown, outageGapText, starLines, starProgress, type LegendEntry } from '../combatView';
import './combat.css';

/**
 * Live star conditions, inline in the HUD's top row: "★ 50% outage 36% / 50% —", "★ NOC dark ✓",
 * "★ All dark — 1 Border Router left". Each pill's title/aria says why it is or isn't earned.
 */
export function StarChecklist() {
  const r = game.raid;
  if (!r) return null;
  const p = starProgress(r.sim);
  const lines = starLines(p);
  const count = lines.filter((l) => l.met).length;
  return (
    <ul className="cbt-stars" aria-label={`Stars: ${count} of 3 earned`}>
      {lines.map((l) => {
        // The all-dark hint is long; the pill carries a short form and the full sentence in title/aria.
        const short = l.key === 'all' && !l.met && p.all.bordersLeft > 0
          ? `${p.all.bordersLeft} Border Router${p.all.bordersLeft === 1 ? '' : 's'} left`
          : l.detail;
        const full = `${l.label}: ${l.why}`;
        return (
          <li key={l.key} className={l.met ? 'on' : ''} title={full} aria-label={full}>
            <span aria-hidden="true">★ {l.label}{short ? <em> {short}</em> : null} <b>{l.met ? '✓' : '—'}</b></span>
          </li>
        );
      })}
    </ul>
  );
}

function Swatch({ k }: { k: LegendEntry['key'] }) {
  return <i className={`cbt-sw cbt-sw-${k}`} aria-hidden="true" />;
}

/** Compact collapsible map key; wording shared with Help (clarity-pass contract item 5). */
export function MapLegend() {
  const entries = LEGEND.filter((e) => e.key !== 'lock'); // locks are a Map-screen thing, not a raid board
  return (
    <details className="cbt-legend">
      <summary>Map key</summary>
      <ul>
        {entries.map((e) => (
          <li key={e.key}><Swatch k={e.key} />{e.text}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * During the attack: what is being cut off (soonest first), which cables are jammed, what is already
 * dark — and, once any defense has destroyed a squad, the top 3 defenses stopping your squads.
 */
export function AtRiskList() {
  const r = game.raid;
  if (!r) return null;
  const items = atRisk(r.sim, r.setup.layout);
  const stoppers = defenseTally(r.sim, r.setup.layout).slice(0, 3);
  const MAX = 7;
  const shown = items.slice(0, MAX);
  return (
    <section className="cbt-risk" aria-label="At risk">
      <h2>At risk</h2>
      {shown.length === 0 ? (
        <p className="cbt-quiet">Nothing cut off yet. Jam a cable to cut off the buildings behind it.</p>
      ) : (
        <ul>
          {shown.map((it) => (
            <li key={it.key} className={`cbt-${it.tone}`}>
              <b>{it.name}</b> — {it.state}
            </li>
          ))}
          {items.length > MAX && <li className="cbt-quiet">+{items.length - MAX} more</li>}
        </ul>
      )}
      {stoppers.length > 0 && (
        <div className="cbt-stoppers">
          <h3 id="cbt-stoppers-h">Stopping your squads</h3>
          <ul aria-labelledby="cbt-stoppers-h">
            {stoppers.map((d) => (
              <li key={d.id}>
                <b>{d.name}</b> — {d.kills} squad{d.kills === 1 ? '' : 's'} destroyed{d.note ? <span className="cbt-note"> ({d.note})</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * The 50%-outage gap, in words, under the HUD's top row: "5 of 9 buildings dark = 36% outage, 50%
 * needed. Outage is weighted by building size: still lit, NOC 28%, …". Hidden once the star is earned
 * and before anything is dark (the pill's "0% / 50%" says enough then).
 */
export function OutageGap() {
  const r = game.raid;
  if (!r || r.phase === 'scout') return null;
  const b = outageBreakdown(r.sim);
  const text = outageGapText(r.setup.layout, b);
  if (!text || b.darkCount === 0) return null;
  return <p className="cbt-gap" role="note">{text}</p>;
}
