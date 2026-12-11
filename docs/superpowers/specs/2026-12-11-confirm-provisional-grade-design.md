# Confirm a Provisional Grade with One Tap — Design

**Date:** 2026-12-11
**Status:** Approved by Rob
**Builds on:** [Provisional Grades from Votes](2026-11-23-provisional-grades-design.md)

## Why

A problem with no grade shows a grey "V5?" once climbers vote on it. When
the votes settle, Rob wants to make that grade real without going through
problem page → Edit details → Grade dropdown → Save changes, which also
dumps him back on the board list.

## The design

On the problem page, when Rob is signed in to Tweaks and the problem shows a
grey provisional grade, the grade badge is a button. One tap saves that grade
as the problem's real grade. The badge turns orange, and he stays on the page.

- **Who:** only when the Tweaks sign-in is active (`tweaks.status ===
  'signed-in'`). Everyone else sees the grey badge exactly as now.
- **Where:** the problem page's grade badge only. Badges on the board list,
  logbook, stats, projects and warm-up are unchanged.
- **Which grade:** the one the badge shows, `selected.shownGrade` (the middle
  counted vote). Any other grade still goes through Edit details.
- **Saves only the grade.** A new `setProblemGrade(id, grade)` in
  `lib/board.js` updates the `grade` column alone, so it can't overwrite a
  name, setter or notes edit made elsewhere. No database change, no SQL.
- **While saving:** the badge is disabled. **On failure:** it stays grey,
  with "Could not set the grade — check your connection and try again."
- **After:** votes are untouched. The vote chips switch to soft/hard around
  the new grade, as on any graded problem.

## Approaches

Rob picked from:

1. **A separate "Set V5" button on the problem page** under the grade votes.
   One tap, no clash with anything, but an extra control on the page.
2. **Tap the grey badge on the board list.** Fastest for clearing a batch,
   but the badge sits inside the row that opens the problem, so mis-taps
   while scrolling are likely.
3. **A shortcut into Edit details with the grade pre-picked.** No new save
   code, but still a trip through the form.

Rob chose the badge itself, on the problem page rather than the list: less
chance of a mis-tap, and no clash with opening a problem.

## Goals, non-goals, anti-goals

- **Goal:** one tap to make a provisional grade real, from where Rob sees it.
- **Non-goal:** setting a grade other than the provisional one. Edit details
  does that.
- **Non-goal:** a real lock. Like the Tweaks board-setup buttons, this hides
  the control; the anon client could still write the grade. That's how the
  rest of the app works.
- **Anti-goal:** a grade gets saved without Rob choosing it. Nobody else sees
  a tappable badge, and graded or vote-less problems have nothing to tap.

## Calls Claude made

- **No Undo.** A mis-tap is unlikely on a page opened on purpose, and Edit
  details → No grade reverses it. Easy to add if Rob wants one.
- The button's accessible name is "Set grade to V5", so screen readers and
  tests can find it.
- A provisional grade means `selected.gradeProvisional` is true, as set by
  `withShownGrades`.
