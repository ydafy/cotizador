# Worktrees

Parallel sessions each work in their own worktree under `C:/dev/cotizador-worktrees/`, next to the main checkout `C:/dev/cotizador`. This page says how to create one, how to run its local stack, and how to remove it when its pull request has merged.

## Create a worktree

From the main checkout:

```bash
git fetch origin
git worktree add ../cotizador-worktrees/<name> -b <branch> origin/main
cd ../cotizador-worktrees/<name>
bun install --frozen-lockfile
```

Open the agent session from the worktree folder, not from the main checkout.

The Git hooks run `scripts/dev/codegraph-refresh.sh`, which builds the CodeGraph index in `.codegraph/` (gitignored) in the background when the worktree has no `.codegraph/codegraph.db`. The CodeGraph server of the agent session then keeps the index current. A session opened before the first index is built starts without live sync, so restart that session. Remove these hooks when the package `@zhalker/gentle-shell-codegraph-subagents` is adopted here (#78). It waits for zhalker/gentle-shell-codegraph-subagents#28.

### Start the local stack

Each worktree runs its own local Supabase stack. The stack mode in `supabase/config.jsonc` gives every worktree and branch its own ports and data, so several worktrees can run `bun run db:start` at once.

- Each running stack takes about 2 GB of memory, and a busy machine makes native review START time out. A session that starts a stack stops it with `bun run db:stop` when its task ends, from the same folder and branch.
- `worktree:clean <name>` never stops the stack of the main checkout. The weekly routine lists the running and stale stacks of this repository ([`maintenance.md`](maintenance.md)).
- The ports stay the same for a worktree and branch. If you switch branches in a worktree, `bun run db:start` starts another stack, with other ports and empty data.

### Write the environment files

A new worktree has no local environment files, because they are gitignored, and agents may not read or write them. When the worktree needs them to run an app, the maintainer runs these commands in the worktree:

```bash
bun run db:start
bun run worktree:env
```

`worktree:env` writes `.env.local` in `apps/admin` and `apps/mobile` with the variables that the `.env.example` next to it lists. The Supabase URL and publishable key come from this worktree's stack. Every other value comes from the same file in the main checkout. The command prints file and variable names, never a value.

Run `bun run worktree:env --force` after you switch branches or recreate a stack. `--force` replaces the existing files and keeps only the names in `.env.example`, in the main checkout too. Before you use it, save any other variable you added by hand. The command names the variables it dropped, but only after it replaced the file.

To see the Supabase values without writing a file, run `bun run db:env` with the stack running. It never prints the secret key.

### Recover a stack that does not start

The CLI pins the image of every local service in `supabase/supabase.lock`, which is committed so every worktree and CI run the same versions. If a newer CLI cannot read a stack it saved before, destroy that stack and start it again.

Destroying a stack deletes its local data for good. `bun run db:reset` rebuilds only what the migrations create, not the rows you added by hand, so save any local data you need first. Then run these commands from the worktree:

```bash
supabase stack destroy --yes
bun run db:start
```

Do not run `supabase stack prune`. It destroys the stacks whose folder no longer exists for every project on the machine, not only this one.

If stack mode itself fails, use the classic stack:

1. Stop any other project's classic stack. The classic stack runs on the CLI's default ports (543xx), one worktree at a time.
2. Run `export SUPABASE_EXPERIMENTAL_STACK=0` in the terminal before any `db:` command. Keep the variable for every command of that session, because a command without it goes back to stack mode, and the two modes keep separate data.
3. Read the URL and keys with `supabase status`. `bun run db:env` and `bun run worktree:env` work only in stack mode.
4. Stop the classic stack with `SUPABASE_EXPERIMENTAL_STACK=0 supabase stop`.
5. Run `unset SUPABASE_EXPERIMENTAL_STACK` to return to stack mode.

## Remove a worktree

From the main checkout, never from inside the worktree:

```bash
bun run worktree:clean <name>        # prints the plan, changes nothing
bun run worktree:clean <name> --yes  # runs it
```

`<name>` is the folder name under `cotizador-worktrees/`, or a path to it. The command removes the folder and its registration, and destroys the worktree's Supabase stacks. It deletes the local branch only when the branch is merged into `origin/main`, and otherwise keeps it with a warning. `bun run worktree:clean --help` describes each step.

The command refuses, and changes nothing, when it finds work that could be lost or cannot check for it. Examples are uncommitted changes, an open pull request, or Docker not running while the worktree has a stack. Each refusal names its cause. Fix the cause and run the command again.

### Before you add `--yes`

Read the plan and check these points:

- **Local data.** The command destroys the stacks of every branch used in the worktree. Rows you added by hand are lost for good, and `bun run db:reset` rebuilds only what the migrations create. Save them first.
- **Ignored files.** Git deletes ignored files without asking, so the command refuses when some exist only in the worktree, and lists up to 10 of them. Move out the ones you need, then add `--discard-ignored` to delete the rest. The command checks once, before the move, so it also deletes an ignored file created after the check.
- **Generated environment files.** A `.env.local` that `worktree:env` wrote differs from the main checkout's, so the command lists it as an ignored file at risk. `worktree:env` can write it again, so you can delete it.
- **Open programs.** On Windows, a terminal, editor or agent session can hold the folder. If the removal cannot move the folder because of that, `--yes` closes those programs by force, with all their child processes. The plan lists them as `would run: close <pid> <name>: <command line>`. Save your work in them first.

Known limit: git follows a link while it removes a worktree, and deletes the files of the link's target. The command unlinks the ignored links it finds, but it does not scan the links nested inside skipped folders such as `node_modules` (#87).

### When a process holds the folder

Closing an agent session's tab does not always stop it. Its agent process and its CodeGraph server (`codegraph serve --mcp --path .`) can keep running with the worktree as their working folder, and even an empty folder stays locked while they do. With `--yes`, the command finds these processes with PowerToys File Locksmith and closes them. It never closes itself, its ancestors, or a Windows system process. When one of those holds the folder, it closes nothing and names it.

When the command cannot close what holds the folder, or File Locksmith is not installed, it fails with git's error and the worktree stays as it was, except for its Supabase stacks, which are already destroyed. Close the programs that use the folder and run the same command again. If the folder is still locked, find and stop the process by hand:

1. Run `FileLocksmithCLI.exe` with the folder path to see what holds it. PowerToys installs it in `%LOCALAPPDATA%/PowerToys` (per user) or `C:/Program Files/PowerToys` (per machine).
2. Check that the process tree belongs to a session you closed. `taskkill /T` also closes every child process, so never use it on a process you cannot identify.
3. In PowerShell or cmd, run `taskkill /T /F /PID <pid of the session's root process>`. In Git Bash, prefix it with `MSYS_NO_PATHCONV=1`, or Git Bash turns `/T`, `/F` and `/PID` into paths.

### When a removal stops halfway

The command moves the worktree to the `.trash` folder under `cotizador-worktrees/` before it removes it. If the removal stops after the move, for example because you closed its terminal, run the same command with the same name, or the same path for a nested worktree. It continues the removal. A removal with `--yes` also deletes every folder left in `.trash`, so do not keep files there.

If git refuses the removal after the move, the command moves the worktree back and recreates the links it unlinked. If it cannot do that, it prints where the worktree is now and which links are missing.

### When a folder lost its registration

A folder at its own path under `cotizador-worktrees/` can lose its registration, for example when the main checkout was cloned again or someone deleted `.git/worktrees` by hand. Its uncommitted files may be the only copy, so the command refuses to delete the folder. Check its files and copy what you need. Then delete the folder by hand and run `git worktree prune`.

## Destroy stale stacks

A worktree that stays keeps a stack for every branch it had checked out, and a worktree folder deleted by hand leaves its stacks behind. From the main checkout:

```bash
bun run worktree:clean --stale-stacks        # prints the plan, changes nothing
bun run worktree:clean --stale-stacks --yes  # runs it
```

The command considers only the stacks of this repository, those of the main checkout and of the folders under `cotizador-worktrees/`. It keeps every running stack and every stack whose branch is checked out in its folder, and prints the reason for each. The other stacks are stale, and `--yes` destroys them.

Destroying a stack deletes its local data for good. `bun run db:reset` rebuilds only what the migrations create, so save any rows you added by hand before you add `--yes`.

To destroy a running stack whose branch is no longer checked out, stop it with the `supabase stack stop --stack <id>` command that the plan prints, and run the command again.
