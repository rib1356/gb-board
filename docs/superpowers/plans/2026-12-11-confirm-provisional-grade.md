# Confirm a Provisional Grade with One Tap — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When Rob is signed in to Tweaks, tapping a grey "V5?" badge on the problem page saves V5 as the problem's real grade.

**Architecture:** A new `setProblemGrade(id, grade)` in `lib/board.js` updates only the `grade` column. In `App.jsx` the problem page's grade badge becomes a `<button>` when `tweaks.status === 'signed-in'` and `selected.gradeProvisional`. A `confirmGrade` handler saves the grade and swaps the row into `problems`, so `withShownGrades` turns the badge orange.

**Tech Stack:** React 19, Vite 8, Vitest 4, Testing Library, Supabase JS, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-11-confirm-provisional-grade-design.md`

## Global Constraints

- Only when signed in to Tweaks: `tweaks.status === 'signed-in'`. Signed out or still `'checking'` means the plain badge.
- Only the problem page's badge (`view === 'detail'`). The list, logbook, stats, projects and warm-up badges don't change.
- The grade saved is `selected.shownGrade`.
- Saves the `grade` column only. No database change, no SQL.
- Accessible name: `Set grade to V5` (with the grade substituted).
- Failure copy, exact: `Could not set the grade — check your connection and try again.`
- No Undo.
- Run commands from `board-app/`. Never hit the live Supabase: tests mock `./lib/board` and `./supabaseClient`.

## Review Focus

1. **Tweaks still `'checking'` or signed out**: the badge is plain text, with no button (Task 2: signed-out test).
2. **Graded problem while signed in**: the orange badge isn't tappable (Task 2: graded test).
3. **Double tap while the save is in flight**: one save only, and the button is disabled (Task 2: in-flight test).
4. **Save fails offline**: the badge stays grey "V5?", the error shows, and it can be tapped again (Task 2: failure test).
5. **Board list while signed in**: the grey badge there still just opens the problem (Task 2: list test).

---

### Task 1: `setProblemGrade` in the board lib

**Files:**
- Modify: `board-app/src/lib/board.js` (after `updateProblem`, ~line 153)
- Test: `board-app/src/lib/board.test.js` (import list at top; new `describe` after `describe('updateProblem')`)

**Interfaces:**
- Produces: `setProblemGrade(id: string, grade: string) => Promise<problemRow>`. It throws the Supabase error on failure.

- [ ] **Step 1: Write the failing tests** (add `setProblemGrade` to the import list)

```js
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
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/lib/board.test.js -t setProblemGrade`
Expected: FAIL, because `setProblemGrade` is not exported.

- [ ] **Step 3: Implement `export async function setProblemGrade(id, grade)` in `lib/board.js`**

Same shape as `updateProblem`: `.from('problems').update({ grade }).eq('id', id).select().single()`, throw `error`, return `data`. Add a one-line comment saying it touches nothing but the grade.

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/lib/board.test.js`
Expected: PASS

- [ ] **Step 5: Commit and push**

```bash
git add src/lib/board.js src/lib/board.test.js
git commit -m "feat: save just a problem's grade"
git push
```

### Task 2: Tappable grey badge on the problem page

**Files:**
- Modify: `board-app/src/App.jsx`. Import `setProblemGrade` (line 3). New `savingGrade` state next to `savingVote` (~line 237). `confirmGrade` next to `handleVote` (~line 914). The detail header badge (~lines 1607-1610).
- Test: `board-app/src/App.test.jsx`. Add `setProblemGrade: vi.fn()` to the `./lib/board` mock and the import. New `describe('App (confirming a provisional grade)')` after `describe('App (provisional grades)')`.

**Interfaces:**
- Consumes: `setProblemGrade(id, grade)` from Task 1.
- Produces: nothing other tasks use.

- [ ] **Step 1: Write the failing tests**

Reuse the fixtures from `App (provisional grades)`: CRIMP (`grade: ''`), ROB_SEND and SHAWN_SEND, plus ROB_VOTE V5 and SHAWN_VOTE V6, so the provisional grade is V5. `load({ signedIn = true, problem })` sets `getTweaksSession.mockResolvedValue(signedIn ? { user: { id: 'u1' } } : null)` before render. `open(user, name)` as in that block.

```js
it('saves the provisional grade when Rob taps the grey badge', async () => {
  setProblemGrade.mockResolvedValue({ ...CRIMP, grade: 'V5' });
  const user = await load();
  await open(user);
  await user.click(await screen.findByRole('button', { name: 'Set grade to V5' }));
  expect(setProblemGrade).toHaveBeenCalledWith('p1', 'V5');
  await waitFor(() => expect(screen.queryByText('V5?')).not.toBeInTheDocument());
  expect(screen.queryByRole('button', { name: 'Set grade to V5' })).not.toBeInTheDocument();
  expect(screen.getByText('Log a send')).toBeInTheDocument();           // still on the problem page
  expect(screen.getByRole('group', { name: 'Grade vote' })).toBeInTheDocument(); // chips, as on any graded problem
  expect(updateProblem).not.toHaveBeenCalled();
});

it('is a plain badge when signed out of Tweaks', async () => {
  const user = await load({ signedIn: false });
  await open(user);
  expect(screen.getByText('V5?')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Set grade/ })).not.toBeInTheDocument();
});

it('is a plain badge on a graded problem', async () => {
  const user = await load({ problem: { ...CRIMP, name: 'Gaston Traverse', grade: 'V4' } });
  await open(user, 'Gaston Traverse');
  await waitFor(() => expect(getTweaksSession).toHaveBeenCalled());
  expect(screen.queryByText('V4?')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Set grade/ })).not.toBeInTheDocument();
});

it('saves once and disables the badge while saving', async () => {
  let finish;
  setProblemGrade.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const user = await load();
  await open(user);
  const badge = await screen.findByRole('button', { name: 'Set grade to V5' });
  await user.click(badge);
  expect(badge).toBeDisabled();
  await user.click(badge);
  expect(setProblemGrade).toHaveBeenCalledTimes(1);
  await act(async () => finish({ ...CRIMP, grade: 'V5' }));
  await waitFor(() => expect(screen.queryByText('V5?')).not.toBeInTheDocument());
});

it('stays grey with an error when the save fails', async () => {
  setProblemGrade.mockRejectedValue(new Error('offline'));
  const user = await load();
  await open(user);
  await user.click(await screen.findByRole('button', { name: 'Set grade to V5' }));
  expect(await screen.findByText('Could not set the grade — check your connection and try again.')).toBeInTheDocument();
  expect(screen.getByText('V5?')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Set grade to V5' })).toBeEnabled();
});

it('leaves the grey badge on the board list as part of the row', async () => {
  await load();
  expect(await screen.findByText('V5?')).toBeInTheDocument();
  await waitFor(() => expect(getTweaksSession).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: /Set grade/ })).not.toBeInTheDocument();
});
```

Don't assert `getByText('V5')` once the grade is real: the vote chips also say "V5", so it matches more than once. Check that "V5?" has gone instead. The signed-out, graded and list tests have to wait until the Tweaks status has settled. If `waitFor(getTweaksSession called)` doesn't prove that, wait on a `flushPromises`-style `act` as other Tweaks tests in this file do. Without that they would pass even with the gating missing.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/App.test.jsx -t "confirming a provisional grade"`
Expected: the tap, in-flight and failure tests FAIL because there's no button named "Set grade to V5". The three plain-badge tests pass already. That's expected: they guard the gating.

- [ ] **Step 3: Implement in `App.jsx`**

- `const [savingGrade, setSavingGrade] = useState(false);`
- `const confirmGrade = async (problem) => { … }`. Follows `handleVote`: `setSavingGrade(true); setError('')`. Then `await setProblemGrade(problem.id, problem.shownGrade)` and `setProblems((prev) => prev.map((p) => (p.id === problem.id ? updated : p)))`. On catch: `console.error` and the exact failure copy. Finally `setSavingGrade(false)`.
- The detail badge: when `tweaks.status === 'signed-in' && selected.gradeProvisional`, render a `<button type="button" aria-label={`Set grade to ${gradeOf(selected)}`} disabled={savingGrade} onClick={() => confirmGrade(selected)}>`. Give it the same inline style as the current span, plus `cursor: 'pointer'` and the font inherited. Otherwise render the existing `<span>` unchanged. Keep one shared style object for both so they look the same.

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/App.test.jsx -t "confirming a provisional grade"`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit and push**

```bash
git add src/App.jsx src/App.test.jsx
git commit -m "feat: tap the grey grade on a problem to make it the real grade"
git push
```

### Task 3: Full check, Rob's local test, PR

- [ ] **Step 1: Full suite and lint.** Run `npx vitest run` and `npm run lint` from `board-app/`. Expected: every test passes, and oxlint reports 0 errors and no new warnings.
- [ ] **Step 2: Rob tests locally.** Start the dev server from this worktree's `.claude/launch.json` (`--host`, port 5173). The worktree needs `board-app/.env` copied from the main checkout. Rob signs in to Tweaks on his phone, opens an ungraded problem with votes, and taps the grey badge. Warn him first that this writes a real grade to the live board.
- [ ] **Step 3: Open the PR** from `feat/confirm-grade` to `main`. Link the spec, and end the body with the Claude Code attribution line.
