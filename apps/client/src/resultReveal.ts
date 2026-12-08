/**
 * The end-of-raid reveal, as pure timing: stars light one by one, then the outage counts up, then
 * the credits count into the balance. The result dialog reads `revealAt(plan, elapsed)` each frame;
 * under reduced motion it asks for the end state at once (elapsed = Infinity).
 */

/** Gap between stars, and the beat before the first. */
export const STAR_GAP_MS = 350;
export const FIRST_STAR_MS = 250;
export const OUTAGE_MS = 700;
export const CREDITS_MS = 900;
/** Never hold the result back for the end-of-raid slow-mo longer than this. */
export const END_WAIT_MAX_MS = 2000;

export interface RevealPlan {
  /** When each slot lights (ms after the reveal starts), or -1 for a slot that stays dark. */
  starAt: number[];
  outageAt: number;
  creditsAt: number;
  /** When the credits finish counting (-1: no credits this raid). */
  creditsEnd: number;
  /** When the first-3★ card comes in (-1: not this raid). */
  celebrateAt: number;
  /** Everything has landed. */
  doneAt: number;
}

export function revealPlan(lit: boolean[], opts: { credits?: boolean; celebrate?: boolean } = {}): RevealPlan {
  let n = 0;
  const starAt = lit.map((on) => (on ? FIRST_STAR_MS + STAR_GAP_MS * n++ : -1));
  const afterStars = FIRST_STAR_MS + STAR_GAP_MS * Math.max(0, n - 1) + (n ? 300 : 0);
  const outageAt = afterStars;
  const creditsAt = outageAt + OUTAGE_MS;
  const creditsEnd = creditsAt + (opts.credits ? CREDITS_MS : 0);
  const celebrateAt = opts.celebrate ? creditsEnd + 150 : -1;
  return { starAt, outageAt, creditsAt, creditsEnd: opts.credits ? creditsEnd : -1, celebrateAt, doneAt: Math.max(creditsEnd, celebrateAt) };
}

/** Ease-out cubic count from 0 to `to` over `dur` ms starting at `start`, rounded to whole units. */
export function countUp(to: number, elapsed: number, start: number, dur: number): number {
  if (elapsed <= start) return 0;
  if (elapsed >= start + dur || dur <= 0) return to;
  const x = (elapsed - start) / dur;
  return Math.round(to * (1 - (1 - x) ** 3));
}

export interface RevealFrame {
  /** Slots lit so far. */
  shown: boolean[];
  /** Outage in basis points so far. */
  outageBp: number;
  /** Credits counted so far. */
  credits: number;
  celebrate: boolean;
  done: boolean;
}

export function revealAt(plan: RevealPlan, elapsed: number, finals: { outageBp: number; credits: number }): RevealFrame {
  return {
    shown: plan.starAt.map((t) => t >= 0 && elapsed >= t),
    outageBp: countUp(finals.outageBp, elapsed, plan.outageAt, OUTAGE_MS),
    credits: countUp(finals.credits, elapsed, plan.creditsAt, CREDITS_MS),
    celebrate: plan.celebrateAt >= 0 && elapsed >= plan.celebrateAt,
    done: elapsed >= plan.doneAt,
  };
}

/**
 * Which lit slots are new on this network. Best is a count, so the lit stars are taken in slot
 * order: the first `prevBest` of them were already earned, the rest are "New!".
 */
export function newStarFlags(lit: boolean[], prevBest: number): boolean[] {
  let n = 0;
  return lit.map((on) => on && ++n > prevBest);
}

/** Sound cues the reveal fires once each, in time order: one per star, the credits landing, then the fanfare. */
export function revealCues(plan: RevealPlan): { at: number; cue: 'star' | 'fanfare' | 'collect' }[] {
  const out: { at: number; cue: 'star' | 'fanfare' | 'collect' }[] = plan.starAt.filter((t) => t >= 0).map((at) => ({ at, cue: 'star' as const }));
  if (plan.creditsEnd >= 0) out.push({ at: plan.creditsEnd, cue: 'collect' });
  if (plan.celebrateAt >= 0) out.push({ at: plan.celebrateAt, cue: 'fanfare' });
  return out.sort((a, b) => a.at - b.at);
}
