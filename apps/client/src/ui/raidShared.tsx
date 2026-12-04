import { CAMPAIGN } from '@peeringwar/sim';
import { game } from '../game';

export const END: Record<string, string> = { time: 'time ran out', total: 'everything went dark', exhausted: 'the army was spent', surrender: 'you called it off' };
export const fmt = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Stars({ count, label }: { count: number; label?: string }) {
  return (
    <span className="stars" role="img" aria-label={label ?? `${count} of 3 stars`}>
      {[0, 1, 2].map((i) => <i key={i} className={i < count ? 'on' : ''}>★</i>)}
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
    const n = CAMPAIGN.find((c) => c.key === key);
    return n ? `${n.num}. ${n.name}` : 'Raid';
  }
  if (r.ctx.kind === 'overnight') return 'Overnight raid on your network';
  if (r.ctx.kind === 'range') return 'Test attack on your network';
  return 'Replay';
}
