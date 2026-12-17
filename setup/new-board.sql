-- Sets up an empty Supabase project for a new board. Paste the whole file into
-- the SQL Editor and run it once. It's one transaction: if any line fails,
-- nothing is left behind, so fix the problem and run it again.
--
-- First create the Tweaks user (Authentication > Users > Add user):
-- tweaks@example.com, with a password and "Auto Confirm User" ticked.
--
-- When the app needs a new table or column, add it here as well as running it
-- on the boards that already exist.

begin;

do $$
begin
  if not exists (select 1 from auth.users where email = 'tweaks@example.com') then
    raise exception 'Create the tweaks@example.com user in Authentication first';
  end if;
end $$;

-- The board and its problems -------------------------------------------------

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  name text default 'Home Board',
  photo_url text,
  warmup jsonb not null default '[]',
  volumes jsonb not null default '[]',
  alignments jsonb not null default '[]',
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table public.climbers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now()
);

create table public.problems (
  id uuid primary key default gen_random_uuid(),
  board_id uuid references public.boards(id) on delete cascade,
  name text not null,
  grade text,
  setter text,
  notes text,
  holds jsonb not null,
  rating smallint check (rating between 1 and 5),
  photo_url text,
  mask_url text,
  moved_from jsonb,
  send_count integer not null default 0,   -- kept by the ticks trigger below
  last_sent_on date,                       -- kept by the ticks trigger below
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table public.ticks (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  sent_on date not null,
  sent_by text,
  flash boolean not null default false,
  notes text not null default '',
  created_at timestamptz default now()
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  climber text not null,
  grade text check (grade ~ '^V([0-9]|1[0-8])$'),
  stars smallint check (stars between 1 and 5),
  feel text check (feel in ('soft', 'hard')),
  created_at timestamptz not null default now(),
  unique (problem_id, climber),
  check (grade is not null or stars is not null),
  constraint votes_feel_needs_grade check (feel is null or grade is not null)
);

create table public.project_sessions (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  climber text not null,
  worked_on date not null,
  created_at timestamptz not null default now(),
  unique (problem_id, climber, worked_on)
);

create table public.warmup_sessions (
  id uuid primary key default gen_random_uuid(),
  board_id uuid references public.boards(id) on delete cascade,
  done_on date not null default current_date,
  climbed_by text,
  feel text check (feel in ('heavy', 'normal', 'strong')),
  problem_ids uuid[] not null,
  sent_ids uuid[] not null,
  notes text,
  created_at timestamptz default now()
);

create table public.holds (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  photo_url text not null,
  outline jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.holds (board_id, photo_url);

-- Keeps each problem's send count and last send up to date.
create function public.ticks_sync_problem_stats() returns trigger
language plpgsql as $$
begin
  update problems set
    send_count = (select count(*) from ticks where problem_id = coalesce(new.problem_id, old.problem_id)),
    last_sent_on = (select max(sent_on) from ticks where problem_id = coalesce(new.problem_id, old.problem_id))
  where id = coalesce(new.problem_id, old.problem_id);
  return null;
end;
$$;

create trigger ticks_after_change
after insert or delete on public.ticks
for each row execute function public.ticks_sync_problem_stats();

-- No logins: anyone with the link can read and change the board. Adding real
-- logins later means swapping these "Allow all access" policies for tighter ones.
do $$
declare t text;
begin
  foreach t in array array['boards', 'climbers', 'problems', 'ticks', 'votes', 'project_sessions', 'warmup_sessions', 'holds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Allow all access" on public.%I for all using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated, service_role', t);
  end loop;
end $$;

-- Photos --------------------------------------------------------------------

-- Every upload is a new file that's never overwritten, so there's no update policy.
insert into storage.buckets (id, name, public) values ('board-photos', 'board-photos', true);

create policy "Allow public read on board-photos"
on storage.objects for select using (bucket_id = 'board-photos');

create policy "Allow public insert on board-photos"
on storage.objects for insert with check (bucket_id = 'board-photos');

-- The private injury log, for the Tweaks user only ----------------------------
-- Made even where VITE_INJURY_LOG is off, so every board's database is the same.

create table public.injuries (
  id uuid primary key default gen_random_uuid(),
  side text not null check (side in ('left', 'right', 'none')),
  area text not null check (area in ('finger', 'wrist', 'elbow', 'shoulder', 'back', 'knee', 'other')),
  finger text check (finger in ('thumb', 'index', 'middle', 'ring', 'little')),
  area_other text,
  what text,
  symptoms text,
  started_on date,
  started_roughly boolean not null default false,
  how_it_happened text,
  closed_on date,
  created_at timestamptz not null default now(),
  check ((area = 'finger') = (finger is not null)),
  check ((area = 'other') = (area_other is not null))
);

create table public.injury_checkins (
  id uuid primary key default gen_random_uuid(),
  injury_id uuid not null references public.injuries(id) on delete cascade,
  checked_on date not null,
  pain_low numeric(3,1) not null check (pain_low between 0 and 10 and pain_low * 2 = round(pain_low * 2)),
  pain_high numeric(3,1) not null check (pain_high between pain_low and 10 and pain_high * 2 = round(pain_high * 2)),
  pain_peak numeric(3,1) check (pain_peak between pain_high and 10 and pain_peak * 2 = round(pain_peak * 2)),
  activities text[] not null default '{}'
    check (activities <@ array['board', 'indoor', 'outside', 'fingerboard', 'rest', 'taped']),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.injury_checkins (injury_id, checked_on);

revoke all on public.injuries, public.injury_checkins from anon, authenticated;
grant select, insert, update, delete on public.injuries, public.injury_checkins to authenticated, service_role;

do $$
declare
  t text;
  tweaks_user uuid := (select id from auth.users where email = 'tweaks@example.com');
begin
  foreach t in array array['injuries', 'injury_checkins'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Tweaks user only" on public.%I for all to authenticated using (auth.uid() = %L) with check (auth.uid() = %L)', t, tweaks_user, tweaks_user);
  end loop;
end $$;

commit;
