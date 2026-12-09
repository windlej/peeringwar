import { describe, expect, it } from 'vitest';
import { SIM_VERSION } from '@peeringwar/sim';
import { EARLIER_VERSION_NOTE, balanceVersionNote, simVersionNote } from '../src/storage';

describe('simVersionNote', () => {
  it('is silent when the replay matches the current sim version', () => {
    expect(simVersionNote(SIM_VERSION, SIM_VERSION)).toBeNull();
  });
  it('warns for a replay recorded on an older sim version', () => {
    expect(SIM_VERSION).not.toBe('m0-sim-1');
    expect(simVersionNote('m0-sim-1', SIM_VERSION)).toBe(
      'This replay was recorded on another version of the game; it may play out differently.',
    );
  });
  it('labels an m0-sim-2 replay as earlier but identical (its attacks play the same in m0-sim-3)', () => {
    expect(simVersionNote('m0-sim-2', 'm0-sim-3')).toBe(EARLIER_VERSION_NOTE);
    expect(balanceVersionNote('m0.3', 'm0.4')).toBeNull();
    expect(balanceVersionNote('m0.2', 'm0.4')).toMatch(/m0\.2/);
  });
});
