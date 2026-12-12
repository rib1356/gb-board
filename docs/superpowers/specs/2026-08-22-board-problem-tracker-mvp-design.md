# Board Problem Tracker — Phase 1 (MVP) Design

Date: 2026-08-22
Status: Approved, pending implementation

## Overview

A web app for tracking climbing "problems" (named routes) on a home
board. One board photo, holds placed as tap-coordinates, problems
shared via a public URL with no login. This spec covers **Phase 1
only**: a working, deployed MVP with manual hold placement. Automatic
hold detection (Roboflow) and relational hold storage are separate,
future specs — see "Explicitly deferred" below.

An existing React prototype (built as a Claude artifact against
`window.storage`) already implements the full UI and interaction
model: photo upload/resize, tap-to-place hold markers with
start/hold/finish types, chalk-ring markers, problem
create/list/detail/delete, and the dark-charcoal/rust visual design.
This spec covers **porting that prototype's persistence layer to
Supabase** and deploying it — the UI/interaction code is reused
essentially unchanged.

## Scope

**In scope (Phase 1):**
- Supabase Postgres schema: `boards`, `problems` (holds stored as JSON
  on the problem row — see Data Model)
- Supabase Storage for the board photo
- Port of the prototype's two `window.storage` calls to Supabase client
  calls
- Deployment to Vercel with environment-based Supabase config
- Manual QA on desktop and phone, including cross-device persistence

**Explicitly deferred (separate future specs), in the order agreed to
build them after Phase 1 ships:**
- Multi-board creation UI — the `board_id` foreign key already makes
  this a real relation, not a rewrite, but Phase 1's app code only
  ever loads/creates a single implicit board. Next task after Phase 1
  ships.
- Soft-delete, rating control, and tick toggle wired into the UI —
  schema is ready now (see Data Model), app code isn't yet.
- `holds` / `problem_holds` normalized tables and hold-snapping
  (Phase 2, depends on Roboflow hold detection)
- Roboflow hosted inference integration
- Editing existing problems (create/delete only for now)
- Sort/filter by grade
- Real accounts/login (Supabase Auth) — floated as a "would be cool"
  for giving friends their own logins and personal tick histories, but
  explicitly not needed for `ticked_at` (Phase 1 has exactly one user).
  Worth its own design pass if it's ever actually needed, rather than
  retrofitting auth for a single-user feature that doesn't require it.
- Any authentication in the meantime — this app is intentionally
  link-shared with no login, matching the existing prototype's model.
  This means the Supabase anon key (shipped in the client bundle) has
  full read/write access to both tables and the storage bucket. That's
  an accepted tradeoff for a small app shared with friends, not an
  oversight — revisit if abuse becomes a problem.

## Architecture

Vite + React SPA. No custom backend — the browser talks to Supabase's
auto-generated REST API directly via `@supabase/supabase-js`. One
implicit board: on mount, the app fetches the first row from `boards`,
creating one (`name: 'Home Board'`) if none exists yet, and scopes all
problem queries to that board's id.

## Data model (Phase 1)

```sql
create table boards (
  id uuid primary key default gen_random_uuid(),
  name text default 'Home Board',
  photo_url text,
  created_at timestamptz default now(),
  deleted_at timestamptz
);
-- Added 2026-11-27 (move problems to a new photo):
-- alter table boards add column alignments jsonb not null default '[]';

create table problems (
  id uuid primary key default gen_random_uuid(),
  board_id uuid references boards(id) on delete cascade,
  name text not null,
  grade text,
  setter text,
  notes text,
  holds jsonb not null, -- [{x: 0.42, y: 0.61, type: "start"|"hold"|"finish"}, ...]
  rating smallint check (rating between 1 and 5),
  ticked_at timestamptz,
  mask_url text,
  created_at timestamptz default now(),
  deleted_at timestamptz
);
-- Added 2026-11-27: a list of { photo_url, holds, mask_url, moved_at }, newest last.
-- alter table problems add column moved_from jsonb;

-- Hold map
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

-- Tweaks (Rob's private injury log)
begin;

create table injuries (
  id uuid primary key default gen_random_uuid(),
  side text not null check (side in ('left', 'right', 'none')),
  area text not null check (area in ('finger', 'wrist', 'elbow', 'shoulder', 'back', 'knee', 'other')),
  finger text check (finger in ('thumb', 'index', 'middle', 'ring', 'little')),
  area_other text,                       -- the "Where?" text when area = 'other'
  what text,                             -- e.g. "A2 pulley?", free text
  symptoms text,
  started_on date,                       -- null = not known
  started_roughly boolean not null default false,
  how_it_happened text,
  closed_on date,                        -- null = open
  created_at timestamptz not null default now(),
  check ((area = 'finger') = (finger is not null)),
  check ((area = 'other') = (area_other is not null))
);

create table injury_checkins (
  id uuid primary key default gen_random_uuid(),
  injury_id uuid not null references injuries(id) on delete cascade,
  checked_on date not null,
  pain_low numeric(3,1) not null check (pain_low between 0 and 10 and pain_low * 2 = round(pain_low * 2)),
  pain_high numeric(3,1) not null check (pain_high between pain_low and 10 and pain_high * 2 = round(pain_high * 2)),
  pain_peak numeric(3,1) check (pain_peak between pain_high and 10 and pain_peak * 2 = round(pain_peak * 2)),
  activities text[] not null default '{}'
    check (activities <@ array['board', 'indoor', 'outside', 'fingerboard', 'rest', 'taped']),
  notes text,
  created_at timestamptz not null default now()
);
create index on injury_checkins (injury_id, checked_on);

alter table injuries enable row level security;
alter table injury_checkins enable row level security;
revoke all on injuries, injury_checkins from anon, authenticated;
grant select, insert, update, delete on injuries, injury_checkins to authenticated;

do $$
declare rob uuid := (select id from auth.users where email = 'tweaks@example.com');
begin
  if rob is null then
    raise exception 'Create the tweaks@example.com user in Authentication first';
  end if;
  execute format('create policy "Rob only" on injuries for all to authenticated using (auth.uid() = %L) with check (auth.uid() = %L)', rob, rob);
  execute format('create policy "Rob only" on injury_checkins for all to authenticated using (auth.uid() = %L) with check (auth.uid() = %L)', rob, rob);
end $$;

commit;
```

`deleted_at`, `rating`, and `ticked_at` are created now (schema changes
are free before first use) but are **not wired into any Phase 1 app
code** — `deleteProblem` stays a real hard-delete, and there's no UI
for rating or ticking a problem. Soft-delete, a rating control, and a
tick toggle are follow-on tasks after Phase 1 ships, alongside
multi-board creation (see below). `ticked_at` is a single timestamp
because Phase 1 has exactly one user (no accounts) — it means "have I
done this," not a per-person log; a per-person tick log with real
accounts is a bigger, separate feature to design later if/when other
people need their own logins.

`mask_url` (added post-MVP, ahead of first schema run) points at a
per-problem highlight image in the `board-photos` bucket
(`masks/<problem-id>.png`) — a flattened, tinted-by-hold-type mask
covering every hold in the problem, generated client-side by tapping
the board photo through a small segmentation model (SlimSAM, run via
`@huggingface/transformers` with WebGPU). It's uploaded once, right
after `createProblem` succeeds, replacing the dashed chalk-ring
markers for that problem's detail/edit view. Nullable and best-effort:
if segmentation isn't available on the creator's device (no WebGPU/WASM
support, slow network) or the upload fails, the problem still saves
fine and just falls back to chalk-ring markers per hold — same as any
problem created before this existed. No new bucket or RLS policy is
needed; the existing `board-photos` policies already cover any path
within that bucket.

Row Level Security stays **disabled** on both tables (Supabase's
default for SQL-editor-created tables) so the anon key can read/write
directly — see the no-auth tradeoff noted above.

## File structure

```
board-app/
  src/
    lib/
      supabaseClient.js   -- creates the client from env vars
    App.jsx                -- ported BoardApp component (see below)
    main.jsx                -- Vite entry point
  .env                       -- gitignored, real keys
  .env.example                -- checked in, blank keys
```

`App.jsx` stays a single file, matching the prototype's existing
structure — it's already well-organized (one component, small
sub-components `ChalkRing` and `Field`, one style object). Splitting
it further is not justified by Phase 1's scope.

## Component adaptation (prototype → Supabase)

Everything visual/interactive in the prototype (tap-to-place, hold
type selector, chalk-ring rendering, list/detail views, form fields,
loading/error UI) carries over unchanged. Only the persistence calls
change:

1. **Load on mount** — replace the two `window.storage.get` calls
   with: fetch the first `boards` row (insert one if none exists), then
   `select * from problems where board_id = board.id order by
   created_at desc`.
2. **Photo upload** — keep the existing canvas-resize step, but have
   it produce a `Blob` (via `canvas.toBlob`) instead of a base64 data
   URL. Upload the blob to the `board-photos` storage bucket at path
   `${board.id}.jpg` with `upsert: true` (so re-uploading replaces the
   old photo), read back the public URL, and `update` `boards.photo_url`
   with it.
3. **Save problem** — replace the manual `Date.now()`-based id and
   `persistProblems` array rewrite with a single `insert` into
   `problems` (`board_id, name, grade, setter, notes, holds`), letting
   Postgres generate `id` and `created_at`. Prepend the returned row to
   local state (or refetch the list).
4. **Delete problem** — `delete from problems where id = ...`, then
   remove it from local state.
5. **Error handling** — unchanged pattern: wrap each call in try/catch
   and surface failures through the existing `setError(...)` state.

## Environment / configuration

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, read via
  `import.meta.env` in `src/lib/supabaseClient.js`.
- `.env` is gitignored; `.env.example` is checked in with blank values
  so the repo documents what's required without leaking keys.
- Same two variables get set again in the Vercel project's environment
  variable settings at deploy time.

## Testing / acceptance criteria

Local (`npm run dev`, against a real Supabase project, placeholder
image is fine):
1. Upload a board photo → it persists to Storage and renders.
2. Create a problem: pick start/hold/finish, tap the photo to place
   each, fill in name/grade/setter/notes, save → appears in the list.
3. Open the problem's detail view → holds render as chalk-rings in the
   correct positions over the photo.
4. Delete the problem → removed from list and from the `problems`
   table.
5. Refresh the browser → board photo and any remaining problems are
   still there (proves persistence, not just local React state).

Deployed (Vercel):
6. Repeat steps 1–5 against the deployed URL from a phone, and confirm
   a second device loading the same URL sees the same board/problems
   (proves it's shared state, not per-browser storage).

## External setup steps (performed by the user)

These require your own logins/credentials, so Claude Code will pause
and hand these off rather than run them:

1. **Supabase project** — create a free project at supabase.com. From
   Project Settings → API, copy the Project URL and the `anon` public
   key.
2. **Schema** — open the SQL Editor and run the `create table`
   statements from the Data Model section above.
3. **Storage bucket** — Storage → New bucket → name it `board-photos`
   → toggle **Public bucket** on (needed for `getPublicUrl` to work
   without signed URLs). This only covers reads — it does **not** allow
   uploads. Also run in the SQL Editor:
   ```sql
   create policy "Allow public read on board-photos"
   on storage.objects for select
   using (bucket_id = 'board-photos');

   create policy "Allow public insert on board-photos"
   on storage.objects for insert
   with check (bucket_id = 'board-photos');

   create policy "Allow public update on board-photos"
   on storage.objects for update
   using (bucket_id = 'board-photos')
   with check (bucket_id = 'board-photos');
   ```
   Without these, `uploadBoardPhoto` fails with "new row violates row-level
   security policy" — `storage.objects` has its own RLS independent of the
   two app tables' RLS (which are correctly disabled per the no-auth
   design above); the "Public bucket" toggle doesn't touch it. Insert +
   update are both needed because photo replacement uses `upsert: true`.
4. **Local env** — copy `.env.example` to `.env` and fill in the URL
   and anon key from step 1.
5. **GitHub repo** — create a new empty repo for this project; Claude
   Code will push to it once the app is scaffolded.
6. **Vercel** — import the GitHub repo, framework preset "Vite", add
   the same two environment variables in the Vercel project settings,
   deploy.
