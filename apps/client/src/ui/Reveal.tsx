import { useEffect, useRef } from 'react';
import { game } from '../game';
import { chapter, coreDef } from '../progress';
import { Glyph } from './Glyph';

/** Full-screen moment when a new Core comes online. */
export function Reveal() {
  const core = coreDef(game.reveal!);
  const first = chapter(core.level)[0];
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  return (
    <div className="reveal" role="dialog" aria-modal="true" aria-labelledby="reveal-h">
      <div className="reveal-inner">
        <p className="eyebrow">Core {core.level} online</p>
        <h1 id="reveal-h">{core.title}</h1>
        <ul className="unlocks big">
          {core.unlocks.map((u) => (
            <li key={u.name}><Glyph icon={u.icon} /><div><b>{u.name}</b><span>{u.what}</span></div></li>
          ))}
        </ul>
        <p className="lede">New on the Map: <b>{first.name}</b>. {first.idea}</p>
        <div className="row">
          <button ref={btn} className="btn primary" onClick={() => { game.closeReveal(); game.go('map'); }}>Open the Map</button>
          <button className="btn secondary" onClick={() => { game.closeReveal(); game.go('editor'); }}>Build with it</button>
        </div>
      </div>
    </div>
  );
}
