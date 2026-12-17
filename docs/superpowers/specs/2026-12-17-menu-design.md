# Burger menu

**Why:** the logbook, board stats and "who's climbing" buttons were small icons
squeezed into the filters row, easy to miss, and picking a climber pushed the
whole list down. There was also nowhere obvious for a settings button to go.

**Approaches:** a bottom tab bar (always visible, but takes space from the board
and list), bigger buttons along the top (pushes the photo down), or a menu in
the corner. Rob picked the corner menu, opening over the page rather than
moving it.

**Design**
- A burger button in the list header, right of New problem, in the flame's old
  spot, so the header is no wider and still fits a 360px phone.
- It opens a panel under the button with the page dimmed behind it: who's
  climbing, Warm-up, Logbook, Board stats. Tap outside, Escape or Android back
  closes it.
- Who's climbing is a bottom sheet, with a tick on the current climber and
  "Add a climber" at the bottom. If adding fails, the sheet says so and stays
  open. "Pick a climber" on a problem or in the logbook opens the same sheet
  where you are, instead of sending you to the list.
- The filters row is just sort and Unsent.
- Pull to refresh is off while the menu or the sheet is open.
- The menu is rendered outside the header: the header's blur would otherwise pin
  it to the header instead of the screen.

**Also fixed:** coming back to the list now and then landed about a photo's
height too far down, because the page grew when the board photo loaded again.
The photo's space is now kept once it has loaded.

**Not in this change:** the Settings entry and colours, which come next.
