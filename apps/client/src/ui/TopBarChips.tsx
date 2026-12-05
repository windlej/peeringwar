import { useEffect, useState } from 'react';
import { game } from '../game';
import { totalStars } from '../progress';
import { incomeLabel, totalStarsLabel } from '../progressCopy';

/**
 * The top bar's money and star chips. Owns its own visibility, so App.tsx can mount it
 * unconditionally: credits and lifetime stars outside raids, the revenue chip on Home only,
 * and nothing in the sandbox.
 */
export function TopBarChips() {
  const s = game.screen;
  if (game.sandbox) return null;
  const p = game.profile;
  const stars = totalStarsLabel(totalStars(p));
  return (
    <>
      {s !== 'raid' && (
        <>
          <span className="chip" title="Credits: spend on Core upgrades and building levels">₵ {p.credits.toLocaleString()} <small>credits</small></span>
          {/* Lifetime stars, not chapter progress: Home and The Map show "N of 5★ toward Core 2". */}
          <span className="chip" title={stars.aria} aria-label={stars.aria}><b className="star" aria-hidden="true">★</b> {stars.text}</span>
        </>
      )}
      {s === 'home' && <RevenueChip />}
    </>
  );
}

/** Uptime revenue waiting to be collected. It ticks up while you watch. */
function RevenueChip() {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => { game.accrueRevenue(); tick((x) => x + 1); }, 5000);
    return () => clearInterval(t);
  }, []);
  const pending = Math.floor(game.profile.revenue.pending);
  const cap = game.storage;
  const rate = game.incomeRate;
  const full = pending >= cap;
  const inc = incomeLabel(rate, cap);
  const title = rate > 0
    ? `${inc.aria}. Credit Vaults hold more.${full ? ' Storage is full: collect it, or new income is lost.' : ''}`
    : 'No revenue while your network has problems. Fix them in the editor.';
  const name = pending > 0 ? `Collect ₵${pending} of stored revenue. ${title}` : title;
  return (
    <button className={`chip revenue ${full ? 'full' : ''}`} disabled={pending <= 0} onClick={() => game.collectRevenue()} title={title} aria-label={name}>
      <i className="rev-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * game.profile.revenue.pending) / cap)}%` }} /></i>
      {pending > 0 ? <>Collect ₵{pending}</> : rate > 0 ? <>+₵{rate}/h</> : <>No revenue</>}
      <small>{full ? 'storage full' : pending > 0 || rate > 0 ? `holds ₵${cap}` : ''}</small>
    </button>
  );
}
