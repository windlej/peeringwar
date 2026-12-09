import { useEffect, useRef, type CSSProperties } from 'react';
import { game } from '../game';
import { requestNetwork } from '../mapFocus';
import { OP_META, PAYLOAD_META } from '../payloads';
import { coreDef, type CoreDef } from '../progress';
import { unlockLesson } from '../progressCopy';
import { sfx } from '../sfx';
import { AttackIcon } from './AttackIcon';
import { Glyph } from './Glyph';
import { useModal } from './modal';

type Unlock = CoreDef['unlocks'][number];

/** The card's "Now you can…" line: the attack's own line, else what the unlock does. */
function nowYouCan(u: Unlock): string {
  const k = u.attack;
  if (!k) return u.what;
  return k in PAYLOAD_META ? PAYLOAD_META[k as keyof typeof PAYLOAD_META].nowYouCan : OP_META[k as keyof typeof OP_META].nowYouCan;
}

/**
 * Full-screen moment when a new Core comes online: the Core lights up from dark, then each new
 * attack, Op and building arrives as a card with the network that teaches it. "Try it" goes
 * straight to the headline unlock's lesson network, its army builder open.
 */
export function Reveal() {
  const core = coreDef(game.reveal!);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const close = () => game.closeReveal();
  useModal(box, close, { initialFocus: btn });
  useEffect(() => sfx.play('fanfare'), []);
  const lesson = unlockLesson(core.unlocks[0], core.level);
  const tryIt = () => {
    requestNetwork(lesson.key);
    game.closeReveal();
    game.go('map');
  };
  return (
    <div className="reveal" role="presentation">
      <div ref={box} className="reveal-inner" role="dialog" aria-modal="true" aria-labelledby="reveal-h" aria-describedby="reveal-d">
        <div className="reveal-head">
          <span className="core-light" aria-hidden="true"><span>{core.level}</span></span>
          <div>
            <p className="eyebrow">Core {core.level} online</p>
            <h1 id="reveal-h">{core.title}</h1>
          </div>
        </div>
        <p id="reveal-d" className="sr-only">{core.unlocks.length} new things: {core.unlocks.map((u) => u.name).join(', ')}.</p>
        <ul className="reveal-cards">
          {core.unlocks.map((u, i) => {
            const l = unlockLesson(u, core.level);
            // Name each lesson network once, on the first card it teaches, so six cards don't repeat it.
            const firstForLesson = core.unlocks.findIndex((v) => unlockLesson(v, core.level).key === l.key) === i;
            return (
              <li key={u.name} className={u.attack ? 'atk' : ''} style={{ '--i': i } as CSSProperties}>
                <span className="rc-icon">{u.attack ? <AttackIcon kind={u.attack} size={30} /> : <Glyph icon={u.icon} />}</span>
                <b>{u.name}</b>
                <span className="rc-now">{nowYouCan(u)}</span>
                {firstForLesson && <span className="rc-lesson">Try it on <b>{l.name}</b>{l.bonus ? ' (bonus)' : ''}</span>}
              </li>
            );
          })}
        </ul>
        <div className="row">
          <button ref={btn} className="btn primary" onClick={tryIt}>Try it: {lesson.name}</button>
          <button className="btn secondary" onClick={() => { game.closeReveal(); game.go('editor'); }}>Build with it</button>
          <button className="link quiet" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  );
}
