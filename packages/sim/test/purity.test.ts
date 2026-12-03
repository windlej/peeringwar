import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The sim must be deterministic across engines (M0 spec §8).
const BANNED = [/Math\.random/, /\bDate\b/, /performance\./, /Math\.sqrt/, /Math\.(sin|cos|atan2|pow|exp|log)\b/, /\bfetch\(/, /\bwindow\./, /\bdocument\./];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f: string) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('sim purity', () => {
  for (const f of files(join(__dirname, '../src'))) {
    it(`${f.split('/src/')[1]} uses no nondeterministic APIs`, () => {
      const src = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const re of BANNED) expect(src, `${re}`).not.toMatch(re);
    });
  }
});
