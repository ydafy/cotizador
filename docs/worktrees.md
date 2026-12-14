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
- it does not run from the main checkout, or gets an unknown option.

It runs `git worktree remove` without `--force`, so git checks again for uncommitted work. If a file changed after the command's own check, git refuses, and the command reports the failure and keeps the worktree.

On Windows, `git worktree remove` can drop the registration and leave part of the folder behind when a terminal, editor or agent session holds a file in it. When git already dropped the registration, the command deletes the rest itself. If the folder is still locked, close what holds it and run the same command again: it recognizes the leftover folder (its `.git` file points to a registration that no longer exists), warns that git can no longer check it for uncommitted work, and deletes it.

Run `bun run worktree:clean --help` for the usage.
