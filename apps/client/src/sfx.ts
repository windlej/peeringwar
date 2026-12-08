/**
 * Sound effects (Web Audio, synthesized: no audio files). STUB: the API is fixed so every UI module
 * can call it; the effects workstream fills in the synthesis. Calls are always safe: before the
 * first user gesture, while muted, or without Web Audio they do nothing.
 */
export type SfxName =
  | 'ping' | 'syn' | 'amp' | 'http' | 'slowloris' | 'frag'
  | 'portscan' | 'dnsamp' | 'lsa'
  | 'gateBreak' | 'cableCut' | 'powerDown' | 'star' | 'collect' | 'fanfare' | 'tick' | 'deny';

export const sfx = {
  muted: false,
  play(_name: SfxName, _opts: { gain?: number; delayMs?: number } = {}): void {},
  setMuted(m: boolean): void {
    sfx.muted = m;
  },
  toggle(): void {
    sfx.setMuted(!sfx.muted);
  },
  /** Raid tension layer, 0 (silent) to 1 (full). */
  tension(_level: number): void {},
  /** Home's quiet ambient hum. */
  ambience(_on: boolean): void {},
};
