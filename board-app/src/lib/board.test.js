import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}));
vi.mock('./supabaseClient', () => ({ supabase: mocks.supabase }));

import {
  getOrCreateBoard,
  listProblems,
  uploadBoardPhoto,
  uploadProblemMask,
  uploadMaskFile,
  moveProblem,
  saveAlignments,
  createProblem,
  deleteProblem,
  updateProblem,
  setProblemGrade,
  restoreProblem,
  listTicks,
  listBoardTicks,
  listBoardVotes,
  listBoardProjectSessions,
  addProjectSession,
  removeProjectSession,
  saveVote,
  createTick,
  deleteTick,
  listClimbers,
  createClimber,
  saveWarmup,
  saveVolumes,
  saveBoardName,
  listWarmupSessions,
  listBoardWarmups,
  createWarmupSession,
  deleteWarmupSession,
  listHolds,
  addHold,
  deleteHold,
  listPhotoProblems,
} from './board';

function chain(result) {
  const builder = {
    select: vi.fn(() => builder),
    insert: vi.fn(() => builder),
    upsert: vi.fn(() => builder),
    update: vi.fn(() => builder),
    delete: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    is: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    range: vi.fn(() => builder),
    single: vi.fn(() => Promise.resolve(result)),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (resolve) => resolve(result),
  };
  return builder;
}

beforeEach(() => {
  mocks.supabase.from.mockReset();
  mocks.supabase.storage.from.mockReset();
});

describe('getOrCreateBoard', () => {
  it('returns the existing board when one is found', async () => {
    const board = { id: 'b1', name: 'Home Board' };
    const selectChain = chain({ data: board, error: null });
    mocks.supabase.from.mockReturnValue(selectChain);
    const result = await getOrCreateBoard();
    expect(result).toEqual(board);
    expect(mocks.supabase.from).toHaveBeenCalledWith('boards');
    expect(selectChain.order).toHaveBeenCalledWith('created_at', { ascending: true });
  });

  it('creates a board named "Home Board" when none exists', async () => {
    const created = { id: 'b2', name: 'Home Board' };
    const selectChain = chain({ data: null, error: null });
    const insertChain = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValueOnce(selectChain).mockReturnValueOnce(insertChain);
    const result = await getOrCreateBoard();
    expect(result).toEqual(created);
    expect(insertChain.insert).toHaveBeenCalledWith({ name: 'Home Board' });
  });
});

describe('listProblems', () => {
  it('lists problems for a board, newest first', async () => {
    const rows = [{ id: 'p1' }, { id: 'p2' }];
    const c = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await listProblems('b1');
    expect(result).toEqual(rows);
    expect(c.eq).toHaveBeenCalledWith('board_id', 'b1');
    expect(c.is).toHaveBeenCalledWith('deleted_at', null);
    expect(c.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });
});

describe('createProblem', () => {
  it('inserts a trimmed problem row scoped to the board', async () => {
    const saved = { id: 'p1', name: 'Gaston Traverse' };
    const c = chain({ data: saved, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await createProblem('b1', {
      name: '  Gaston Traverse  ',
      grade: ' V5 ',
      setter: ' Rob ',
      notes: ' beta ',
      holds: [{ x: 0.1, y: 0.2, type: 'start' }],
      photoUrl: 'https://cdn.example/b1.jpg',
    });
    expect(result).toEqual(saved);
    expect(c.insert).toHaveBeenCalledWith({
      board_id: 'b1',
      name: 'Gaston Traverse',
      grade: 'V5',
      setter: 'Rob',
      notes: 'beta',
      holds: [{ x: 0.1, y: 0.2, type: 'start' }],
      photo_url: 'https://cdn.example/b1.jpg',
    });
  });
});

describe('deleteProblem', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-22T12:00:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('soft-deletes a problem by setting deleted_at', async () => {
    const c = chain({ data: null, error: null });
    mocks.supabase.from.mockReturnValue(c);
    await deleteProblem('p1');
    expect(c.delete).not.toHaveBeenCalled();
    expect(c.update).toHaveBeenCalledWith({ deleted_at: '2026-08-22T12:00:00.000Z' });
    expect(c.eq).toHaveBeenCalledWith('id', 'p1');
  });
});

describe('restoreProblem', () => {
  it('clears deleted_at to restore a problem', async () => {
    const restored = { id: 'p1', name: 'Gaston Traverse', deleted_at: null };
    const c = chain({ data: restored, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await restoreProblem('p1');
    expect(result).toEqual(restored);
    expect(c.update).toHaveBeenCalledWith({ deleted_at: null });
    expect(c.eq).toHaveBeenCalledWith('id', 'p1');
  });
});

describe('updateProblem', () => {
  it('updates the trimmed fields of a problem, leaving holds untouched', async () => {
    const updated = { id: 'p1', name: 'Gaston Traverse', grade: 'V6', setter: 'Rob', notes: 'beta' };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await updateProblem('p1', {
      name: '  Gaston Traverse  ', grade: ' V6 ', setter: ' Rob ', notes: ' beta ',
    });
    expect(result).toEqual(updated);
    expect(c.update).toHaveBeenCalledWith({
      name: 'Gaston Traverse', grade: 'V6', setter: 'Rob', notes: 'beta',
    });
    expect(c.eq).toHaveBeenCalledWith('id', 'p1');
  });

  it('persists an updated hold list and clears the now-stale composited mask', async () => {
    const holds = [{ x: 0.4, y: 0.4, type: 'foot' }];
    const updated = { id: 'p1', name: 'Gaston Traverse', grade: 'V6', setter: 'Rob', notes: 'beta', holds, mask_url: null };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await updateProblem('p1', {
      name: 'Gaston Traverse', grade: 'V6', setter: 'Rob', notes: 'beta', holds,
    });
    expect(result).toEqual(updated);
    expect(c.update).toHaveBeenCalledWith({
      name: 'Gaston Traverse', grade: 'V6', setter: 'Rob', notes: 'beta', holds, mask_url: null,
    });
  });
});

describe('setProblemGrade', () => {
  it('updates only the grade and returns the saved problem', async () => {
    const updated = { id: 'p1', name: 'Crimp Line', grade: 'V5', setter: 'Rob', notes: '' };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await setProblemGrade('p1', 'V5');
    expect(result).toEqual(updated);
    expect(mocks.supabase.from).toHaveBeenCalledWith('problems');
    expect(c.update).toHaveBeenCalledWith({ grade: 'V5' });
    expect(c.eq).toHaveBeenCalledWith('id', 'p1');
  });

  it('throws when the update fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('offline') }));
    await expect(setProblemGrade('p1', 'V5')).rejects.toThrow('offline');
  });
});

describe('listClimbers', () => {
  it('lists climbers alphabetically by name', async () => {
    const rows = [{ id: 'c1', name: 'Alice' }, { id: 'c2', name: 'Bob' }];
    const c = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await listClimbers();
    expect(result).toEqual(rows);
    expect(mocks.supabase.from).toHaveBeenCalledWith('climbers');
    expect(c.order).toHaveBeenCalledWith('name', { ascending: true });
  });
});

describe('createClimber', () => {
  it('inserts a trimmed climber name', async () => {
    const created = { id: 'c1', name: 'Rob' };
    const c = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await createClimber('  Rob  ');
    expect(result).toEqual(created);
    expect(mocks.supabase.from).toHaveBeenCalledWith('climbers');
    expect(c.insert).toHaveBeenCalledWith({ name: 'Rob' });
  });
});

describe('listTicks', () => {
  it('lists ticks for a problem, most recent send first', async () => {
    const rows = [{ id: 't2', sent_on: '2026-08-20' }, { id: 't1', sent_on: '2026-08-01' }];
    const c = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await listTicks('p1');
    expect(result).toEqual(rows);
    expect(mocks.supabase.from).toHaveBeenCalledWith('ticks');
    expect(c.eq).toHaveBeenCalledWith('problem_id', 'p1');
    expect(c.order).toHaveBeenCalledWith('sent_on', { ascending: false });
  });
});

describe('listBoardTicks', () => {
  const tick = (n) => ({ id: `t${n}`, problem_id: 'p1', sent_by: 'Rob', sent_on: '2026-09-01', created_at: '2026-09-01T10:00:00Z' });

  it("lists every send on the board's problems, through the problem each one is on", async () => {
    const rows = [tick(1)];
    const first = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValueOnce(first).mockReturnValueOnce(chain({ data: [], error: null }));
    const result = await listBoardTicks('b1');
    expect(result).toEqual(rows);
    expect(mocks.supabase.from).toHaveBeenCalledWith('ticks');
    expect(first.select).toHaveBeenCalledWith('id, problem_id, sent_by, sent_on, created_at, flash, problems!inner(board_id)');
    expect(first.eq).toHaveBeenCalledWith('problems.board_id', 'b1');
    expect(first.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(first.order).toHaveBeenCalledWith('id', { ascending: true });
    expect(first.range).toHaveBeenCalledWith(0, 999);
  });

  it('keeps reading pages until one comes back empty, so nothing past 1,000 sends is lost', async () => {
    const page1 = Array.from({ length: 1000 }, (_, i) => tick(i));
    const page2 = [tick(1000), tick(1001), tick(1002)];
    const second = chain({ data: page2, error: null });
    const third = chain({ data: [], error: null });
    mocks.supabase.from
      .mockReturnValueOnce(chain({ data: page1, error: null }))
      .mockReturnValueOnce(second)
      .mockReturnValueOnce(third);
    const result = await listBoardTicks('b1');
    expect(result).toHaveLength(1003);
    expect(second.range).toHaveBeenCalledWith(1000, 1999);
    expect(third.range).toHaveBeenCalledWith(1003, 2002);
  });

  it('throws when the query fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(listBoardTicks('b1')).rejects.toThrow('nope');
  });
});

describe('createTick', () => {
  it('inserts a tick with the given date and trimmed notes', async () => {
    const created = { id: 't1', problem_id: 'p1', sent_on: '2026-08-22', notes: 'felt easy' };
    const c = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await createTick('p1', { sentOn: '2026-08-22', notes: ' felt easy ' });
    expect(result).toEqual(created);
    expect(c.insert).toHaveBeenCalledWith({ problem_id: 'p1', sent_on: '2026-08-22', notes: 'felt easy', flash: false });
  });

  it('stores the climber name that logged the send', async () => {
    const created = { id: 't1', problem_id: 'p1', sent_on: '2026-08-22', notes: '', sent_by: 'Rob' };
    const c = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await createTick('p1', { sentOn: '2026-08-22', notes: '', sentBy: 'Rob' });
    expect(result).toEqual(created);
    expect(c.insert).toHaveBeenCalledWith({ problem_id: 'p1', sent_on: '2026-08-22', notes: '', sent_by: 'Rob', flash: false });
  });
});

describe('createTick flash', () => {
  it('records a send as a flash', async () => {
    const created = { id: 't1', problem_id: 'p1', sent_on: '2026-08-22', notes: '', sent_by: 'Rob', flash: true };
    const c = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValue(c);
    await createTick('p1', { sentOn: '2026-08-22', notes: '', sentBy: 'Rob', flash: true });
    expect(c.insert).toHaveBeenCalledWith({ problem_id: 'p1', sent_on: '2026-08-22', notes: '', sent_by: 'Rob', flash: true });
  });
});

describe('deleteTick', () => {
  it('deletes a tick by id', async () => {
    const c = chain({ data: null, error: null });
    mocks.supabase.from.mockReturnValue(c);
    await deleteTick('t1');
    expect(mocks.supabase.from).toHaveBeenCalledWith('ticks');
    expect(c.delete).toHaveBeenCalled();
    expect(c.eq).toHaveBeenCalledWith('id', 't1');
  });
});

describe('uploadBoardPhoto', () => {
  it('uploads the blob then stores the public url on the board', async () => {
    const storageBuilder = {
      upload: vi.fn(() => Promise.resolve({ error: null })),
      getPublicUrl: vi.fn(() => ({
        data: { publicUrl: 'https://cdn.example/board-photos/b1.jpg' },
      })),
    };
    mocks.supabase.storage.from.mockReturnValue(storageBuilder);
    const updateChain = chain({ data: { id: 'b1', photo_url: 'stored-url' }, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);

    const blob = new Blob(['fake'], { type: 'image/jpeg' });
    const result = await uploadBoardPhoto('b1', blob);

    expect(storageBuilder.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^b1\/\d+-[0-9a-f-]{36}\.jpg$/),
      blob,
      { contentType: 'image/jpeg' }
    );
    expect(updateChain.update).toHaveBeenCalledWith(
      expect.objectContaining({
        photo_url: 'https://cdn.example/board-photos/b1.jpg',
      })
    );
    expect(result).toEqual({ id: 'b1', photo_url: 'stored-url' });
  });

  // Re-shooting the board must not overwrite the photo earlier problems were
  // set on -- their holds are x/y fractions that only line up with the exact
  // frame they were placed against.
  it('writes a new object each time instead of overwriting the previous photo', async () => {
    const paths = [];
    const storageBuilder = {
      upload: vi.fn((path) => {
        paths.push(path);
        return Promise.resolve({ error: null });
      }),
      getPublicUrl: vi.fn((path) => ({
        data: { publicUrl: `https://cdn.example/board-photos/${path}` },
      })),
    };
    mocks.supabase.storage.from.mockReturnValue(storageBuilder);
    mocks.supabase.from.mockReturnValue(chain({ data: { id: 'b1' }, error: null }));

    await uploadBoardPhoto('b1', new Blob(['first'], { type: 'image/jpeg' }));
    await uploadBoardPhoto('b1', new Blob(['second'], { type: 'image/jpeg' }));

    expect(paths).toHaveLength(2);
    expect(paths[0]).not.toEqual(paths[1]);
  });

  // crypto.randomUUID only exists in a secure context, so it's missing when the
  // dev server is opened over a plain-http LAN address on a phone. Uploading a
  // board photo has to keep working there.
  it('still writes a unique path when crypto.randomUUID is unavailable', async () => {
    // randomUUID lives on Crypto.prototype, so shadow it with an own property
    // rather than deleting (which would be a silent no-op).
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
    });
    try {
      const paths = [];
      const storageBuilder = {
        upload: vi.fn((path) => {
          paths.push(path);
          return Promise.resolve({ error: null });
        }),
        getPublicUrl: vi.fn((path) => ({
          data: { publicUrl: `https://cdn.example/board-photos/${path}` },
        })),
      };
      mocks.supabase.storage.from.mockReturnValue(storageBuilder);
      mocks.supabase.from.mockReturnValue(chain({ data: { id: 'b1' }, error: null }));

      await uploadBoardPhoto('b1', new Blob(['first'], { type: 'image/jpeg' }));
      await uploadBoardPhoto('b1', new Blob(['second'], { type: 'image/jpeg' }));

      expect(paths).toHaveLength(2);
      expect(paths[0]).not.toEqual(paths[1]);
    } finally {
      delete globalThis.crypto.randomUUID;
    }
  });

  it('stores a url that resolves to the exact object it just wrote', async () => {
    let writtenPath;
    const storageBuilder = {
      upload: vi.fn((path) => {
        writtenPath = path;
        return Promise.resolve({ error: null });
      }),
      getPublicUrl: vi.fn((path) => ({
        data: { publicUrl: `https://cdn.example/board-photos/${path}` },
      })),
    };
    mocks.supabase.storage.from.mockReturnValue(storageBuilder);
    const updateChain = chain({ data: { id: 'b1' }, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);

    await uploadBoardPhoto('b1', new Blob(['fake'], { type: 'image/jpeg' }));

    // No `?t=` cache-buster: the path is already unique per upload, so the
    // bytes behind the stored url can never change under an old problem.
    expect(updateChain.update).toHaveBeenCalledWith({
      photo_url: `https://cdn.example/board-photos/${writtenPath}`,
    });
  });
});

describe('uploadProblemMask', () => {
  it('uploads the mask to its own new file, then stores that url on the problem', async () => {
    const storageBuilder = {
      upload: vi.fn(() => Promise.resolve({ error: null })),
      getPublicUrl: vi.fn((path) => ({ data: { publicUrl: `https://cdn.example/board-photos/${path}` } })),
    };
    mocks.supabase.storage.from.mockReturnValue(storageBuilder);
    const updateChain = chain({ data: { id: 'p1', mask_url: 'stored-url' }, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);

    const blob = new Blob(['fake'], { type: 'image/png' });
    const result = await uploadProblemMask('p1', blob);

    expect(mocks.supabase.storage.from).toHaveBeenCalledWith('board-photos');
    const [path, sent, options] = storageBuilder.upload.mock.calls[0];
    expect(path).toMatch(/^masks\/p1\/\d+-[0-9a-z-]+\.png$/);
    expect(sent).toBe(blob);
    // Never upsert: an older url (kept in moved_from) must keep its bytes.
    expect(options).toEqual({ contentType: 'image/png' });
    expect(updateChain.update).toHaveBeenCalledWith({ mask_url: `https://cdn.example/board-photos/${path}` });
    expect(updateChain.eq).toHaveBeenCalledWith('id', 'p1');
    expect(result).toEqual({ id: 'p1', mask_url: 'stored-url' });
  });
});

describe('uploadMaskFile', () => {
  it('gives every upload its own path and returns its url', async () => {
    const paths = [];
    const storageBuilder = {
      upload: vi.fn((path) => { paths.push(path); return Promise.resolve({ error: null }); }),
      getPublicUrl: vi.fn((path) => ({ data: { publicUrl: `https://cdn.example/${path}` } })),
    };
    mocks.supabase.storage.from.mockReturnValue(storageBuilder);

    const first = await uploadMaskFile('p1', new Blob(['a'], { type: 'image/png' }));
    await uploadMaskFile('p1', new Blob(['b'], { type: 'image/png' }));

    expect(paths[0]).not.toEqual(paths[1]);
    expect(first).toBe(`https://cdn.example/${paths[0]}`);
  });

  it('throws when the upload fails', async () => {
    mocks.supabase.storage.from.mockReturnValue({
      upload: vi.fn(() => Promise.resolve({ error: new Error('nope') })),
      getPublicUrl: vi.fn(),
    });
    await expect(uploadMaskFile('p1', new Blob(['a']))).rejects.toThrow('nope');
  });
});

describe('moveProblem', () => {
  it('writes the photo, holds, highlight and history in one update', async () => {
    const row = { id: 'p1', photo_url: 'new' };
    const updateChain = chain({ data: row, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);
    const fields = { photo_url: 'new', holds: [{ x: 0.1, y: 0.2, type: 'start' }], mask_url: 'm', moved_from: [{ photo_url: 'old' }] };

    expect(await moveProblem('p1', fields)).toEqual(row);
    expect(mocks.supabase.from).toHaveBeenCalledWith('problems');
    expect(updateChain.update).toHaveBeenCalledWith(fields);
    expect(updateChain.eq).toHaveBeenCalledWith('id', 'p1');
  });

  it('throws on an error', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('boom') }));
    await expect(moveProblem('p1', { photo_url: 'x', holds: [], mask_url: null, moved_from: null })).rejects.toThrow('boom');
  });
});

describe('saveAlignments', () => {
  it("writes the board's line-ups and returns the board", async () => {
    const board = { id: 'b1', alignments: [{ from: 'old', to: 'new' }] };
    const updateChain = chain({ data: board, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);

    expect(await saveAlignments('b1', board.alignments)).toEqual(board);
    expect(mocks.supabase.from).toHaveBeenCalledWith('boards');
    expect(updateChain.update).toHaveBeenCalledWith({ alignments: board.alignments });
    expect(updateChain.eq).toHaveBeenCalledWith('id', 'b1');
  });

  it('saves moved volume sides in the same write, so the two never come apart', async () => {
    const volumes = [{ id: 'v1', faces: [] }];
    const updateChain = chain({ data: { id: 'b1' }, error: null });
    mocks.supabase.from.mockReturnValue(updateChain);

    await saveAlignments('b1', [{ from: 'old', to: 'new' }], volumes);
    expect(updateChain.update).toHaveBeenCalledTimes(1);
    expect(updateChain.update).toHaveBeenCalledWith({ alignments: [{ from: 'old', to: 'new' }], volumes });
  });
});

describe('saveWarmup', () => {
  it('writes the whole ladder to the board and returns the updated board', async () => {
    const rungs = [{ grade: 'V1', problemId: 'p1' }, { grade: 'V2', problemId: null }];
    const updated = { id: 'b1', warmup: rungs };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await saveWarmup('b1', rungs)).toEqual(updated);
    expect(mocks.supabase.from).toHaveBeenCalledWith('boards');
    expect(c.update).toHaveBeenCalledWith({ warmup: rungs });
    expect(c.eq).toHaveBeenCalledWith('id', 'b1');
  });

  it('throws when the update fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(saveWarmup('b1', [])).rejects.toThrow('nope');
  });
});

describe('saveBoardName', () => {
  it('writes the name to that board and returns it updated', async () => {
    const updated = { id: 'b1', name: 'THE CAVE' };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await saveBoardName('b1', 'THE CAVE')).toEqual(updated);
    expect(mocks.supabase.from).toHaveBeenCalledWith('boards');
    expect(c.update).toHaveBeenCalledWith({ name: 'THE CAVE' });
    expect(c.eq).toHaveBeenCalledWith('id', 'b1');
  });

  it("throws when it doesn't save", async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('offline') }));
    await expect(saveBoardName('b1', 'THE CAVE')).rejects.toThrow('offline');
  });
});

describe('saveVolumes', () => {
  it('writes every volume to the board and returns the updated board', async () => {
    const volumes = [{ id: 'v1', name: 'Vol1', faces: [] }];
    const updated = { id: 'b1', volumes };
    const c = chain({ data: updated, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await saveVolumes('b1', volumes)).toEqual(updated);
    expect(mocks.supabase.from).toHaveBeenCalledWith('boards');
    expect(c.update).toHaveBeenCalledWith({ volumes });
    expect(c.eq).toHaveBeenCalledWith('id', 'b1');
  });

  it('throws when the update fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(saveVolumes('b1', [])).rejects.toThrow('nope');
  });
});

describe('listWarmupSessions', () => {
  it("lists the climber's latest 10 sessions on the board, newest first", async () => {
    const sessions = [{ id: 's1' }];
    const c = chain({ data: sessions, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await listWarmupSessions('b1', 'Rob')).toEqual(sessions);
    expect(mocks.supabase.from).toHaveBeenCalledWith('warmup_sessions');
    expect(c.eq).toHaveBeenCalledWith('board_id', 'b1');
    expect(c.eq).toHaveBeenCalledWith('climbed_by', 'Rob');
    expect(c.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(c.limit).toHaveBeenCalledWith(10);
  });
});

describe('listBoardWarmups', () => {
  it("gets everyone's warm-ups on the board since a date", async () => {
    const rows = [{ climbed_by: 'Rob', done_on: '2026-10-02', sent_ids: ['p1'] }];
    const c = chain({ data: rows, error: null });
    c.gte ??= vi.fn(() => c);
    mocks.supabase.from.mockReturnValue(c);
    expect(await listBoardWarmups('b1', '2026-09-22')).toEqual(rows);
    expect(c.eq).toHaveBeenCalledWith('board_id', 'b1');
    expect(c.gte).toHaveBeenCalledWith('done_on', '2026-09-22');
  });
});

describe('createWarmupSession', () => {
  it('inserts a session row with snake_case columns', async () => {
    const created = { id: 's1' };
    const c = chain({ data: created, error: null });
    mocks.supabase.from.mockReturnValue(c);
    const result = await createWarmupSession('b1', {
      doneOn: '2026-09-29', climbedBy: 'Rob', feel: 'strong', problemIds: ['a', 'b'], sentIds: ['a'], notes: 'skin thin',
    });
    expect(result).toEqual(created);
    expect(mocks.supabase.from).toHaveBeenCalledWith('warmup_sessions');
    expect(c.insert).toHaveBeenCalledWith({
      board_id: 'b1', done_on: '2026-09-29', climbed_by: 'Rob', feel: 'strong', problem_ids: ['a', 'b'], sent_ids: ['a'], notes: 'skin thin',
    });
  });
});

describe('deleteWarmupSession', () => {
  it('deletes a session by id', async () => {
    const c = chain({ error: null });
    mocks.supabase.from.mockReturnValue(c);
    await deleteWarmupSession('s1');
    expect(mocks.supabase.from).toHaveBeenCalledWith('warmup_sessions');
    expect(c.delete).toHaveBeenCalled();
    expect(c.eq).toHaveBeenCalledWith('id', 's1');
  });

  it('throws when the delete fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ error: new Error('nope') }));
    await expect(deleteWarmupSession('s1')).rejects.toThrow('nope');
  });
});

describe('listBoardVotes', () => {
  const vote = (n) => ({ id: `v${n}`, problem_id: 'p1', climber: 'Rob', grade: 'V5', feel: null, stars: 4, created_at: '2026-10-22T10:00:00Z' });

  it("lists every vote on the board's problems, through the problem each one is on", async () => {
    const first = chain({ data: [vote(1)], error: null });
    mocks.supabase.from.mockReturnValueOnce(first).mockReturnValueOnce(chain({ data: [], error: null }));
    expect(await listBoardVotes('b1')).toEqual([vote(1)]);
    expect(mocks.supabase.from).toHaveBeenCalledWith('votes');
    expect(first.select).toHaveBeenCalledWith('id, problem_id, climber, grade, feel, stars, created_at, problems!inner(board_id)');
    expect(first.eq).toHaveBeenCalledWith('problems.board_id', 'b1');
    expect(first.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(first.order).toHaveBeenCalledWith('id', { ascending: true });
    expect(first.range).toHaveBeenCalledWith(0, 999);
  });

  it('keeps reading pages until one comes back empty', async () => {
    const second = chain({ data: [vote(1000)], error: null });
    const third = chain({ data: [], error: null });
    mocks.supabase.from
      .mockReturnValueOnce(chain({ data: Array.from({ length: 1000 }, (_, i) => vote(i)), error: null }))
      .mockReturnValueOnce(second)
      .mockReturnValueOnce(third);
    expect(await listBoardVotes('b1')).toHaveLength(1001);
    expect(second.range).toHaveBeenCalledWith(1000, 1999);
    expect(third.range).toHaveBeenCalledWith(1001, 2000);
  });

  it('throws when the query fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(listBoardVotes('b1')).rejects.toThrow('nope');
  });
});

describe('saveVote', () => {
  it("upserts the climber's vote on the problem and returns the row", async () => {
    const row = { id: 'v1', problem_id: 'p1', climber: 'Rob', grade: 'V5', feel: 'hard', stars: null };
    const c = chain({ data: row, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await saveVote('p1', 'Rob', { grade: 'V5', feel: 'hard', stars: null })).toEqual(row);
    expect(mocks.supabase.from).toHaveBeenCalledWith('votes');
    expect(c.upsert).toHaveBeenCalledWith({ problem_id: 'p1', climber: 'Rob', grade: 'V5', feel: 'hard', stars: null }, { onConflict: 'problem_id,climber' });
  });

  it('saves a missing feel as null, and never keeps a feel without a grade', async () => {
    const c = chain({ data: {}, error: null });
    mocks.supabase.from.mockReturnValue(c);
    await saveVote('p1', 'Rob', { grade: 'V5', stars: 2 });
    expect(c.upsert).toHaveBeenLastCalledWith({ problem_id: 'p1', climber: 'Rob', grade: 'V5', feel: null, stars: 2 }, { onConflict: 'problem_id,climber' });
    await saveVote('p1', 'Rob', { grade: null, feel: 'hard', stars: 3 });
    expect(c.upsert).toHaveBeenLastCalledWith({ problem_id: 'p1', climber: 'Rob', grade: null, feel: null, stars: 3 }, { onConflict: 'problem_id,climber' });
  });

  it('deletes the row when both the grade and the stars are cleared', async () => {
    const c = chain({ data: null, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await saveVote('p1', 'Rob', { grade: null, stars: null })).toBeNull();
    expect(c.delete).toHaveBeenCalled();
    expect(c.eq).toHaveBeenCalledWith('problem_id', 'p1');
    expect(c.eq).toHaveBeenCalledWith('climber', 'Rob');
    expect(c.upsert).not.toHaveBeenCalled();
  });

  it('throws when the save fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(saveVote('p1', 'Rob', { grade: 'V5', stars: null })).rejects.toThrow('nope');
  });
});

describe('listBoardProjectSessions', () => {
  const session = (n) => ({ id: `ps${n}`, problem_id: 'p1', climber: 'Rob', worked_on: '2026-11-25', created_at: '2026-11-25T18:00:00Z' });

  it("lists every project session on the board's problems, through the problem each one is on", async () => {
    const first = chain({ data: [session(1)], error: null });
    mocks.supabase.from.mockReturnValueOnce(first).mockReturnValueOnce(chain({ data: [], error: null }));
    expect(await listBoardProjectSessions('b1')).toEqual([session(1)]);
    expect(mocks.supabase.from).toHaveBeenCalledWith('project_sessions');
    expect(first.select).toHaveBeenCalledWith('id, problem_id, climber, worked_on, created_at, problems!inner(board_id)');
    expect(first.eq).toHaveBeenCalledWith('problems.board_id', 'b1');
    expect(first.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(first.order).toHaveBeenCalledWith('id', { ascending: true });
    expect(first.range).toHaveBeenCalledWith(0, 999);
  });

  it('keeps reading pages until one comes back empty', async () => {
    const second = chain({ data: [session(1000)], error: null });
    mocks.supabase.from
      .mockReturnValueOnce(chain({ data: Array.from({ length: 1000 }, (_, i) => session(i)), error: null }))
      .mockReturnValueOnce(second)
      .mockReturnValueOnce(chain({ data: [], error: null }));
    expect(await listBoardProjectSessions('b1')).toHaveLength(1001);
    expect(second.range).toHaveBeenCalledWith(1000, 1999);
  });

  it('throws when the query fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(listBoardProjectSessions('b1')).rejects.toThrow('nope');
  });
});

describe('addProjectSession', () => {
  it('upserts the day, doing nothing if it is already there', async () => {
    const c = chain({ error: null });
    mocks.supabase.from.mockReturnValue(c);
    await addProjectSession('p1', 'Rob', '2026-11-25');
    expect(mocks.supabase.from).toHaveBeenCalledWith('project_sessions');
    expect(c.upsert).toHaveBeenCalledWith(
      { problem_id: 'p1', climber: 'Rob', worked_on: '2026-11-25' },
      { onConflict: 'problem_id,climber,worked_on', ignoreDuplicates: true },
    );
  });

  it('throws when the save fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ error: new Error('nope') }));
    await expect(addProjectSession('p1', 'Rob', '2026-11-25')).rejects.toThrow('nope');
  });
});

describe('removeProjectSession', () => {
  it("deletes that climber's day on that problem", async () => {
    const c = chain({ error: null });
    mocks.supabase.from.mockReturnValue(c);
    await removeProjectSession('p1', 'Rob', '2026-11-25');
    expect(mocks.supabase.from).toHaveBeenCalledWith('project_sessions');
    expect(c.delete).toHaveBeenCalled();
    expect(c.eq).toHaveBeenCalledWith('problem_id', 'p1');
    expect(c.eq).toHaveBeenCalledWith('climber', 'Rob');
    expect(c.eq).toHaveBeenCalledWith('worked_on', '2026-11-25');
  });

  it('throws when the delete fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ error: new Error('nope') }));
    await expect(removeProjectSession('p1', 'Rob', '2026-11-25')).rejects.toThrow('nope');
  });
});

describe('listHolds', () => {
  it("lists the board's holds on that photo, oldest first", async () => {
    const rows = [{ id: 'h1', outline: { kind: 'circle', x: 0.5, y: 0.5, r: 0.02 } }];
    const c = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await listHolds('b1', 'photo.jpg')).toEqual(rows);
    expect(mocks.supabase.from).toHaveBeenCalledWith('holds');
    expect(c.select).toHaveBeenCalledWith('id, outline');
    expect(c.eq).toHaveBeenCalledWith('board_id', 'b1');
    expect(c.eq).toHaveBeenCalledWith('photo_url', 'photo.jpg');
    expect(c.order).toHaveBeenNthCalledWith(1, 'created_at', { ascending: true });
    expect(c.order).toHaveBeenNthCalledWith(2, 'id', { ascending: true });
  });

  it('throws when the query fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(listHolds('b1', 'photo.jpg')).rejects.toThrow('nope');
  });

  it('drops rows whose outline it cannot use, since anyone can write the table', async () => {
    const good = [
      { id: 'c', outline: { kind: 'circle', x: 0.5, y: 0.5, r: 0.02 } },
      { id: 's', outline: { kind: 'shape', points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]] } },
    ];
    const bad = [
      null,
      { id: 'b1', outline: null },
      { id: 'b2', outline: 'circle' },
      { id: 'b3', outline: { kind: 'circle', x: 0.5, y: 0.5, r: 0 } },
      { id: 'b4', outline: { kind: 'circle', x: 0.5, y: 0.5, r: -0.02 } },
      { id: 'b5', outline: { kind: 'circle', x: 0.5, y: null, r: 0.02 } },
      { id: 'b6', outline: { kind: 'circle', x: '0.5', y: 0.5, r: 0.02 } },
      { id: 'b7', outline: { kind: 'circle', x: 0.5, y: 0.5, r: Infinity } },
      { id: 'b8', outline: { kind: 'shape', points: [[0.1, 0.1], [0.2, 0.1]] } },
      { id: 'b9', outline: { kind: 'shape', points: [[0.1, 0.1], [0.2, null], [0.2, 0.2]] } },
      { id: 'b10', outline: { kind: 'shape', points: [[0.1, 0.1], [0.2], [0.2, 0.2]] } },
      { id: 'b11', outline: { kind: 'shape', points: [{ x: 0.1, y: 0.1 }, [0.2, 0.1], [0.2, 0.2]] } },
      { id: 'b12', outline: { kind: 'shape', points: null } },
      { id: 'b13', outline: { kind: 'blob', points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]] } },
    ];
    mocks.supabase.from.mockReturnValue(chain({ data: [good[0], ...bad, good[1]], error: null }));
    expect(await listHolds('b1', 'photo.jpg')).toEqual(good);
  });
});

describe('addHold', () => {
  it('inserts the outline on the board and photo, and returns the new row', async () => {
    const outline = { kind: 'shape', points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2]] };
    const c = chain({ data: { id: 'h1', outline }, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await addHold('b1', 'photo.jpg', outline)).toEqual({ id: 'h1', outline });
    expect(mocks.supabase.from).toHaveBeenCalledWith('holds');
    expect(c.insert).toHaveBeenCalledWith({ board_id: 'b1', photo_url: 'photo.jpg', outline });
    expect(c.select).toHaveBeenCalledWith('id, outline');
    expect(c.single).toHaveBeenCalled();
  });

  it('throws when the insert fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(addHold('b1', 'photo.jpg', {})).rejects.toThrow('nope');
  });
});

describe('deleteHold', () => {
  it('deletes a hold by id', async () => {
    const c = chain({ error: null });
    mocks.supabase.from.mockReturnValue(c);
    await deleteHold('h1');
    expect(mocks.supabase.from).toHaveBeenCalledWith('holds');
    expect(c.delete).toHaveBeenCalled();
    expect(c.eq).toHaveBeenCalledWith('id', 'h1');
  });

  it('throws when the delete fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ error: new Error('nope') }));
    await expect(deleteHold('h1')).rejects.toThrow('nope');
  });
});

describe('listPhotoProblems', () => {
  it("lists the board's problems on that photo, deleted ones included", async () => {
    const rows = [{ id: 'p1', holds: [], created_at: 't', photo_url: 'photo.jpg', deleted_at: 'd' }];
    const c = chain({ data: rows, error: null });
    mocks.supabase.from.mockReturnValue(c);
    expect(await listPhotoProblems('b1', 'photo.jpg')).toEqual(rows);
    expect(mocks.supabase.from).toHaveBeenCalledWith('problems');
    expect(c.select).toHaveBeenCalledWith('id, holds, created_at, photo_url, deleted_at');
    expect(c.eq).toHaveBeenCalledWith('board_id', 'b1');
    expect(c.eq).toHaveBeenCalledWith('photo_url', 'photo.jpg');
    expect(c.is).not.toHaveBeenCalled();
    expect(c.order).toHaveBeenCalledWith('created_at', { ascending: true });
  });

  it('throws when the query fails', async () => {
    mocks.supabase.from.mockReturnValue(chain({ data: null, error: new Error('nope') }));
    await expect(listPhotoProblems('b1', 'photo.jpg')).rejects.toThrow('nope');
  });
});
