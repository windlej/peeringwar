import { useState } from 'react';
import { ATTACK_CLASSES, CAMPAIGN, NODE_KINDS, PRESETS, type AttackClass, type Layout, type NodeKind, type PayloadKind } from '@peeringwar/sim';
import { HoverCard, KindCard, econLine } from './BuildingInfo';
import { BAL, KIND_NAME, PAYLOAD_NAME, PROFILE_NAME, blankLayout, game, housingOf, type RaidCtx } from '../game';
import { CORES } from '../progress';
import { PROFILE_COLOR } from '../renderer';
import { downloadJson, loadReplays, pickJsonFile, type ReplayFile } from '../storage';

const CLASS_LABEL: Record<AttackClass, string> = { volumetric: 'Volumetric', protocol: 'Protocol', application: 'Application', intrusion: 'Intrusion' };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Which Core first allows at least one of `kind`. */
const unlockCore = (kind: (typeof NODE_KINDS)[number]) => CORES.find((c) => c.caps[kind] > 0)?.level ?? 5;

export function EditorLeft() {
  const ed = game.ed;
  const f = game.features;
  const [name, setName] = useState(ed.name);
  const placeable = game.placeableKinds();
  const [hover, setHover] = useState<{ kind: NodeKind; rect: DOMRect } | null>(null);
  const hoverProps = (k: NodeKind) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => setHover({ kind: k, rect: e.currentTarget.getBoundingClientRect() }),
    onMouseLeave: () => setHover(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => setHover({ kind: k, rect: e.currentTarget.getBoundingClientRect() }),
    onBlur: () => setHover(null),
  });
  return (
    <div className="panel left">
      <section>
        <h3>Build</h3>
        <div className="seg">
          <button className={ed.tool.t === 'select' ? 'on' : ''} onClick={() => { ed.tool = { t: 'select' }; ed.linkFrom = null; game.changed(); }} title="Select and move (Esc)">Select</button>
          <button className={ed.tool.t === 'link' ? 'on' : ''} onClick={() => { ed.tool = { t: 'link' }; ed.linkFrom = null; game.changed(); }} title="Draw cables (L)">Cable</button>
        </div>
        {f.fiber ? (
          <div className="seg">
            <button className={ed.tier === 'copper' ? 'on' : ''} onClick={() => { ed.tier = 'copper'; game.changed(); }} title="Tab toggles">Copper</button>
            <button className={ed.tier === 'fiber' ? 'on' : ''} onClick={() => { ed.tier = 'fiber'; game.changed(); }}>Fiber</button>
          </div>
        ) : (
          <p className="muted small">Copper cables only. Fiber arrives at Core 3.</p>
        )}
        <div className="palette">
          {NODE_KINDS.map((k) => {
            const cap = game.caps(k);
            const left = cap - game.count(k);
            const on = ed.tool.t === 'place' && ed.tool.kind === k;
            const hot = placeable.indexOf(k) + 1;
            const cost = game.buildCost(k);
            // Locked and maxed-out kinds stay hoverable (aria-disabled), so you can still read about them.
            if (cap === 0)
              return (
                <button key={k} className="kind locked" aria-disabled="true" {...hoverProps(k)}>
                  <span>{KIND_NAME[k]}</span><em>Core {unlockCore(k)}</em>
                </button>
              );
            const blocked = left <= 0 && !on;
            return (
              <button key={k} className={`kind ${on ? 'on' : ''} ${blocked ? 'spent' : ''}`} aria-disabled={blocked} {...hoverProps(k)}
                onClick={() => { if (blocked) return; ed.tool = { t: 'place', kind: k }; game.changed(); }}>
                <span>{KIND_NAME[k]}</span><em>{left} left{cost > 0 && ` · ₵${cost}`}</em>
              </button>
            );
          })}
        </div>
        {hover && (
          <HoverCard anchor={hover.rect}>
            <KindCard kind={hover.kind} footer={
              <p className="hc-foot">
                {game.caps(hover.kind) === 0
                  ? `Unlocks at Core ${unlockCore(hover.kind)}`
                  : `${game.caps(hover.kind) - game.count(hover.kind)} of ${game.caps(hover.kind)} left at this Core · hotkey ${placeable.indexOf(hover.kind) + 1}`}
              </p>
            } />
          </HoverCard>
        )}
        <p className="muted small">Hover a building to learn about it. Right-click one on the map to edit it.</p>
        <div className="row">
          <button className="btn tool" onClick={() => game.runAutoCable()} title="Ring the forwarding buildings and attach the rest">Auto-Cable</button>
          {f.preview && <button className={`btn tool ${ed.previewOn ? 'on' : ''}`} onClick={() => game.togglePreview()} title="R">Route Preview</button>}
        </div>
        {f.ecmp && <label className="check"><input type="checkbox" checked={ed.layout.ecmp} onChange={(e) => game.setEcmp(e.target.checked)} /> Split equal-cost paths (ECMP)</label>}
      </section>
      {game.sandbox && (
        <section>
          <h3>Bases</h3>
          <div className="row wrap">
            {PRESETS.map((p) => (
              <button key={p.key} className="btn tool" title={p.lesson} onClick={() => { game.loadLayout(p.layout, p.name); setName(p.name); }}>{p.name}</button>
            ))}
            <button className="btn tool" onClick={() => { game.loadLayout(blankLayout(), 'Untitled'); setName('Untitled'); }}>Blank</button>
          </div>
          <details>
            <summary>Map networks</summary>
            <div className="row wrap">
              {CAMPAIGN.map((c) => <button key={c.key} className="btn tool" onClick={() => { game.loadLayout(c.layout, c.name); setName(c.name); }}>{c.num}. {c.name}</button>)}
            </div>
          </details>
          <div className="row">
            <label className="sr-only" htmlFor="layout-name">Layout name</label>
            <input id="layout-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Layout name" />
            <button className="btn tool" onClick={() => name && game.saveLayout(name)}>Save</button>
          </div>
          {Object.keys(game.saved).length > 0 && (
            <ul className="saved">
              {Object.keys(game.saved).map((n) => (
                <li key={n}>
                  <button className="link" onClick={() => { game.loadLayout(game.saved[n], n); setName(n); }}>{n}</button>
                  <button className="x" aria-label={`Delete ${n}`} onClick={() => game.deleteSaved(n)}>×</button>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            <button className="btn tool" onClick={async () => {
              try {
                const l = (await pickJsonFile()) as Layout;
                if (!l || l.schema !== 1) throw new Error('not a layout');
                game.loadLayout(l, 'Imported');
                setName('Imported');
              } catch { game.toast('That file is not a Peering War layout', 'bad'); }
            }}>Import</button>
          </div>
        </section>
      )}
      <section>
        <h3>Share</h3>
        <p className="muted small">Send your layout to a friend. Multiplayer will use the same file.</p>
        <button className="btn tool" onClick={() => downloadJson(`${game.sandbox ? ed.name : 'my-network'}.json`, ed.layout)}>Export network</button>
      </section>
      <Replays />
    </div>
  );
}

function Replays() {
  const list = loadReplays();
  return (
    <section>
      <h3>Saved replays</h3>
      {list.length === 0 && <p className="muted small">Finish a raid and save it to see it here.</p>}
      <ul className="saved">
        {list.map((r, i) => (
          <li key={i}>
            <button className="link" onClick={() => game.openReplay(r)} title={r.savedAt}>{r.summary}</button>
            <button className="x" aria-label="Export replay" onClick={() => downloadJson(`replay-${i}.json`, r)}>⇩</button>
          </li>
        ))}
      </ul>
      <button className="btn tool" onClick={async () => {
        try {
          const r = (await pickJsonFile()) as ReplayFile;
          if (r?.kind !== 'peeringwar-replay') throw new Error();
          game.openReplay(r);
        } catch { game.toast('That file is not a Peering War replay', 'bad'); }
      }}>Import replay</button>
    </section>
  );
}

export function EditorRight({ onAttack }: { onAttack: () => void }) {
  const ed = game.ed;
  const amp = game.core.payloads.includes('amp');
  const errors = ed.issues.filter((i) => i.severity === 'error');
  // Weak cables only matter once Amplifiers (Core 3) can target them.
  const warnings = ed.issues.filter((i) => i.severity === 'warning' && (amp || i.code !== 'spof'));
  const issues = [...errors, ...warnings];
  return (
    <div className="panel right">
      <section>
        <button className="btn primary wide" disabled={errors.length > 0} onClick={onAttack}>Test-attack your network</button>
        <p className="muted small">{errors.length > 0 ? `Fix ${errors.length} problem${errors.length > 1 ? 's' : ''} first.` : 'Free. No stars, no credits: just see what breaks.'}</p>
      </section>
      <Inspector />
      {ed.preview && (
        <section>
          <h3>Route Preview from border {ed.preview.border}</h3>
          {ed.preview.paths.map((p) => (
            <div key={p.profile} className="legend">
              <i style={{ background: hex(PROFILE_COLOR[p.profile]) }} />
              {PROFILE_NAME[p.profile]} → {p.targetNodes.length ? `building ${p.targetNodes.join(', ')}` : p.targetLinks.length ? `cable ${p.targetLinks.join(', ')}` : 'nothing'}
            </div>
          ))}
          <p className="muted small">Attackers follow <b>your</b> costs. Change a cable’s cost to drag them past your defenses.</p>
        </section>
      )}
      <section>
        <h3>Checks</h3>
        {issues.length === 0 && <p className="ok">{ed.issues.length === 0 ? 'No problems. Every cable has a backup.' : 'No problems to fix.'}</p>}
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k}>
              <button className={i.severity} onClick={() => {
                if (i.nodes?.length) ed.selected = { type: 'node', id: i.nodes[0] };
                else if (i.links?.length) ed.selected = { type: 'link', id: i.links[0] };
                game.changed();
              }}>{i.code === 'spof' ? `${i.links?.length ?? 0} weak cable${(i.links?.length ?? 0) > 1 ? 's' : ''}: no backup path. Amplifiers target these.` : i.message}</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Inspector() {
  const sel = game.ed.selected;
  const f = game.features;
  const amp = game.core.payloads.includes('amp');
  if (!sel) return (
    <section>
      <h3>Inspector</h3>
      <p className="muted small">Select a building or cable, or right-click one for its menu. Drag to move. <kbd>L</kbd> draws cables{f.costs && <>, <kbd>[</kbd> <kbd>]</kbd> change a cable’s cost</>}.</p>
    </section>
  );
  if (sel.type === 'link') {
    const l = game.link(sel.id);
    if (!l) return null;
    const tier = BAL.linkTiers[l.tier];
    return (
      <section>
        <h3>Cable {l.id} <span className="muted">· {l.a} ↔ {l.b}</span></h3>
        {f.fiber && (
          <div className="seg">
            <button className={l.tier === 'copper' ? 'on' : ''} onClick={() => game.setLinkTier(l.id, 'copper')}>Copper</button>
            <button className={l.tier === 'fiber' ? 'on' : ''} onClick={() => game.setLinkTier(l.id, 'fiber')}>Fiber</button>
          </div>
        )}
        <p className="muted small">{l.tier === 'fiber' ? 'Fiber' : 'Copper'} · carries {tier.capacity / 1000} Gbps · up to {tier.maxLength / 1000} tiles</p>
        {f.costs ? (
          <>
            <label className="field">Cost <input type="number" min={1} max={100} value={l.cost} onChange={(e) => game.setLinkCost(l.id, Number(e.target.value))} /></label>
            <input type="range" aria-label="Cable cost" min={1} max={100} value={l.cost} onChange={(e) => game.setLinkCost(l.id, Number(e.target.value))} />
          </>
        ) : (
          <p className="muted small">Cable costs unlock at Core 3. Until then every cable of a type costs the same.</p>
        )}
        {amp && game.ed.spofLinks.has(l.id) && <p className="hostile small">Weak cable: no backup path. Amplifiers will target it.</p>}
        <button className="btn tool" onClick={() => game.deleteSelection()}>Delete cable</button>
      </section>
    );
  }
  const n = game.node(sel.id);
  if (!n) return null;
  const b = BAL.nodes[n.kind];
  const slots = n.kind === 'firewall' ? BAL.nodes.firewall.aclSlots[n.level - 1] : 0;
  const maxLv = game.core.maxLevel;
  return (
    <section>
      <h3>{KIND_NAME[n.kind]} {n.id}</h3>
      {maxLv > 1 && (
        <div className="seg">
          {[1, 2, 3].filter((lv) => lv <= maxLv).map((lv) => {
            const cost = game.levelCost(n.id, lv as 1 | 2 | 3);
            return (
              <button key={lv} className={n.level === lv ? 'on' : ''} disabled={cost > game.profile.credits && !game.sandbox}
                onClick={() => game.setNodeLevel(n.id, lv as 1 | 2 | 3)}>
                L{lv}{cost > 0 && <small> ₵{cost}</small>}
              </button>
            );
          })}
        </div>
      )}
      <p className="muted small">
        {b.transit ? 'Forwards traffic' : 'Endpoint: does not forward'} · cables {game.portsUsed(n.id)}/{b.ports[n.level - 1]} · worth {b.weight} toward outage
      </p>
      {econLine(n.kind, n.level, true) && <p className="small econ">{econLine(n.kind, n.level, true)}</p>}
      {n.kind === 'firewall' && n.firewall && (
        f.acl ? (
          <>
            <h4>Blocks ({n.firewall.deny.length}/{slots} rule{slots > 1 ? 's' : ''})</h4>
            {ATTACK_CLASSES.map((c) => {
              const on = n.firewall!.deny.includes(c);
              return (
                <label key={c} className="check">
                  <input type="checkbox" checked={on} disabled={!on && n.firewall!.deny.length >= slots}
                    onChange={() => game.setFirewall(n.id, { ...n.firewall!, deny: on ? n.firewall!.deny.filter((x) => x !== c) : [...n.firewall!.deny, c] })} />
                  {CLASS_LABEL[c]}
                </label>
              );
            })}
            {f.failMode ? (
              <>
                <h4>When swamped</h4>
                <div className="seg">
                  <button className={n.firewall.failMode === 'closed' ? 'on' : ''} onClick={() => game.setFirewall(n.id, { ...n.firewall!, failMode: 'closed' })}>Fail closed</button>
                  <button className={n.firewall.failMode === 'open' ? 'on' : ''} onClick={() => game.setFirewall(n.id, { ...n.firewall!, failMode: 'open' })}>Fail open</button>
                </div>
                <p className="muted small">Closed blocks everything, and cuts off what’s behind it. Open lets the swarm through uninspected. Handles {BAL.nodes.firewall.throughputPerSec[n.level - 1]} units/s.</p>
              </>
            ) : (
              <p className="muted small">When swamped it fails closed. The open/closed choice unlocks at Core 5.</p>
            )}
          </>
        ) : (
          <p className="muted small">A gate with no rules yet: it inspects and damages traffic. Rules unlock at Core 2.</p>
        )
      )}
      <button className="btn tool" onClick={() => game.deleteSelection()}>
        {game.refundFor(n.id) > 0 ? `Sell · +₵${game.refundFor(n.id)}` : 'Delete'}
      </button>
    </section>
  );
}

const PAYLOAD_DESC: Record<PayloadKind, string> = {
  ping: 'Swarm of five. Hits the nearest service. Too many at once jam a thin cable.',
  syn: 'Gate breaker: five times the damage against firewalls.',
  amp: 'Cable breaker: parks on a cable with no backup and floods it.',
};
const ARMY_KEY = 'pw.army.v1';

export function ArmyBuilder({ ctx, onClose }: { ctx: RaidCtx; onClose: () => void }) {
  const budget = game.core.armyMbps;
  const pays = game.core.payloads;
  const per = (k: PayloadKind) => BAL.payloads[k].housing * BAL.payloads[k].squad;
  const [army, setArmy] = useState<Record<PayloadKind, number>>(() => {
    // Last army you used, trimmed to what this Core allows; otherwise all Pings.
    const saved = (() => { try { return JSON.parse(localStorage.getItem(ARMY_KEY) ?? 'null'); } catch { return null; } })();
    const a: Record<PayloadKind, number> = { ping: 0, syn: 0, amp: 0 };
    if (saved) for (const k of pays) a[k] = saved[k] ?? 0;
    if (!saved || housingOf(a) > budget || housingOf(a) === 0) return { ping: Math.floor(budget / per('ping')), syn: 0, amp: 0 };
    return a;
  });
  const used = housingOf(army);
  const net = ctx.kind === 'campaign' ? CAMPAIGN.find((c) => c.key === ctx.key) : null;
  const best = net ? game.profile.best[net.key] ?? 0 : 0;
  const start = () => {
    localStorage.setItem(ARMY_KEY, JSON.stringify(army));
    game.startRaid(army, ctx);
    onClose();
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal army" role="dialog" aria-modal="true" aria-labelledby="army-h" onClick={(e) => e.stopPropagation()}>
        {net ? (
          <>
            <p className="eyebrow">Network {net.num} · Core {net.core}</p>
            <h2 id="army-h">{net.name}</h2>
            <p className="lede">{net.idea}</p>
            <p className="muted small">Tip: {net.hint}{best > 0 && <> · Your best: {'★'.repeat(best)}</>}</p>
          </>
        ) : (
          <>
            <p className="eyebrow">Test attack · no rewards</p>
            <h2 id="army-h">Attack your own network</h2>
          </>
        )}
        <div className="capacity">
          <span>Attack capacity</span>
          <b>{used / 1000} / {budget / 1000} Gbps</b>
        </div>
        <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={used} aria-label="Attack capacity used"><div style={{ width: `${(100 * used) / budget}%` }} /></div>
        {pays.map((k) => (
          <div key={k} className="army-row">
            <div>
              <b>{PAYLOAD_NAME[k]}</b> <span className="muted small">{per(k) / 1000} Gbps per {BAL.payloads[k].squad > 1 ? 'squad' : 'unit'}</span>
              <div className="muted small">{PAYLOAD_DESC[k]}</div>
            </div>
            <div className="stepper">
              <button aria-label={`Fewer ${PAYLOAD_NAME[k]}`} onClick={() => setArmy({ ...army, [k]: Math.max(0, army[k] - 1) })}>−</button>
              <span aria-live="polite">{army[k]}</span>
              <button aria-label={`More ${PAYLOAD_NAME[k]}`} disabled={used + per(k) > budget} onClick={() => setArmy({ ...army, [k]: army[k] + 1 })}>+</button>
            </div>
          </div>
        ))}
        {pays.length < 3 && <p className="muted small">{pays.length === 1 ? 'SYN Flood unlocks at Core 2, Amplifier at Core 3.' : 'Amplifier unlocks at Core 3.'}</p>}
        <div className="row end">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={used === 0} onClick={start}>Start raid</button>
        </div>
      </div>
    </div>
  );
}
