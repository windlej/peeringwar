import { useEffect, useRef } from 'react';
import { CAMPAIGN, type CampaignNetwork } from '@peeringwar/sim';
import { game, type RaidCtx } from '../game';
import { drawLayout } from '../nightArt';
import { REPEAT_STAR_PCT, chapter, chapterStars, coreDef, starsToAdvance, type CoreLevel } from '../progress';

export function NetArt({ net, className }: { net: CampaignNetwork; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const draw = () => drawLayout(c, net.layout, { seed: net.num * 31, homes: 26, costs: false });
    document.fonts.ready.then(draw);
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [net]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="2" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

/** " · Core 2 needs 5★ + ₵250 · 2 more stars", or what's left once the star gate is met (D4/C2). */
function gateCopy(c: CoreLevel, have: number, need: number, current: CoreLevel): string {
  if (!need) return '';
  const next = coreDef((c + 1) as CoreLevel);
  if (current > c) return ` · Core ${c + 1} unlocked`;
  if (have >= need) return ` · ${need}★ reached: upgrade to Core ${c + 1} on Home for ₵${next.upgradeCost}`;
  const left = need - have;
  return ` · Core ${c + 1} needs ${need}★ + ₵${next.upgradeCost} · ${left} more star${left > 1 ? 's' : ''} to go`;
}

export function MapScreen({ onAttack }: { onAttack: (ctx: RaidCtx) => void }) {
  const p = game.profile;
  return (
    <div className="map">
      <div className="map-inner">
        <header className="map-head">
          <p className="eyebrow">Single player · {CAMPAIGN.length} networks</p>
          <h1>The Map</h1>
          <p className="lede">
            Each network teaches one idea. Stars from your current chapter unlock the next Core.
            New stars pay in full; a repeat clear pays {REPEAT_STAR_PCT}%.
          </p>
        </header>
        {([1, 2, 3, 4, 5] as CoreLevel[]).map((c) => {
          const def = coreDef(c);
          const locked = c > p.core;
          const have = chapterStars(p, c);
          const need = starsToAdvance(c);
          return (
            <section key={c} className={`chapter ${locked ? 'locked' : ''} ${c === p.core ? 'current' : ''}`} aria-labelledby={`ch-${c}`}>
              <div className="chapter-head">
                <p className="eyebrow">Core {c}</p>
                <h2 id={`ch-${c}`}>{def.title}</h2>
                {/* A sibling of the h2, not ::after content, so the heading's name stays the chapter title (D8). */}
                {c === p.core && <p className="here">You are here</p>}
                <p className="chapter-meta">
                  {locked ? `Reach Core ${c} to open` : <><b>{have}</b> of 9 stars{gateCopy(c, have, need, p.core)}</>}
                </p>
              </div>
              <div className="cards">
                {chapter(c).map((n) => {
                  const best = p.best[n.key] ?? 0;
                  return (
                    <button key={n.key} className="net-card" disabled={locked} onClick={() => onAttack({ kind: 'campaign', key: n.key })}
                      aria-label={`${n.num}. ${n.name}: ${n.idea} Best ${best} of 3 stars.${!locked && best >= 3 ? ` Repeat clear pays ${REPEAT_STAR_PCT}%.` : ''}${locked ? ` Locked: unlocks at Core ${c}.` : ''}`}>
                      <NetArt net={n} className="net-art" />
                      <div className="net-body">
                        <span className="num">{String(n.num).padStart(2, '0')}</span>
                        <b>{n.name}</b>
                        <span className="idea">{n.idea}</span>
                        {!locked && best >= 3 && <span className="repeat">repeat clear · {REPEAT_STAR_PCT}% pay</span>}
                        {locked ? (
                          <span className="lock" aria-hidden="true"><LockIcon />Unlocks at Core {c}</span>
                        ) : (
                          <span className="stars" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i < best ? 'on' : ''}>★</i>)}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        <div className="map-foot">
          <button className="btn secondary" onClick={() => game.go('home')}>Back to your network</button>
        </div>
      </div>
    </div>
  );
}
