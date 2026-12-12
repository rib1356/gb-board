import { describe, it, expect } from 'vitest';
import { heatSpots, problemsOnPhoto, heatBand, HEAT_BANDS } from './heatmap';

const P = (id, created_at, holds, photo_url = 'photo-1') => ({ id, created_at, photo_url, holds });
const H = (x, y, type = 'hold') => ({ x, y, type });
const F = (volumeId, faceId, x, y, type = 'hold') => ({
  x, y, type, face: { volumeId, faceId, label: 'Vol Top', points: [] },
});

describe('heatSpots', () => {
  it('merges two groups of one hold whose centres drift together', () => {
    // b starts its own group (0.025 from a), then c joins a and pulls a's
    // centre to 0.506, which is within the radius of b's.
    const problems = [
      P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5)]),
      P('b', '2026-10-02T00:00:00Z', [H(0.525, 0.5)]),
      P('c', '2026-10-03T00:00:00Z', [H(0.512, 0.5)]),
    ];
    const spots = heatSpots(problems, 'photo-1', 1);
    expect(spots).toHaveLength(1);
    expect(spots[0].heat).toBe(3);
    expect(spots[0].x).toBeCloseTo((0.5 + 0.525 + 0.512) / 3);
  });

  it('merges marks of the same hold from different problems, and counts each problem once', () => {
    const problems = [
      P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5, 'start'), H(0.505, 0.5)]),
      P('b', '2026-10-02T00:00:00Z', [H(0.51, 0.505, 'finish')]),
    ];
    const spots = heatSpots(problems, 'photo-1', 1);
    expect(spots).toHaveLength(1);
    expect(spots[0].heat).toBe(2);
    expect(spots[0].x).toBeCloseTo((0.5 + 0.505 + 0.51) / 3);
    expect(spots[0].face).toBe(false);
  });

  it('joins the nearest spot when two are in range, not the first', () => {
    const problems = [
      P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5)]),
      P('b', '2026-10-02T00:00:00Z', [H(0.53, 0.5)]),
      P('c', '2026-10-03T00:00:00Z', [H(0.518, 0.5)]),
    ];
    const spots = heatSpots(problems, 'photo-1', 1);
    expect(spots).toHaveLength(2);
    expect(spots.map((s) => s.heat)).toEqual([1, 2]);
  });

  it('keeps holds further apart than the radius as separate spots', () => {
    const spots = heatSpots([P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5), H(0.53, 0.5)])], 'photo-1', 1);
    expect(spots.map((s) => s.heat)).toEqual([1, 1]);
  });

  it('measures vertical gaps in real proportions using the aspect ratio', () => {
    const problems = [P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5), H(0.5, 0.515)])];
    expect(heatSpots(problems, 'photo-1', 1)).toHaveLength(1);
    expect(heatSpots(problems, 'photo-1', 1.5)).toHaveLength(2);
  });

  it('ignores foot holds, including a volume side used as a foot', () => {
    const problems = [P('a', '2026-10-01T00:00:00Z', [H(0.2, 0.2, 'foot'), F('v1', 'top', 0.4, 0.4, 'foot'), H(0.6, 0.6)])];
    expect(heatSpots(problems, 'photo-1', 1)).toEqual([{ x: 0.6, y: 0.6, heat: 1, face: false, problemIds: ['a'], key: 'spot:0.6000,0.6000' }]);
  });

  it('groups volume sides by which side they are, not by distance', () => {
    const problems = [
      P('a', '2026-10-01T00:00:00Z', [F('v1', 'top', 0.4, 0.4), H(0.401, 0.401)]),
      P('b', '2026-10-02T00:00:00Z', [F('v1', 'top', 0.42, 0.4)]),
    ];
    const spots = heatSpots(problems, 'photo-1', 1);
    expect(spots).toHaveLength(2);
    expect(spots.find((s) => s.face)).toMatchObject({ heat: 2, y: 0.4, key: 'face:v1|top', problemIds: ['a', 'b'] });
    expect(spots.find((s) => s.face).x).toBeCloseTo(0.41);
    expect(spots.find((s) => !s.face).heat).toBe(1);
  });

  it('leaves out problems marked on another photo', () => {
    const problems = [P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5)], 'photo-0'), P('b', '2026-10-02T00:00:00Z', [H(0.7, 0.7)])];
    expect(heatSpots(problems, 'photo-1', 1)).toEqual([{ x: 0.7, y: 0.7, heat: 1, face: false, problemIds: ['b'], key: 'spot:0.7000,0.7000' }]);
  });

  it('gives the same spots whatever order the problems arrive in', () => {
    const problems = [
      P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5)]),
      P('b', '2026-10-02T00:00:00Z', [H(0.515, 0.5)]),
      P('c', '2026-10-03T00:00:00Z', [H(0.53, 0.5)]),
    ];
    expect(heatSpots([...problems].reverse(), 'photo-1', 1)).toEqual(heatSpots(problems, 'photo-1', 1));
    // oldest first: a and b merge (mean x 0.5075), c is too far from that and starts its own spot
    const spots = heatSpots(problems, 'photo-1', 1);
    expect(spots.map((s) => s.heat)).toEqual([2, 1]);
    expect(spots[0].x).toBeCloseTo(0.5075);
    expect(spots[1].x).toBeCloseTo(0.53);
  });
});

describe('heatSpots problemIds', () => {
  it('lists the problems oldest first, even when a drifted group folds in later', () => {
    const problems = [
      P('c', '2026-10-03T00:00:00Z', [H(0.512, 0.5)]),
      P('a', '2026-10-01T00:00:00Z', [H(0.5, 0.5)]),
      P('b', '2026-10-02T00:00:00Z', [H(0.525, 0.5)]),
    ];
    expect(heatSpots(problems, 'photo-1', 1)[0].problemIds).toEqual(['a', 'b', 'c']);
  });
});

describe('problemsOnPhoto', () => {
  it('keeps only problems set on the given photo, and none without one', () => {
    const a = P('a', '2026-10-01T00:00:00Z', [], 'photo-1');
    const b = P('b', '2026-10-01T00:00:00Z', [], 'photo-0');
    expect(problemsOnPhoto([a, b], 'photo-1')).toEqual([a]);
    expect(problemsOnPhoto([a, b], null)).toEqual([]);
  });
});

describe('heatBand', () => {
  it('gives the low end its own steps and lumps five and up together', () => {
    expect([1, 2, 3, 4, 5, 13].map(heatBand)).toEqual([0, 1, 2, 2, 3, 3]);
    expect(HEAT_BANDS.map((b) => b.label)).toEqual(['1', '2', '3–4', '5+']);
  });
});
