import { useState } from 'react';
import { ATTACK_CLASSES, NODE_KINDS, PRESETS, type AttackClass, type Layout, type PayloadKind } from '@peeringwar/sim';
import { BAL, CAPS, KIND_NAME, PAYLOAD_NAME, PROFILE_NAME, blankLayout, game, housingOf } from '../game';
import { PROFILE_COLOR } from '../renderer';
import { downloadJson, loadReplays, pickJsonFile, type ReplayFile } from '../storage';

const CLASS_LABEL: Record<AttackClass, string> = { volumetric: 'Volumetric', protocol: 'Protocol', application: 'Application', intrusion: 'Intrusion' };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function EditorLeft() {
  const ed = game.ed;
  const [name, setName] = useState(ed.name);
  return (
    <div className="panel left">
      <section>
        <h3>Build</h3>
        <div className="tools">
          <button className={ed.tool.t === 'select' ? 'on' : ''} onClick={() => { ed.tool = { t: 'select' }; ed.linkFrom = null; game.changed(); }} title="Select / move (Esc)">Select</button>
          <button className={ed.tool.t === 'link' ? 'on' : ''} onClick={() => { ed.tool = { t: 'link' }; ed.linkFrom = null; game.changed(); }} title="Draw links (L)">Link</button>
          <button className={ed.tier === 'copper' ? 'tier copper on' : 'tier copper'} onClick={() => { ed.tier = 'copper'; game.changed(); }} title="Tab toggles tier">Copper</button>
          <button className={ed.tier === 'fiber' ? 'tier fiber on' : 'tier fiber'} onClick={() => { ed.tier = 'fiber'; game.changed(); }}>Fiber</button>
        </div>
        <div className="palette">
          {NODE_KINDS.map((k, i) => {
            const left = CAPS[k] - game.count(k);
            const on = ed.tool.t === 'place' && ed.tool.kind === k;
            return (
              <button key={k} className={`kind k-${k} ${on ? 'on' : ''}`} disabled={left <= 0 && !on}
                onClick={() => { ed.tool = { t: 'place', kind: k }; game.changed(); }} title={`Hotkey ${i + 1}`}>
                <span>{KIND_NAME[k]}</span><em>{left}</em>
              </button>
            );
          })}
        </div>
        <div className="row">
          <button onClick={() => game.runAutoCable()} title="Ring the forwarding nodes and attach unlinked buildings">Auto-Cable</button>
          <button className={ed.previewOn ? 'on' : ''} onClick={() => game.togglePreview()} title="R">Route Preview</button>
        </div>
        <label className="check"><input type="checkbox" checked={ed.layout.ecmp} onChange={(e) => game.setEcmp(e.target.checked)} /> ECMP (split equal-cost paths)</label>
      </section>
      <section>
        <h3>Bases</h3>
        <div className="row wrap">
          {PRESETS.map((p) => (
            <button key={p.key} title={p.lesson} onClick={() => { game.loadLayout(p.layout, p.name); setName(p.name); }}>{p.name}</button>
          ))}
          <button onClick={() => { game.loadLayout(blankLayout(), 'Untitled'); setName('Untitled'); }}>Blank</button>
        </div>
        <div className="row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="name" />
          <button onClick={() => name && game.saveLayout(name)}>Save</button>
        </div>
        {Object.keys(game.saved).length > 0 && (
          <ul className="saved">
            {Object.keys(game.saved).map((n) => (
              <li key={n}>
                <a onClick={() => { game.loadLayout(game.saved[n], n); setName(n); }}>{n}</a>
                <button className="x" onClick={() => game.deleteSaved(n)}>×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <button onClick={() => downloadJson(`${ed.name || 'base'}.json`, ed.layout)}>Export</button>
          <button onClick={async () => {
            try {
              const l = (await pickJsonFile()) as Layout;
              if (!l || l.schema !== 1) throw new Error('not a layout');
              game.loadLayout(l, 'Imported');
              setName('Imported');
            } catch { game.toast('That file is not a Peering War layout', 'bad'); }
          }}>Import</button>
        </div>
      </section>
      <Replays />
    </div>
  );
}

function Replays() {
  const list = loadReplays();
  return (
    <section>
      <h3>Replays</h3>
      {list.length === 0 && <p className="muted">Finish a raid and save it to see it here.</p>}
      <ul className="saved">
        {list.map((r, i) => (
          <li key={i}>
            <a onClick={() => game.openReplay(r)} title={r.savedAt}>{r.summary}</a>
            <button className="x" title="Export" onClick={() => downloadJson(`replay-${i}.json`, r)}>⇩</button>
          </li>
        ))}
      </ul>
      <button onClick={async () => {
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
  const errors = ed.issues.filter((i) => i.severity === 'error');
  const warnings = ed.issues.filter((i) => i.severity === 'warning');
  return (
    <div className="panel right">
      <section>
        <button className="primary big" disabled={errors.length > 0} onClick={onAttack}>Attack this base ▶</button>
        {errors.length > 0 && <p className="muted">Fix {errors.length} error(s) first.</p>}
      </section>
      <Inspector />
      {ed.preview && (
        <section>
          <h3>Route Preview from BR {ed.preview.border}</h3>
          {ed.preview.paths.map((p) => (
            <div key={p.profile} className="legend">
              <i style={{ background: hex(PROFILE_COLOR[p.profile]) }} />
              {PROFILE_NAME[p.profile]} → {p.targetNodes.length ? `node ${p.targetNodes.join(', ')}` : p.targetLinks.length ? `link ${p.targetLinks.join(', ')}` : 'nothing'}
            </div>
          ))}
          <p className="muted">Units follow <b>your</b> OSPF costs. Change link costs to drag them past your defenses.</p>
        </section>
      )}
      <section>
        <h3>Validation</h3>
        {ed.issues.length === 0 && <p className="ok">No issues.</p>}
        <ul className="issues">
          {[...errors, ...warnings].map((i, k) => (
            <li key={k} className={i.severity} onClick={() => {
              if (i.nodes?.length) ed.selected = { type: 'node', id: i.nodes[0] };
              else if (i.links?.length) ed.selected = { type: 'link', id: i.links[0] };
              game.changed();
            }}>{i.message}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Inspector() {
  const sel = game.ed.selected;
  if (!sel) return (
    <section>
      <h3>Inspector</h3>
      <p className="muted">Select a building or link. Drag to move. <kbd>L</kbd> draws links, <kbd>[</kbd>/<kbd>]</kbd> change a link’s OSPF cost.</p>
    </section>
  );
  if (sel.type === 'link') {
    const l = game.link(sel.id);
    if (!l) return null;
    const tier = BAL.linkTiers[l.tier];
    return (
      <section>
        <h3>Link {l.id} <span className="muted">({l.a} ↔ {l.b})</span></h3>
        <div className="row">
          <button className={l.tier === 'copper' ? 'on' : ''} onClick={() => game.setLinkTier(l.id, 'copper')}>Copper</button>
          <button className={l.tier === 'fiber' ? 'on' : ''} onClick={() => game.setLinkTier(l.id, 'fiber')}>Fiber</button>
        </div>
        <p className="muted">Capacity {tier.capacity / 1000} Gbps · max {tier.maxLength / 1000} tiles</p>
        <label>OSPF cost <input type="number" min={1} max={100} value={l.cost} onChange={(e) => game.setLinkCost(l.id, Number(e.target.value))} /></label>
        <input type="range" min={1} max={100} value={l.cost} onChange={(e) => game.setLinkCost(l.id, Number(e.target.value))} />
        {game.ed.spofLinks.has(l.id) && <p className="warn">Single point of failure: Amplifiers will target this link.</p>}
        <button onClick={() => game.deleteSelection()}>Delete link</button>
      </section>
    );
  }
  const n = game.node(sel.id);
  if (!n) return null;
  const b = BAL.nodes[n.kind];
  const slots = n.kind === 'firewall' ? BAL.nodes.firewall.aclSlots[n.level - 1] : 0;
  return (
    <section>
      <h3>{KIND_NAME[n.kind]} {n.id}</h3>
      <div className="row">
        {[1, 2, 3].map((lv) => (
          <button key={lv} className={n.level === lv ? 'on' : ''} onClick={() => game.setNodeLevel(n.id, lv as 1 | 2 | 3)}>L{lv}</button>
        ))}
      </div>
      <p className="muted">
        {b.transit ? 'Forwards traffic' : 'Endpoint (does not forward)'} · ports {game.portsUsed(n.id)}/{b.ports[n.level - 1]} · weight {b.weight}
      </p>
      {n.kind === 'firewall' && n.firewall && (
        <>
          <h4>ACL — deny ({n.firewall.deny.length}/{slots} slots)</h4>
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
          <h4>When overloaded</h4>
          <div className="row">
            <button className={n.firewall.failMode === 'closed' ? 'on' : ''} onClick={() => game.setFirewall(n.id, { ...n.firewall!, failMode: 'closed' })}>Fail closed</button>
            <button className={n.firewall.failMode === 'open' ? 'on' : ''} onClick={() => game.setFirewall(n.id, { ...n.firewall!, failMode: 'open' })}>Fail open</button>
          </div>
          <p className="muted">
            Closed blocks everything (and cuts off what’s behind it). Open lets the swarm through uninspected.
            Throughput {BAL.nodes.firewall.throughputPerSec[n.level - 1]} units/s.
          </p>
        </>
      )}
      <button onClick={() => game.deleteSelection()}>Delete</button>
    </section>
  );
}

export function ArmyBuilder({ onClose }: { onClose: () => void }) {
  const [army, setArmy] = useState<Record<PayloadKind, number>>({ ping: 6, syn: 5, amp: 4 });
  const used = housingOf(army);
  const budget = BAL.rules.armyBudgetMbps;
  const desc: Record<PayloadKind, string> = {
    ping: 'Swarm of 5. Hits the nearest service. Briefly floods thin links.',
    syn: 'Gate breaker: ×5 damage to firewalls (state-table exhaustion).',
    amp: 'Link breaker: parks on single points of failure and floods them.',
  };
  const per = (k: PayloadKind) => BAL.payloads[k].housing * BAL.payloads[k].squad;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Build your army</h2>
        <p className="muted">Attack capacity: <b>{used / 1000}</b> / {budget / 1000} Gbps</p>
        <div className="meter"><div style={{ width: `${(100 * used) / budget}%` }} /></div>
        {(['ping', 'syn', 'amp'] as PayloadKind[]).map((k) => (
          <div key={k} className="army-row">
            <div>
              <b>{PAYLOAD_NAME[k]}</b> <span className="muted">{per(k) / 1000} Gbps per {BAL.payloads[k].squad > 1 ? 'squad' : 'unit'}</span>
              <div className="muted small">{desc[k]}</div>
            </div>
            <div className="stepper">
              <button onClick={() => setArmy({ ...army, [k]: Math.max(0, army[k] - 1) })}>−</button>
              <span>{army[k]}</span>
              <button disabled={used + per(k) > budget} onClick={() => setArmy({ ...army, [k]: army[k] + 1 })}>+</button>
            </div>
          </div>
        ))}
        <div className="row end">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={used === 0} onClick={() => { game.startRaid(army); onClose(); }}>Start raid</button>
        </div>
      </div>
    </div>
  );
}
