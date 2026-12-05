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

/** Toast copy for a replay recorded on a different sim version than `current`, or null when they match. */
export function simVersionNote(recorded: string, current: string): string | null {
  return recorded === current ? null : 'This replay was recorded on another version of the game; it may play out differently.';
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
