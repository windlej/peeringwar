import { afterEach, describe, expect, it, vi } from 'vitest';
import { MUTE_KEY, SFX_MIN_GAP, readMute, writeMute } from '../src/sfx';

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('mute persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('round-trips through storage under pw.mute.v1', () => {
    const s = memStore();
    expect(readMute(s)).toBe(false);
    writeMute(true, s);
    expect(s.m.get(MUTE_KEY)).toBe('1');
    expect(readMute(s)).toBe(true);
    writeMute(false, s);
    expect(readMute(s)).toBe(false);
  });

  it('survives storage that throws (private mode)', () => {
    const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readMute(bad)).toBe(false);
    expect(() => writeMute(true, bad)).not.toThrow();
    expect(readMute(null)).toBe(false);
  });

  it('starts muted when saved muted, and toggling saves it', async () => {
    const s = memStore();
    s.setItem(MUTE_KEY, '1');
    vi.stubGlobal('localStorage', s);
    vi.resetModules();
    const { sfx } = await import('../src/sfx');
    expect(sfx.muted).toBe(true);
    const seen: boolean[] = [];
    const off = sfx.subscribe(() => seen.push(sfx.muted));
    sfx.toggle();
    expect(sfx.muted).toBe(false);
    expect(s.m.get(MUTE_KEY)).toBe('0');
    off();
    sfx.toggle();
    expect(seen).toEqual([false]);
    // Without an AudioContext every call is a safe no-op.
    expect(() => {
      sfx.play('ping');
      sfx.tension(0.5);
      sfx.ambience(true);
    }).not.toThrow();
  });

  it('rate-limits ping ticks to about 12 a second', () => {
    expect(1000 / SFX_MIN_GAP.ping).toBeLessThanOrEqual(12.1);
  });
});
