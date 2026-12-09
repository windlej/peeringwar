import { useEffect, useState } from 'react';
import { CAMPAIGN } from '@peeringwar/sim';
import { game, type RaidCtx } from '../game';
import { globalFeed, raidsLastHour } from '../globalFeed';
import { worstOutagePct } from '../overnight';
import { chapterStars, coreDef, starsToAdvance, upgradeBlock, type CoreLevel } from '../progress';
import { chapterProgress, coreGateText, payoutHint } from '../progressCopy';
import { nextAction } from '../firstRun';
import { attacksUsed, attacksUsedText } from '../battles';
import { AttackIcon } from './AttackIcon';
import { Glyph } from './Glyph';
import './home.css';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** "4.7 h" / "35 min" until `room` credits of storage fill at `perHour`. */
const fillHours = (room: number, perHour: number) => {
  const h = room / perHour;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h < 10 ? h.toFixed(1) : Math.round(h)} h`;
};

/** Opens Help. Until App passes `onHelp`, fall back to the global `?` shortcut App already listens for. */
const openHelpViaKey = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));

export function Home({ onAttack, onHelp = openHelpViaKey }: { onAttack: (ctx: RaidCtx) => void; onHelp?: () => void }) {
  const p = game.profile;
  const core = coreDef(p.core);
  const next = p.core < 5 ? coreDef((p.core + 1) as CoreLevel) : null;
  const have = chapterStars(p, p.core);
  const need = starsToAdvance(p.core);
  const block = upgradeBlock(p);
  const action = nextAction(p);
  // Explain the jargon while it is still new: through the first chapter.
  const explain = p.core === 1;
  const hubs = game.ed.layout.nodes.filter((n) => n.kind === 'hub');
  const homes = hubs.reduce((s, n) => s + 34 + 14 * n.level, 0);
  const errors = game.ed.issues.filter((i) => i.severity === 'error').length;
  const weak = game.ed.spofLinks.size;
  const amp = core.payloads.includes('amp');
  const unseen = p.overnight.filter((r) => !r.seen).length;
  // Overnight damage is repaired by morning: say so, with the real worst outage (B8).
  const shown = p.overnight.slice(0, 3);
  const worst = worstOutagePct(shown);
  const worstRaid = shown.reduce<(typeof shown)[number] | null>((w, r) => (!w || r.outageBp > w.outageBp ? r : w), null);
  const fix = game.fixTargetFor();
  // Uncollected revenue tops out at storage; past that, income is lost (C6).
  const pending = Math.floor(p.revenue.pending);
  const cap = game.storage;
  const storageFull = pending >= cap && game.incomeRate > 0;
  const targetBest = action.kind === 'attack' ? (p.best[action.key] ?? 0) : 0;
  const targetCore = (action.kind === 'attack' ? CAMPAIGN.find((n) => n.key === action.key)?.core : undefined) ?? p.core;
  const go = () => (action.kind === 'attack' ? onAttack({ kind: 'campaign', key: action.key }) : game.upgradeCore());

  return (
    <div className="home">
      <section className="home-core" aria-labelledby="core-h">
        <p className="eyebrow">Your network · <abbr title="Autonomous System number: your network's ID number on the internet">AS{p.asn}</abbr></p>
        <h1 id="core-h">Core {p.core}<span className="tier">{core.title}</span></h1>
        {explain && (
          <ul className="home-explain">
            <li>Core = your network's tier. Earn stars to unlock the next.</li>
            <li>AS{p.asn} — your network's ID number on the internet (an Autonomous System number).</li>
          </ul>
        )}
        <p className="lede">
          {hubs.length === 0
            ? 'No customers yet. Add a Customer Hub so there’s someone to keep the lights on for.'
            : `${homes} homes on ${hubs.length} hub${hubs.length > 1 ? 's' : ''} expect the lights to stay on.`}
        </p>

        {next ? (
          <div className="progress">
            <p className="eyebrow">Next: Core {next.level} · {next.title}</p>
            <div className="pips" role="img" aria-label={`${Math.min(have, need)} of ${need} stars needed for Core ${next.level}`}>
              {Array.from({ length: need }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}
            </div>
            <p className="count">{chapterProgress(p, p.core).text}</p>
            <p className="lock-note">{chapterProgress(p, p.core).earnedText} (3 per network).</p>
            {/* The unlock requirement, written once on this screen (contract decision 1). */}
            <p className="lock-note">{coreGateText(p)}.</p>
            {/* Sits above the unlock list so it stays on screen at 1280×720 (C14). Secondary: the one
                filled primary on Home is the next action at the bottom right (it upgrades when that's next). */}
            <button className="btn secondary" disabled={!!block} onClick={() => game.upgradeCore()}>
              Upgrade to Core {next.level}
            </button>
            <p className="lock-note">
              {block?.kind === 'stars' && `${block.need} more ★ to go. You have ₵${Math.floor(p.credits)}.`}
              {block?.kind === 'credits' && `Stars done. ₵${Math.ceil(block.need)} more to go.`}
              {!block && 'Ready to climb.'}
            </p>
            <p className="eyebrow unlocks-h">Core {next.level} adds</p>
            <ul className="unlocks">
              {next.unlocks.map((u) => (
                <li key={u.name} className={u.attack ? 'atk' : ''}>
                  {u.attack ? <span className="glyph atk-glyph" aria-hidden="true"><AttackIcon kind={u.attack} size={20} /></span> : <Glyph icon={u.icon} />}
                  <div><b>{u.name}</b><span>{u.what}</span></div>
                </li>
              ))}
            </ul>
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
            <h2 id="on-h">{shown.filter((r) => r.stars > 0).length === 0 ? 'Your network held' : 'Your network was hit'}</h2>
            {worst > 0 && (
              <p className="repaired">Back online by morning · {worst}% was dark at worst</p>
            )}
            {shown.map((r) => {
              const used = attacksUsed(r.replay);
              return (
              <div key={r.id} className="raid-row">
                <div className="who">
                  {r.attacker}
                  {used.length > 0 && (
                    <span className="used" role="img" aria-label={`Used ${attacksUsedText(used)}`}>
                      {used.map((k) => <AttackIcon key={k} kind={k} size={16} />)}
                    </span>
                  )}
                  <small>{r.tactic} · {ago(r.at)}</small>
                </div>
                <span className={r.stars ? 'hit' : 'held'}>{r.stars ? `${'★'.repeat(r.stars)} ${(r.outageBp / 100).toFixed(0)}% dark` : `Held${r.credits ? ` · +₵${r.credits}` : ''}`}</span>
                <button className="link" onClick={() => { game.markOvernightSeen(); game.openReplay(r.replay, { kind: 'overnight', id: r.id }); }}>Watch</button>
              </div>
              );
            })}
            {worstRaid && worst > 0 && (
              fix ? (
                <button className="btn secondary small fix" title={fix.message} onClick={() => { game.markOvernightSeen(); game.fixMyNetwork(); }}>
                  Fix my network
                </button>
              ) : (
                <button className="btn secondary small fix" onClick={() => { game.markOvernightSeen(); game.openReplay(worstRaid.replay, { kind: 'overnight', id: worstRaid.id }); }}>
                  Watch the replay
                </button>
              )
            )}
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

      <div className="home-go">
        <div className="home-status" role="group" aria-label="Network status">
          {errors > 0 ? (
            <div className="stat warn"><b>{errors}</b><span>{errors > 1 ? 'Problems' : 'Problem'} to fix: raids skip your network until then</span></div>
          ) : (
            <div className="stat"><b>100%</b><span>Lights on</span></div>
          )}
          <div className="stat"><b>{homes}</b><span>Homes served</span></div>
          {amp && <div className="stat"><b>{weak}</b><span>{weak === 1 ? 'Weak cable' : 'Weak cables'}</span></div>}
        </div>
        <p className={`next storage ${storageFull ? 'full' : ''}`}>
          Revenue stored <b>₵{pending}</b> (storage holds ₵{cap})
          {storageFull ? ' · full: income is being lost. Collect it up top.' : game.incomeRate > 0 ? ` · fills in ${fillHours(cap - pending, game.incomeRate)}` : ''}
        </p>
        <p className="next home-why">
          <span className="eyebrow">{action.first ? 'Start here' : 'Next'}</span> {action.why}
          {targetBest > 0 && <span className="repeat"> · {payoutHint(targetCore, targetBest)}</span>}
        </p>
        <div className="row">
          <button className="link quiet" onClick={onHelp}>How to play <kbd>?</kbd></button>
          <button className="link quiet" onClick={() => game.go('map')}>All networks: The Map</button>
          <button className="btn secondary" onClick={() => game.go('editor')}>Edit network</button>
          <button className="btn secondary" onClick={() => game.go('log')}>Battle log</button>
          <button className="btn primary huge" onClick={go}>{action.label}</button>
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
