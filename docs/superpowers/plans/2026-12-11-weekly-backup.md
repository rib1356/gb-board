# Weekly Backup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A weekly GitHub Actions job in a new private repo that dumps the whole Supabase database, writes readable CSVs, proves the dump restores, and commits the result.

**Architecture:** Four small shell scripts (dump, restore, counts, csv), each taking a database URL, are shared by two workflows. `selftest.yml` runs them against a local Supabase database seeded from a fixture, so everything is tested without the real password. `backup.yml` runs them against the live database through the `SUPABASE_DB_URL` secret, restores into a local Supabase database, compares row counts, and commits.

**Tech Stack:** GitHub Actions (ubuntu-latest), Supabase CLI (`supabase/setup-cli@v1`, `supabase db dump`, `supabase db start`, `supabase db reset`), `psql` from the `postgres:17` Docker image, bash.

**Spec:** `docs/superpowers/specs/2026-12-11-weekly-backup-design.md`

## Global Constraints

- Repo: `rib1356/gb-board-backups`, **private**. Local clone: `/Users/roblatticetraining/projects/gb-board-backups`. Nothing from it goes in `rib1356/gb-board`, which is public.
- Secret name: `SUPABASE_DB_URL`. Rob sets it himself; it must be Supabase's **Session pooler** string (runners have no IPv6). Claude never reads, prints or sets it.
- Schedule: `cron: '0 3 * * 1'` (Monday 03:00 UTC), plus `workflow_dispatch`.
- Backed up: every table, injury tables included. Not backed up: Storage files (photos, hold outlines).
- Output paths in the repo: `db/roles.sql`, `db/schema.sql`, `db/data.sql`, `csv/problems.csv`, `csv/sends.csv`, `csv/votes.csv`.
- Dump and restore follow Supabase's documented commands: `supabase db dump --db-url URL -f roles.sql --role-only`, `-f schema.sql`, `-f data.sql --use-copy --data-only`. Restore with `psql --single-transaction --variable ON_ERROR_STOP=1 --file roles.sql --file schema.sql --command 'SET session_replication_role = replica' --file data.sql`.
- First ascent = the problem's earliest send by `sent_on`, then `created_at`; if that send has no `sent_by`, nobody gets it (matches `firstAscents` in `board-app/src/lib/boardStats.js`).
- No local Postgres or Docker on Rob's Mac: every verification runs in Actions (`gh workflow run` / `gh run watch`).

## Review Focus

1. Notes containing commas, double quotes or line breaks — the CSVs must stay valid and round-trip. Pinned by the fixture in Task 2.
2. Sends logged before climber names existed (`sent_by` null) — they stay in `sends.csv` with an empty climber, and an unnamed earliest send means no FA. Pinned in Task 2.
3. Soft-deleted problems — kept in the dump and in `problems.csv`, with `deleted_on` filled. Pinned in Task 2.
4. A week where nothing changed — no empty commit, run still green. Pinned in Task 3.
5. Tables with row-level security on (the injury tables) — included in the dump and the count check. Pinned by the fixture in Task 1.

---

### Task 1: Private repo, scripts and the round-trip self-test

**Files:**
- Create: `scripts/psql.sh`, `scripts/dump.sh`, `scripts/restore.sh`, `scripts/counts.sh`
- Create: `test/fixture.sql`, `.github/workflows/selftest.yml`, `.gitignore` (ignores `supabase/.temp`, `out/`)

**Interfaces:**
- Produces:
  - `scripts/psql.sh ARGS...`: runs `psql ARGS...` from `postgres:17` with `--network host`, the repo mounted at its own path as working dir.
  - `scripts/dump.sh DB_URL OUT_DIR`: writes `OUT_DIR/roles.sql`, `OUT_DIR/schema.sql`, `OUT_DIR/data.sql`.
  - `scripts/restore.sh DB_URL DUMP_DIR`: loads those three files with the documented command; exits non-zero on any error.
  - `scripts/counts.sh DB_URL`: prints one `table|count` line per base table in `public`, sorted by table name (built with `\gexec` over `information_schema.tables`).
  - Local database URL used by both workflows: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`, started with `supabase init` then `supabase db start`.

- [ ] **Step 1: Create the private repo and clone it** (Rob approved this on 2026-12-11)

Run: `gh repo create rib1356/gb-board-backups --private --description "Weekly backups of THE BOARD" --clone` from `/Users/roblatticetraining/projects`
Expected: repo created; `gh repo view rib1356/gb-board-backups --json visibility` prints `PRIVATE`.

- [ ] **Step 2: Write the fixture and the failing self-test**

`test/fixture.sql` creates the app's crew tables with their live columns (problems, ticks, votes, project_sessions, warmup_sessions, climbers, boards) plus `injuries` with `enable row level security` and one policy, grants select to `anon`, and inserts:
- climbers Ana, Ben; one board;
- problem **Crimp City** (V4): Ben sent 2026-09-08, Ana sent 2026-09-10, Ana's created first;
- problem **Ghost Line** (no grade): earliest send 2026-09-01 with `sent_by` null, then Ana 2026-09-02;
- problem **Old Line** with `deleted_at` 2026-10-01 and one send by Ben;
- problem **Untouched**, never sent;
- on Ana's Crimp City send, the note `Heel hook, then "the slap"` + a line break + `again` (5 sends in all);
- two votes on Crimp City: Ana V4 stars 3 feel `hard`; Ben V5 stars 2;
- one injury row.

`selftest.yml` (on push and `workflow_dispatch`): install the CLI, `supabase init`, `supabase db start`, load the fixture with `scripts/psql.sh`, save `scripts/counts.sh` output as `out/before.txt`, `scripts/dump.sh` into `out/dump`, `supabase db reset`, `scripts/restore.sh` from `out/dump`, save counts as `out/after.txt`, `diff out/before.txt out/after.txt`, and also assert `out/before.txt` contains `injuries|1` and `ticks|5`.

- [ ] **Step 3: Push and watch it fail**

Run: `git push`, then `gh run watch --exit-status`
Expected: FAIL at the first script call, because the scripts don't exist yet.

- [ ] **Step 4: Write the four scripts** to the interfaces above. `set -euo pipefail` in each; `dump.sh` and `restore.sh` print which file they're on.

- [ ] **Step 5: Push and watch it pass**

Run: `git push`, then `gh run watch --exit-status`
Expected: PASS; the log shows identical before/after counts.

- [ ] **Step 6: Commit** (each push above follows a commit, `feat: …`/`test: …`)

### Task 2: Readable CSVs

**Files:**
- Create: `scripts/csv.sql`, `scripts/csv.sh`, `test/expected/problems.csv`, `test/expected/sends.csv`, `test/expected/votes.csv`
- Modify: `.github/workflows/selftest.yml`

**Interfaces:**
- Consumes: `scripts/psql.sh`, the fixture and local database from Task 1.
- Produces: `scripts/csv.sh DB_URL OUT_DIR` writes the three CSVs via `\copy (…) to … csv header`:
  - `problems.csv`: `name,grade,setter,set_on,deleted_on,sends,first_ascent_by,first_ascent_on,avg_stars,notes,id` — ordered by `set_on`, then name; `avg_stars` is the mean of `votes.stars` to one decimal, empty when none.
  - `sends.csv`: `sent_on,problem,climber,flash,notes,problem_id,id` — every tick (left join, so a send whose problem is gone still appears), ordered by `sent_on`, `created_at`.
  - `votes.csv`: `problem,climber,grade,feel,stars,voted_on,problem_id` — ordered by problem name, then climber.

- [ ] **Step 1: Write the expected CSVs** for the Task 1 fixture by hand. They must show: Crimp City FA `Ben,2026-09-08` and `avg_stars` `2.5`; Ghost Line with empty FA; Old Line with `deleted_on` `2026-10-01`; Untouched with `sends` `0`; the quoted, multi-line note intact; the null-climber send present with an empty climber.

- [ ] **Step 2: Add to `selftest.yml`** after loading the fixture: run `scripts/csv.sh` into `out/csv`, then `diff` each file against `test/expected/`.

- [ ] **Step 3: Push and watch it fail** — Expected: FAIL, `csv.sh` missing.

- [ ] **Step 4: Write `csv.sql` and `csv.sh`.**

- [ ] **Step 5: Push and watch it pass** — Expected: PASS, no diff output.

### Task 3: The weekly backup workflow and README

**Files:**
- Create: `.github/workflows/backup.yml`, `README.md`

**Interfaces:**
- Consumes: all four scripts, `scripts/csv.sh`.

`backup.yml`: `on: schedule (0 3 * * 1)` and `workflow_dispatch`; `permissions: contents: write`; `concurrency: backup`. Steps:
1. Fail fast with `SUPABASE_DB_URL secret is not set — see README` when the secret is empty.
2. Install the CLI; `supabase init`; read the live major version (`SHOW server_version_num` via `scripts/psql.sh`) and set `major_version` in `supabase/config.toml`; `supabase db start`.
3. `scripts/dump.sh "$SUPABASE_DB_URL" db`; `scripts/csv.sh "$SUPABASE_DB_URL" csv`.
4. Restore check: `scripts/restore.sh` into the local database, then `diff <(scripts/counts.sh live) <(scripts/counts.sh local)`; on mismatch print both and fail.
5. `git add db csv`; commit `Backup YYYY-MM-DD` as `github-actions[bot]` only if `git diff --cached --quiet` fails; push.

`README.md`: what's in it and what isn't (photos, outlines); how to set the secret (Supabase dashboard → Connect → **Session pooler** string, then `gh secret set SUPABASE_DB_URL --repo rib1356/gb-board-backups` and paste); how to run now (`gh workflow run backup.yml`); how to restore a past week (`git checkout <commit> -- db`, create an empty Supabase project, `scripts/restore.sh "<its session pooler URL>" db`, then re-upload the wall photo and point the app at the new project).

- [ ] **Step 1: Push `backup.yml` and run it with no secret set**

Run: `gh workflow run backup.yml`, then `gh run watch --exit-status`
Expected: FAIL at step 1 with `SUPABASE_DB_URL secret is not set — see README`.

- [ ] **Step 2: Add the no-change case to the self-test**: run the commit step's logic twice on the fixture output in a scratch git repo inside the job; assert the second run makes no commit.

- [ ] **Step 3: Push and watch the self-test pass.**

- [ ] **Step 4: Write README.md, commit and push.**

### Task 4: First real run (after Rob sets the secret)

- [ ] **Step 1: Rob sets `SUPABASE_DB_URL`** with the README's command, from his own terminal.

- [ ] **Step 2: Run the backup**

Run: `gh workflow run backup.yml --repo rib1356/gb-board-backups`, then `gh run watch --exit-status`
Expected: PASS; the restore check prints matching counts for every table (including `injuries` and `injury_checkins`); a `Backup 2026-…` commit appears.

- [ ] **Step 3: Spot-check the output**: `csv/problems.csv` has 104 rows and `csv/sends.csv` has at least 364; the open-in-browser view on GitHub renders them as tables.

- [ ] **Step 4: Run it again** — Expected: PASS and no new commit if the live data didn't change in between (or a commit containing only real changes).
