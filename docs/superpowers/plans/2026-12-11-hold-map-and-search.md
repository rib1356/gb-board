# Hold Map and Hold Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the app a map of real holds built from SAM outlines. Count the heatmap per real hold. Let a tap on the Stats heatmap list the problems using that hold. Add a "Wrong shape?" split for bad outlines.

**Architecture:**
- **Pure logic:** `lib/outline.js` holds the geometry: mask to polygon, containment, area, circles. `lib/holdMap.js` holds the hold-map rules: which hold a tap belongs to, spots for the heatmap, picking, guards, mapping order, splitting.
- **Mapping runner:** `lib/mapHolds.js` runs the outliner over uncovered taps. Its dependencies are injected, so it can be tested.
- **Data:** a `holds` table, read and written through `lib/board.js`.
- **UI:** `stats/Heatmap.jsx` draws, picks and highlights. `stats/HoldProblems.jsx` lists a hold's problems and offers "Wrong shape?". `stats/MapHoldsButton.jsx` runs a mapping.
- **App.jsx** loads the outlines, keeps the picked point across navigation, and adds outlines when a problem is saved.

**Tech Stack:** React 19, Vite 8, Vitest 4 with Testing Library (jsdom), Supabase JS, transformers.js SlimSAM (existing `lib/segment.js`).

**Spec:** `docs/superpowers/specs/2026-12-11-hold-map-and-search-design.md`

## Global Constraints

- **Where the work happens:** branch `feat/hold-map`, in worktree `.claude/worktrees/hold-map`. Push each commit to the branch, never to main. The branch's dev server runs on port **5174**, because 5173 is main. Rob tests on his phone, then a PR goes to main.
- **Hand taps:** these are holds whose `type` is `start`, `hold` or `finish` and which have no `face`. Only hand taps are mapped. Volume sides keep the key `volumeId|faceId`. Feet are ignored everywhere.
- **Problem data:** `problems.holds` and the problem save path stay unchanged. A failed outline insert never fails or delays a save.
- **Coordinates:**
  - Outlines are stored in photo fractions (x and y from 0 to 1).
  - Circle radii are in photo-width units, with y scaled by aspect (photo height / width), the same as `heatSpots`.
  - Area is a share of the photo's area.
- **`outline` jsonb shapes:**
  - a real outline: `{ kind: 'shape', points: [[x, y], ...] }`
  - a round fallback: `{ kind: 'circle', x, y, r }`
- **Which outline a tap belongs to:** if a tap is inside several outlines, a `shape` beats a `circle`. Between two of the same kind, the smaller area wins.
- **Constants**, exported from `lib/holdMap.js`:
  - `MAX_OUTLINE_AREA = 0.012`, a starting value tuned in Task 7;
  - `FALLBACK_RADIUS = MERGE_RADIUS`, which is 0.02;
  - `PICK_RADIUS = 0.03`.
- **Copy, exact:**
  - section note: `no glow = free to set on · tap a hold to see its problems`
  - list header: `Used by 1 problem` / `Used by N problems`
  - empty hold: `No problems use this hold yet`
  - split link: `Wrong shape?`
  - split confirm: `Split into separate holds?`, with buttons `Split` and `Cancel`
  - mapping button: `Map the holds`, with the small print `Best on a computer: this outlines every hold in one go.`
  - mapping progress: `Mapping holds… {done} of {total}`
  - mapping error: `Couldn't finish mapping. Try again.`
- **The SQL Rob runs**, before any live write, exactly as in the spec:
  - `create table holds`;
  - the index on `(board_id, photo_url)`;
  - `disable row level security`;
  - grant select, insert, update and delete to `anon`, `authenticated` and `service_role`.
- **Live data:** the dev server uses the live Supabase. Don't save test problems. The only live writes are `holds` rows, as the spec allows.

## Review Focus

1. **The `holds` table missing or unreachable.** Before Rob runs the SQL, or when offline, Stats must still show today's heatmap with no error. Pinned in Task 6.
2. **The outliner never loaded while setting (no `_mask`), or the outline insert fails.** The problem still saves and the editor closes with no error. The taps stay unmapped. Pinned in Task 6.
3. **A small hold sitting on a bigger one** (a bolt-on on a big hold), or a fallback circle overlapping a real outline. A tap goes to the real outline first, then the smaller one. Pinned in Task 2.
4. **Mapping stopped part-way** (Rob leaves Stats mid-run). There's no crash and nothing half-written. The next run skips covered taps and finishes. Pinned in Task 4.
5. **A mapped hold used only by deleted problems.** It doesn't glow. Tapping it shows `No problems use this hold yet`. Pinned in Task 5.

---

### Task 1: Outline geometry

**Files:**
- Create: `board-app/src/lib/outline.js`
- Test: `board-app/src/lib/outline.test.js`

**Interfaces:**
- Produces:
  - `maskToOutline(mask: {width, height, data: Uint8Array}, tap: {x, y}) -> {kind:'shape', points:[[x,y],...]} | null`
  - `circleOutline(x: number, y: number, r: number) -> {kind:'circle', x, y, r}`
  - `outlineContains(outline, point: {x, y}, aspect: number) -> boolean`
  - `outlineArea(outline, aspect: number) -> number` (share of photo area)
  - `outlineCentre(outline) -> {x, y}`

- [ ] **Step 1: Write the failing tests** in `outline.test.js`, using masks built in the test (`makeMask(w, h, fillFn)`):
  - `maskToOutline` of a 100×80 mask with the rect x 20–59, y 10–49 filled, tapped at (0.4, 0.375):
    - `kind` is `'shape'`;
    - `outlineContains` is true at (0.4, 0.375) and false at (0.1, 0.1);
    - `outlineArea(o, 0.8)` is within 5% of `(40*40)/(100*80)`;
    - there are at most 80 points.
  - Two separate blobs, tapped on the left one: the outline contains the left blob's centre, not the right one's.
  - An L-shaped blob: a point in the L's notch is outside.
  - An all-zero mask gives `null`.
  - A tap 3 px outside a blob still outlines that blob, since the nearest set pixel is within 10 px.
  - `circleOutline(0.5, 0.5, 0.02)` with aspect 1.2:
    - contains (0.515, 0.5);
    - doesn't contain (0.5, 0.52), because the y distance is scaled by the aspect;
    - its area is `Math.PI*0.02*0.02/1.2`.
  - `outlineCentre` of a circle is its x and y. For a shape it's the mean of the points.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd board-app && npx vitest run src/lib/outline.test.js`
Expected: FAIL, the module can't be found.

- [ ] **Step 3: Implement `outline.js`.**
  - `maskToOutline`:
    1. Find the 4-connected component containing the tap's pixel, or the nearest set pixel within 10 px.
    2. Trace its outer boundary with a Moore-neighbour trace.
    3. Simplify with Douglas–Peucker, ε = 1.5 px. Raise ε until there are 80 points or fewer.
    4. Convert to fractions with `(px + 0.5) / width`.
  - Containment for shapes is ray casting in fraction space.
  - Area for shapes is the shoelace formula in fraction space.
  - Circle containment is `Math.hypot(dx, dy * aspect) <= r`, and circle area is `π r² / aspect`.

- [ ] **Step 4: Run them and watch them pass**, using the same command. Expected: PASS.

- [ ] **Step 5: Commit and push**

```bash
git add board-app/src/lib/outline.js board-app/src/lib/outline.test.js
git commit -m "feat: hold outline geometry from SAM masks"
git push
```

### Task 2: Hold-map rules

**Files:**
- Create: `board-app/src/lib/holdMap.js`
- Test: `board-app/src/lib/holdMap.test.js`
- Modify: `board-app/src/lib/heatmap.js`, where `heatSpots` returns two more fields. Also update `board-app/src/lib/heatmap.test.js`.

**Interfaces:**
- Consumes: Task 1's functions, plus `heatSpots`, `problemsOnPhoto` and `MERGE_RADIUS` from `heatmap.js`, plus `gradeNumber` and `gradeOf` from `problemList.js`.
- Produces:
  - **`heatSpots` changes:** each spot gains `problemIds: string[]` (oldest problem first) and `key: string`. A volume side's key is `face:${volumeId}|${faceId}`. Any other spot's key is `spot:${x.toFixed(4)},${y.toFixed(4)}`.
  - `holdForTap(outlines: {id, outline}[], tap: {x,y}, aspect) -> {id, outline} | null`, using the containment rule from Global Constraints.
  - `mapSpots(problems, photoUrl, outlines, aspect) -> Spot[]`:
    - `Spot` is `{ key, x, y, heat, face, outlineId: string|null, outline: object|null, problemIds: string[] }`.
    - A mapped spot has key `hold:${id}`, sits at `outlineCentre`, and has `heat = problemIds.length`. Only spots with a heat of 1 or more are returned.
    - Volume sides and uncovered taps go through `heatSpots`, with `outlineId: null` and `outline: null`.
  - `pickHold(point, spots, outlines, aspect) -> Spot | null`:
    1. If `holdForTap` finds an outline, return that outline's spot. If it isn't among `spots`, return a heat-0 spot for it: `{ key: 'hold:'+id, ...outlineCentre, heat: 0, face: false, outlineId, outline, problemIds: [] }`.
    2. Otherwise return the nearest spot without an outline within `PICK_RADIUS`, measured with aspect.
    3. Otherwise return `null`.
  - `checkOutline(outline, problems, photoUrl, aspect) -> 'ok' | 'covers-two-holds' | 'too-big'`:
    - `covers-two-holds`: two or more hand taps from one problem on the photo fall inside the outline.
    - `too-big`: `outlineArea > MAX_OUTLINE_AREA`.
  - `tapsToMap(problems, photoUrl, outlines, aspect) -> {x, y, problemId}[]`: every uncovered hand tap. Group them with `heatSpots`, then order by group heat (highest first), then by distance to the group centre (nearest first).
  - `outlinesForSavedHolds(holds, { problems, photoUrl, outlines, aspect, toOutline }) -> outline[]`: for a problem just saved.
    - Take each hand hold that has `_mask` and that neither the existing outlines nor ones accepted earlier in this call cover.
    - Its outline is `toOutline(hold._mask, hold)`.
    - If that's `null`, or `checkOutline` doesn't return `'ok'`, use `circleOutline(hold.x, hold.y, FALLBACK_RADIUS)` instead.
    - Holds without `_mask` are skipped.
  - `splitOutline(outline, problems, photoUrl, aspect) -> {kind:'circle',...}[]`: one `circleOutline(centre, FALLBACK_RADIUS)` per `heatSpots` group of the hand taps inside `outline`.
  - `problemsOnHold(spot, problems) -> problem[]`:
    - the problems whose id is in `spot.problemIds`;
    - sorted easiest first by `gradeNumber(gradeOf(p))`, with ungraded last;
    - ties keep newest first.
  - `needsMapping(problems, photoUrl, outlines, aspect) -> boolean`: true when any hand tap on the photo is uncovered.
  - Constants: `MAX_OUTLINE_AREA`, `FALLBACK_RADIUS`, `PICK_RADIUS`.

- [ ] **Step 1: Write the failing tests.** The fixture is on `photo-1`, with aspect 1:
  - **Big jug:** one `shape` square from 0.40 to 0.50 on both axes. Problems A, B and C tap it at (0.41, 0.41), (0.45, 0.45) and (0.49, 0.48). `mapSpots` gives one spot with heat 3. Today's `heatSpots` on the same taps gives more than one.
  - **Two small neighbours:** circles r 0.012 at (0.2, 0.2) and (0.226, 0.2). Problem D taps both, problem E taps the first. That gives two spots, with heats 2 and 1.
  - **Bolt-on on a jug:** a small shape inside the jug's square. A tap inside both goes to the small one. A circle and a shape that both contain a tap: the shape wins, even when the circle is smaller (Review Focus 3).
  - **Volume side** `{face:{volumeId:'v1',faceId:'f1'}}`: its spot has key `face:v1|f1` and `outlineId: null`.
  - **Foot tap:** never counted, never in `tapsToMap`.
  - **`checkOutline`:**
    - a shape covering D's two taps gives `'covers-two-holds'`;
    - a 0.2 × 0.2 square gives `'too-big'`;
    - the jug square gives `'ok'`.
  - **`tapsToMap` order:** with no outlines, the first tap returned belongs to the busiest group and is the one nearest that group's centre. Covered taps are excluded.
  - **`outlinesForSavedHolds`:**
    - a hold with a `_mask`, with `toOutline` stubbed to return a bad shape, falls back to a circle at the hold;
    - a hold already covered is skipped;
    - a hold without `_mask` is skipped;
    - the second of two taps covered by the first's accepted outline is skipped.
  - **`splitOutline`** on a shape covering taps at (0.30, 0.30), (0.305, 0.30) and (0.36, 0.30) gives 2 circles.
  - **`pickHold`:**
    - a point inside the jug returns the jug spot;
    - a point inside a mapped outline used only by a deleted problem (not in `problems`) returns `heat: 0, problemIds: []`;
    - a point 0.02 from a volume side's spot returns that spot;
    - a point 0.1 from everything returns `null`.
  - **`problemsOnHold`:** grades V4, (none) and V2 sort as V2, V4, (none).
  - **`needsMapping`:** true with no outlines, and false once every hand tap is covered.
  - **`heatmap.test.js`:** update the `toEqual` cases to include `problemIds` and `key`.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd board-app && npx vitest run src/lib/holdMap.test.js src/lib/heatmap.test.js`
Expected: FAIL. `holdMap.js` is missing, and the `heatSpots` shape changed.

- [ ] **Step 3: Implement the `heatSpots` fields, then `holdMap.js`, to the interfaces above.** For uncovered taps, build stand-in problems that hold only their uncovered hand taps, plus every volume side. Pass those to `heatSpots`, so the fallback stays exactly today's grouping.

- [ ] **Step 4: Run them and watch them pass.** Run the same command, then `npx vitest run`. Expected: all pass.

- [ ] **Step 5: Commit and push** (`feat: hold-map rules for spots, picking, guards and splitting`).

### Task 3: The `holds` table and its calls

**Files:**
- Modify: `board-app/src/lib/board.js`, `board-app/src/lib/board.test.js`
- Modify: `docs/superpowers/specs/2026-08-22-board-problem-tracker-mvp-design.md` (add the `holds` SQL to the schema section, under `-- Hold map`)

**Interfaces:**
- Produces:
  - `listHolds(boardId, photoUrl) -> Promise<{id, outline}[]>`: selects `id, outline` where the board and photo match, ordered by `created_at` then `id`.
  - `addHold(boardId, photoUrl, outline) -> Promise<{id, outline}>`: inserts, then `.select('id, outline').single()`.
  - `deleteHold(id) -> Promise<void>`
  - `listPhotoProblems(boardId, photoUrl) -> Promise<{id, holds, created_at, photo_url, deleted_at}[]>`: deleted problems included.
  - All four throw the Supabase error, as the existing calls do.

- [ ] **Step 1: Write the failing tests** with the file's `chain()` mock. Each one asserts the table, the filters, the order and the select columns, and that it throws on error.
- [ ] **Step 2: Run them and watch them fail.** Run `npx vitest run src/lib/board.test.js`. Expected: FAIL, the functions aren't exported.
- [ ] **Step 3: Implement the four functions.**
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Rob runs the SQL.**
  - Send him the Global Constraints SQL as one snippet.
  - Once he says it's done, probe with the anon key from `board-app/.env`, read-only: `select id from holds limit 1` must return `[]`, not an error.
  - The tasks before Task 7 don't need the table.
- [ ] **Step 6: Commit and push** (`feat: holds table calls`, including the spec's schema addition).

### Task 4: The mapping runner

**Files:**
- Create: `board-app/src/lib/mapHolds.js`
- Test: `board-app/src/lib/mapHolds.test.js`

**Interfaces:**
- Consumes:
  - `tapsToMap`, `holdForTap`, `checkOutline`, `FALLBACK_RADIUS` from Task 2;
  - `maskToOutline` and `circleOutline` from Task 1;
  - `addHold` from Task 3 (injected).
- Produces: `mapHolds({ boardId, photoUrl, problems, outlines, segment, addHold, onProgress, isCancelled = () => false, save = true }) -> Promise<{ added: {id, outline}[], cancelled: boolean }>`
  - `segment` is `{ loadSegmenter, computeEmbedding, maskAtPoint }`, the shape of `lib/segment.js`.
  - The aspect comes from the embedding: `embedding.height / embedding.width`.
  - `onProgress({ done, total })` is called once per tap tried. `total` is the length of `tapsToMap`.
  - Before outlining a tap, skip it if the starting outlines or ones added in this run already cover it.
  - The outline comes from `maskToOutline(mask, tap)`. If that's `null`, or `checkOutline` doesn't return `'ok'`, use `circleOutline(tap.x, tap.y, FALLBACK_RADIUS)`.
  - With `save: false`, nothing is written. Added rows get ids `preview-${n}`. This is for Task 7's preview.
  - Check `isCancelled()` before each tap. If it returns true, return `{ added, cancelled: true }`.

- [ ] **Step 1: Write the failing tests** with a fake `segment` whose `maskAtPoint` returns made-up masks and a fake `addHold`:
  - three taps on one hold make one `addHold` call;
  - a guard failure saves a circle;
  - `save: false` makes no `addHold` calls and returns preview ids;
  - progress is reported 1..N of N;
  - cancelling after the first tap returns `cancelled: true` with one row. A second run, given that row as `outlines`, adds only what's left (Review Focus 4);
  - if `addHold` rejects, the run rejects, and earlier rows stay in the result passed to the error. That means `mapHolds` throws an `Error` with `.added`.
- [ ] **Step 2: Run them and watch them fail.** Run `npx vitest run src/lib/mapHolds.test.js`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement `mapHolds`.**
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit and push** (`feat: hold mapping runner`).

### Task 5: Heatmap picking, the problem list, "Wrong shape?" and "Map the holds"

**Files:**
- Modify: `board-app/src/stats/Heatmap.jsx`, `board-app/src/stats/Heatmap.test.jsx`, `board-app/src/stats/BoardStatsScreen.jsx`
- Create:
  - `board-app/src/stats/ProblemRow.jsx` (moved out of `BoardStatsScreen.jsx` unchanged, with the helpers it uses);
  - `board-app/src/stats/HoldProblems.jsx`;
  - `board-app/src/stats/MapHoldsButton.jsx`.

**Interfaces:**
- Consumes: `mapSpots`, `pickHold`, `problemsOnHold`, `needsMapping` and `PICK_RADIUS` from Task 2. `pointFromClientCoords` from `lib/holds.js`.
- Produces:
  - **New `BoardStatsScreen` props**, passed down to `Heatmap`:
    - `outlines: {id, outline}[]` (default `[]`);
    - `pickedPoint: {x,y}|null`;
    - `onPickPoint(point|null)`;
    - `onSplitHold(outlineId) -> Promise`;
    - `onMapHolds(onProgress) -> Promise`.
  - **`Heatmap`:**
    - draws `mapSpots` instead of `heatSpots`;
    - on click, works out the point and the spot that `pickHold` gives;
    - picking the already-picked spot, or nothing, calls `onPickPoint(null)`;
    - otherwise calls `onPickPoint(point)`.
    - It resolves the picked spot from `pickedPoint` on every render. The pick survives Stats being remounted.
  - **Highlight:** a shape is an SVG `<polygon data-testid="hold-highlight">`. A circle, volume side or unmapped spot is a ring `<circle data-testid="hold-highlight">`. The overlay stays `pointerEvents: 'none'`, and the wrapper takes the click.
  - **`HoldProblems({ spot, problems, onOpen, onSplit })`:**
    - shows the header, `ProblemRow`s from `problemsOnHold`, or the empty-hold copy;
    - `Wrong shape?` appears only when `spot.outline?.kind === 'shape'`;
    - it confirms with the exact copy, then calls `onSplit(spot.outlineId)`.
  - **`MapHoldsButton({ show, onMapHolds })`:**
    - renders nothing when `show` is false;
    - otherwise shows the button and small print;
    - while running, shows the progress copy; on failure, the error copy.
    - The Heatmap renders it with `show = needsMapping(...)` and `onMapHolds`.
  - The section note uses the exact copy from Global Constraints.

- [ ] **Step 1: Write the failing tests** in `Heatmap.test.jsx`, using its `P`, `H` and `loadPhoto` helpers. Clicks are `fireEvent.click(wrapper, {clientX, clientY})`, with `getBoundingClientRect` stubbed to a 1000×1000 box. Cases:
  - A jug outline tapped by three problems draws one `heat-spot`. Clicking inside it calls `onPickPoint` with the point.
  - Rendered with `pickedPoint` inside the jug:
    - shows `hold-highlight` as a polygon;
    - shows `Used by 3 problems`, with rows in easiest-first order;
    - clicking a row calls `onOpenProblem(id)`.
  - With `pickedPoint` on a volume side, the highlight is a ring and the header says `Used by 1 problem`.
  - A mapped outline used only by a deleted problem doesn't glow. With `pickedPoint` inside it, the page shows `No problems use this hold yet` (Review Focus 5).
  - Clicking empty wall, or the picked hold again, calls `onPickPoint(null)`.
  - **Wrong shape?:**
    - it shows for a shape, not for a circle;
    - Split → Cancel calls nothing;
    - Split → Split calls `onSplitHold(id)`.
  - **Map the holds:**
    - shows when a tap is uncovered and is gone when all are covered;
    - clicking it calls `onMapHolds`. While it runs, progress reported through its callback shows `Mapping holds… 2 of 5`;
    - a rejection shows the error copy.
  - The existing heatmap tests still pass with `outlines` left out.
- [ ] **Step 2: Run them and watch them fail.** Run `npx vitest run src/stats`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement it to the interfaces.** Move `ProblemRow` first, which changes nothing in behaviour.
- [ ] **Step 4: Run them and watch them pass**, using `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit and push** (`feat: tap a heatmap hold to see its problems`).

### Task 6: Wire it into App

**Files:**
- Modify: `board-app/src/App.jsx`, `board-app/src/App.test.jsx`, where the `./lib/board` mock gains `listHolds`, `addHold`, `deleteHold` and `listPhotoProblems`.

**Interfaces:**
- Consumes:
  - `listHolds`, `addHold`, `deleteHold`, `listPhotoProblems` from Task 3;
  - `outlinesForSavedHolds` and `splitOutline` from Task 2;
  - `maskToOutline` from Task 1;
  - `mapHolds` from Task 4;
  - the Task 5 `BoardStatsScreen` props.
- Produces (state in App):
  - `holdOutlines`, loaded with `listHolds(board.id, board.photo_url)` whenever either changes. On error it's `[]`, with a `console.error`;
  - `statsPick`, cleared when `board.photo_url` changes.

- [ ] **Step 1: Write the failing tests** in `App.test.jsx`, following its existing Stats and save tests:
  - **Table missing:** `listHolds` rejects. Stats still renders the heatmap, and no error banner shows (Review Focus 1).
  - **Pick survives a trip to a problem:** pick a hold on Stats, open a problem from its list, press back. The same list shows again.
  - **Save adds outlines:** saving a new problem whose draft holds carry `_mask` calls `addHold` after `createProblem` resolves, once per uncovered hand hold.
  - **Save never waits on, or fails because of, outlines** (Review Focus 2):
    - `addHold` rejects: the editor still closes with no error text;
    - holds without `_mask`: `addHold` isn't called.
  - **Wrong shape?:** `onSplitHold` calls `deleteHold(id)`, then `addHold` once per circle from `splitOutline`. `holdOutlines` updates without a reload.
- [ ] **Step 2: Run them and watch them fail.** Run `npx vitest run src/App.test.jsx`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement.**
  - **After a save:** after `setProblems` in each save branch (new, edit and fix), call a non-awaited `rememberOutlines(draftHolds)`:
    - snapshot `draftHolds` before the state resets;
    - take the aspect from `embeddingRef.current`;
    - call `outlinesForSavedHolds(..., { toOutline: maskToOutline })`;
    - call `addHold` for each, append the rows to `holdOutlines`, and catch and log errors.
  - **`splitHold(id)`:**
    - work out the circles from the problems that `listPhotoProblems` gives, plus the photo aspect;
    - `deleteHold`, then `addHold` each circle;
    - update the state.
  - **`mapPhotoHolds(onProgress)`:**
    - run `mapHolds` with `listPhotoProblems`, the current `holdOutlines`, `segment` from `loadSegmentModule()` and `addHold`;
    - pass an `isCancelled` that's true once Stats unmounts;
    - append the rows to the state.
  - Pass all of this to `BoardStatsScreen`.
- [ ] **Step 4: Run them and watch them pass**, with `npx vitest run && npm run lint`. Expected: all tests pass and lint is clean.
- [ ] **Step 5: Commit and push** (`feat: load the hold map, add outlines on save, split and map from Stats`).

### Task 7: Live preview, the real map and Rob's phone test

**Files:** maybe `board-app/src/lib/holdMap.js`, to tune `MAX_OUTLINE_AREA` (with a test update if the value is asserted).

- [ ] **Step 1: Preview without saving.**
  - Start the branch dev server on 5174 and open Stats in the in-app browser.
  - In `javascript_tool`, import `/src/lib/mapHolds.js`, `/src/lib/segment.js` and `/src/lib/board.js` through Vite. Run `mapHolds({ ..., save: false })` on `listPhotoProblems` for the live photo.
  - Draw each outline over the photo on a canvas, in the style of the design's overlay.
  - Expected:
    - big holds (the top jugs, the second-row sloper, the pinches) come out as one outline each;
    - no outline covers two holds;
    - a count of circles from guard failures.
- [ ] **Step 2: Tune.** If good holds get circles, raise `MAX_OUTLINE_AREA`. If outlines swallow neighbours, lower it. Record the final value and the reason in a comment, and rerun the preview. Commit and push (`chore: tune the outline size cap on the live photo`).
- [ ] **Step 3: Save the real map.**
  - Check the table exists (Task 3, Step 5).
  - Click `Map the holds` on Stats in the in-app browser and wait for it to finish.
  - Report the heatmap spot count before (136 on 2026-12-11) and after. Send Rob a screenshot of the heatmap.
  - If the run needs redoing, delete this photo's `holds` rows with the anon key (`delete from holds where photo_url = <current>`), which the spec allows during the build.
- [ ] **Step 4: Rob tests on his phone at `http://<LAN IP>:5174`.**
  - He taps holds on Stats, opens a problem and goes back, and tries "Wrong shape?" on one hold if any looks wrong.
  - He sets a test problem, checks that setting feels no different, sees its new hold join the map, then deletes the problem.
  - Remind him that the dev server uses live data.
- [ ] **Step 5: Open the PR** to main, once he's happy.
