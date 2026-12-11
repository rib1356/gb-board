import { describe, it, expect } from 'vitest';
import {
  holdForTap, mapSpots, pickHold, checkOutline, tapsToMap, needsMapping, TAP_SLOP,
  outlinesForSavedHolds, splitOutline, problemsOnHold,
  MAX_OUTLINE_AREA, FALLBACK_RADIUS, PICK_RADIUS,
} from './holdMap';
import { circleOutline, maskToOutline } from './outline';
import { heatSpots } from './heatmap';

const P = (id, created_at, holds, extra = {}) => ({ id, created_at, photo_url: 'photo-1', holds, ...extra });
const H = (x, y, type = 'hold') => ({ x, y, type });
const F = (volumeId, faceId, x, y) => ({ x, y, type: 'hold', face: { volumeId, faceId, label: 'Vol', points: [] } });
const square = (x0, y0, x1, y1) => ({ kind: 'shape', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const O = (id, outline) => ({ id, outline });

const jug = O('jug', square(0.4, 0.4, 0.5, 0.5));
const jugProblems = [
  P('A', '2026-10-01T00:00:00Z', [H(0.41, 0.41)]),
  P('B', '2026-10-02T00:00:00Z', [H(0.45, 0.45)]),
  P('C', '2026-10-03T00:00:00Z', [H(0.49, 0.48)]),
];
const small = O('s1', circleOutline(0.2, 0.2, 0.012));
const small2 = O('s2', circleOutline(0.226, 0.2, 0.012));
const neighbourProblems = [
  P('D', '2026-10-01T00:00:00Z', [H(0.2, 0.2), H(0.226, 0.2)]),
  P('E', '2026-10-02T00:00:00Z', [H(0.2, 0.2)]),
];

describe('holdForTap', () => {
  it('picks the smaller shape when a bolt-on sits inside a jug', () => {
    const bolt = O('bolt', square(0.44, 0.44, 0.46, 0.46));
    expect(holdForTap([jug, bolt], { x: 0.45, y: 0.45 }, 1).id).toBe('bolt');
    expect(holdForTap([jug, bolt], { x: 0.41, y: 0.41 }, 1).id).toBe('jug');
  });
  it('prefers a shape over a circle even when the circle is smaller', () => {
    const c = O('c', circleOutline(0.45, 0.45, 0.01));
    expect(holdForTap([c, jug], { x: 0.45, y: 0.45 }, 1).id).toBe('jug');
  });
  it('returns null when nothing contains the tap', () => {
    expect(holdForTap([jug], { x: 0.9, y: 0.9 }, 1)).toBeNull();
  });
  it('takes a tap just off a shape edge, but not one past the slop', () => {
    expect(TAP_SLOP).toBe(0.006);
    expect(holdForTap([jug], { x: 0.504, y: 0.45 }, 1).id).toBe('jug');
    expect(holdForTap([jug], { x: 0.508, y: 0.45 }, 1)).toBeNull();
  });
  it('picks the nearer edge when a tap is within slop of two shapes', () => {
    const a = O('a', square(0.4, 0.4, 0.5, 0.5));
    const b = O('b', square(0.5072, 0.4, 0.6, 0.5));
    expect(holdForTap([a, b], { x: 0.5035, y: 0.45 }, 1).id).toBe('a');
    expect(holdForTap([b, a], { x: 0.5035, y: 0.45 }, 1).id).toBe('a');
    expect(holdForTap([a, b], { x: 0.5045, y: 0.45 }, 1).id).toBe('b');
  });
  it('prefers a shape that contains the tap over one within slop', () => {
    const a = O('a', square(0.4, 0.4, 0.5, 0.5));
    const b = O('b', square(0.502, 0.4, 0.6, 0.5));
    expect(holdForTap([b, a], { x: 0.499, y: 0.45 }, 1).id).toBe('a');
  });
  it('prefers a circle that contains the tap over a shape it is only within slop of', () => {
    const c = O('c', circleOutline(0.505, 0.45, 0.02));
    expect(holdForTap([c, jug], { x: 0.504, y: 0.45 }, 1).id).toBe('c');
    expect(holdForTap([jug, c], { x: 0.504, y: 0.45 }, 1).id).toBe('c');
  });
  it('still uses a containing circle when no shape is within slop', () => {
    const c = O('c', circleOutline(0.6, 0.45, 0.02));
    expect(holdForTap([c, jug], { x: 0.6, y: 0.45 }, 1).id).toBe('c');
  });
});

describe('mapSpots', () => {
  it('counts three problems on one big jug as one spot, where heatSpots splits it', () => {
    expect(heatSpots(jugProblems, 'photo-1', 1).length).toBeGreaterThan(1);
    const spots = mapSpots(jugProblems, 'photo-1', [jug], 1);
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({ key: 'hold:jug', heat: 3, outlineId: 'jug', problemIds: ['A', 'B', 'C'], face: false });
    expect(spots[0].x).toBeCloseTo(0.45);
  });
  it('keeps two small neighbours apart', () => {
    const spots = mapSpots(neighbourProblems, 'photo-1', [small, small2], 1);
    expect(spots.map((s) => s.heat).sort()).toEqual([1, 2]);
  });
  it('drops outlines no problem uses', () => {
    expect(mapSpots([], 'photo-1', [jug], 1)).toEqual([]);
  });
  it('sends volume sides through heatSpots with no outline', () => {
    const spots = mapSpots([P('a', '2026-10-01T00:00:00Z', [F('v1', 'f1', 0.7, 0.7)])], 'photo-1', [jug], 1);
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({ key: 'face:v1|f1', outlineId: null, outline: null, face: true, heat: 1 });
  });
  it('groups uncovered taps as heatSpots does and never counts feet', () => {
    const problems = [P('a', '2026-10-01T00:00:00Z', [H(0.8, 0.8), H(0.1, 0.1, 'foot'), H(0.45, 0.45)])];
    const spots = mapSpots(problems, 'photo-1', [jug], 1);
    expect(spots.map((s) => s.key).sort()).toEqual(['hold:jug', 'spot:0.8000,0.8000']);
    expect(spots.find((s) => s.key.startsWith('spot'))).toMatchObject({ outlineId: null, heat: 1 });
  });
});

describe('off-edge taps', () => {
  const problems = [
    P('A', '2026-10-01T00:00:00Z', [H(0.45, 0.45)]),
    P('B', '2026-10-02T00:00:00Z', [H(0.504, 0.45)]),
  ];
  it('counts a tap just off a shape edge on that hold', () => {
    const spots = mapSpots(problems, 'photo-1', [jug], 1);
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({ key: 'hold:jug', heat: 2, problemIds: ['A', 'B'] });
    expect(needsMapping(problems, 'photo-1', [jug], 1)).toBe(false);
  });
  it('still hands a tap only within slop to the mapping run, which decides whether it is a new hold', () => {
    expect(tapsToMap(problems, 'photo-1', [jug], 1)).toEqual([{ x: 0.504, y: 0.45, problemId: 'B' }]);
  });
});

describe('pickHold', () => {
  const spots = mapSpots(jugProblems, 'photo-1', [jug], 1);
  const vol = mapSpots([P('v', '2026-10-01T00:00:00Z', [F('v1', 'f1', 0.7, 0.7)])], 'photo-1', [], 1);
  it('returns the spot of the outline holding the point', () => {
    expect(pickHold({ x: 0.42, y: 0.42 }, spots, [jug], 1)).toBe(spots[0]);
  });
  it('gives a heat-0 spot for a mapped hold no problem uses', () => {
    const spare = O('spare', square(0.1, 0.1, 0.15, 0.15));
    expect(pickHold({ x: 0.12, y: 0.12 }, spots, [jug, spare], 1)).toMatchObject({
      key: 'hold:spare', heat: 0, problemIds: [], outlineId: 'spare', face: false,
    });
  });
  it('picks a spot without an outline within the radius', () => {
    expect(pickHold({ x: 0.7, y: 0.72 }, vol, [], 1)).toBe(vol[0]);
    expect(PICK_RADIUS).toBe(0.03);
  });
  it('returns null when nothing is near', () => {
    expect(pickHold({ x: 0.8, y: 0.7 }, [...spots, ...vol], [jug], 1)).toBeNull();
  });
});

describe('checkOutline', () => {
  it('flags an outline covering two taps of one problem', () => {
    expect(checkOutline(square(0.19, 0.19, 0.24, 0.21), neighbourProblems, 'photo-1', 1)).toBe('covers-two-holds');
  });
  it('flags an outline that is too big', () => {
    const big = square(0.6, 0.6, 0.8, 0.8);
    expect(checkOutline(big, neighbourProblems, 'photo-1', 1)).toBe('too-big');
    expect(MAX_OUTLINE_AREA).toBe(0.012);
  });
  it('passes a jug-sized outline', () => {
    expect(checkOutline(jug.outline, jugProblems, 'photo-1', 1)).toBe('ok');
  });
  it('treats two finish taps of one problem as one hold', () => {
    const p = [P('F', '2026-10-01T00:00:00Z', [H(0.41, 0.41, 'finish'), H(0.44, 0.44, 'finish')])];
    expect(checkOutline(jug.outline, p, 'photo-1', 1)).toBe('ok');
  });
  it('treats two start taps of one problem as one hold', () => {
    const p = [P('S', '2026-10-01T00:00:00Z', [H(0.41, 0.41, 'start'), H(0.44, 0.44, 'start')])];
    expect(checkOutline(jug.outline, p, 'photo-1', 1)).toBe('ok');
  });
  it('flags start+hold, start+finish and hold+hold', () => {
    const two = (a, b) => [P('X', '2026-10-01T00:00:00Z', [H(0.41, 0.41, a), H(0.44, 0.44, b)])];
    expect(checkOutline(jug.outline, two('start', 'hold'), 'photo-1', 1)).toBe('covers-two-holds');
    expect(checkOutline(jug.outline, two('start', 'finish'), 'photo-1', 1)).toBe('covers-two-holds');
    expect(checkOutline(jug.outline, two('hold', 'hold'), 'photo-1', 1)).toBe('covers-two-holds');
  });
  it('lets different problems share a hold', () => {
    expect(checkOutline(small.outline, neighbourProblems, 'photo-1', 1)).toBe('ok');
  });
});

describe('tapsToMap and needsMapping', () => {
  const problems = [
    P('a', '2026-10-01T00:00:00Z', [H(0.3, 0.3), H(0.7, 0.7), H(0.1, 0.1, 'foot')]),
    P('b', '2026-10-02T00:00:00Z', [H(0.304, 0.3)]),
    P('c', '2026-10-03T00:00:00Z', [H(0.296, 0.3)]),
    P('d', '2026-10-04T00:00:00Z', [H(0.5, 0.5), F('v1', 'f1', 0.9, 0.9)]),
  ];
  it('orders by busiest group, then nearest the group centre, and skips feet and sides', () => {
    const taps = tapsToMap(problems, 'photo-1', [], 1);
    expect(taps).toHaveLength(5);
    expect(taps[0]).toEqual({ x: 0.3, y: 0.3, problemId: 'a' });
    expect(taps.slice(0, 3).every((t) => Math.abs(t.x - 0.3) < 0.01)).toBe(true);
    expect(taps.some((t) => t.y === 0.1)).toBe(false);
  });
  it('leaves out covered taps', () => {
    const taps = tapsToMap(problems, 'photo-1', [O('x', circleOutline(0.3, 0.3, 0.02))], 1);
    expect(taps).toHaveLength(2);
  });
  it('needsMapping is true until every hand tap is covered', () => {
    expect(needsMapping(problems, 'photo-1', [], 1)).toBe(true);
    const all = [
      O('1', circleOutline(0.3, 0.3, 0.02)), O('2', circleOutline(0.7, 0.7, 0.02)), O('3', circleOutline(0.5, 0.5, 0.02)),
    ];
    expect(needsMapping(problems, 'photo-1', all, 1)).toBe(false);
  });
  it('ignores feet-only problems', () => {
    expect(needsMapping([P('f', '2026-10-01T00:00:00Z', [H(0.1, 0.1, 'foot')])], 'photo-1', [], 1)).toBe(false);
  });
});

describe('outlinesForSavedHolds', () => {
  const good = square(0.28, 0.28, 0.32, 0.32);
  const run = (holds, extra = {}) => outlinesForSavedHolds(holds, {
    problems: [], photoUrl: 'photo-1', outlines: [], aspect: 1, toOutline: () => good, ...extra,
  });
  it('uses the mask outline when it passes the guards', () => {
    expect(run([{ ...H(0.3, 0.3), _mask: {} }])).toEqual([good]);
  });
  it('falls back to a circle when the outline is null or bad', () => {
    const hold = { ...H(0.3, 0.3), _mask: {} };
    expect(run([hold], { toOutline: () => null })).toEqual([circleOutline(0.3, 0.3, FALLBACK_RADIUS)]);
    expect(run([hold], { toOutline: () => square(0.2, 0.2, 0.6, 0.6) })).toEqual([circleOutline(0.3, 0.3, FALLBACK_RADIUS)]);
  });
  it('falls back when the outline covers two of the saved problem\'s taps', () => {
    const holds = [{ ...H(0.3, 0.3), _mask: {} }, H(0.31, 0.31)];
    expect(run(holds)).toEqual([circleOutline(0.3, 0.3, FALLBACK_RADIUS)]);
  });
  it('skips covered holds, maskless holds, feet and taps an accepted outline covers', () => {
    expect(run([{ ...H(0.3, 0.3), _mask: {} }], { outlines: [O('x', circleOutline(0.3, 0.3, 0.02))] })).toEqual([]);
    expect(run([H(0.3, 0.3)])).toEqual([]);
    expect(run([{ ...H(0.3, 0.3, 'foot'), _mask: {} }])).toEqual([]);
    expect(run([{ ...H(0.3, 0.3), _mask: {} }, { ...H(0.305, 0.3), _mask: {} }], {
      problems: [P('other', '2026-10-01T00:00:00Z', [])],
    })).toHaveLength(1);
  });
});

// A jug traced from px 400-499 and a separate crimp at px 502-508 on a
// 1000 px mask: the crimp sits 0.003 off the jug's edge.
const rectMask = (x0, x1, y0, y1, size = 1000) => {
  const data = new Uint8Array(size * size);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) data[py * size + px] = 1;
  }
  return { width: size, height: size, data };
};
const jugMask = rectMask(400, 499, 400, 499);
const crimpMask = rectMask(502, 508, 440, 460);
const tracedJug = O('jug', square(0.4005, 0.4005, 0.4995, 0.4995));
const onTracedJug = [
  P('A', '2026-10-01T00:00:00Z', [H(0.45, 0.45)]),
  P('B', '2026-10-02T00:00:00Z', [H(0.452, 0.45)]),
  P('C', '2026-10-03T00:00:00Z', [H(0.45, 0.452)]),
];

describe('outlinesForSavedHolds next to a mapped shape', () => {
  const save = (holds, extra = {}) => outlinesForSavedHolds(holds, {
    problems: onTracedJug, photoUrl: 'photo-1', outlines: [tracedJug], aspect: 1, toOutline: maskToOutline, ...extra,
  });

  it('outlines a crimp within slop of a mapped jug as its own hold', () => {
    const crimpD = P('D', '2026-10-04T00:00:00Z', [H(0.5035, 0.45)]);
    const made = save([{ ...H(0.5045, 0.45), _mask: crimpMask }], { problems: [...onTracedJug, crimpD] });
    expect(made).toHaveLength(1);
    expect(made[0].kind).toBe('shape');
    const problems = [...onTracedJug, crimpD, P('E', '2026-10-05T00:00:00Z', [H(0.5045, 0.45)])];
    const spots = mapSpots(problems, 'photo-1', [tracedJug, O('crimp', made[0])], 1);
    expect(spots.map((s) => s.heat).sort()).toEqual([2, 3]);
  });

  it('skips a stray just off the jug whose mask misses it, with no circle', () => {
    const stray = { ...H(0.5035, 0.47), _mask: jugMask };
    expect(save([stray])).toEqual([]);
    expect(holdForTap([tracedJug], stray, 1).id).toBe('jug');
  });

  it('skips a tap within slop whose new outline is the same hold', () => {
    const short = O('short', square(0.4005, 0.4005, 0.4955, 0.4995));
    expect(save([{ ...H(0.4985, 0.45), _mask: jugMask }], { outlines: [short] })).toEqual([]);
    const sliver = O('sliver', square(0.47, 0.4005, 0.4955, 0.42));
    expect(save([{ ...H(0.4985, 0.41), _mask: jugMask }], { outlines: [sliver] })).toEqual([]);
  });

  it('still skips a tap an outline strictly contains', () => {
    expect(save([{ ...H(0.45, 0.45), _mask: crimpMask }])).toEqual([]);
  });
});

describe('splitOutline', () => {
  it('makes one circle per group of taps inside', () => {
    const problems = [P('a', '2026-10-01T00:00:00Z', [H(0.3, 0.3), H(0.305, 0.3), H(0.36, 0.3), H(0.9, 0.9)])];
    const circles = splitOutline(square(0.25, 0.25, 0.4, 0.35), problems, 'photo-1', 1);
    expect(circles).toHaveLength(2);
    expect(circles.every((c) => c.kind === 'circle' && c.r === FALLBACK_RADIUS)).toBe(true);
  });
});

describe('problemsOnHold', () => {
  it('sorts easiest first, ungraded last, ties newest first', () => {
    const problems = [
      P('v4', '2026-10-01T00:00:00Z', [], { grade: 'V4' }),
      P('none', '2026-10-02T00:00:00Z', [], { grade: null }),
      P('v2old', '2026-10-01T00:00:00Z', [], { grade: 'V2' }),
      P('v2new', '2026-10-05T00:00:00Z', [], { grade: 'V2' }),
      P('other', '2026-10-01T00:00:00Z', [], { grade: 'V0' }),
    ];
    const spot = { problemIds: ['v4', 'none', 'v2old', 'v2new'] };
    expect(problemsOnHold(spot, problems).map((p) => p.id)).toEqual(['v2new', 'v2old', 'v4', 'none']);
  });
});
