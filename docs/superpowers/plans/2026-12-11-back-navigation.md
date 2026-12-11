# Back Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Android back and an iOS home-screen edge swipe both do what the header Back link does, instead of closing the app.

**Architecture:** One `goBack()` in `App.jsx` (lifted from the header Back link). `useSystemBack` keeps a single browser-history step while you're off the list or a sheet is open, and turns `popstate` into a call to the app's back handler. `useEdgeSwipeBack` drags the page with your finger from the left edge on the iOS home-screen app only, then calls `goBack()`.

**Tech Stack:** React 19, Vite, Vitest + jsdom + Testing Library. App in `board-app/`; run commands from there.

**Spec:** `docs/superpowers/specs/2026-12-11-back-navigation-design.md`

## Global Constraints

- The custom swipe runs only when `navigator.standalone === true` (iOS home-screen app); never in a browser tab or on Android.
- Android back on the board list (`view === 'list'`, no sheet open) is not intercepted: it closes the app.
- One press or swipe = one back, never two.
- Running warm-up (`view === 'warmup-run'`): Android back does nothing and stays on the screen; no swipe.
- Android back with a sheet open closes the sheet (check-in sheet; Tweaks password sheet, including the one from long-pressing the title on the list).
- Swipe: starts within the left 24px; commits past a third of `window.innerWidth`, or a flick (dx ≥ 40px and ≥ 0.5 px/ms); otherwise springs back. Off while a sheet is open.
- Comments in this codebase explain the *why* in plain words, matching the existing style.
- Feature branch `feat/back-navigation`; Rob tests locally before the PR to main. Push each commit.

## Review Focus

1. **Back link, then opening another problem before the quiet history cleanup lands** — the next Android back must still go to the list, not be eaten or doubled. Pinned in Task 1 (`re-adds the step after a quiet removal that was overtaken`) and Task 3 (`Android back works on a second problem after leaving the first by the Back link`).
2. **A `popstate` while already on the list** (e.g. a step left over from before a reload) — must not run back on the list. Pinned in Task 1 (`ignores popstate while not away`).
3. **A touch at the left edge that turns into a vertical scroll** — the page scrolls normally, nothing slides. Pinned in Task 2 (`leaves a vertical drag from the edge alone`).
4. **A tap near the left edge on the hold-placing screen** — still a tap; no transform, no back. Pinned in Task 2 (`ignores a touch at the edge that doesn't move`).
5. **The page left shifted after a committed swipe** — the transform must be cleared once back has run, or the list renders off-screen. Pinned in Task 2 (`goes back after a long drag and clears the page's transform`).

---

### Task 1: `useSystemBack` — one history step, popstate → back

**Files:**
- Create: `board-app/src/useSystemBack.js`
- Test: `board-app/src/useSystemBack.test.jsx`

**Interfaces:**
- Produces: `export function useSystemBack(away: boolean, onBack: () => void): void`. The history step's state is `{ boardBack: true }`.

Behaviour (the algorithm the tests don't fully fix):
- Refs: `hasStep`, `ignorePops` (count of our own `history.back()` pops still to arrive), `awayRef`, `onBackRef` (latest callback, as `usePullToRefresh` does).
- Effect on `away`: becomes true and no step → `history.pushState({ boardBack: true }, '')`, unless a quiet pop is pending, in which case push once it arrives. Becomes false and a step exists → `ignorePops++`, `hasStep = false`, `history.back()`.
- `popstate`: if `ignorePops > 0` → decrement; if `awayRef.current && !hasStep` push the step; return. If `!awayRef.current` → return. Otherwise (system back): push the step back straight away, then `onBackRef.current()`. If that lands on the list, the `away` effect removes the step quietly.

- [ ] **Step 1: Write the failing tests** (`renderHook` from Testing Library; spy on `history.pushState` and `history.back`; fire `popstate` with `window.dispatchEvent(new PopStateEvent('popstate', { state: null }))`; stub `history.back` with `vi.spyOn(...).mockImplementation(() => {})` where the test fires the pop itself)
  - `adds one history step when you leave the list` — rerender `away` false→true→true: `pushState` called once with `({ boardBack: true }, '')`.
  - `runs back on a system back and keeps the step while still away` — away true; fire popstate: `onBack` called once, `pushState` called a second time.
  - `removes the step quietly when you come back by other means` — away true→false: `history.back` called once; then fire popstate: `onBack` not called.
  - `ignores popstate while not away` — away false; fire popstate: `onBack` not called, `pushState` not called.
  - `re-adds the step after a quiet removal that was overtaken` — away true→false→true before firing popstate: `pushState` count is 1 before the pop; fire popstate: `onBack` not called, `pushState` count is 2.
  - `stops listening on unmount` — unmount; fire popstate: `onBack` not called.

- [ ] **Step 2: Run to verify they fail**
  Run: `npx vitest run src/useSystemBack.test.jsx`
  Expected: FAIL — cannot resolve `./useSystemBack`.

- [ ] **Step 3: Implement `useSystemBack(away, onBack)` in `board-app/src/useSystemBack.js`** per the behaviour above. Top comment: Android's back button walks the browser history, and the app changes screens without touching it, so back used to close the app.

- [ ] **Step 4: Run to verify they pass**
  Run: `npx vitest run src/useSystemBack.test.jsx`
  Expected: 6 passed.

- [ ] **Step 5: Commit and push**
  ```bash
  git add board-app/src/useSystemBack.js board-app/src/useSystemBack.test.jsx
  git commit -m "feat: Android back runs the app's own back instead of closing it"
  git push -u origin feat/back-navigation
  ```

### Task 2: `useEdgeSwipeBack` — iOS home-screen edge swipe

**Files:**
- Create: `board-app/src/useEdgeSwipeBack.js`
- Test: `board-app/src/useEdgeSwipeBack.test.jsx`

**Interfaces:**
- Produces: `export const EDGE_PX = 24`, `export const SWIPE_ANIM_MS = 220`, `export function isIosHomeScreenApp(): boolean` (`navigator.standalone === true`), `export function useEdgeSwipeBack(enabled: boolean, onBack: () => void, pageRef: { current: HTMLElement | null }): void`.

Behaviour:
- Listeners on `window` (`touchstart` passive; `touchmove` non-passive; `touchend`; `touchcancel`), attached only while `enabled && isIosHomeScreenApp()`; `onBack` read through a ref.
- `touchstart` with one touch and `clientX <= EDGE_PX` → track start x, y, time (`performance.now()`). Undecided until movement passes 10px: sideways rightward (`dx > |dy|`) → dragging; anything else → let go of the touch.
- Dragging: `preventDefault()`; set `pageRef.current.style.transform = translateX(dx px)` (dx ≥ 0) and `transition = 'none'` directly (no React state per frame). While dragging, give the page `boxShadow: '-8px 0 24px rgba(0,0,0,0.6)'` and `document.body.style.background = '#0E0F10'` so the slide shows against the app's own `#17181A`.
- `touchend`: commit if `dx > innerWidth / 3` or (`dx >= 40` and `dx / dt >= 0.5`). Commit → transition to `translateX(innerWidth)` over `SWIPE_ANIM_MS`, then after a `setTimeout(SWIPE_ANIM_MS)` call `onBack()` and clear transform, transition, shadow and body background. Otherwise → transition back to `translateX(0)`, clearing styles after `SWIPE_ANIM_MS`. `touchcancel` springs back. Use timeouts, not `transitionend` (jsdom never fires it).

- [ ] **Step 1: Write the failing tests** (`renderHook` with a real `<div>` in `pageRef`; `Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })` in `beforeEach`, deleted in `afterEach`; touches via `fireEvent.touchStart(document.body, { touches: [{ clientX, clientY }] })`, `touchMove` likewise, `touchEnd` with `changedTouches`; jsdom `innerWidth` is 1024; wait `SWIPE_ANIM_MS + 20` in `act`)
  - `goes back after a long drag and clears the page's transform` — 5→400: during the move `transform` is `translateX(395px)`; after the wait `onBack` called once, `transform` is `''`, `document.body.style.background` is `''`.
  - `springs back from a short drag` — 5→35: after the wait `onBack` not called, `transform` is `''`.
  - `ignores a drag that starts away from the edge` — 100→500: `onBack` not called, `transform` stays `''` during the move.
  - `leaves a vertical drag from the edge alone` — (5,300)→(8,500): `transform` `''`, `onBack` not called.
  - `ignores a touch at the edge that doesn't move` — start and end at (5,300): `onBack` not called, `transform` `''`.
  - `does nothing outside the home-screen app` — `navigator.standalone` removed, 5→400: `onBack` not called.
  - `does nothing while disabled` — `enabled` false, 5→400: `onBack` not called.

- [ ] **Step 2: Run to verify they fail**
  Run: `npx vitest run src/useEdgeSwipeBack.test.jsx`
  Expected: FAIL — cannot resolve `./useEdgeSwipeBack`.

- [ ] **Step 3: Implement `useEdgeSwipeBack` and `isIosHomeScreenApp` in `board-app/src/useEdgeSwipeBack.js`.** Top comment: iOS gives home-screen web apps no swipe-back, so this draws one; it stays off in Safari and on Android, which have their own.

- [ ] **Step 4: Run to verify they pass**
  Run: `npx vitest run src/useEdgeSwipeBack.test.jsx`
  Expected: 7 passed.

- [ ] **Step 5: Commit and push**
  ```bash
  git add board-app/src/useEdgeSwipeBack.js board-app/src/useEdgeSwipeBack.test.jsx
  git commit -m "feat: swipe in from the left edge to go back on the iOS home-screen app"
  git push
  ```

### Task 3: Wire both into `App.jsx`

**Files:**
- Modify: `board-app/src/App.jsx` — header Back link handler (~line 1212), `UnlockSheet` `onClose` (~1194), computed values after `backTarget` (~1127), root `<div>` of the main return (~1164)
- Test: `board-app/src/App.test.jsx` (new `describe('App (system back and edge swipe)')` at the end)

**Interfaces:**
- Consumes: `useSystemBack(away, onBack)` (Task 1); `useEdgeSwipeBack(enabled, onBack, pageRef)`, `SWIPE_ANIM_MS` (Task 2).
- Produces (inside `App`): `goBack()` — exactly the current header handler (`setSelectedId(null); setEditingId(null); setFixing(null); holdPageHeight(); setView(backTarget)`); `closeUnlock()` — the current `UnlockSheet` `onClose` body; `canGoBack = view !== 'list' && view !== 'warmup-run'`; `sheetOpen = !!sheetInjury || unlocking || sessionGone`; `handleSystemBack()` — close the check-in sheet if open, else `closeUnlock()` if the password sheet is up, else `goBack()` if `canGoBack`, else nothing; `pageRef` on the root `<div>`.
- Hooks go with the other computed values, before the `if (loading) return` (hooks can't follow an early return): `useSystemBack(view !== 'list' || sheetOpen, handleSystemBack)` and `useEdgeSwipeBack(canGoBack && !sheetOpen, goBack, pageRef)`.

- [ ] **Step 1: Write the failing tests** (Android back = `act(() => window.history.back())`, jsdom traverses history and fires `popstate`; reuse file helpers `holdTitle`, `BOARD`, the warm-up `startSession` pattern; problems as in `opens a problem detail view…`)
  - `Android back from a problem returns to the board list` — open Gaston Traverse; back: `THE BOARD` shown, notes gone.
  - `Android back from a problem opened in Stats returns to Stats, then the list` — open Stats, open a problem from a row, back → Stats heading; back → `THE BOARD`.
  - `Android back works on a second problem after leaving the first by the Back link` — open p1, click `Board`, open p2, back once → `THE BOARD`.
  - `Android back closes the password sheet on the list and stays on the list` — `holdTitle()`; back: dialog gone, `THE BOARD` still shown.
  - `Android back during a running warm-up stays on it` — start a warm-up; back twice: `WARM-UP` title still shown.
  - `swiping in from the left edge on the home-screen app goes back to the list` — `navigator.standalone` true; open a problem; touch 5→600 on `document.body`; wait `SWIPE_ANIM_MS + 20`: `THE BOARD` shown.

- [ ] **Step 2: Run to verify they fail**
  Run: `npx vitest run src/App.test.jsx -t "system back and edge swipe"`
  Expected: the five Android tests and the swipe test FAIL (back closes nothing, swipe does nothing).

- [ ] **Step 3: Make the changes to `App.jsx`** listed under Interfaces; the header button and `UnlockSheet` now call `goBack` and `closeUnlock`.

- [ ] **Step 4: Run the whole suite and lint**
  Run: `npx vitest run && npm run lint`
  Expected: all tests pass (820 existing + 19 new); lint clean.

- [ ] **Step 5: Commit and push**
  ```bash
  git add board-app/src/App.jsx board-app/src/App.test.jsx
  git commit -m "feat: Android back and the iOS edge swipe go back like the Back link"
  git push
  ```

### Task 4: Check it on real browsers

**Files:** none (only if a fix is needed).

- [ ] **Step 1: Browser pane (stands in for Android)** — run the dev server via `.claude/launch.json` (`npm run dev` in `board-app`), open a problem, run `history.back()` via the JS tool: back on the list, page not reloaded. Check Stats → problem → back → Stats.
- [ ] **Step 2: iOS Simulator, home-screen copy** — per the project's Simulator routine (iOS sim, `simctl openurl`, Add to Home Screen, open from the icon). Drag from the left edge on a problem: page follows the finger, lands on the list. A short drag springs back. Vertical scroll from the edge still scrolls. A tap near the left of the photo on New problem still places a hold. Screenshots of each.
- [ ] **Step 3: Hand to Rob** — summary and screenshots; Rob tests on his phone, then PR to main.
