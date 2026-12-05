import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ATTACK_CLASSES, type AttackClass } from '@peeringwar/sim';
import { BAL, game } from '../game';
import { buildingIncome } from '../progress';
import { isOnlyNoc } from '../placement';
import { nodeName } from '../raidToasts';

const CLASS_LABEL: Record<AttackClass, string> = { volumetric: 'Volumetric', protocol: 'Protocol', application: 'Application', intrusion: 'Intrusion' };

/** Right-click menu for a building or cable in the editor. Esc, a click outside, or any action closes it. */
export function ContextMenu() {
  const menu = game.ed.menu!;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: menu.x, y: menu.y });

  useLayoutEffect(() => {
    const el = ref.current!;
    setPos({
      x: Math.max(8, Math.min(menu.x, window.innerWidth - el.offsetWidth - 8)),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - el.offsetHeight - 8)),
    });
    el.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)')?.focus();
  }, [menu]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) game.closeMenu(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); game.closeMenu(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', game.closeMenu);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', game.closeMenu);
    };
  }, []);

  const act = (fn: () => void, close = true) => () => {
    fn();
    if (close) game.closeMenu();
    else game.changed();
  };

  return (
    <div ref={ref} className="ctxmenu" role="menu" style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
      {menu.target.type === 'node' ? <NodeItems id={menu.target.id} act={act} /> : <LinkItems id={menu.target.id} act={act} />}
    </div>
  );
}

type Act = (fn: () => void, close?: boolean) => () => void;

function NodeItems({ id, act }: { id: number; act: Act }) {
  const n = game.node(id);
  if (!n) return null;
  const f = game.features;
  const ed = game.ed;
  const next = (n.level + 1) as 2 | 3;
  const canLevel = n.level < game.core.maxLevel;
  const levelCost = canLevel ? game.levelCost(id, next) : 0;
  const refund = game.refundFor(id);
  const slots = n.kind === 'firewall' ? BAL.nodes.firewall.aclSlots[n.level - 1] : 0;
  const fw = n.firewall;
  return (
    <>
      <div className="ctx-head">
        <b>{nodeName(game.ed.layout, n.id)}</b>
        <span>L{n.level}{!game.sandbox && buildingIncome(n.kind, n.level) ? ` · earns ₵${buildingIncome(n.kind, n.level)}/h` : ''} · cables {game.portsUsed(id)}/{game.maxPorts(id)}</span>
      </div>
      {canLevel && (
        <button role="menuitem" disabled={!game.sandbox && levelCost > game.profile.credits} onClick={act(() => game.setNodeLevel(id, next))}>
          Upgrade to L{next}{levelCost > 0 && <em>₵{levelCost}</em>}
        </button>
      )}
      <button role="menuitem" disabled={game.portsUsed(id) >= game.maxPorts(id)}
        onClick={act(() => { ed.tool = { t: 'link' }; ed.linkFrom = id; })}>
        Draw a cable from here <kbd>L</kbd>
      </button>
      {n.kind === 'border' && f.preview && (
        <button role="menuitem" onClick={act(() => { if (!ed.previewOn) game.togglePreview(); game.computeEditorPreview(id); })}>
          Route Preview from here
        </button>
      )}
      {fw && f.acl && (
        <>
          <div className="ctx-sep">Blocks ({fw.deny.length}/{slots})</div>
          {ATTACK_CLASSES.map((c) => {
            const on = fw.deny.includes(c);
            return (
              <button key={c} role="menuitemcheckbox" aria-checked={on} disabled={!on && fw.deny.length >= slots}
                onClick={act(() => game.setFirewall(id, { ...fw, deny: on ? fw.deny.filter((x) => x !== c) : [...fw.deny, c] }), false)}>
                <i className={`tick ${on ? 'on' : ''}`} aria-hidden="true" />{CLASS_LABEL[c]}
              </button>
            );
          })}
          {f.failMode && (
            <button role="menuitem" onClick={act(() => game.setFirewall(id, { ...fw, failMode: fw.failMode === 'closed' ? 'open' : 'closed' }), false)}>
              When swamped: fail {fw.failMode} <em>switch</em>
            </button>
          )}
        </>
      )}
      <div className="ctx-sep" />
      <button role="menuitem" className="danger" onClick={act(() => game.remove({ type: 'node', id }))}>
        {refund > 0 ? <>Sell <em>+₵{refund}</em></> : isOnlyNoc(game.ed.layout, id) ? 'Delete…' : 'Delete'} <kbd>Del</kbd>
      </button>
    </>
  );
}

function LinkItems({ id, act }: { id: number; act: Act }) {
  const l = game.link(id);
  if (!l) return null;
  const f = game.features;
  const other = l.tier === 'copper' ? 'fiber' : 'copper';
  return (
    <>
      <div className="ctx-head">
        <b>Cable {l.id}</b>
        <span>{l.tier === 'fiber' ? 'Fiber' : 'Copper'} · {l.a} ↔ {l.b}{f.costs ? ` · cost ${l.cost}` : ''}</span>
      </div>
      {f.fiber && <button role="menuitem" onClick={act(() => game.setLinkTier(id, other))}>Switch to {other}</button>}
      {f.costs && (
        <>
          <button role="menuitem" disabled={l.cost >= 100} onClick={act(() => game.setLinkCost(id, l.cost + 5), false)}>Raise cost <em>+5</em> <kbd>]</kbd></button>
          <button role="menuitem" disabled={l.cost <= 1} onClick={act(() => game.setLinkCost(id, l.cost - 5), false)}>Lower cost <em>−5</em> <kbd>[</kbd></button>
        </>
      )}
      {game.ed.spofLinks.has(id) && <p className="ctx-note">Weak cable: no backup path. Amplifiers target it.</p>}
      <div className="ctx-sep" />
      <button role="menuitem" className="danger" onClick={act(() => game.remove({ type: 'link', id }))}>Delete cable <kbd>Del</kbd></button>
    </>
  );
}
