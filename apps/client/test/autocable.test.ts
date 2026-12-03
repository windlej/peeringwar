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
