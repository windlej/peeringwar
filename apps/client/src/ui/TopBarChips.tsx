import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { game } from '../game';
import { totalStars } from '../progress';
import { incomeLabel, totalStarsLabel } from '../progressCopy';
import { fxHome, prefersReducedMotion } from '../fx';
import { sfx } from '../sfx';
import { MuteToggle } from './MuteToggle';

/**
 * The top bar's sound toggle, money and star chips. Owns its own visibility, so App.tsx can mount
 * it unconditionally: the sound toggle everywhere (raids and the sandbox too), credits and lifetime
 * stars outside raids, the revenue chip on Home only.
 */
export function TopBarChips() {
  const s = game.screen;
  if (game.sandbox) return <MuteToggle />;
  const p = game.profile;
  const stars = totalStarsLabel(totalStars(p));
  return (
    <>
      <MuteToggle />
      {s !== 'raid' && (
        <>
          <CreditsChip credits={p.credits} />
          {/* Lifetime stars, not chapter progress: Home and The Map show "N of 5★ toward Core 2". */}
          <span className="chip" title={stars.aria} aria-label={stars.aria}><b className="star" aria-hidden="true">★</b> {stars.text}</span>
        </>
      )}
      {s === 'home' && <RevenueChip />}
    </>
  );
}

/** Counts up to a new (higher) value over ~0.7 s; drops and reduced motion jump straight there. */
function useCountUp(value: number): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (value <= start || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = () => {
      const e = Math.min(1, (performance.now() - t0) / 700);
      const k = 1 - (1 - e) ** 3;
      setShown(Math.round(start + (value - start) * k));
      if (e < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

function CreditsChip({ credits }: { credits: number }) {
  const shown = useCountUp(credits);
  return (
    <span className={`chip credits ${shown < credits ? 'counting' : ''}`} title="Credits: spend on Core upgrades and building levels">₵ {shown.toLocaleString()} <small>credits</small></span>
  );
}

/** Credit sparks flying from the collect button to the credits chip (DOM, decorative). */
function flySparks(from: Element, count: number) {
  const to = document.querySelector('.chip.credits');
  if (!to || prefersReducedMotion()) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2;
  const y1 = b.top + b.height / 2;
  const n = Math.max(5, Math.min(14, Math.round(count / 10)));
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i');
    el.className = 'credit-spark';
    el.setAttribute('aria-hidden', 'true');
    // Seeded spread (deterministic per spark index): a little arc up and out before landing.
    const spread = ((i * 37) % 13) - 6;
    el.style.left = `${x0 + spread * 2}px`;
    el.style.top = `${y0}px`;
    el.style.setProperty('--dx', `${x1 - x0 - spread * 2}px`);
    el.style.setProperty('--dy', `${y1 - y0}px`);
    el.style.setProperty('--arc', `${-30 - ((i * 53) % 30)}px`);
    el.style.animationDelay = `${i * 35}ms`;
    document.body.appendChild(el);
    const done = () => el.remove();
    el.addEventListener('animationend', done, { once: true });
    setTimeout(done, 1500 + i * 35);
  }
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
  const name = pending > 0 ? `Collect ₵${pending} of stored revenue (storage holds ₵${cap}). ${title}` : title;
  const pct = Math.min(100, (100 * game.profile.revenue.pending) / cap);
  const collect = (e: MouseEvent<HTMLButtonElement>) => {
    const amount = Math.floor(game.profile.revenue.pending);
    if (amount <= 0) return;
    const btn = e.currentTarget;
    game.collectRevenue();
    fxHome.collectWave();
    sfx.play('collect');
    flySparks(btn, amount);
  };
  return (
    <button className={`chip revenue ${full ? 'full' : ''}`} disabled={pending <= 0} onClick={collect} title={title} aria-label={name}>
      <i className="rev-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></i>
      {pending > 0 ? <>Collect ₵{pending}<small className="rev-of"> / ₵{cap}</small></> : rate > 0 ? <>+₵{rate}/h</> : <>No revenue</>}
      {full ? <small>storage full</small> : pending <= 0 && rate > 0 ? <small>holds ₵{cap}</small> : null}
    </button>
  );
}
