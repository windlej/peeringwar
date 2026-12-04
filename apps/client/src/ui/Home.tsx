import { useEffect, useState } from 'react';
import { game, type RaidCtx } from '../game';
import { globalFeed, raidsLastHour } from '../globalFeed';
import { chapterStars, coreDef, nextNetwork, starsToAdvance, upgradeBlock, type CoreLevel } from '../progress';
import { Glyph } from './Glyph';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export function Home({ onAttack }: { onAttack: (ctx: RaidCtx) => void }) {
  const p = game.profile;
  const core = coreDef(p.core);
  const next = p.core < 5 ? coreDef((p.core + 1) as CoreLevel) : null;
  const have = chapterStars(p, p.core);
  const need = starsToAdvance(p.core);
  const block = upgradeBlock(p);
  const target = nextNetwork(p);
  const hubs = game.ed.layout.nodes.filter((n) => n.kind === 'hub');
  const homes = hubs.reduce((s, n) => s + 34 + 14 * n.level, 0);
  const errors = game.ed.issues.filter((i) => i.severity === 'error').length;
  const weak = game.ed.spofLinks.size;
  const amp = core.payloads.includes('amp');
  const unseen = p.overnight.filter((r) => !r.seen).length;

  return (
    <div className="home">
      <section className="home-core" aria-labelledby="core-h">
        <p className="eyebrow">Your network · AS{p.asn}</p>
        <h1 id="core-h">Core {p.core}<span className="tier">{core.title}</span></h1>
        <p className="lede">
          {hubs.length === 0
            ? 'No customers yet. Add a Customer Hub so there’s someone to keep the lights on for.'
            : `${homes} homes on ${hubs.length} hub${hubs.length > 1 ? 's' : ''} expect the lights to stay on.`}
        </p>

        {next ? (
          <div className="progress">
            <p className="eyebrow">Next: Core {next.level} · {next.title}</p>
            <div className="pips" role="img" aria-label={`${Math.min(have, need)} of ${need} stars`}>
              {Array.from({ length: need }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}
            </div>
            <p className="count">{Math.min(have, need)} of {need} stars from the {core.title} chapter</p>
            <ul className="unlocks">
              {next.unlocks.map((u) => (
                <li key={u.name}><Glyph icon={u.icon} /><div><b>{u.name}</b><span>{u.what}</span></div></li>
              ))}
            </ul>
            <button className="btn primary" disabled={!!block} onClick={() => game.upgradeCore()}>
              Upgrade to Core {next.level}{!block ? ` · ₵${next.upgradeCost}` : ''}
            </button>
            <p className="lock-note">
              {block?.kind === 'stars' && `Earn ${block.need} more star${block.need > 1 ? 's' : ''} on the Map to unlock.`}
              {block?.kind === 'credits' && `Ready. You need ₵${block.need} more credits.`}
              {!block && 'Ready to climb.'}
            </p>
          </div>
        ) : (
          <div className="progress">
            <p className="eyebrow">Top of this build</p>
            <p className="count">Metro Carrier is the highest Core for now. Three-star the whole Map, then make your network one nobody can.</p>
          </div>
        )}
      </section>

      <div className="home-side">
      <aside className="overnight" aria-labelledby="on-h">
        <p className="eyebrow">Overnight{unseen > 0 && <span className="new">{unseen} new</span>}</p>
        {p.overnight.length === 0 ? (
          <>
            <h2 id="on-h">A quiet night so far</h2>
            <p className="muted">
              {p.raidsPlayed === 0
                ? 'Win your first raid on the Map and other networks start to notice yours.'
                : 'Ghost ASNs raid your saved network while you’re away. Check back later.'}
            </p>
          </>
        ) : (
          <>
            <h2 id="on-h">{p.overnight.filter((r) => r.stars > 0).length === 0 ? 'Your network held' : 'Your network was hit'}</h2>
            {p.overnight.slice(0, 3).map((r) => (
              <div key={r.id} className="raid-row">
                <div className="who">{r.attacker}<small>{r.tactic} · {ago(r.at)}</small></div>
                <span className={r.stars ? 'hit' : 'held'}>{r.stars ? `${'★'.repeat(r.stars)} ${(r.outageBp / 100).toFixed(0)}% dark` : `Held${r.credits ? ` · +₵${r.credits}` : ''}`}</span>
                <button className="link" onClick={() => { game.markOvernightSeen(); game.openReplay(r.replay, { kind: 'overnight', id: r.id }); }}>Watch</button>
              </div>
            ))}
          </>
        )}
        {p.raidsPlayed > 0 && (
          <button className="link quiet" onClick={() => { game.checkOvernight(1); game.changed(); }} title="Prototype helper: run one Ghost ASN raid now">
            Simulate a night
          </button>
        )}
      </aside>
      <GlobalFeed />
      </div>

      <div className="home-status" aria-label="Network status">
        {errors > 0 ? (
          <div className="stat warn"><b>{errors}</b><span>{errors > 1 ? 'Problems' : 'Problem'} to fix: raids skip your network until then</span></div>
        ) : (
          <div className="stat"><b>100%</b><span>Lights on</span></div>
        )}
        <div className="stat"><b>{homes}</b><span>Homes served</span></div>
        {amp && <div className="stat"><b>{weak}</b><span>{weak === 1 ? 'Weak cable' : 'Weak cables'}</span></div>}
      </div>

      <div className="home-go">
        <p className="next">Next on the Map: <b>{target.name}</b> · {target.idea}</p>
        <div className="row">
          <button className="btn secondary" onClick={() => game.go('editor')}>Edit network</button>
          <button className="btn secondary" onClick={() => game.go('log')}>Battle log</button>
          <button className="btn secondary" onClick={() => game.go('map')}>The Map</button>
          <button className="btn primary huge" onClick={() => onAttack({ kind: 'campaign', key: target.key })}>Attack</button>
        </div>
      </div>
    </div>
  );
}

const sinceShort = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`;
};

/** Simulated raids between other networks, until multiplayer brings real ones. */
function GlobalFeed() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const feed = globalFeed(now, 7);
  return (
    <aside className="feed" aria-labelledby="feed-h">
      <p className="eyebrow">
        <span className="live" aria-hidden="true" />Global attack log
        <span className="sim" title="There is no multiplayer yet: these raids are generated">Simulated</span>
      </p>
      <h2 id="feed-h">{raidsLastHour(now).toLocaleString()} raids in the last hour</h2>
      <ol className="feed-list" aria-live="off">
        {feed.map((e) => (
          <li key={e.id}>
            <div className="who">
              <b>{e.attacker}</b> <span className="muted">hit</span> <b>{e.defender}</b>
              <small>{e.tactic} · {sinceShort(e.at)} ago</small>
            </div>
            <span className={e.stars ? 'hit' : 'held'}>{e.stars ? `${'★'.repeat(e.stars)} ${e.outagePct}%` : 'Held'}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
