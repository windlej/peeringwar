import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type P = typeof import('../src/progress');
let pr: P;

class MemStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const store = new MemStorage();
const KEY = 'pw.profile.v1';

beforeAll(async () => {
  // progress.ts reads location.search at module scope.
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('localStorage', store);
  pr = await import('../src/progress');
});
beforeEach(() => store.clear());

const base = () => ({ ...pr.newProfile(), best: { porch: 2 } as Record<string, number> });

describe('sanitizeProfile clamps', () => {
  const cases: [string, Record<string, unknown>, (p: ReturnType<P['newProfile']>) => unknown, unknown][] = [
    ['core 0 -> 1', { core: 0 }, (p) => p.core, 1],
    ['core 9 -> 5', { core: 9 }, (p) => p.core, 5],
    ['core 2.7 -> 2', { core: 2.7 }, (p) => p.core, 2],
    ['core "3" -> 1', { core: '3' }, (p) => p.core, 1],
    ['core NaN -> 1', { core: NaN }, (p) => p.core, 1],
    ['best 1e9 -> 3', { best: { porch: 1e9 } }, (p) => p.best.porch, 3],
    ['best -4 -> 0', { best: { porch: -4 } }, (p) => p.best.porch, 0],
    ['best 1.5 -> 1', { best: { porch: 1.5 } }, (p) => p.best.porch, 1],
    ['best "x" -> 0', { best: { porch: 'x' } }, (p) => p.best.porch, 0],
    ['best array -> {}', { best: [3] }, (p) => p.best, {}],
    ['credits -500 -> 0', { credits: -500 }, (p) => p.credits, 0],
    ['credits Infinity -> default', { credits: Infinity }, (p) => p.credits, pr?.STARTING_CREDITS ?? 150],
    ['credits 1e21 kept', { credits: 1e21 }, (p) => p.credits, 1e21],
    ['overnight not array -> []', { overnight: 'x' }, (p) => p.overnight, []],
    ['raidsPlayed -3 -> 0', { raidsPlayed: -3 }, (p) => p.raidsPlayed, 0],
    ['revealed 0 -> 1', { revealed: 0 }, (p) => p.revealed, 1],
    ['revenue missing -> 0 pending', { revenue: undefined }, (p) => p.revenue.pending, 0],
    ['revenue.pending -1 -> 0', { revenue: { pending: -1, at: 5 } }, (p) => p.revenue, { pending: 0, at: 5 }],
  ];
  it.each(cases)('%s', (_name, patch, get, want) => {
    const p = pr.sanitizeProfile({ ...base(), ...patch })!;
    expect(get(p)).toEqual(want);
  });

  it('finite timestamps', () => {
    const p = pr.sanitizeProfile({ ...base(), lastOvernightAt: 'yesterday', revenue: { pending: 1, at: null } })!;
    expect(Number.isFinite(p.lastOvernightAt)).toBe(true);
    expect(Number.isFinite(p.revenue.at)).toBe(true);
  });

  it('drops unknown keys and repairs a broken home', () => {
    const p = pr.sanitizeProfile({ ...base(), evil: 1, home: { nodes: 'no' } })!;
    expect('evil' in p).toBe(false);
    expect(p.home).toEqual(pr.starterHome());
  });

  it('rejects non-objects and other versions', () => {
    for (const raw of [null, 42, 'x', [], { v: 2 }]) expect(pr.sanitizeProfile(raw)).toBeNull();
  });
});

describe('loadProfile', () => {
  it('core:0 save loads as Core 1 (no crash on coreDef)', () => {
    store.setItem(KEY, JSON.stringify({ ...base(), core: 0 }));
    const p = pr.loadProfile()!;
    expect(p.core).toBe(1);
    expect(pr.coreDef(p.core).payloads).toEqual(['ping']);
  });

  it('best.porch=1e9 loads as 3 stars', () => {
    store.setItem(KEY, JSON.stringify({ ...base(), best: { porch: 1e9 } }));
    const p = pr.loadProfile()!;
    expect(p.best.porch).toBe(3);
    expect(() => '★'.repeat(p.best.porch)).not.toThrow();
  });

  it('corrupt JSON is backed up, not lost, and flags a one-time notice', () => {
    store.setItem(KEY, '{"v":1,"core":');
    expect(pr.loadProfile()).toBeNull();
    const backups = [...store.m.keys()].filter((k) => k.startsWith(`${KEY}.corrupt-`));
    expect(backups).toHaveLength(1);
    expect(store.getItem(backups[0])).toBe('{"v":1,"core":');
    expect(pr.takeSaveNotice()).toBe(true);
    expect(pr.takeSaveNotice()).toBe(false);
    // A second load in the same session doesn't make another backup.
    expect(pr.loadProfile()).toBeNull();
    expect([...store.m.keys()].filter((k) => k.startsWith(`${KEY}.corrupt-`))).toHaveLength(1);
    expect(pr.takeSaveNotice()).toBe(false);
  });

  it('non-object JSON is backed up too', () => {
    store.setItem(KEY, '[1,2]');
    expect(pr.loadProfile()).toBeNull();
    expect([...store.m.keys()].some((k) => k.startsWith(`${KEY}.corrupt-`))).toBe(true);
    pr.takeSaveNotice();
  });

  it('no save is not treated as corrupt', () => {
    expect(pr.loadProfile()).toBeNull();
    expect(store.length).toBe(0);
    expect(pr.takeSaveNotice()).toBe(false);
  });

  it('resetSave keeps a backup before clearing', () => {
    store.setItem(KEY, JSON.stringify(base()));
    pr.resetSave();
    expect(store.getItem(KEY)).toBeNull();
    const backups = [...store.m.keys()].filter((k) => k.startsWith(`${KEY}.corrupt-`));
    expect(backups).toHaveLength(1);
  });
});
