import { useEffect, useRef } from 'react';
import { CAMPAIGN, type CampaignNetwork } from '@peeringwar/sim';
import { game, type RaidCtx } from '../game';
import { drawLayout } from '../nightArt';
import { chapter, chapterStars, coreDef, starsToAdvance, type CoreLevel } from '../progress';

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

export function MapScreen({ onAttack }: { onAttack: (ctx: RaidCtx) => void }) {
  const p = game.profile;
  return (
    <div className="map">
      <div className="map-inner">
        <header className="map-head">
          <p className="eyebrow">Single player · {CAMPAIGN.length} networks</p>
          <h1>The Map</h1>
          <p className="lede">Each network teaches one idea. Stars from your current chapter unlock the next Core.</p>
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
                <p className="chapter-meta">
                  {locked ? `Reach Core ${c} to open` : <><b>{have}</b> of 9 stars{need ? ` · ${need} unlock Core ${c + 1}` : ''}</>}
                </p>
              </div>
              <div className="cards">
                {chapter(c).map((n) => {
                  const best = p.best[n.key] ?? 0;
                  return (
                    <button key={n.key} className="net-card" disabled={locked} onClick={() => onAttack({ kind: 'campaign', key: n.key })}
                      aria-label={`${n.num}. ${n.name}: ${n.idea} Best ${best} of 3 stars.${locked ? ' Locked.' : ''}`}>
                      <NetArt net={n} className="net-art" />
                      <div className="net-body">
                        <span className="num">{String(n.num).padStart(2, '0')}</span>
                        <b>{n.name}</b>
                        <span className="idea">{n.idea}</span>
                        <span className="stars" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i < best ? 'on' : ''}>★</i>)}</span>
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
