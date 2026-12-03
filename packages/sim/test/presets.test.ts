import { describe, expect, it } from 'vitest';
import { PRESETS, m0Balance, validateLayout } from '../src';

describe('preset bases', () => {
  for (const p of PRESETS) {
    it(`${p.name} has no validation errors`, () => {
      const errors = validateLayout(p.layout, m0Balance).filter((i) => i.severity === 'error');
      expect(errors).toEqual([]);
    });
  }
});
