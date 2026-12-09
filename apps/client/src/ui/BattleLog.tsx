import { useMemo, useState } from 'react';
import type { PayloadKind } from '@peeringwar/sim';
import { BATTLE_KIND_NAME, attacksUsed, attacksUsedText, battleNodeName, battleStars, battleTimeline, clearBattles, loadBattles, tendencies, type BattleRecord, type BattleRole, type Tendencies } from '../battles';
import { game } from '../game';
import { fmtDamage } from '../postmortem';
import { squadsLabel } from '../progressCopy';
import { AttackIcon } from './AttackIcon';
import { Stars } from './raidShared';

type Filter = 'all' | BattleRole;
const ROLE_LABEL: Record<BattleRole, string> = { attack: 'You attacked', defense: 'You were attacked', test: 'Test attack' };

const fmt = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const when = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function BattleLog() {
  const [all, setAll] = useState(loadBattles);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const list = filter === 'all' ? all : all.filter((b) => b.role === filter);
  const mine = useMemo(() => tendencies(all.filter((b) => b.role === 'attack')), [all]);
  const theirs = useMemo(() => tendencies(all.filter((b) => b.role === 'defense')), [all]);
  const won = Object.values(game.profile.best).some((s) => s > 0);

  return (
    <div className="map log">
      <div className="map-inner">
        <header className="map-head">
          <p className="eyebrow">Last {all.length} battle{all.length === 1 ? '' : 's'}</p>
          <h1>Battle log</h1>
          <p className="lede">Every raid, rebuilt move by move. Read how each side played, then decide what to change.</p>
        </header>

        <div className="tendencies">
          <TendencyCard title="How you attack" t={mine} empty="Attack a network on the Map to start your record." attacker />
          <TendencyCard title="How you get attacked" t={theirs} empty={won
            ? 'No raids on your network yet. Ghost ASNs raid your saved network after about 20 minutes away.'
            : 'No raids on your network yet. Win a Map network first: Ghost ASNs come after that.'} />
        </div>

        <div className="log-bar">
          <div className="seg" role="radiogroup" aria-label="Show">
            {(['all', 'attack', 'defense', 'test'] as Filter[]).map((f) => (
              <button key={f} role="radio" aria-checked={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'attack' ? 'Your attacks' : f === 'defense' ? 'On you' : 'Tests'}
              </button>
            ))}
          </div>
          {all.length > 0 && (
            <button className="link quiet" onClick={() => { if (confirm('Clear the whole battle log?')) { clearBattles(); setAll([]); } }}>Clear log</button>
          )}
        </div>

        {list.length === 0 ? (
          <p className="muted log-empty">Nothing here yet.</p>
        ) : (
          <ol className="battles">
            {list.map((b) => (
              <BattleRow key={b.id} b={b} open={open === b.id} onToggle={() => setOpen(open === b.id ? null : b.id)} />
            ))}
          </ol>
        )}

        <div className="map-foot">
          <button className="btn secondary" onClick={() => game.go('home')}>Back to your network</button>
        </div>
      </div>
    </div>
  );
}

function TendencyCard({ title, t, empty, attacker }: { title: string; t: Tendencies | null; empty: string; attacker?: boolean }) {
  return (
    <section className="tend" aria-label={title}>
      <p className="eyebrow">{title}</p>
      {!t ? (
        <p className="muted">{empty}</p>
      ) : (
        <>
          <p className="tend-head">
            <b>{t.avgStars.toFixed(1)}★</b> average over {t.count} raid{t.count > 1 ? 's' : ''}
            {!attacker && <> · <b>{t.heldPct}%</b> held</>}
          </p>
          <div className="tags">{t.topTags.map((x) => <span key={x.tag} className="tag">{x.tag} <em>×{x.n}</em></span>)}</div>
          <ul className="reads">
            {t.topFront && <li>{attacker ? 'You' : 'They'} lead from the <b>{t.topFront.dir}</b> border {t.topFront.pct}% of the time</li>}
            {t.firstDarkKind && <li>First to go dark, most often: <b>{BATTLE_KIND_NAME[t.firstDarkKind.kind]}</b> (in {t.firstDarkKind.n} battle{t.firstDarkKind.n === 1 ? '' : 's'})</li>}
            {t.topDefenseKind && <li>{attacker ? 'What kills your units' : 'Your best defender'}: <b>{BATTLE_KIND_NAME[t.topDefenseKind.kind]}</b> ({t.topDefenseKind.kills} kills)</li>}
          </ul>
          <p className="advice">{advice(t, !!attacker, game.core.payloads)}</p>
        </>
      )}
    </section>
  );
}

/** One plain sentence of "so what": a nudge, not a rule. */
function advice(t: Tendencies, attacker: boolean, payloads: readonly string[]): string {
  const tags = t.topTags.map((x) => x.tag);
  if (attacker) {
    if (tags.includes('Rush') && t.avgStars < 1.5) {
      const openers = [payloads.includes('syn') && 'SYN', payloads.includes('amp') && 'Amplifier'].filter(Boolean);
      return openers.length
        ? `Your rushes stall. Try opening with ${openers.join(' or ')}, then the swarm.`
        : 'Your rushes stall. Try pacing squads out, or hitting two borders so their defenses split.';
    }
    if (tags.includes('Single front')) return 'You usually commit to one door. A second front splits their defenses.';
    if (tags.includes('Held back')) return 'You often finish with squads unsent. Spend the whole army.';
    return t.avgStars >= 2 ? 'Whatever you are doing is working. Push for the third star.' : 'Mix tempos: one squad to scout the path, then commit.';
  }
  if (t.firstDarkKind?.kind === 'dns') return 'DNS keeps going first, and every hub follows it. Put it deeper, behind a firewall.';
  if (t.firstDarkKind?.kind === 'hub') return 'Hubs fall first. Give them a second cable and a defense on the way in.';
  if (t.topFront && t.topFront.pct >= 60) return `Most raids come from the ${t.topFront.dir}. Stack your defenses on that side.`;
  return t.heldPct >= 50 ? 'Your network holds more often than not.' : 'Watch the replays of raids that landed and patch the first thing that went dark.';
}

function BattleRow({ b, open, onToggle }: { b: BattleRecord; open: boolean; onToggle: () => void }) {
  const lost = b.role !== 'attack' ? b.stars > 0 : b.stars === 0;
  const detailId = `battle-${b.id}`;
  const used = useMemo(() => attacksUsed(b.replay), [b]);
  return (
    <li className={`battle ${open ? 'open' : ''}`}>
      <button className="battle-sum" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className={`role r-${b.role}`}>{ROLE_LABEL[b.role]}</span>
        <span className="b-title">
          <b>{b.opponent}</b>
          {used.length > 0 && (
            <span className="used" role="img" aria-label={`${b.role === 'defense' ? 'They used' : 'Used'} ${attacksUsedText(used)}`}>
              {used.map((k) => <AttackIcon key={k} kind={k} size={16} />)}
            </span>
          )}
          <small>{when(b.at)}{b.tactic ? ` · ${b.tactic}` : ''}</small>
        </span>
        <span className="b-tags">{b.style.tags.slice(0, 3).map((t) => <span key={t} className="tag">{t}</span>)}</span>
        <span className={`b-res ${lost ? 'bad' : 'good'}`}>
          <Stars stars={battleStars(b)} /> <small>{(b.outageBp / 100).toFixed(0)}% dark</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      {open && <div id={detailId}><BattleDetail b={b} /></div>}
    </li>
  );
}

function BattleDetail({ b }: { b: BattleRecord }) {
  const timeline = useMemo(() => battleTimeline(b), [b]);
  const mix = (Object.entries(b.style.mix) as [PayloadKind, number][]).map(([k, n]) => squadsLabel(k, n)).join(' · ');
  const used = useMemo(() => attacksUsed(b.replay), [b]);
  const who = b.role === 'defense' ? `${b.opponent} (a Ghost ASN) used` : b.role === 'test' ? 'This test used' : 'You used';
  return (
    <div className="battle-detail">
      {used.length > 0 && (
        <p className="used-line">
          <span className="used" aria-hidden="true">{used.map((k) => <AttackIcon key={k} kind={k} size={20} />)}</span>
          {who} {attacksUsedText(used)}.
        </p>
      )}
      <div className="facts">
        <div><span>Sent</span><b>{b.style.squads} squad{b.style.squads === 1 ? '' : 's'}</b><small>{mix || 'none'}{b.style.reserve ? ` · ${b.style.reserve} squad${b.style.reserve === 1 ? '' : 's'} unsent` : ''}</small></div>
        <div><span>First move</span><b>{b.style.firstDeployTick === null ? '—' : fmt(b.style.firstDeployTick)}</b><small>{b.style.fronts.length ? `via ${b.style.fronts.join(', ')}` : ''}</small></div>
        <div><span>First dark</span><b>{b.firstDark ? fmt(b.firstDark.tick) : 'Nothing'}</b><small>{b.firstDark ? battleNodeName(b.firstDark.kind, b.firstDark.id) : ''}</small></div>
        <div><span>Best defense</span><b>{b.topDefense ? `${b.topDefense.kills} kills` : 'None'}</b><small>{b.topDefense ? `${battleNodeName(b.topDefense.kind, b.topDefense.id)}${b.topDefense.damage ? ` · ${fmtDamage(b.topDefense.damage)} damage` : ''}` : ''}</small></div>
      </div>
      <ol className="timeline">
        {timeline.map((e, i) => (
          <li key={i} className={`t-${e.tone}`}><span className="num">{fmt(e.tick)}</span>{e.text}</li>
        ))}
      </ol>
      <div className="row end">
        <button className="btn primary sm" onClick={() => game.openReplay(b.replay, { kind: 'saved', from: 'log' })}>Watch replay</button>
      </div>
    </div>
  );
}
