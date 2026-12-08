import { useRef } from 'react';
import { game } from '../game';
import { BASE_STORAGE, REPEAT_STAR_PCT } from '../progress';
import { useModal } from './modal';
import { OP_META, PAYLOAD_META, PAYLOAD_ORDER, OP_ORDER } from '../payloads';
import { AttackIcon } from './AttackIcon';

export function Help({ onClose }: { onClose: () => void }) {
  const f = game.features;
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // Escape, focus trap and focus restore live in the modal manager; onClose is read via a ref.
  useModal(box, onClose, { initialFocus: btn });
  return (
    <div className="modal-bg" onClick={onClose}>
      <div ref={box} className="modal help" role="dialog" aria-modal="true" aria-labelledby="help-h" onClick={(e) => e.stopPropagation()}>
        <p className="eyebrow">How it plays</p>
        <h2 id="help-h">Keep your lights on. Turn theirs off.</h2>
        <p><b>The one rule:</b> attack traffic follows the <em>defender’s</em> routing. It takes the cheapest path through their cables{f.costs ? ', and the number on each cable is its cost' : ''}.</p>
        <ul>
          <li>A building goes <b>dark</b> when it’s destroyed, or when it spends <b>10 seconds in total</b> cut off from every Border Router.</li>
          <li><b>Three stars, each earned on its own:</b> ★ 50% outage (weighted by building size: the NOC and Border Routers count for more, so 5 of 9 buildings dark can still be under 50%) · ★ the NOC dark · ★ everything dark (100%). The NOC star doesn’t need the 50% star, and the other way round. Everything dark means every Border Router destroyed too: a Border Router that’s still standing is never cut off.</li>
          <li>Your attacks, picked from the army bar at the bottom of a raid (hover a card to see why it fits the network you’re on):
            <ul className="help-attacks">
              {PAYLOAD_ORDER.filter((k) => game.core.payloads.includes(k)).map((k) => (
                <li key={k}><AttackIcon kind={k} size={18} /> <b>{PAYLOAD_META[k].name}</b> {PAYLOAD_META[k].desc}</li>
              ))}
              {OP_ORDER.filter((o) => game.core.ops.includes(o)).map((o) => (
                <li key={o}><AttackIcon kind={o} size={18} /> <b>{OP_META[o].name}</b> (Op) {OP_META[o].desc}</li>
              ))}
            </ul>
          </li>
          <li><b>Core</b> = your network’s tier. Earn stars on the Map (and credits) to unlock the next; each Core adds a new idea, and the Map teaches each one with a network built around it.</li>
          <li><b>AS{game.profile.asn}</b> is your network’s ID number on the internet (an Autonomous System number). Other networks are named by theirs.</li>
        </ul>
        <h3 className="help-h">Reading the map</h3>
        <ul className="help-legend">
          <li>Blue ring on a building — cut-off clock. Fills while the building can't reach a Border Router. Full (10 s total) = dark. Time adds up; it doesn't reset.</li>
          <li>Bright pulsing cable — jammed: more traffic than it can carry. Routing drops after 2 s jammed.</li>
          <li>Dashed cable — down: jammed long enough, or one end destroyed.</li>
          <li>Dark building — cut off for 10 s total. Dark with ✕ — destroyed.</li>
          <li>Dotted coloured line (scouting) — the path to a payload’s first target (its nearest building), not its whole route.</li>
          <li>Numbered badges (scouting) — route order from the previewed door: 1 = first target (nearest building), "end" = final destination.</li>
          <li>Gold stars — what you’ve earned on a network, out of 3. Each star is its own goal (see above).</li>
          <li>Lock — not unlocked yet; earn stars and credits.</li>
        </ul>
        <h3 className="help-h">Your network between raids</h3>
        <ul>
          <li><b>Credits</b> come from first-time stars on the Map, from holding off overnight raids, and from uptime revenue. A repeat clear pays {REPEAT_STAR_PCT}%.</li>
          <li><b>Revenue</b> builds every hour your network runs without errors. It stops at your storage (₵{BASE_STORAGE} to start; yours holds ₵{game.storage}), so collect it from the top bar on Home.</li>
          <li><b>Overnight</b>, Ghost ASNs raid your saved network while you’re away. Damage is repaired by morning; the report shows what went dark.</li>
          <li><b>Replays:</b> every raid is saved. Watch one from Overnight or the Battle log to see exactly where traffic went.</li>
          <li><b>Weak cables</b> have no backup path: cut one and everything beyond it goes dark.{game.core.payloads.includes('amp') ? ' Amplifiers target them.' : ' Amplifiers, a later attack, target them.'} Give important routers a second cable.</li>
        </ul>
        <div className="cols keys">
          <div>
            <h4>Raid</h4>
            <dl className="keys-list">
              <div><dt>Click a Border Router</dt><dd>Send a squad</dd></div>
              <div><dt><kbd>Shift</kbd> + click</dt><dd>Send five</dd></div>
              <div><dt><kbd>Tab</kbd> to a Border Router button, <kbd>Enter</kbd></dt><dd>Send a squad</dd></div>
              <div><dt><kbd>Shift</kbd> + <kbd>Enter</kbd> on it</dt><dd>Send five</dd></div>
              <div><dt><kbd>1</kbd>–<kbd>9</kbd></dt><dd>Pick an attack card</dd></div>
              {game.core.opSlots > 0 && <div><dt><kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd></dt><dd>Arm an Op, then click the board</dd></div>}
              {game.core.opSlots > 0 && <div><dt><kbd>Esc</kbd></dt><dd>Cancel an armed Op</dd></div>}
              {f.traceroute && <div><dt><kbd>T</kbd></dt><dd>Traceroute</dd></div>}
              <div><dt><kbd>Space</kbd></dt><dd>Pause</dd></div>
              <div><dt><kbd>F</kbd></dt><dd>Speed</dd></div>
              <div><dt><kbd>Enter</kbd> while scouting</dt><dd>Begin attack</dd></div>
            </dl>
          </div>
          <div>
            <h4>Editor</h4>
            <dl className="keys-list">
              <div><dt><kbd>1</kbd>–<kbd>9</kbd></dt><dd>Buildings</dd></div>
              <div><dt><kbd>L</kbd></dt><dd>Cables</dd></div>
              {f.fiber && <div><dt><kbd>T</kbd></dt><dd>Copper / fiber</dd></div>}
              {f.costs && <div><dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Cable cost</dd></div>}
              {f.preview && <div><dt><kbd>R</kbd></dt><dd>Route Preview</dd></div>}
              <div><dt><kbd>Del</kbd></dt><dd>Delete</dd></div>
              <div><dt><kbd>⌘</kbd> <kbd>Z</kbd></dt><dd>Undo</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>Back</dd></div>
            </dl>
          </div>
          <div>
            <h4>Camera</h4>
            <dl className="keys-list">
              <div><dt>Right-drag</dt><dd>Pan</dd></div>
              <div><dt>Scroll</dt><dd>Zoom</dd></div>
              <div><dt><kbd>0</kbd></dt><dd>Re-frame</dd></div>
            </dl>
          </div>
        </div>
        <div className="row end"><button ref={btn} className="btn primary" onClick={onClose}>Got it</button></div>
      </div>
    </div>
  );
}
