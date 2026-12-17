# Worktrees

Parallel sessions each work in their own worktree under `C:/dev/cotizador-worktrees/`, next to the main checkout `C:/dev/cotizador`. This page says how to create one and how to remove it when its pull request has merged.

## Create a worktree

From the main checkout:

```bash
git fetch origin
git worktree add ../cotizador-worktrees/<name> -b <branch> origin/main
cd ../cotizador-worktrees/<name>
bun install --frozen-lockfile
```

Open the agent session from the worktree folder, not from the main checkout.

The agent sessions query a CodeGraph index in `.codegraph/` (gitignored). A new worktree and every branch checkout, merge, commit, and rebase run `scripts/dev/codegraph-refresh.sh` in the background: it runs `codegraph init -y` only when the worktree has no `.codegraph/codegraph.db`, and otherwise does nothing. Git does not wait for it. The CodeGraph server of the agent session (`codegraph serve --mcp`) keeps the index current with its file watcher, and catches up on changes made while it was stopped when it starts. It does not build an index, so a session opened in a new worktree before the first index is built starts without live sync; restart the session. On a machine without `codegraph` on `PATH`, such as CI, the script does nothing. The package `@zhalker/gentle-shell-codegraph-subagents` could replace these hooks once it stops editing agent files on a bundled Gentle Shell install (zhalker/gentle-shell-codegraph-subagents#28); remove them when it is adopted here (#78).

A new worktree has no local environment files: they are gitignored, and agents may not read or write them. When the worktree needs them to run an app, the maintainer starts the worktree's stack with `bun run db:start` and then runs `bun run worktree:env` in the worktree. It writes `.env.local` in `apps/admin` and `apps/mobile` with the variables that the `.env.example` next to it lists, in the same order:

- every name that ends in `SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY` gets this worktree's stack URL or publishable key;
- every other name gets its value from the same file in the main checkout. When that file or the variable is missing, the variable stays empty, and the command names it.

The command prints which files it wrote and which variables it left empty, never a value. It refuses, and writes nothing, when the stack is not running, when `supabase status` does not answer within 60 seconds (Docker is usually not running then), when an app has no `.env.example`, or when an app already has `.env.local`. Add `--force` to replace the existing files. The new file keeps only the names in `.env.example`, so `--force` names each variable it drops from a replaced file, in the main checkout too, but never its value. The command writes each file next to its target and only then renames it into place, so a failed write changes no file. If a rename fails, it names the files it already replaced. On a physical phone, replace `127.0.0.1` in the mobile app's `.env.local` with your computer's LAN address.

A generated `.env.local` differs from the main checkout's, so `bun run worktree:clean` lists it as at risk when it removes the worktree. `bun run worktree:env` can write it again at any time, so delete it before you run `worktree:clean`, or add `--discard-ignored`.

Each worktree runs its own local Supabase stack. The stack mode in `supabase/config.jsonc` gives every worktree and branch its own ports and data, so several worktrees can run `bun run db:start` at once. Each running stack takes about 2 GB of memory, and a busy machine makes native review START time out. A session that starts a stack stops it with `bun run db:stop` when its task ends, from the same folder and branch. A classic stack needs `SUPABASE_EXPERIMENTAL_STACK=0 supabase stop` instead. Nothing else stops the stack of the main checkout, which `worktree:clean` never removes. The weekly routine lists the running and stale stacks of this repository ([`maintenance.md`](maintenance.md)).

The ports are assigned on a stack's first start and stay the same for that worktree and branch. Switching branches in a worktree starts another stack, with other ports and empty data, so run `bun run worktree:env --force` again after you switch branches or recreate a stack. To see the values without writing a file, run `bun run db:env` with the stack running. It prints one block per app with the Supabase URL and publishable key, which you can paste into that app's local environment file. It never prints the secret key. Like `worktree:env`, it fails when `supabase status` does not answer within 60 seconds.

The CLI pins the image of every local service in `supabase/supabase.lock`, which is committed so every worktree and CI run the same versions. If a newer CLI cannot read a stack it saved before, destroy that stack and start it again. Destroying a stack deletes its local data. `bun run db:reset` rebuilds only what the migrations create, and rows you added by hand are lost, so save any local data you need first. Then run `supabase stack destroy --yes` from the worktree and `bun run db:start`. If stack mode itself fails, run `export SUPABASE_EXPERIMENTAL_STACK=0` in the terminal before any `db:` command: the classic stack then runs on the CLI's default ports (543xx), one worktree at a time. Stop any other project's classic stack on those ports first. Keep the variable for every command of that session, because a command without it goes back to stack mode, and the two keep separate data. `bun run db:env` and `bun run worktree:env` work only in stack mode, and refuse with `SUPABASE_EXPERIMENTAL_STACK=0` before they run the CLI; with the classic stack, `supabase status` prints the URL and keys. Run `unset SUPABASE_EXPERIMENTAL_STACK` to return to stack mode.

`bun run worktree:clean` destroys the stacks of a worktree when it removes the worktree ([below](#remove-a-worktree)). A worktree that stays keeps a stack for every branch it had checked out, and `bun run worktree:clean --stale-stacks` destroys those ([below](#destroy-stale-stacks)). Do not run `supabase stack prune`, because it destroys the stacks whose folder no longer exists for every project on the machine, not only this one.

## Remove a worktree

From the main checkout, never from inside the worktree:

```bash
bun run worktree:clean <name>        # prints the plan, changes nothing
bun run worktree:clean <name> --yes  # runs it
```

`<name>` is the folder name under `cotizador-worktrees/`, or a path to it. The command fetches `origin`, removes the worktree folder, prunes its registration, and deletes the local branch with `git branch -D` only after checking that the branch is merged into `origin/main`. It does not use `git branch -d`, which also compares with the branch's upstream, and the upstream can lag behind a merged branch. An unmerged branch is kept with a warning, so its commits stay reachable.

Before it moves the worktree, the command destroys every Supabase stack whose project root is the worktree, one for each branch used there, with `supabase stack destroy --stack <id> --yes`. It finds them with `supabase stack list --output-format json`, and asks `docker ps` which ones run. The plan lists each stack with its branch and whether it runs, and warns that their local data is lost. `bun run db:reset` in a new stack rebuilds only what the migrations create, so save any rows you added by hand first. If a stack fails to go, the command stops before it moves the worktree and reports the error. The stacks it destroyed before stay destroyed.

It refuses, and changes nothing, when:

- the worktree has uncommitted changes or untracked files that are not ignored;
- the worktree has ignored files that exist only there, or git cannot list its ignored files, and you did not add `--discard-ignored` (see below);
- the scan for links does not finish within its bound, even with `--discard-ignored` (see below);
- `supabase stack list` fails, or the worktree has a stack and `docker ps` fails;
- the branch has an open pull request (`gh pr list`), or `gh` cannot tell;
- the worktree is on a detached `HEAD` that is not in `origin/main`;
- the target is the main checkout, a folder outside `cotizador-worktrees/`, or a folder that is not a worktree of this repository;
- the folder has no registration and is not in the `.trash` folder under `cotizador-worktrees/` (see below);
- it does not run from the main checkout, or gets an unknown option.

`git worktree remove` deletes ignored files without asking, so the command checks them first, in the plan too. It lists them with `git ls-files --others --ignored --exclude-standard --directory` and skips three kinds of entries:

- regenerable output from `.gitignore`, which is any path with a `node_modules`, `.turbo`, `dist`, `coverage`, `.expo`, `.expo-shared`, `web-build`, `test-results`, `playwright-report`, `blob-report`, `.codegraph` or `.atl` folder, anything under the five folders that `REGENERABLE_PREFIXES` in `scripts/dev/worktree-clean.ts` lists (the Husky hooks, the Supabase CLI state, and the native mobile projects), and files named `*.tsbuildinfo`, `*.log`, `.DS_Store`, `Thumbs.db` or `desktop.ini`;
- links;
- a file with the same bytes as the file at the same path in the main checkout, such as a local environment file copied from it and never edited. The main checkout keeps that copy, so deleting the worktree's copy loses nothing.

Every other ignored entry is at risk. The command walks an ignored folder outside that list with the same rules, matched on the full path under the worktree, and lists the files at risk inside it one by one, so a folder that holds only `node_modules` is not at risk. The walk reads at most 2,000 entries across all folders (`WALK_BUDGET` in `scripts/dev/worktree-clean.ts`). A folder it could not walk whole within that bound, or could not read, counts at risk as a whole. Git could then follow a link inside it that the walk never reached, so the command refuses even with `--discard-ignored` and names the folders. Delete them by hand and run the command again. When git also failed to list the ignored files, the refusal names git's error instead: fix it and run the command again. When files are at risk, the command refuses and lists up to 10 paths, environment files first. Move them out of the worktree and run the command again, or add `--discard-ignored` to delete them. With `--discard-ignored`, the plan lists them in a warning. When git cannot list the ignored files, the command refuses with git's error unless you add `--discard-ignored`. The command compares bytes in memory and prints only paths, never file contents. It checks once, before the move, so an ignored file created after the check is still deleted.

Git follows an ignored link (a junction on Windows) while it removes the worktree and deletes the files of the link's target, even outside the worktree. So after the move the command unlinks each ignored link that git listed or that the folder walk found, which keeps its target, and only then runs `git worktree remove`. When git cannot list the ignored files and you add `--discard-ignored`, the command still walks the worktree from its top, with the same bound, never into `.git` or regenerable folders, and unlinks the links it finds. If that walk cannot finish, the command refuses and names the worktree. Before it unlinks a link, the command records its target and type. If a link cannot be unlinked, or git refuses the removal, the command moves the worktree back, recreates the links it unlinked at their paths, and reports the failure. The report names every link it unlinked, with its target, and the ones it could not recreate. Links nested inside skipped folders such as `node_modules` are still not scanned (#87).

After its checks pass, the command moves the worktree with `git worktree move` to `cotizador-worktrees/.trash/<name>-<hash>`, then runs `git worktree remove` on the moved folder. `<name>` is the worktree's folder name, cut to its first 64 characters, and `<hash>` is the first 8 hex characters of the SHA-256 of its path under `cotizador-worktrees`, both with forward slashes and in lowercase. Two nested worktrees with the same folder name under different parent folders never share an entry. On Windows, the move fails when a terminal, editor or agent session holds a file in the folder or has it as its working folder. With `--yes`, the command then closes what holds the folder and tries the move again, as the next paragraphs describe. If it cannot, it refuses with git's error, and the folder, its registration and its branch stay as they were. Close what holds the folder and run the same command again.

The command closes processes only when git's error says a process holds the folder: `Permission denied`, `Access is denied`, `Device or resource busy`, `being used by another process` or `sharing violation`, in any case. Any other error fails as before, and the command does not run File Locksmith.

When the move fails that way, the command finds the processes that hold the folder with PowerToys File Locksmith (`FileLocksmithCLI.exe --json`). It looks for it under `%LOCALAPPDATA%/PowerToys` (a per-user install), then under `C:/Program Files/PowerToys` (a per-machine install). It reads the parent of every process with `Get-CimInstance Win32_Process` in PowerShell. Closing an agent session's tab does not always stop it: its agent process and its CodeGraph server (`codegraph serve --mcp --path .`) can keep running with the worktree as their working folder, and an empty folder stays locked while they do.

The worktree's CodeGraph daemon, the process that `daemon.pid` in `.codegraph/` names, keeps `.codegraph/codegraph.db` open until about 5 minutes after its last client leaves. File Locksmith reports it as a process that holds the folder, so the command closes it with the other processes, and no separate step stops it.

From each process that holds the folder, the command climbs to the parent only while the parent also holds the folder, and stops at the highest one. It closes that process and its descendants with `taskkill /T /F /PID <pid>`. `taskkill /T` also closes the descendants that do not hold the folder, so the command prints every process in the tree, root first, as `close <pid> <name>: <command line>`. Gentle Shell hosts every session but has its working folder elsewhere, so the climb never reaches it, and the sessions you still use stay open.

The command never closes itself, one of its ancestors, a process whose tree contains them, or the Windows system processes with PID 0 and 4. When File Locksmith reports any such process, for example Gentle Shell holding the folder while it runs this command, the command closes nothing at all, because the move could not work while that process holds the folder. It fails at once and names each such process.

Just before it closes a tree, the command lists the processes again. It skips the tree, with a warning, when its root has exited or has another name or command line than in the first list, and it prints the descendants from the new list. After `taskkill`, it waits up to 5 seconds for every process in the tree to exit. A process still running then gets a warning, and its tree does not count as closed. When at least one tree closed, the command tries the move up to 3 times, 500 ms apart. If the move works, the removal goes on as usual. If every attempt fails, or the command closed nothing, it fails as before.

Without `--yes`, the plan runs File Locksmith on the folder and lists each process that `--yes` would close if the move fails, as `would run: close <pid> <name>: <command line>`, and warns about each process it would not close. When it warns about one, it lists nothing to close, because `--yes` would close nothing. It closes nothing. On Windows without File Locksmith, the plan says so in a note: `note: File Locksmith not found, so the plan cannot list the processes that hold the folder`. The command closes processes only to move the worktree you name, never for a leftover in `.trash`.

Without File Locksmith, on a system other than Windows, or when PowerShell cannot list the processes, the command fails as before and closes nothing. Then run `FileLocksmithCLI.exe` with the folder path, from the PowerToys install folder above, to see what holds it. Stop that process tree only after checking it belongs to a session you closed. In PowerShell or cmd run `taskkill /T /F /PID <pid of the session's root process>`. In Git Bash prefix it with `MSYS_NO_PATHCONV=1`, or Git Bash turns `/T`, `/F` and `/PID` into paths.

It runs `git worktree remove` without `--force`, so git checks again for uncommitted work. If a file changed after the command's own check, git refuses. The command moves the worktree back to its path, recreates the ignored links it unlinked, reports the failure, and keeps the worktree and its branch.

A process can still lock a file after the move. Then `git worktree remove` can drop the registration and leave part of the folder behind. When git already dropped the registration, the command deletes the rest itself. If the folder is still locked, the command deletes the branch when it is merged into `origin/main`, reports the failure, and leaves the folder in `.trash`. Close what holds it and run the same command again. Every run deletes the folders left in `.trash`, even when you name a worktree that is already gone.

A run can also stop after the move and before `git worktree remove`, for example when you close its terminal. The worktree then stays registered at `cotizador-worktrees/.trash/<name>-<hash>`. Run the same command with the same name, or the same path for a nested worktree: it warns that it continues a removal that stopped after the move, and removes the worktree where it is.

Every folder in `.trash` that is not a registered worktree counts as a leftover, because only a worktree that git already checked for uncommitted work gets there. For each leftover, the command warns, deletes it, and runs `git worktree prune`. It refuses a leftover that contains a registered worktree. Just before it deletes a leftover, it lists the worktrees again and keeps the leftover if it is now a registered worktree or contains one. If a leftover stays locked, the command warns and goes on with the worktree you named, so a locked leftover never blocks the removal of another worktree.

A folder at its own path under `cotizador-worktrees/` can also lose its registration: the main checkout was cloned again, someone deleted `.git/worktrees` by hand, or `git worktree prune` ran while the folder was moved. Then its uncommitted files may be the only copy, so the command refuses the folder. Check its files, copy what you need, then delete the folder by hand and run `git worktree prune`.

Run `bun run worktree:clean --help` for the usage.

## Destroy stale stacks

A worktree that stays keeps a stack for every branch it had checked out, and a worktree folder deleted by hand leaves its stacks behind. From the main checkout:

```bash
bun run worktree:clean --stale-stacks        # prints the plan, changes nothing
bun run worktree:clean --stale-stacks --yes  # runs it
```

The command reads `supabase stack list` and considers only the stacks of this repository: their project root is the main checkout or a folder under `cotizador-worktrees/`. It never lists or touches the stacks of another project, and it never runs `supabase stack prune`. For each stack it applies the first rule that matches:

1. If the stack's branch is checked out in its folder, by the main checkout or by a worktree whose folder exists, the command keeps the stack.
2. If the stack runs, the command keeps it. A stack runs when the CLI reports its owner as `reachable`, or when `docker ps` lists a container with its `com.supabase.stack` label. To destroy it, stop it with `supabase stack stop --stack <id>` and run the command again.
3. Otherwise the stack is stale: its folder no longer exists, or its branch is no longer checked out there.

The command prints every kept stack with its reason. For a stack kept because its branch is checked out, the reason ends with `running` and the command that stops it, or with `stopped`. With `--yes`, it runs `supabase stack destroy --stack <id> --yes` for each stale stack, which deletes the stack's local data. `bun run db:reset` in a new stack rebuilds only what the migrations create, so save any rows you added by hand first. When a stack fails to go, the command names it, goes on with the others, and exits with code 1. It refuses, and destroys nothing, when it does not run from the main checkout, when `supabase stack list` fails, or when a stack of this repository exists and `docker ps` fails. If Docker is not running, start it and run the command again.
