# Admin manual — starting, stopping and switching builds

Day-to-day operator notes for the two places MyHomeBase runs. This is the
"how do I restart it" reference; first-time setup of the NAS lives in
[INSTRUCTION_SETUP_SYNOLOGY.md](INSTRUCTION_SETUP_SYNOLOGY.md).

| | Synology NAS | Windows |
|---|---|---|
| Port | 3000 | 5200 |
| Deploy with | `REBUILD_PUBLISH_NAS.bat` (SMB), or split: build with `REBUILD_FOR_NAS.bat` then copy with `COPY_TO_NAS.bat` | `REBUILD_PUBLISH.bat` |
| Launcher | `start.sh` (DSM Task Scheduler) | `START_PRD.bat` / `start_prd.sh` |
| Supervised? | Yes — restarts itself | No — nothing restarts it |

## Deploying a new build to the NAS — the steps

The short version: **one command on Windows, then wait a minute.**

```powershell
cd E:\Code\Claude_Project\MyHomeBase
.\REBUILD_PUBLISH_NAS.bat
```

That builds for aarch64, mirrors to `\\NAS_DS223\app\myhomebase`, and writes
`deploy.trigger`. The keepalive task picks the trigger up on its next run and
switches to the new build. Nothing else is required — **no SSH, no manual
restart.**

In full:

1. **Verify first.** `npm run verify` — typecheck, lint, tests, migration
   dry-run and a browser sweep. The publish does a production build but no
   testing.
2. **Publish:** `.\REBUILD_PUBLISH_NAS.bat`
3. **Wait a minute**, or force it: DSM → Task Scheduler → "MyHomeBase
   keepalive" → **Run**.
4. **Check it came back** — load the site; `app.log` in the app folder holds the
   startup output if it didn't.

### Two-step alternative: build first, copy later

`REBUILD_PUBLISH_NAS.bat` requires the NAS to be reachable during the build. When
the NAS is offline, or you want to inspect the build before shipping it, split the
work into two commands:

```powershell
.\REBUILD_FOR_NAS.bat              # builds into dist-nas\
# ... inspect, test, wait for the NAS to come up ...
.\COPY_TO_NAS.bat                  # copies dist-nas\ to the NAS
```

`REBUILD_FOR_NAS.bat` produces the same aarch64 package as the all-in-one script
(it runs `npm run publish:nas`) and drops it in `dist-nas\` by default. Pass a
path argument to change the output folder. `COPY_TO_NAS.bat` picks up from there:
it checks NAS reachability, writes `deploy.trigger`, robocopy-mirrors the build,
and prints the same post-deploy guidance.

**Migrations apply themselves.** `start.sh` runs `migrate.cjs` on a triggered
deploy, in the window after the old process stops and before the new one binds, so
a release that adds a migration needs no SSH either. A migration failure is fatal
by design — the app does not start, the keepalive task retries every minute, and
`app.log` says what broke. Run it by hand only when diagnosing such a failure:
`cd /volume1/app/myhomebase && node --env-file-if-exists=.env migrate.cjs`

Committing and pushing the source is a separate ritual — see
`/release`, which also covers the Windows target, or `manual_release.bat` for a
no-Claude version of the same mechanical steps.

### Two things that must be true first

These are one-time, from setup, and a release quietly does nothing without them:

- **`start.sh` on the NAS must be the version that understands
  `deploy.trigger`.** It is deliberately not shipped by the publish (see the last
  section), so it does not update itself. Check with
  `grep -c deploy.trigger /volume1/app/myhomebase/start.sh` — `0` means it is the
  old one, and copying a build in will change nothing. Re-copy it from the repo
  root and `chmod +x` it.

  The same applies to **any** later edit of `start.sh`, and the file has grown a
  second job: after a trigger-driven restart it runs `set-startup-message.cjs`,
  which puts "A new deployment is published on …" in front of the next person to
  reach the home screen. Check that half with
  `grep -c set-startup-message /volume1/app/myhomebase/start.sh` — `0` means
  publishes will go out silently. Nothing else breaks; the banner just never
  appears.

  And a third job: it runs `record-deployment.cjs`, which writes the row that
  About → Deployments lists. Check it with
  `grep -c record-deployment /volume1/app/myhomebase/start.sh` — `0` means
  deployments go unrecorded and that tab stays empty. Again nothing else breaks.

  **Use `COPY_NAS_START_SH.bat` at the repo root rather than copying by hand.** It
  does the `scp` *and* the `chmod +x` — the second is the part that matters, since
  DSM's boot task runs this exact path and a `start.sh` that lands without its
  executable bit stops the app coming back on the next restart. It also refuses to
  copy a CRLF file, which would fail on the NAS with a bad-interpreter error that
  names the right file and explains nothing.

  ```powershell
  .\COPY_NAS_START_SH.bat myuser        # or set $NasUser in the .ps1
  ```

  It passes `scp -O`, which forces the legacy SCP protocol: OpenSSH 9+ transfers
  over the SFTP subsystem, DSM does not enable that by default, and a plain `scp`
  authenticates fine and then dies with `subsystem request failed on channel 0` —
  which reads like a network or credentials fault and is neither. If that still
  fails the script falls back to piping the file through `ssh`, which needs no
  subsystem at all.
- **The keepalive task must be running every minute.** That interval *is* how
  long a release takes to go live.

## The NAS restarts itself, but only for two reasons

`start.sh` runs every minute from the "MyHomeBase keepalive" task. On each run it
restarts the app if — and only if:

1. **`deploy.trigger` exists** in `/volume1/app/myhomebase`. It kills the old
   PID, waits 3 seconds for port 3000 to be released, deletes the trigger, and
   starts the new build.
2. **The process is gone** — no `app.pid`, or the PID in it is dead.

Only the first of those announces a deployment. `start.sh` sets the home-screen
banner from inside the trigger branch, so a crash-restart brings the app back
without claiming a release happened.

### Copying a new build in is *not* one of those reasons

This is the thing that catches people out. Files landing on disk do not restart
anything: if the process is alive and there's no trigger, `start.sh` sees a live
PID and exits immediately. The running Node process already has `server.js`
loaded in memory, so **the NAS keeps serving the old build indefinitely** while
the new one sits on disk next to it.

- **Deployed with `REBUILD_PUBLISH_NAS.bat` or `COPY_TO_NAS.bat`?** Nothing to
  do. Both write `deploy.trigger` before the copy — so the app restarts during or
  immediately after the files land. The switch happens within a minute.
- **Hand-copied over SMB or File Station?** Create the trigger yourself: drop any
  file named `deploy.trigger` into the app folder (contents don't matter, an
  empty file is fine). The next scheduled run picks it up. No SSH needed.

To switch over **immediately** instead of waiting out the minute:
DSM → Task Scheduler → select "MyHomeBase keepalive" → Run.

### If the release adds a migration

Apply it over SSH *before* the restart, or the new build starts against the old
schema:

```sh
cd /volume1/app/myhomebase && node --env-file-if-exists=.env migrate.cjs
```

## If the app won't start after a DSM Node upgrade

Symptom, in `app.log` — a startup crash naming ABI numbers, not the deploy:

```
Error: The module '.../better_sqlite3.node' was compiled against a different
Node.js version using NODE_MODULE_VERSION 115. This version of Node.js requires
NODE_MODULE_VERSION 127.
...
MIGRATION FAILED — not starting the app
```

**Cause.** `better-sqlite3` is a native addon, and its binary is keyed to Node's ABI
rather than its version string. `scripts/publish-nas.mjs` downloads a prebuilt arm64
binary for one specific ABI, so upgrading Node in Package Center leaves the shipped
binary unloadable. Nothing is wrong with the database or the build — the app never gets
far enough to open anything. `start.sh` treats a failed migration as fatal by design, so
it will keep retrying every minute and logging the same error.

**Fix.** Ask the NAS which ABI it wants, then republish for it:

```bash
node -p process.versions.modules      # on the NAS, over SSH. NOT `node -v`.
```

| DSM Node | ABI |
|----------|-----|
| v18      | 108 |
| v20      | 115 |
| v22      | 127 |
| v24      | 137 |
| v26      | 147 |  ← the NAS since 2026-12-05

```powershell
# If the answer differs from the default in publish-nas.mjs:
$env:NAS_NODE_ABI = "147"
.\REBUILD_PUBLISH_NAS.bat
```

The publish prints which ABI it built for, and re-states this fix, so a mismatch is
visible on Windows rather than only on the NAS.

**A new Node can also need a newer `better-sqlite3`.** Each release only carries
prebuilds for the ABIs that existed when it was cut — the publish fails with "Could not
fetch the prebuild" if there is none. Check
`https://github.com/WiseLibs/better-sqlite3/releases/download/v<ver>/better-sqlite3-v<ver>-node-v<abi>-linux-arm64.tar.gz`
and bump the exact pin (and its `allowScripts` key) in `package.json` if needed. Node 26
needed 12.10 or later; 12.9.0 has no ABI 147 build.

**No data is at risk.** `migrate.cjs` takes a timestamped backup before it touches
anything, and it failed before opening the database — so the `.bak-*` files this created
are just copies of the current, unmigrated database. Once the ABI matches, the pending
migrations apply on the next restart as normal.

## Stopping the app

**On the NAS**, prefer the trigger over killing the process. `deploy.trigger`
routes through `start.sh`'s own stop-then-start, which includes the 3-second port
release; killing the process by hand just leaves the keepalive task to restart it
whenever it next runs.

To actually keep it **down**, disable the "MyHomeBase keepalive" task first
(DSM → Task Scheduler → uncheck it) — otherwise it's back inside a minute. Then:

```sh
cd /volume1/app/myhomebase
kill "$(cat app.pid)" && rm -f app.pid
```

Re-enable the task to bring it back.

**On Windows** there's no supervisor, so the app stays down once stopped — and
you rarely need to stop it deliberately, because both launchers free the port
before binding: `START_PRD.bat` does a `netstat` + `taskkill` sweep, and
`start_prd.sh` tries `fuser`/`lsof`/`ss`/`netstat` in turn. Just re-run the
launcher after a deploy. To stop it outright, Ctrl-C the console window, or:

```
netstat -aon | findstr ":5200 " | findstr LISTENING
taskkill /F /PID <pid>
```

## Scripts you can run without Claude

These exist to keep routine work out of a Claude session — the gates, the release
mechanics and a file copy are all deterministic, and streaming their output
through a model costs tokens for nothing. The first three are `.bat` wrappers over
`.ps1` scripts; `full_test` and `manual_release` wrap scripts in `scripts/` and
pick `pwsh` with a fallback to `powershell`, while `COPY_NAS_START_SH` keeps its
`.ps1` beside the `.bat` at the repo root. `REBUILD_FOR_NAS` and `COPY_TO_NAS`
are standalone `.bat` files with no PowerShell counterpart.

| File | What it does |
|---|---|
| `full_test.bat` → `scripts/full-test.ps1` | Every quality gate from `/verify`, in the same order |
| `manual_release.bat` → `scripts/manual-release.ps1` | The mechanical steps of `/release` — backup, changelog, commit, push |
| `COPY_NAS_START_SH.bat` → `COPY_NAS_START_SH.ps1` | Copies `start.sh` to the NAS and `chmod +x` it — the one file a publish never ships |
| `REBUILD_FOR_NAS.bat` | Build-only half of `REBUILD_PUBLISH_NAS.bat` — produces the aarch64 package locally in `dist-nas\` |
| `COPY_TO_NAS.bat` | Copy-only half — mirrors a local `dist-nas\` build to the NAS, writes `deploy.trigger` |

Two more scripts — `create_user.bat` and `update_password.bat` — manage accounts
rather than builds; they have their own section below.

### `full_test.bat` — the whole quality gate

Runs the stages from `.claude/commands/verify.md`: clear `.next` → typecheck →
lint → library boundary → unit tests → migration dry-run → Playwright sweep.

Unlike `npm run verify`, **a failing stage does not stop the ones after it**, so
one run reports every problem instead of just the first. Full transcripts land in
`.verify/logs/`, and the summary prints the first few error lines per failure so
the cause is visible without opening a log. Exit code is 0 only if every stage
that ran passed.

```powershell
.\full_test.bat                  # everything
.\full_test.bat -SkipE2e         # skip the browser sweep (the slow stage)
.\full_test.bat -StopOnFirst     # classic fail-fast, like `npm run verify`
```

### `manual_release.bat` — release without a Claude session

The five mechanical steps of `/release`: confirm the publish → back up the
production database → stamp `CHANGE_HISTORY.md` → ship that file to the deployed
app → commit and push. Prints a pass/fail summary; exit code 0 only if every step
passed.

```powershell
.\manual_release.bat                    # NAS (default)
.\manual_release.bat -Target Windows    # or -Target Both
.\manual_release.bat -DryRun            # print every action, change nothing
.\manual_release.bat -NoPush            # commit but don't push
.\manual_release.bat -Yes               # no confirmation prompts
```

**It never publishes.** Step 1 stops and asks you to run
`REBUILD_PUBLISH_NAS.bat` yourself, then waits for confirmation — same as
`/release`, and for the same reason: the publish is a manual step outside this
repo, and the NAS serves the old build until it restarts.

Two things it does that are easy to get wrong by hand:

- **The backup copies `-wal` and `-shm`, not just the `.db`.** The app runs in
  WAL mode, so committed rows can still be in the WAL and not yet in the `.db` —
  a `.db`-only copy of a running server can miss the newest writes. It reads the
  NAS data folder over SMB (`\\NAS_DS223\app\myhomebase\data`), so no SSH is
  needed. A failed backup aborts before anything is committed.
- **The changelog is shipped *after* it's stamped.** The publish in step 1
  happens before the stamp in step 3, so the deployed copy is one entry stale;
  step 4 copies the single file over. The About page reads it from the running
  app's working directory.

**What it deliberately doesn't do:** write a real changelog entry. It inserts a
placeholder — `## <date> - Manual release` — and nothing else. That's the right
trade for a dependency bump or a config tweak, and the wrong one for a release
worth describing: the *why* behind a change isn't recoverable from the diff
later. Use `/release` when the release deserves a written entry. It also doesn't
run any gates — run `full_test.bat` first.

## Managing user accounts

The app has the proper tool for this: **Admin → User Management** creates
accounts, resets passwords and grants module access, inside the running app and
against whatever database that app is using. Use it for anything on a live
install. The two scripts below cover what it can't — a freshly migrated
development database with no account in it yet, and a dev password you've
forgotten and so can't sign in to change.

| File | What it does |
|---|---|
| `create_user.bat` | Prompts for username, full name and role, then a password; creates the account |
| `update_password.bat` | Prompts for a username and a new password, typed twice; replaces that account's password |

Both are thin wrappers over the `create-user` and `set-password` CLI commands,
which do the real work in `src/lib/user` — the same functions the admin screen
calls. The password is read without echoing to the screen, and anything under 8
characters is refused before the CLI is invoked, matching the minimum the app
itself enforces. `update_password.bat` asks for the new password twice and
compares the two, because a typo in a field you can't see would otherwise lock
the account out.

```
.\create_user.bat                 # prompts, using .env.dev
.\update_password.bat             # same
.\update_password.bat .env        # or name a different env file
```

**Which database they write to is the thing to get right.** They load an env file
from the repo root — `.env.dev` by default, or whichever file you name as the
first argument — and then act on whatever `MYHOMEBASE_DB` that file sets, exactly
as `START_DEV.bat` does. With `MYHOMEBASE_DB` unset they fall back to
`.\data\myhomebase.db`, the stale local copy. Each run prints the database it is
about to use before it prompts for anything; read that line before you answer.

**Neither can be run on the NAS.** A publish ships `migrate.cjs` and three other
bundles, not the CLI, so there is no `set-password` there to run. Pointing
`MYHOMEBASE_DB` at the NAS data folder over SMB is not the workaround: the app
holds that database open in WAL mode, and writing to it from a second machine
while the server is running risks exactly the corruption the backup rules in this
manual exist to prevent. Use Admin → User Management instead.

Exit codes, should you want to script them: 0 success, 1 bad input, 2 means the
username already exists (`create_user.bat`) or doesn't exist
(`update_password.bat`).

### Public sign-up is off by default

**Admin → Configuration → Application → Public sign-up** decides whether a stranger
can make an account (migration 0190, setting `allow_public_signup`). It is **off** on
a fresh install, after "Reset to Default", and on the NAS from the release that
shipped it. Off means:

- The sign-in page has no "Create account" button, and `/login/register` sends you
  back to sign-in. The register action refuses on its own too, so hiding the page
  is not the protection.
- The hidden admin-secret sign-up (`ADMIN_SIGNUP_SECRET`) is closed as well.
- A Google address that isn't linked to a user is refused ("There's no account for
  this Google address") instead of getting a new account. Link it first in User
  Management. Already-linked Google accounts sign in as before.

Existing accounts sign in normally either way. Accounts made in User Management or
with `create_user.bat` are never affected.

### Locked out of the NAS: the admin-recovery override

If nobody can sign in as an admin on the NAS (the password is lost), the scripts
above can't help, because they can't run there. With public sign-up off, the
register form is closed too. Use the `.env` override instead:

1. In the NAS `.env` (`/volume1/app/myhomebase/.env`), make sure both lines are set:
   ```
   ADMIN_SIGNUP_SECRET=<a long random value>
   OVERRIDE_TO_ALLOW_SIGNUP_ADMIN_ONLY=TRUE
   ```
2. Restart the app (see *Stopping the app*). The variable is read only at startup.
3. Browse to `/login/register` and type it in; the sign-in page doesn't show the
   button in this mode. The form says **Admin recovery**. Create a new account,
   entering the secret in **Admin secret key**. It's created as an admin.
4. Sign in with it and reset the old admin's password in User Management.
5. **Remove the `OVERRIDE_TO_ALLOW_SIGNUP_ADMIN_ONLY` line and restart again.**
   Until you do, anyone who can reach the site can make an admin by guessing
   the secret.

While the override is on:
- Only an admin signup with the correct secret is accepted. A plain signup is
  refused, a wrong secret is refused, and an unknown Google account is still
  refused.
- Nothing is written to the database. The Public sign-up switch in Admin keeps its
  own value, and removing the line closes the form again. If the switch itself is
  on, the override changes nothing.
- Only `TRUE` (any case) turns it on. Anything else, or a missing line, means off.
- Without `ADMIN_SIGNUP_SECRET` the override can't create anything, because every
  secret is rejected.

## What a publish never overwrites

Both batch files mirror with robocopy `/MIR`, which deletes files that vanished
from the build — except anything matched by `/XD` or `/XF`. Those exclusions are
what keeps a release from destroying live state:

- `data\` — the production database
- `.env` — secrets
- NAS only: `start.sh`, `app.log`, `app.pid`, `deploy.trigger`

`start.sh` is deliberately *not* shipped by the publish. It's created once on the
NAS by hand, so a republish can't clobber the file the boot task runs or strip
its `+x` bit. If `REBUILD_PUBLISH_NAS.bat` warns that there's no `start.sh` in
the destination, see Part 6 of the setup instructions.

The cost of that safety is that a change to `start.sh` has to be copied across
deliberately — `COPY_NAS_START_SH.bat` does it, including the `chmod +x`. Run it
whenever the repo's `start.sh` changes, and remember the two-way check above: the
publish cannot tell you the NAS copy is out of date, because it never looks at it.
