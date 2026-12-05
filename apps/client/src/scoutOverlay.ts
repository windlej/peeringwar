/**
 * What the scout panel is predicting right now, for the board renderer to draw during scouting:
 * the jammed cable(s) and the buildings the first jam cuts off, from `border`. Derived UI state only
 * (set by ui/ScoutPanel.tsx from predict.ts); null when nothing is being predicted.
 */
export interface ScoutOverlay {
  border: number;
  jamLinks: number[];
  cutNodes: number[];
  /** Route chain from first target to final destination (service ids, in target order). */
  route?: number[];
}

let current: ScoutOverlay | null = null;

export function setScoutOverlay(o: ScoutOverlay | null): void {
  current = o ? { border: o.border, jamLinks: [...o.jamLinks], cutNodes: [...o.cutNodes], ...(o.route ? { route: [...o.route] } : {}) } : null;
}

export function getScoutOverlay(): ScoutOverlay | null {
  return current;
}
