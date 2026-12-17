# Settings and colours

**Why:** each board should be able to look like its own, and anyone climbing on
it should be able to pick the colours they like. The setup tools were also only
reachable by holding down the title, which nobody would find.

**Approaches:** colours saved on the board for everyone (needs a database change
and someone in charge of them), a free colour picker (easy to pick something
unreadable), or a set list kept on each device. Rob picked the list, saved
locally, so there's no database change.

**Settings** opens from the menu, for anyone.
- **Main colour** (15) and **background** (10, all dark), with a small sample
  above them. A tap changes the app straight away. Kept in `localStorage`.
- "Back to the board's colours" shows once you've changed something. The board's
  own come from `VITE_BOARD_COLOUR` and `VITE_BOARD_BACKGROUND`, so whoever
  hasn't picked follows those. Without them it's orange on charcoal, as before.
- **Board setup:** new photo, volumes, moving problems and sign out, behind the
  board password. Unlocking shows them right there.
- **Board name**, first in board setup: up to 14 letters, saved on the board for
  everyone in the `name` column it always had. Until someone sets one (it's still
  `Home Board`) the title is the site's `VITE_BOARD_TITLE`, and clearing it goes
  back to that. Long names shrink from 32px to as little as 20px to fit beside
  New problem. It's the browser tab's title too.

**Injury log** is its own screen now, and is in the menu only while signed in on
a board that has one. Signed out, nothing in the app mentions it. Holding the
title still opens it.

**How the colours work:** `lib/colours.js` sets CSS variables on the page and the
screens use those. Colours that mean something stay fixed: hold types, sends
(green), flashes (gold), projects (blue), and error and delete (orange). A test
checks that every pair stays readable.
