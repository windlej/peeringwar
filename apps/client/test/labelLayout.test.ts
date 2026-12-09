import { describe, expect, it } from 'vitest';
import { layoutLabels, type LabelItem } from '../src/labelLayout';

const item = (id: number, kind: LabelItem['kind'], cx: number, cy: number, text: string): LabelItem => ({ id, kind, cx, cy, s: 40, text, size: 10 });
const box = (it: LabelItem, spot: { x: number; y: number; anchor: [number, number] }) => {
  const w = it.text.length * it.size * 0.56;
  const h = it.size * 1.25;
  const x0 = spot.x - spot.anchor[0] * w;
  const y0 = spot.y - spot.anchor[1] * h;
  return { x0, y0, x1: x0 + w, y1: y0 + h };
};

describe('raid label layout', () => {
  it('puts a lone label below its building', () => {
    const a = item(1, 'hub', 0, 0, 'Hub 40');
    expect(layoutLabels([a]).get(1)).toEqual({ x: 0, y: 35, anchor: [0.5, 0] });
  });
  it('no two placed labels overlap on a crowded row, and the more important building keeps its spot', () => {
    const row = [item(10, 'router', 0, 0, 'Router 10'), item(32, 'ratelimiter', 60, 0, 'Limiter 32'), item(35, 'ratelimiter', -60, 0, 'Limiter 35'), item(2, 'border', 0, 60, 'Border 2')];
    const spots = layoutLabels(row);
    expect(spots.get(2)).toEqual({ x: 0, y: 95, anchor: [0.5, 0] });
    const boxes = row.filter((r) => spots.get(r.id)).map((r) => box(r, spots.get(r.id)!));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `labels ${i} and ${j} overlap`).toBe(false);
      }
  });
  it('hides a label that fits nowhere rather than drawing it on top of another', () => {
    const crowd = [item(1, 'border', 0, 0, 'Border 1'), item(9, 'router', 0, 0, 'Router 9')];
    const wall = [{ x0: -500, y0: -500, x1: 500, y1: -15 }, { x0: -500, y0: 15, x1: 500, y1: 500 }, { x0: -500, y0: -15, x1: -15, y1: 15 }, { x0: 15, y0: -15, x1: 500, y1: 15 }];
    const spots = layoutLabels(crowd, wall);
    expect(spots.get(9)).toBeNull();
    expect(spots.get(1)).toBeNull();
  });
});
