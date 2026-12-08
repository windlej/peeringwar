import { useEffect, useRef, useState } from 'react';
import { BONUS, CAMPAIGN, type CampaignNetwork } from '@peeringwar/sim';
import { game, type RaidCtx } from '../game';
import { prefersReducedMotion } from '../fx';
import { takeRequestedNetwork } from '../mapFocus';
import { thumbOpts, type ThumbState } from '../mapThumb';
import { drawLayout, stopLayout } from '../nightArt';
import { OP_META, PAYLOAD_META } from '../payloads';
import { REPEAT_STAR_PCT, chapter, coreDef, type CoreLevel } from '../progress';
import { bonusNote, chapterMeta, chapterProgress, coreGateText, payoutHint } from '../progressCopy';
import { AttackIcon, type AttackKind } from './AttackIcon';

const attackName = (k: AttackKind) => (k in PAYLOAD_META ? PAYLOAD_META[k as keyof typeof PAYLOAD_META].name : OP_META[k as keyof typeof OP_META].name);

/**
 * A Map card's picture, in the "Lights on" look: dark when locked, lit and still until it's
 * 3-starred, then a tiny looping raid (cold packets in, lights out, lights back on). The loop holds
 * still under reduced motion, and only runs while the card is on screen (nightArt.ts).
 */
export function NetArt({ net, state = 'lit', className }: { net: CampaignNetwork; state?: ThumbState; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const draw = () => drawLayout(c, net.layout, thumbOpts(net.key, net.layout, state, net.num * 31));
    document.fonts.ready.then(draw);
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => { ro.disconnect(); stopLayout(c); };
  }, [net, state]);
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

function NetCard({ n, locked, unlockCore, onAttack, reduced }: {
  n: CampaignNetwork; locked: boolean; unlockCore: CoreLevel; onAttack: (ctx: RaidCtx) => void; reduced: boolean;
}) {
  const p = game.profile;
  const best = p.best[n.key] ?? 0;
  const pay = payoutHint(n.core, best);
  const teaches = n.teaches ?? [];
  const state: ThumbState = locked ? 'locked' : best >= 3 && !reduced ? 'raid' : 'lit';
  const bonusText = n.bonus ? ` Bonus network${teaches.length ? `: teaches ${teaches.map(attackName).join(' and ')}` : ''}. Its stars don’t count toward a Core upgrade.` : '';
  return (
    <button id={`net-${n.key}`} className={`net-card${n.bonus ? ' bonus' : ''}${best >= 3 ? ' cleared' : ''}`} disabled={locked}
      onClick={() => onAttack({ kind: 'campaign', key: n.key })}
      aria-label={`${n.bonus ? '' : `${n.num}. `}${n.name}: ${n.idea} Best ${best} of 3 stars.${bonusText}${!locked ? ` ${pay}.` : ''}${locked ? ` Locked: unlocks at Core ${unlockCore}.` : ''}`}>
      <span className="net-art-wrap">
        <NetArt net={n} state={state} className="net-art" />
        {n.bonus && <span className="bonus-tag" aria-hidden="true">Bonus</span>}
        {locked && <span className="art-lock" aria-hidden="true"><LockIcon /></span>}
      </span>
      <div className="net-body">
        {n.bonus ? <span className="num">Bonus · Core {n.core}</span> : <span className="num">{String(n.num).padStart(2, '0')}</span>}
        <b>{n.name}</b>
        <span className="idea">{n.idea}</span>
        {teaches.length > 0 && (
          <span className="teaches" aria-hidden="true">
            Teaches {teaches.map((k) => <span key={k} className="teach"><AttackIcon kind={k} size={18} />{attackName(k)}</span>)}
          </span>
        )}
        {!locked && best > 0 && <span className="repeat">{pay}</span>}
        {locked ? (
          <span className="lock" aria-hidden="true"><LockIcon />Unlocks at Core {unlockCore}</span>
        ) : (
          <span className="stars" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i < best ? 'on' : ''}>★</i>)}</span>
        )}
      </div>
    </button>
  );
}

/** Stars toward the next Core, as a bar: the same count the chapter line gives in words. */
function ChapterBar({ c }: { c: CoreLevel }) {
  const cp = chapterProgress(game.profile, c);
  if (!cp.need) return null;
  return (
    <div className={`ch-bar${cp.done ? ' done' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={cp.need} aria-valuenow={cp.have}
      aria-label={`Stars toward Core ${c + 1}`} aria-valuetext={cp.text}>
      {Array.from({ length: cp.need }, (_, i) => <i key={i} className={i < cp.have ? 'on' : ''} />)}
    </div>
  );
}

export function MapScreen({ onAttack }: { onAttack: (ctx: RaidCtx) => void }) {
  const p = game.profile;
  const gate = coreGateText(p);
  const [reduced] = useState(prefersReducedMotion);
  // The Core reveal's "Try it": scroll to the lesson network and open it, as a click would.
  useEffect(() => {
    const key = takeRequestedNetwork();
    const net = key ? [...CAMPAIGN, ...BONUS].find((n) => n.key === key) : undefined;
    if (!net || net.core > p.core) return;
    const card = document.getElementById(`net-${net.key}`);
    card?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    card?.focus({ preventScroll: true });
    onAttack({ kind: 'campaign', key: net.key });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="map">
      <div className="map-inner">
        <header className="map-head">
          <p className="eyebrow">Single player · {CAMPAIGN.length} networks{BONUS.length ? ` + ${BONUS.length} bonus` : ''}</p>
          <h1>The Map</h1>
          <p className="lede">
            Each network teaches one idea. Stars from your current chapter unlock the next Core.
            New stars pay in full; stars you already have pay {REPEAT_STAR_PCT}% when you replay.
          </p>
          {gate && <p className="chapter-meta"><b>{gate}</b></p>}
        </header>
        {([1, 2, 3, 4, 5] as CoreLevel[]).map((c) => {
          const def = coreDef(c);
          const locked = c > p.core;
          const bonus = BONUS.filter((b) => b.core === c);
          return (
            <section key={c} className={`chapter ${locked ? 'locked' : ''} ${c === p.core ? 'current' : ''}`} aria-labelledby={`ch-${c}`}>
              <div className="chapter-head">
                <p className="eyebrow">Core {c}</p>
                <h2 id={`ch-${c}`}>{def.title}</h2>
                {/* A sibling of the h2, not ::after content, so the heading's name stays the chapter title (D8). */}
                {c === p.core && <p className="here">You are here</p>}
                <p className="chapter-meta">
                  {locked ? `Reach Core ${c} to open` : chapterMeta(p, c)}
                </p>
                {!locked && <ChapterBar c={c} />}
              </div>
              <div className="chapter-body">
                <div className="cards">
                  {chapter(c).map((n) => <NetCard key={n.key} n={n} locked={locked} unlockCore={c} onAttack={onAttack} reduced={reduced} />)}
                </div>
                {bonus.length > 0 && (
                  <div className="bonus-row">
                    <p className="bonus-note">{bonusNote(c)}</p>
                    <div className="cards">
                      {bonus.map((n) => <NetCard key={n.key} n={n} locked={locked} unlockCore={c} onAttack={onAttack} reduced={reduced} />)}
                    </div>
                  </div>
                )}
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
