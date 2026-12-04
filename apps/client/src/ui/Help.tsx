import { useEffect, useRef } from 'react';
import { game } from '../game';

export function Help({ onClose }: { onClose: () => void }) {
  const f = game.features;
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    btn.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal help" role="dialog" aria-modal="true" aria-labelledby="help-h" onClick={(e) => e.stopPropagation()}>
        <p className="eyebrow">How it plays</p>
        <h2 id="help-h">Keep your lights on. Turn theirs off.</h2>
        <p><b>The one rule:</b> attack traffic follows the <em>defender’s</em> routing. It takes the cheapest path through their cables{f.costs ? ', and the number on each cable is its cost' : ''}.</p>
        <ul>
          <li>A building goes <b>dark</b> when it’s destroyed, or when it spends <b>10 seconds in total</b> cut off from every Border Router.</li>
          <li><b>★</b> half the network dark · <b>★★</b> the NOC dark · <b>★★★</b> everything dark.</li>
          <li><b>Ping Flood</b> swarms the nearest service.{game.core.payloads.includes('syn') && <> <b>SYN Flood</b> breaks firewalls.</>}{game.core.payloads.includes('amp') && <> <b>Amplifier</b> floods cables that have no backup.</>}</li>
          <li>Each Core you climb adds a new idea. The Map teaches each one with a network built around it.</li>
        </ul>
        <div className="cols">
          <div>
            <h4>Raid</h4>
            <p className="small">Click a Border Router to send a squad, <kbd>Shift</kbd>+click for five · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> payload{f.traceroute && <> · <kbd>T</kbd> Traceroute</>} · <kbd>Space</kbd> pause · <kbd>F</kbd> speed · <kbd>Enter</kbd> start early</p>
          </div>
          <div>
            <h4>Editor</h4>
            <p className="small"><kbd>1</kbd>–<kbd>9</kbd> buildings · <kbd>L</kbd> cables{f.fiber && <> · <kbd>Tab</kbd> copper/fiber</>}{f.costs && <> · <kbd>[</kbd> <kbd>]</kbd> cost</>}{f.preview && <> · <kbd>R</kbd> Route Preview</>} · <kbd>Del</kbd> delete · <kbd>⌘Z</kbd> undo · <kbd>Esc</kbd> back</p>
          </div>
        </div>
        <p className="small muted">Right-drag to pan, scroll to zoom, <kbd>0</kbd> to re-frame.</p>
        <div className="row end"><button ref={btn} className="btn primary" onClick={onClose}>Got it</button></div>
      </div>
    </div>
  );
}
