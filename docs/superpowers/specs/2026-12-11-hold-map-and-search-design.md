# Hold Map and Hold Search — Design

## Why

Rob sometimes wants to know which problems a hold is part of. It's out of
curiosity: to see what's been built off a hold, and whether there's something
else to do with it. It should stay tucked away, not be a headline feature.

The heatmap on the Stats screen already counts problems per hold, so the
plan was to make it tappable. But the heatmap's idea of "a hold" is weak. It
treats hand-hold taps within 2% of the photo's width of each other as one
hold (`MERGE_RADIUS` in `lib/heatmap.js`). That works for small holds, but
people tap different parts of a big jug or sloper, so big holds split into
two or three "holds". On the live data (2026-12-11), 334 hand taps on the
current photo make 136 heatmap spots, with 56 neighbouring pairs of spots that
share no problem and sit under 4% apart. Checked against the photo, most of
those pairs are on the big holds. A bigger radius would merge small holds
that sit close together, so no single distance works.

So the work is in two parts: give the app a reliable map of which taps are
the same hold, then build hold search on it.

## Goals

- One "hold" means one physical hold, whatever its size.
- The heatmap counts per real hold. A big jug glows once, not three times.
- On the Stats heatmap, tapping a hold shows the problems that use it as a
  hand hold. Each one opens the problem, and back returns to the heatmap.
- New problems join the map as they're set, with no extra steps when setting.
- Nothing gets lost. A tap the map can't place still shows on the heatmap,
  grouped the way it is today.

## Non-goals

- A hold filter on the main problem list, or a search across several holds.
- Hold search from a problem's own page. This could come later, using the
  same map.
- Fixing the map by hand beyond the "Wrong shape?" link: no drawing outlines,
  and no merging holds.
- Changing how setting works. Taps stay where they're tapped, with no
  snapping.
- Counting feet. The heatmap already ignores feet, and hold search does too.

## Anti-goals

- Setting a problem must not get slower or gain a step. Extra friction means
  the crew stops using it.
- No prescribed beta. The list shows which problems use a hold, never how.
- A bad outline must not quietly swallow neighbouring holds. A wrong merge
  would be worse than today's splits.

## Constraints

- Holds are saved per problem as `{x, y, type, face?}` in photo fractions
  (`problems.holds`). This design leaves that data unchanged.
- The app already outlines a tapped hold in the browser, using SlimSAM via
  `lib/segment.js` (`computeEmbedding` once per photo, then `maskAtPoint` per
  tap). This was memory-tuned after crashes on iPhone. Decoding many holds in
  one go is fine on a desktop, but is a risk on a phone.
- Volume sides (`hold.face`) are already one spot each on the heatmap, keyed
  by `volumeId|faceId`. They keep that identity and are not outlined.
- Problems can move to a new wall photo (`lib/movePhoto.js`), and the
  heatmap only uses problems on the current photo.
- Supabase is live, with real data. New tables need SQL that Rob runs in the
  dashboard. It must disable RLS and grant CRUD to `anon`, `authenticated`
  and `service_role`.
- The board photo is 1400 × 1803.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **A hold map built from outlines.** Outline every used hold once with the app's own hold outliner. A tap belongs to the hold whose outline it lands in. | Right for holds of any size, and keeps close neighbours apart. It's the biggest build: a new table, a one-off mapping run, and a re-run after a new wall photo. |
| B | **Smarter distance.** A bigger radius, plus "one problem never uses the same hold twice" to keep neighbours apart. | Cheap, with no new data. But it still merges small neighbours that no problem uses together, so it can't be fully right. |
| C | **Snap while setting.** A tap near a used hold snaps onto it, and old taps get a one-off clean-up. | Fixes the data at the source. But on a phone it's easy to snap onto the wrong neighbour, and it changes how setting feels. |

Rob picked A on 2026-12-11.

## Design

### The hold map

The map is a list of outlines, one per physical hold, for one wall photo. It
lives in a new table:

```sql
create table holds (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references boards(id) on delete cascade,
  photo_url text not null,   -- the wall photo this outline is drawn on
  outline jsonb not null,    -- the hold's shape, in photo fractions
  created_at timestamptz not null default now()
);
create index on holds (board_id, photo_url);
alter table holds disable row level security;
grant select, insert, update, delete on public.holds to anon, authenticated, service_role;
```

A row per hold, not one map document on `boards`. Two people saving problems
at once then just add rows, with no overwrite race.

A tap belongs to a hold when it lands inside the hold's outline. This is
worked out when the map is read, never saved onto problems. So the map can be
rebuilt or replaced without touching problem data. If a tap lands inside two
outlines, a real outline beats a round fallback (see below). Between two of
the same kind, the smaller one wins, since it's the more specific.

Only hand taps (`start`, `hold`, `finish`) that aren't volume sides are mapped.
Foot taps and volume sides keep working as they do today.

### Making an outline, and guarding against bad ones

An outline comes from `maskAtPoint` at the tap. SAM sometimes returns a shape
much bigger than the hold, such as a whole volume or panel, or two holds that
touch. Before saving, an outline is rejected when:

1. it covers two or more holds of the same problem. A problem's start taps
   count as one hold, and so do its finish taps, because matched hands can
   sit on one big hold. Every other hand tap counts as its own hold. A
   problem never uses one hold twice, so the outline must cover two holds; or
2. its area is above a size cap. The builder sets the cap from the largest
   real holds on the photo, and records it in a named constant.

A rejected tap gets a small round outline instead, about the size of today's
merge radius. So it still has a place in the map, and it can't swallow its
neighbours. The same goes for a tap whose traced outline doesn't contain the
tap itself.

### Which hold a tap is on

Taps often land a few pixels off a hold's edge. A tap is on:

1. the real outline that contains it (smallest wins); otherwise
2. the round fallback that contains it (smallest wins); otherwise
3. the real outline whose edge is within `TAP_SLOP` (0.006 of the photo
   width, about 8 px), nearest first; otherwise
4. no hold yet.

Every count, pick and check uses this one rule. Mapping and saving skip a tap
only when an outline truly contains it. A tap that is only near an edge still
gets its own outline made. Nothing is saved for it if SAM finds no outline
under it, or if the new outline is the same hold as the near one (either
outline's centre is inside the other). So a stray tap joins its hold, and a
small hold right beside a bigger one still gets its own outline. These rules
came from the first preview on the live photo (2026-12-11).

### Building the map: "Map the holds"

This is a one-off action in the Stats heatmap section. It shows as a small
text button only when the map is missing for the current photo, or some hand
taps on the current photo aren't inside any outline. It runs in the browser:

1. Load the outliner and the photo's embedding, as the editor does.
2. Go through every hand tap on the current photo that no outline covers.
   That includes taps on deleted problems, so their holds are mapped too.
   Start with the most-used spots, so busy holds get outlined from a central
   tap. For each tap still uncovered: make its outline, apply the guards, save
   it, then move on.
3. Show progress ("Mapping holds… 40 of 110") and stop cleanly if the page
   closes. A later run continues from wherever it stopped, because covered
   taps are skipped.

It is meant to run on the Mac. The button says so in a line of small print.
Rob can start it from Chrome. Claude can also run it from the in-app browser.

The first run on the live photo happens during the build, as a preview. It
draws the outlines over the photo and saves nothing. Saving waits until the
overlay check passes. While tuning the guards before merge, the builder may
delete and redo the `holds` rows for the current photo. Those rows only exist
because of this work.

### Keeping it up to date

When a problem is saved on the current photo, each hand tap that no outline
covers adds its own outline to the map. The editor has already made one
(`hold._mask`), so this costs no extra outlining. The outline goes through the
same guards, checked against the taps of the problem being saved. If the
outliner wasn't available, the tap just stays unmapped. The next "Map the
holds" run picks it up, and the button reappears to say so.

Saving must not wait on the map. Problem saves go first, and outline inserts
happen after, out of the way. A failed outline insert never fails the save.

### Unmapped taps

Taps that no outline covers are grouped among themselves by today's
distance rule (`heatSpots`). This happens before mapping, after a new wall
photo, and when the outliner is unavailable. The heatmap always shows every
tap, never fewer than today.

### A new wall photo

The map belongs to one photo (`holds.photo_url`). When the board moves to a
new photo, the current photo has no outlines. The heatmap falls back to
today's grouping, and "Map the holds" appears. Outlines for old photos are
left alone. Moving them across with the homography could come later.

### The heatmap

Each mapped hold glows once, at the centre of its outline. Its count is the
number of live problems on the current photo with a hand tap inside it. Volume
sides and unmapped groups glow as they do today. The colour bands and legend
are unchanged.

### Hold search

On the Stats heatmap, tapping the photo picks the hold under your finger:

- the mapped hold the tap is on, by the rule above;
- otherwise the nearest glow, volume side or unmapped group, within a
  finger-sized distance;
- otherwise nothing. Any current pick is cleared.

The picked hold is highlighted. A mapped hold gets its outline drawn, and
anything else gets a ring. Under the photo, a short list appears:

```
Used by 3 problems
  Crimp City        V4
  Ghost Line        V5?
  Untouched         —
```

- **Which problems:** live problems on the current photo with a hand tap on
  this hold. Grades use `gradeLabel`, so a vote-only grade shows as "V5?".
  The list is sorted easiest first, with ungraded last.
- **Opening one:** tap a row to open the problem with `onOpenProblem`. Back
  returns to Stats with the same hold still picked and the list still
  showing.
- **A hold nothing uses:** a mapped hold with no live problems on it, for
  example one only used by deleted problems, says "No problems use this hold
  yet".
- **Clearing:** tapping the picked hold again, or empty wall, clears the pick.

### "Wrong shape?"

Sometimes an outline is drawn around two holds and gets past the guards. When
the picked hold has a real outline (not a round fallback), a small
"Wrong shape?" link sits under its list. Tapping it asks once ("Split into
separate holds?"). On yes:

1. The hand taps it covered, on any problem on the current photo, deleted or
   not, are grouped by today's distance rule.
2. Each group gets a round fallback outline at its centre.
3. The outline is deleted. The circles go in first, so a failed save never
   leaves taps with no hold; a real outline beats a circle until it's gone.

The holds come apart straight away. "Map the holds" sees those taps as
covered, so it never redraws the bad shape. The pick moves to the hold under
the original tap. Rob chose this on 2026-12-11, over fixing outlines by
asking Claude.

Tapping the heatmap was inert until now. The section note "no glow = free to
set on" gains "tap a hold to see its problems".

## Testing

- **Pure logic, unit tested (Vitest):**
  - point-in-outline;
  - the smallest-outline-wins rule;
  - grouping taps into mapped holds, plus the fallback for unmapped taps;
  - both outline guards;
  - which taps "Map the holds" still has to do;
  - "Wrong shape?" replacing an outline with round fallbacks;
  - the problems listed for a picked hold.
  - Fixtures should include a big hold tapped in three places, two small
    holds close together, a problem whose two taps both land in one bad
    outline, a volume side, and a foot tap.
- **Heatmap and hold search UI:** component tests in the style of the
  existing `Heatmap` and Stats tests. Cover picking, clearing, the list,
  opening a problem, and the empty-hold message.
- **The real map:** run "Map the holds" on the live photo from the in-app
  browser, before merging. Check the outlines against the photo with the
  overlay used for this design (big holds whole, neighbours apart). Report
  the heatmap's spot count before and after.
- **Setting a new problem** on the branch's dev server on Rob's phone. Check
  its new holds join the map, and that setting feels no different.

## Left to the builder

- **How an outline is stored in `outline`:** a polygon traced from the mask,
  or a cropped bitmap. It must be small (well under a few KB per hold), fast
  to point-test, and drawable over the photo as the highlight.
- **The size cap's value,** and the round fallback outline's exact radius.
- **The finger-sized pick distance** for glows that aren't mapped.
- **How "Map the holds" orders taps** beyond "busiest spots first".
- **Where the outline-insert code lives.** In `lib/board.js`, next to the
  other Supabase calls, is the obvious place.
