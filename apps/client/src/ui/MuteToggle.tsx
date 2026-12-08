import { useSyncExternalStore } from 'react';
import { sfx } from '../sfx';

const subscribe = (l: () => void) => sfx.subscribe(l);
const getMuted = () => sfx.muted;

/** Sound on/off pill for the top bar. The choice is remembered (localStorage `pw.mute.v1`). */
export function MuteToggle() {
  const muted = useSyncExternalStore(subscribe, getMuted, getMuted);
  return (
    <button
      type="button"
      className={`chip mute-toggle ${muted ? 'muted' : ''}`}
      aria-pressed={muted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      title={muted ? 'Sound is off. Click to turn it on.' : 'Sound is on. Click to mute.'}
      onClick={() => sfx.toggle()}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        ) : (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
          </>
        )}
      </svg>
      <span className="mute-label" aria-hidden="true">{muted ? 'Sound off' : 'Sound'}</span>
    </button>
  );
}
