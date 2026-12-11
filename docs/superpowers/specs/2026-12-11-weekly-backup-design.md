# Weekly backup — design

Approved by Rob on 2026-12-11. A short design: the conversation settled every
choice below.

## Why

The app holds three months of the crew's climbing that exists nowhere else:
104 problems with their holds, 364 sends with notes, 55 grade votes, project
sessions, warm-ups, and Rob's injury log. Supabase's free plan keeps **no
backups**, and even its paid backups leave out Storage files and only reach back
7 days. Losing it would be, in Rob's words, devastating.

## Goals

- An automatic copy of **everything in the database** — every table, including
  the injury log, plus the table definitions so it can be rebuilt from nothing.
- Every past copy kept, so a mistake found weeks later can still be undone.
- Readable copies anyone can look at on a phone: problems, sends, votes.
- Proof that a copy actually restores, not just that it was written.
- Rob hears about it when a run fails.

## Non-goals

- **Photos and hold outlines.** Rob keeps the wall photos on his phone, and
  re-saving a problem redraws its outline; the holds themselves are in the
  database.
- An in-app download button (option B), and Supabase Pro (option C).
- Restoring automatically. Restore is a script Rob runs by hand if it's ever
  needed.

## Anti-goals

- Backup files, or the database password, ever reaching the app's repo:
  `rib1356/gb-board` is **public**, and the injury log is private.

## Approaches considered

- **A. Scheduled backup to a private GitHub repo — picked.** Runs itself, keeps
  every version in git history, costs nothing.
- B. Download button in the app — only as fresh as the last tap.
- C. Supabase Pro ($25/month) — 7 days of history, no Storage files, restore
  rolls the whole database back.

## Design

- **Where:** a new private repo, `rib1356/gb-board-backups`, holding both the
  job and its output. Nothing goes in the app's repo except this doc and its
  plan.
- **When:** weekly, early Monday morning (UTC), plus a "run now" button.
  Weekly over fortnightly: same cost, loses at most a week.
- **What each run writes** (committed only when something changed):
  - the full database: roles, schema and data, via `supabase db dump`;
  - CSVs of problems, sends and votes, with readable names rather than ids.
- **Restore check:** each run restores the fresh copy into a throwaway Postgres
  inside the job and checks every table's row count matches the live database.
  A mismatch fails the run.
- **Failure:** a failed run emails Rob (GitHub's default for scheduled jobs).
- **Restore:** a documented script in the backup repo that loads a chosen
  week's copy into an empty Supabase project.
- **Secret:** the database connection string is stored as a GitHub secret on
  the private repo. Rob pastes it in himself; Claude never handles it. It must
  be Supabase's **Session pooler** string, because GitHub's runners can't reach
  the direct (IPv6-only) address.

## Left to the builder

CSV column choices, the exact dump flags, the Postgres image for the restore
check, and the README wording.
