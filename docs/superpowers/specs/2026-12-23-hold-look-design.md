# Highlighted holds: colours, strength and a darker photo

**Why:** on a white board with green holds, the dark green start highlight is
close to invisible.

**What:** a "Highlighted holds" section in Settings, for anyone, kept on their
own device like the app's colours:

- a colour for each of start, hold, foot and finish. Picking one that's taken
  swaps the two, so no two types ever match.
- highlight strength, 40 to 100% (usually 65%).
- darken the photo, 0 to 70% (usually none). Only behind a set problem, not
  while setting one.

**How:** a problem's highlight is saved as a picture with the colours already in
it. Saving still uses the usual colours (`HOLD_COLORS`), whatever you've picked,
and `HoldHighlight` swaps yours in when it's shown. So nothing saved changes, and
there's no database change. If the swap fails, the saved colours show.

**Left alone:** the screens for moving problems to a new photo keep the usual
colours.

**Considered:** one setting for the whole board. Per device won because it suits
whoever is looking, colour-blind climbers included, and needs no password.
