import { describe, expect, it } from 'vitest';
import { PRESETS, m0Balance, validateLayout } from '@peeringwar/sim';
import { autoCable } from '../src/autocable';

describe('Auto-Cable', () => {
  for (const p of PRESETS) {
    it(`re-cables the ${p.name} buildings into a valid network`, () => {
      const l = JSON.parse(JSON.stringify(p.layout));
      l.links = [];
      const added = autoCable(l, m0Balance);
      const errors = validateLayout(l, m0Balance).filter((i) => i.severity === 'error');
      expect(added).toBeGreaterThan(0);
      expect(errors.map((e) => e.message)).toEqual([]);
    });
  }
});

describe('Auto-Cable message (D5)', () => {
  it('explains a no-op on an already wired network', async () => {
    const { autoCableMessage } = await import('../src/autocable');
    const l = JSON.parse(JSON.stringify(PRESETS[0].layout));
    const added = autoCable(l, m0Balance);
    if (added === 0) {
      expect(autoCableMessage(0, validateLayout(l, m0Balance))).toBe('Already fully wired. Auto-Cable fills gaps when you add buildings.');
    }
    expect(autoCableMessage(0, [])).toMatch(/^Already fully wired/);
    expect(autoCableMessage(1, [])).toBe('Auto-Cable added 1 cable');
    expect(autoCableMessage(3, [])).toBe('Auto-Cable added 3 cables');
    expect(autoCableMessage(0, [{ severity: 'error', code: 'unlinked', message: '' }])).toMatch(/couldn’t reach/);
  });
});
