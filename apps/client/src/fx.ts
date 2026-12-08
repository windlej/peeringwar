import type { SimEvent, SimState } from '@peeringwar/sim';

/**
 * The effects bus: how raid feedback (canvas effects, sound, HUD pops) hears about the sim without
 * ever feeding anything back into it. `game.ts` emits each tick's events here right after `step`,
 * and resets the bus whenever a raid session is created or a replay is re-simulated (seek), so a
 * replay looks and sounds the same every time it's watched.
 */
export type FxEvent = SimEvent & { tick: number };
type Listener = (events: FxEvent[], sim: SimState, now: number) => void;

const listeners = new Set<Listener>();
const resetters = new Set<() => void>();

export const fxBus = {
  /** Called once per sim tick with that tick's events (possibly empty). Returns an unsubscribe. */
  on(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Called when a raid session starts, restarts or seeks: drop every in-flight effect. */
  onReset(fn: () => void): () => void {
    resetters.add(fn);
    return () => resetters.delete(fn);
  },
  emit(sim: SimState, events: SimEvent[], tick: number, now: number) {
    const evs = events.map((e) => ({ ...e, tick }));
    for (const l of listeners) l(evs, sim, now);
  },
  reset() {
    endMoment.until = 0;
    for (const r of resetters) r();
  },
};

/**
 * Screen geometry the renderer registers, so DOM overlays (outage pops flying to the counter, the
 * army bar cursor accent) can find things on the board. Coordinates are CSS pixels relative to the
 * viewport (clientX/clientY space). Null when the node isn't on screen or no board is mounted.
 */
export const view = {
  nodeScreen: (_id: number): { x: number; y: number } | null => null,
};

/**
 * End-of-raid moment (slow-mo, blackout wave). The renderer sets `until` (a `performance.now()`
 * time) when the raid ends; the result dialog waits for it before revealing. 0 means no wait.
 */
export const endMoment = { until: 0 };
export const endMomentPending = (now = performance.now()) => now < endMoment.until;

/**
 * Home effects the DOM can trigger: `collectWave()` makes the house-lights brighten in a wave out
 * from the buildings (the credit-collect juice). The renderer reads `collectAt`.
 */
export const fxHome = {
  collectAt: -1e9,
  collectWave(now = performance.now()) {
    fxHome.collectAt = now;
  },
};

/** prefers-reduced-motion: reduce, read live (DOM effects; the renderer tracks its own copy). */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
