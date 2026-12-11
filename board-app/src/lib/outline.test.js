import { describe, it, expect } from 'vitest';
import { maskToOutline, circleOutline, outlineContains, outlineArea, outlineCentre, outlineEdgeDistance } from './outline.js';

function makeMask(w, h, fill) {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = fill(x, y) ? 1 : 0;
  return { width: w, height: h, data };
}

const rect = (x0, x1, y0, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

describe('maskToOutline', () => {
  it('outlines a filled rectangle', () => {
    const mask = makeMask(100, 80, rect(20, 59, 10, 49));
    const o = maskToOutline(mask, { x: 0.4, y: 0.375 });
    expect(o.kind).toBe('shape');
    expect(outlineContains(o, { x: 0.4, y: 0.375 }, 0.8)).toBe(true);
    expect(outlineContains(o, { x: 0.1, y: 0.1 }, 0.8)).toBe(false);
    const expected = (40 * 40) / (100 * 80);
    expect(Math.abs(outlineArea(o, 0.8) - expected) / expected).toBeLessThan(0.05);
    expect(o.points.length).toBeLessThanOrEqual(80);
  });

  it('keeps only the blob under the tap', () => {
    const mask = makeMask(100, 80, (x, y) => rect(10, 29, 10, 29)(x, y) || rect(60, 79, 10, 29)(x, y));
    const o = maskToOutline(mask, { x: 0.2, y: 0.25 });
    expect(outlineContains(o, { x: 0.2, y: 0.25 }, 0.8)).toBe(true);
    expect(outlineContains(o, { x: 0.7, y: 0.25 }, 0.8)).toBe(false);
  });

  it('leaves the notch of an L outside', () => {
    const mask = makeMask(100, 100, (x, y) => rect(20, 39, 20, 79)(x, y) || rect(20, 79, 60, 79)(x, y));
    const o = maskToOutline(mask, { x: 0.3, y: 0.3 });
    expect(outlineContains(o, { x: 0.6, y: 0.35 }, 1)).toBe(false);
    expect(outlineContains(o, { x: 0.3, y: 0.35 }, 1)).toBe(true);
    expect(outlineContains(o, { x: 0.6, y: 0.7 }, 1)).toBe(true);
  });

  it('gives null for an empty mask', () => {
    expect(maskToOutline(makeMask(50, 50, () => false), { x: 0.5, y: 0.5 })).toBeNull();
  });

  it('gives null for a tap on an unset pixel next to a blob', () => {
    const mask = makeMask(100, 80, rect(20, 59, 10, 49));
    expect(maskToOutline(mask, { x: 0.165, y: 0.375 })).toBeNull();
  });

  it('gives null for a 1-pixel blob', () => {
    const mask = makeMask(40, 40, (x, y) => x === 10 && y === 10);
    expect(maskToOutline(mask, { x: 0.2625, y: 0.2625 })).toBeNull();
  });

  it('gives null for a 2-pixel blob', () => {
    const mask = makeMask(40, 40, (x, y) => y === 10 && (x === 10 || x === 11));
    expect(maskToOutline(mask, { x: 0.2625, y: 0.2625 })).toBeNull();
  });

  it('never returns a shape that misses a tap on the blob edge', () => {
    const mask = makeMask(100, 80, rect(20, 59, 10, 49));
    for (const [px, py] of [[20, 10], [59, 10], [20, 49], [59, 49], [20, 30], [40, 10]]) {
      const tap = { x: (px + 0.5) / 100, y: (py + 0.5) / 80 };
      const o = maskToOutline(mask, tap);
      if (o) expect(outlineContains(o, tap, 0.8)).toBe(true);
    }
  });

  it('gives null when nothing is within 10 px', () => {
    const mask = makeMask(100, 80, rect(60, 79, 10, 29));
    expect(maskToOutline(mask, { x: 0.1, y: 0.5 })).toBeNull();
  });

  it('caps a ragged outline at 80 points', () => {
    const mask = makeMask(200, 200, (x, y) => {
      const dx = x - 100, dy = y - 100;
      const r = 60 + 8 * Math.sin(Math.atan2(dy, dx) * 40);
      return Math.hypot(dx, dy) <= r;
    });
    const o = maskToOutline(mask, { x: 0.5, y: 0.5 });
    expect(o.points.length).toBeLessThanOrEqual(80);
    expect(outlineContains(o, { x: 0.5, y: 0.5 }, 1)).toBe(true);
  });
});

describe('circleOutline', () => {
  it('scales y distance by aspect', () => {
    const c = circleOutline(0.5, 0.5, 0.02);
    expect(c).toEqual({ kind: 'circle', x: 0.5, y: 0.5, r: 0.02 });
    expect(outlineContains(c, { x: 0.515, y: 0.5 }, 1.2)).toBe(true);
    expect(outlineContains(c, { x: 0.5, y: 0.52 }, 1.2)).toBe(false);
    expect(outlineArea(c, 1.2)).toBeCloseTo((Math.PI * 0.02 * 0.02) / 1.2, 10);
  });
});

describe('outlineCentre', () => {
  it('is the circle centre', () => {
    expect(outlineCentre(circleOutline(0.3, 0.6, 0.02))).toEqual({ x: 0.3, y: 0.6 });
  });
  it('is the mean of a shape\'s points', () => {
    const c = outlineCentre({ kind: 'shape', points: [[0, 0], [0.4, 0], [0.4, 0.2], [0, 0.2]] });
    expect(c.x).toBeCloseTo(0.2);
    expect(c.y).toBeCloseTo(0.1);
  });
});

describe('outlineEdgeDistance', () => {
  const sq = { kind: 'shape', points: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5], [0.4, 0.5]] };
  it('measures to the nearest edge of a shape, scaling y by aspect', () => {
    expect(outlineEdgeDistance(sq, { x: 0.504, y: 0.45 }, 0.8)).toBeCloseTo(0.004, 10);
    expect(outlineEdgeDistance(sq, { x: 0.45, y: 0.505 }, 0.8)).toBeCloseTo(0.005 * 0.8, 10);
  });
  it('measures to the nearest corner past the end of an edge', () => {
    expect(outlineEdgeDistance(sq, { x: 0.53, y: 0.54 }, 0.5)).toBeCloseTo(Math.hypot(0.03, 0.04 * 0.5), 10);
  });
  it('measures from a point inside to the nearest edge', () => {
    expect(outlineEdgeDistance(sq, { x: 0.41, y: 0.45 }, 1)).toBeCloseTo(0.01, 10);
  });
  it('is the gap to the rim of a circle, and 0 inside', () => {
    const c = circleOutline(0.5, 0.5, 0.02);
    expect(outlineEdgeDistance(c, { x: 0.53, y: 0.5 }, 1.2)).toBeCloseTo(0.01, 10);
    expect(outlineEdgeDistance(c, { x: 0.5, y: 0.53 }, 0.5)).toBe(0);
    expect(outlineEdgeDistance(c, { x: 0.5, y: 0.6 }, 1.2)).toBeCloseTo(0.12 - 0.02, 10);
    expect(outlineEdgeDistance(c, { x: 0.51, y: 0.5 }, 1)).toBe(0);
  });
});
