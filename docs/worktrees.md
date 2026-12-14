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

A new worktree has no local environment files: they are gitignored, and agents may not read or copy them. When the worktree needs them (to run an app or the Supabase stack), the maintainer copies each app's local environment file by hand from the main checkout into the same place in the worktree. The `.env.example` next to each one lists the variables.

Only one worktree may run the local Supabase stack at a time. The stack uses fixed ports until issue #24 gives each worktree its own, so run `bun run db:stop` in one worktree before `bun run db:start` in another.

## Remove a worktree

From the main checkout, never from inside the worktree:

```bash
bun run worktree:clean <name>        # prints the plan, changes nothing
bun run worktree:clean <name> --yes  # runs it
```

`<name>` is the folder name under `cotizador-worktrees/`, or a path to it. The command fetches `origin`, removes the worktree folder, prunes its registration, and deletes the local branch with `git branch -D` only after checking that the branch is merged into `origin/main`. It does not use `git branch -d`, which also compares with the branch's upstream, and the upstream can lag behind a merged branch. An unmerged branch is kept with a warning, so its commits stay reachable.

It refuses, and changes nothing, when:

- the worktree has uncommitted changes or untracked files that are not ignored;
- the branch has an open pull request (`gh pr list`), or `gh` cannot tell;
- the worktree is on a detached `HEAD` that is not in `origin/main`;
- the target is the main checkout, a folder outside `cotizador-worktrees/`, or a folder that is not a worktree of this repository;
- the folder has no registration and the command did not start its removal (see below);
- it does not run from the main checkout, or gets an unknown option.

It runs `git worktree remove` without `--force`, so git checks again for uncommitted work. If a file changed after the command's own check, git refuses, and the command reports the failure and keeps the worktree.

On Windows, `git worktree remove` can drop the registration and leave part of the folder behind when a terminal, editor or agent session holds a file in it. When git already dropped the registration, the command deletes the rest itself. If the folder is still locked, close what holds it and run the same command again: it finishes the removal.

To see what holds it, run PowerToys File Locksmith from a terminal. A per-user install keeps it under `%LOCALAPPDATA%/PowerToys`, a per-machine install under `C:/Program Files/PowerToys`; check which one exists:

```sh
"$LOCALAPPDATA/PowerToys/FileLocksmithCLI.exe" "C:/dev/cotizador-worktrees/<name>"
```

It lists each process with its PID. Closing an agent session's tab does not always stop it: its agent process and its CodeGraph server (`codegraph serve --mcp --path .`) can keep running with the worktree as their working folder, and an empty folder stays locked while they do. Stop that process tree only after checking it belongs to a session you closed. In PowerShell or cmd run `taskkill /T /F /PID <pid of the session's root process>`; in Git Bash prefix it with `MSYS_NO_PATHCONV=1`, or Git Bash turns `/T`, `/F` and `/PID` into paths.

To recognize such a leftover folder, the command writes a marker, `.git/worktree-clean/<name>` in the main checkout, before it runs `git worktree remove`, and deletes the marker once the folder is gone. The marker holds the folder's identity: its device and inode number (the NTFS file ID on Windows), plus its creation time when the filesystem reports one. A folder counts as a leftover only when its marker exists and holds the identity of that very folder, so a new folder made at the same path after the old one was deleted is refused like any unregistered folder. The leftover may have lost its `.git` file, because git deletes the folder's files before its registration; if the `.git` file is still there, it points to a registration that no longer exists. For a leftover, the command warns that git can no longer check it for uncommitted work, and deletes it.

A folder can also lose its registration in other ways: the main checkout was cloned again, someone deleted `.git/worktrees` by hand, or `git worktree prune` ran while the folder was moved. Then its uncommitted files may be the only copy, so the command refuses the folder. Check its files, copy what you need, then delete the folder by hand and run `git worktree prune`.

Run `bun run worktree:clean --help` for the usage.
