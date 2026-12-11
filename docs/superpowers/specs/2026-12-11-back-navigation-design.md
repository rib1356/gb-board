# Back navigation: Android back button and iOS edge swipe

## Why

At the wall you open a problem, then want to get back to the list. On Android the
system back button closes the whole app, because the app never tells the browser
it has changed screen. On iOS everyone runs the app from the home screen, where
iOS gives web apps no swipe-back at all. Both should take you back the way the
on-screen Back link does.

## Goals

- Android back (button or gesture) does what the header Back link does, on every
  screen that has one, chaining back a screen at a time (injury → Tweaks → Board).
- On the iOS home-screen app, a swipe in from the left edge does the same, with the
  page following your finger like a native iOS back swipe.
- An open sheet (check-in, Tweaks password) closes first on Android back, rather
  than the screen underneath going back with the sheet still up.

## Non-goals

- Flicking between problems inside a climb: Rob dropped it for now.
- Web addresses per screen, shareable links, or a reload keeping your place.
- A preview of the previous screen under the sliding page (only one screen is
  ever drawn; the page slides off a plain background).

## Anti-goals

- Android back on the board list still closes the app, as at the top of any app.
- Two backs from one press or swipe.
- Taking over Android's or Safari's own gestures: the custom swipe runs only in the
  iOS home-screen app (`navigator.standalone`), never in a browser tab or on Android.

## Approaches

- **A. One back-history step plus our own edge swipe (picked by Rob).** While
  you're off the list (or a sheet is open), the app keeps one extra step in the
  browser history. Android back uses it up and runs the Back link; if that lands
  somewhere still off the list, the step goes back in. Coming back to the list any
  other way quietly removes the step. The iOS swipe calls the same Back. Small: a
  hook or two and light changes to `App.jsx`; screens work as they do today.
- **B. A web address for every screen.** Same back behaviour plus links and
  reloads that keep your place, but every screen change in `App.jsx` would need
  rewiring, for extras nobody asked for.
- **C. As A, but a quick flick instead of a slide on iOS.** Less code, but no
  feedback until the screen jumps, so it doesn't feel like iOS.

## The design

- **Back is one function.** The header Back link's handler becomes `goBack()`;
  the link, Android back and the iOS swipe all call it. Scroll spots and
  `holdPageHeight()` keep working as they do now.
- **Where back does nothing.** The board list (no history step, so Android closes
  the app) and the running warm-up (`warmup-run`, which has no Back link; it ends
  with its own Discard / Finish). There Android back is swallowed and the step is
  put back.
- **Android back with a sheet open** closes that sheet: check-in sheet, the
  Tweaks password sheet (including one opened from the list by long-pressing the
  title).
- **iOS swipe.** Starts only from the left ~24px of the screen, and only takes over
  once the drag is clearly sideways, so taps (placing holds) and scrolling are
  untouched. The whole page follows your finger over the app's background colour.
  Let go past a third of the screen width, or with a quick flick, and it slides off
  and goes back; otherwise it springs back. Off on the list, the running warm-up,
  and while a sheet is open.

## Calls I made (correct any)

- The swipe and Android back work on the hold-placing and edit screens too,
  discarding the draft just as the Back link does today. A deliberate drag past a
  third of the screen is hard to do by accident.
- The undo-delete toast and anything else on the page slide with it.

## Left to the builder

- Exact thresholds (edge width, flick speed, animation timing).
- How the history step and the swipe are split across hooks.

## Testing

- Unit tests (Vitest, jsdom) for the history step: leaving the list adds it,
  popstate runs Back, coming back via the link removes it without a double back,
  sheets close first, warm-up run swallows it.
- Swipe gesture tests with touch events, gated on `navigator.standalone`.
- iOS Simulator, home-screen copy: swipe back from a problem, from an injury, and
  a short drag that springs back.
- Browser pane: `history.back()` stands in for Android back.
- Built on a feature branch; Rob tests locally before the PR to main.
