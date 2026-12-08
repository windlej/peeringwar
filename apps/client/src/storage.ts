import type { Input, Layout, RaidSetup } from '@peeringwar/sim';

const LAYOUTS = 'pw.layouts.v1';
const REPLAYS = 'pw.replays.v1';

export interface ReplayFile {
  kind: 'peeringwar-replay';
  simVersion: string;
  balanceVersion: string;
  setup: RaidSetup;
  inputs: Input[];
  ticks: number;
  savedAt: string;
  summary: string;
}

/**
 * Older versions whose replays play out exactly the same on the current one. m0-sim-3 / m0.4 only
 * added payloads and Ops; every m0-sim-2 raid keeps its golden hash (packages/sim/test/scenarios).
 */
const SAME_RULES: Record<string, string[]> = { 'm0-sim-3': ['m0-sim-2'], 'm0.4': ['m0.3'] };
export const EARLIER_VERSION_NOTE = 'Recorded on an earlier version of the game. The attacks it uses work the same, so it plays out as it did.';

/** Toast copy for a replay recorded on a different sim version than `current`, or null when they match. */
export function simVersionNote(recorded: string, current: string): string | null {
  if (recorded === current) return null;
  if (SAME_RULES[current]?.includes(recorded)) return EARLIER_VERSION_NOTE;
  return 'This replay was recorded on another version of the game; it may play out differently.';
}

/** Same idea for the balance tables: null when they match or the older tables are a subset of these. */
export function balanceVersionNote(recorded: string, current: string): string | null {
  if (recorded === current || SAME_RULES[current]?.includes(recorded)) return null;
  return `Replay was recorded on balance ${recorded}; it may play differently`;
}

export function loadLayouts(): Record<string, Layout> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LAYOUTS) ?? '{}');
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, Layout>) : {};
  } catch {
    return {};
  }
}
export function saveLayouts(all: Record<string, Layout>) {
  localStorage.setItem(LAYOUTS, JSON.stringify(all));
}

export function loadReplays(): ReplayFile[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(REPLAYS) ?? '[]');
    return Array.isArray(v) ? (v.filter((r) => typeof r === 'object' && r !== null) as ReplayFile[]) : [];
  } catch {
    return [];
  }
}
export function saveReplay(r: ReplayFile) {
  const all = [r, ...loadReplays()].slice(0, 15);
  localStorage.setItem(REPLAYS, JSON.stringify(all));
}

export function downloadJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function pickJsonFile(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('No file'));
      try {
        resolve(JSON.parse(await f.text()));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}
