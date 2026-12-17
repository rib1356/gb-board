# Setting up another board

Every board runs from this one repo. Each has its own Supabase project (its
data and photos) and its own Vercel project (its web address), and shares
nothing but the code. A push to `main` updates every board's site.

## 1. Database (Supabase)

1. Check you have a free slot: the free plan allows two active projects across
   all the organisations you own or admin.
2. Optional: create a new free organisation for it first. Photo storage (1 GB)
   and downloads (5 GB a month) are counted per organisation, so this gives
   each board its own allowance.
3. Create the project and pick the region nearest the board. Save the database
   password in your password manager.
4. **Authentication > Users > Add user**: email `tweaks@example.com`, a new
   password, and tick **Auto Confirm User**. This is the login for the area behind a
   long press on the title. Don't reuse another board's password.
5. **SQL Editor**: paste in all of [`new-board.sql`](new-board.sql) and run it.
   It either all works or changes nothing. It makes the photo bucket too.
6. Copy the project URL and the `anon` key (newer projects call it the
   **publishable** key). Never use the `service_role` or secret key: the key
   ends up in the public web page.

## 2. Website (Vercel)

1. **Add New > Project** and import this same repo again.
2. Give it its own name, which becomes its address: `<name>.vercel.app`.
3. Set **Root Directory** to `board-app`.
4. Add these environment variables, for **Production** only, so that test
   builds of a branch can't reach this board's data:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | the new project's URL |
   | `VITE_SUPABASE_ANON_KEY` | the new project's anon or publishable key |
   | `VITE_BOARD_TITLE` | the title at the top of the app, e.g. `THE CAVE`, until someone changes the board's name in Settings (up to 14 letters) |
   | `VITE_BOARD_OWNER` | the owner's name, exactly as they'll add it as a climber |
   | `VITE_INJURY_LOG` | `off` to leave out the injury log; leave this one out to keep it |
   | `VITE_BOARD_COLOUR` | the main colour it starts on: `orange`, `red`, `peach`, `sand`, `yellow`, `lime`, `sage`, `emerald`, `mint`, `teal`, `ice`, `purple`, `magenta`, `pink` or `chalk` |
   | `VITE_BOARD_BACKGROUND` | the background it starts on: `charcoal`, `black`, `slate`, `navy`, `pine`, `forest`, `moss`, `cocoa`, `wine` or `plum` |

5. Deploy. If you change a variable later, redeploy for it to take effect.

## 3. Check it

Open the new address on a phone:

1. The title is right and there are no problems listed. If you see another
   board's problems, the keys are wrong: stop and fix them.
2. Upload a board photo and add the owner as a climber.
3. Set a test problem, log a send, then delete the problem.
4. Open **Settings** from the menu and unlock the board setup with the password
   from step 1.4. The board's name, later board photos, the volumes and moving
   problems are in there. With the injury log on, signing in also adds it to the
   menu.

## Looking after it

- **New tables or columns:** run the SQL on every board's database *before*
  pushing the code that needs it, or the other sites break. Add it to
  `new-board.sql` too.
- **Pausing:** Supabase pauses a free project after a week without use. Restore
  it from the Supabase dashboard.
- **Backups:** the free plan has none. Back each board up to a private repo,
  in a folder of its own.
- **No logins:** anyone with the link can add, edit or delete problems. The login
  only hides the board setup tools and locks the injury log.
