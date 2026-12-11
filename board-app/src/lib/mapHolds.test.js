import { describe, it, expect, vi } from 'vitest';
import { mapHolds } from './mapHolds';
import { FALLBACK_RADIUS } from './holdMap';

const PHOTO = 'photo-1';
const P = (id, created_at, holds) => ({ id, created_at, photo_url: PHOTO, holds });
const H = (x, y) => ({ x, y, type: 'hold' });

// A square of set pixels around the tap, on a 100x100 mask.
const squareMask = (x, y, half) => {
  const width = 100;
  const height = 100;
  const data = new Uint8Array(width * height);
  const cx = Math.floor(x * width);
  const cy = Math.floor(y * height);
  for (let py = cy - half; py <= cy + half; py++) {
    for (let px = cx - half; px <= cx + half; px++) data[py * width + px] = 1;
  }
  return { width, height, data };
};

const fakeSegment = (half = 4) => ({
  loadSegmenter: vi.fn(async () => ({ fake: 'segmenter' })),
  computeEmbedding: vi.fn(async () => ({ width: 100, height: 100 })),
  maskAtPoint: vi.fn(async (_seg, _emb, x, y) => squareMask(x, y, half)),
});

const fakeAddHold = () => {
  let n = 0;
  return vi.fn(async (boardId, photoUrl, outline) => ({ id: `row-${++n}`, outline }));
};

const run = (over = {}) => mapHolds({
  boardId: 'board-1',
  photoUrl: PHOTO,
  problems: [],
  outlines: [],
  segment: fakeSegment(),
  addHold: fakeAddHold(),
  onProgress: () => {},
  ...over,
});

const twoHolds = [
  P('A', '2026-10-01T00:00:00Z', [H(0.2, 0.2)]),
  P('B', '2026-10-02T00:00:00Z', [H(0.7, 0.7)]),
];

describe('mapHolds', () => {
  it('makes one addHold call for three taps on one hold', async () => {
    const problems = [
      P('A', '2026-10-01T00:00:00Z', [H(0.5, 0.5)]),
      P('B', '2026-10-02T00:00:00Z', [H(0.51, 0.5)]),
      P('C', '2026-10-03T00:00:00Z', [H(0.5, 0.51)]),
    ];
    const addHold = fakeAddHold();
    const { added, cancelled } = await run({ problems, addHold });
    expect(addHold).toHaveBeenCalledTimes(1);
    expect(addHold.mock.calls[0][0]).toBe('board-1');
    expect(addHold.mock.calls[0][1]).toBe(PHOTO);
    expect(addHold.mock.calls[0][2].kind).toBe('shape');
    expect(added).toHaveLength(1);
    expect(cancelled).toBe(false);
  });

  it('saves a circle when the guards reject the outline', async () => {
    const addHold = fakeAddHold();
    const { added } = await run({
      problems: [P('A', '2026-10-01T00:00:00Z', [H(0.5, 0.5)])],
      segment: fakeSegment(20),
      addHold,
    });
    expect(addHold).toHaveBeenCalledTimes(1);
    expect(added[0].outline).toEqual({ kind: 'circle', x: 0.5, y: 0.5, r: FALLBACK_RADIUS });
  });

  it('saves a circle when the mask misses the tap', async () => {
    const segment = fakeSegment();
    segment.maskAtPoint = vi.fn(async () => ({ width: 100, height: 100, data: new Uint8Array(10000) }));
    const { added } = await run({ problems: [P('A', '2026-10-01T00:00:00Z', [H(0.5, 0.5)])], segment });
    expect(added[0].outline.kind).toBe('circle');
  });

  it('writes nothing with save: false and returns preview ids', async () => {
    const addHold = fakeAddHold();
    const { added } = await run({ problems: twoHolds, addHold, save: false });
    expect(addHold).not.toHaveBeenCalled();
    expect(added.map((r) => r.id)).toEqual(['preview-1', 'preview-2']);
  });

  it('reports progress 1..N of N', async () => {
    const onProgress = vi.fn();
    await run({ problems: twoHolds, onProgress });
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([
      { done: 1, total: 2 },
      { done: 2, total: 2 },
    ]);
  });

  it('skips taps already covered by the starting outlines', async () => {
    const segment = fakeSegment();
    const covered = { id: 'old', outline: { kind: 'circle', x: 0.2, y: 0.2, r: 0.02 } };
    const { added } = await run({ problems: twoHolds, outlines: [covered], segment });
    expect(segment.maskAtPoint).toHaveBeenCalledTimes(1);
    expect(added).toHaveLength(1);
  });

  it('computes the aspect from the embedding', async () => {
    const segment = fakeSegment();
    segment.computeEmbedding = vi.fn(async () => ({ width: 100, height: 150 }));
    const { added } = await run({ problems: [P('A', '2026-10-01T00:00:00Z', [H(0.5, 0.5)])], segment, save: false });
    expect(added).toHaveLength(1);
    expect(segment.loadSegmenter).toHaveBeenCalledTimes(1);
  });

  it('stops when cancelled, then a second run adds only what is left', async () => {
    let tried = 0;
    const first = await run({
      problems: twoHolds,
      onProgress: () => { tried += 1; },
      isCancelled: () => tried >= 1,
    });
    expect(first.cancelled).toBe(true);
    expect(first.added).toHaveLength(1);

    const segment = fakeSegment();
    const second = await run({ problems: twoHolds, outlines: first.added, segment });
    expect(second.cancelled).toBe(false);
    expect(second.added).toHaveLength(1);
    expect(segment.maskAtPoint).toHaveBeenCalledTimes(1);
  });

  it('rejects with the rows saved so far when addHold fails', async () => {
    const addHold = vi.fn()
      .mockResolvedValueOnce({ id: 'row-1', outline: { kind: 'circle', x: 0, y: 0, r: 0.02 } })
      .mockRejectedValueOnce(new Error('insert failed'));
    const err = await run({ problems: twoHolds, addHold }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.added).toHaveLength(1);
    expect(err.added[0].id).toBe('row-1');
  });

  it('rejects with .added and the cause when maskAtPoint fails after a save', async () => {
    const boom = new Error('mask failed');
    const segment = fakeSegment();
    segment.maskAtPoint = vi.fn()
      .mockImplementationOnce(async (_s, _e, x, y) => squareMask(x, y, 4))
      .mockRejectedValueOnce(boom);
    const err = await run({ problems: twoHolds, segment }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.cause).toBe(boom);
    expect(err.added).toHaveLength(1);
    expect(err.added[0].id).toBe('row-1');
  });
});
