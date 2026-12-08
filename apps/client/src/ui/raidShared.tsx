import type { CSSProperties } from 'react';
import { findNetwork } from '@peeringwar/sim';
import { game } from '../game';
import { STAR_SLOTS, starSlots, starsLabel, type StarSet } from '../postmortem';

export const END: Record<string, string> = { time: 'time ran out', total: 'everything went dark', exhausted: 'the army was spent', surrender: 'you called it off' };
export const fmt = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Three star slots, each lit by its own condition: slot 1 50% outage (weighted), slot 2 NOC dark, slot 3
 * all dark. Pass `stars` (the sim's `{sev3, sev2, sev1}`); a bare `count` is still accepted for
 * old callers but cannot know which condition was met. `animate` pops the lit stars in turn.
 */
export function Stars({ stars, count, label, animate }: { stars?: StarSet; count?: number; label?: string; animate?: boolean }) {
  const set: StarSet = stars ?? { sev3: (count ?? 0) >= 1, sev2: (count ?? 0) >= 2, sev1: (count ?? 0) >= 3 };
  const lit = starSlots(set);
  let order = 0;
  return (
    <span className={`stars${animate ? ' pop' : ''}`} role="img" aria-label={label ?? (stars ? starsLabel(set) : `${count ?? 0} of 3 stars`)}>
      {STAR_SLOTS.map((slot, i) => (
        <i key={slot.key} className={lit[i] ? 'on' : ''} title={slot.hint} style={lit[i] ? ({ '--i': order++ } as CSSProperties) : undefined}>★</i>
      ))}
    </span>
  );
}

/**
 * The result screen's big stars, Clash-style: each slot lit by its own condition, revealed one at a
 * time (`shown`), and tagged "New!" when the star is new on this network (`fresh`). The label
 * always carries the final stars, so a screen reader hears the result once, not the count-up.
 */
export function BigStars({ stars, shown, fresh }: { stars: StarSet; shown: boolean[]; fresh: boolean[] }) {
  const lit = starSlots(stars);
  const newCount = fresh.filter(Boolean).length;
  return (
    <span className="big-stars" role="img" aria-label={`${starsLabel(stars)}${newCount ? ` (${newCount} new on this network)` : ''}`}>
      {STAR_SLOTS.map((slot, i) => (
        <span key={slot.key} className={`big-star s${i}${lit[i] ? ' lit' : ''}${lit[i] && shown[i] ? ' on' : ''}`} title={slot.hint}>
          <i aria-hidden="true">★</i>
          <small aria-hidden="true">{slot.label}</small>
          {lit[i] && shown[i] && fresh[i] && <em className="new-star" aria-hidden="true">New!</em>}
        </span>
      ))}
    </span>
  );
}

/** Where "back" goes from this raid, in words. */
export function backLabel() {
  const k = game.raid?.ctx.kind;
  return game.sandbox ? 'Back to editor' : k === 'campaign' ? 'Back to the Map' : k === 'range' ? 'Back to editor' : 'Back home';
}
export function raidTitle() {
  const r = game.raid!;
  if (r.ctx.kind === 'campaign') {
    const key = r.ctx.key;
    const n = findNetwork(key);
    return n ? `${n.num}. ${n.name}` : 'Raid';
  }
  if (r.ctx.kind === 'overnight') return 'Overnight raid on your network';
  if (r.ctx.kind === 'range') return 'Test attack on your network';
  return 'Replay';
}
