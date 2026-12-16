# worktree:clean trash and ignored files

Status: active

Fix issues #41 and #40 on `bun run worktree:clean`. Instead of the leftover marker, the command moves a worktree into a trash folder before `git worktree remove`, so a locked folder is refused before anything is deleted. It also refuses to delete ignored files that exist only in the worktree, unless a flag accepts it.

## Specs

- S1. Issue #41, verbatim: "1. **docs/worktrees.md:44, document the branch that remains after leftover recovery.** [...] When a retry removes an unregistered leftover, it returns without deleting the local branch. The branch can remain even if it is merged. Explain this difference and how to verify and delete the branch separately." / "2. **scripts/dev/worktree-clean.ts:138, use a bounded marker filename.** [...] For a nested target with two 128-character ASCII directory components, this produces one 259-byte filename. [...] `writeMarker` then fails, and Lines 454-456 stop cleanup before Git removes the worktree." / comment: "clear a target's marker at the start of a run when the target is still registered, so a run killed after writing the marker but before git removes anything cannot later let a working folder count as a leftover (once its registration is lost by other means)."
- S2. Issue #40, verbatim: "`worktree:clean` plan should list the ignored files (outside `node_modules` and build output) that `git worktree remove` will delete, for example a local environment file edited only in that worktree. Today the docs say ignored files are deleted, but the plan does not show them."
- S3. With `--yes`, after its checks pass, the command runs `git worktree move <worktree> <main checkout>-worktrees/.trash/<folder name>`, then `git worktree remove` on the moved folder. When the move fails (a process holds a file or has its working folder there), the command refuses with git's error and the locked-folder hint, and the folder, its registration, and its branch stay as they were. This replaces the marker under `.git/worktree-clean/` and its folder identity, so S1 items 2 and 3 no longer apply.
- S4. When git refuses the removal after the move (a late edit) and the worktree is still registered, the command moves it back to its path and reports the failure. When git dropped the registration and the command cannot delete the rest of the folder, it still deletes the branch if it is merged into `origin/main`, then reports the locked folder (S1 item 1, fixed in code).
- S5. Every unregistered folder under `.trash/` is a leftover: each run plans to delete it with a warning, and `--yes` deletes it and runs `git worktree prune`. A run whose target is gone and unregistered succeeds when leftovers exist. A `.trash/` folder that contains a registered worktree is refused. Any other unregistered folder is still refused as today.
- S6. Before the move, the command lists the worktree's ignored files with `git ls-files --others --ignored --exclude-standard --directory`. It skips regenerable output (the build, cache, and tool folders and files in `.gitignore`: `node_modules`, `.turbo`, `dist`, `coverage`, `*.tsbuildinfo`, `.expo`, `.expo-shared`, `web-build`, `apps/mobile/android`, `apps/mobile/ios`, `supabase/.branches`, `supabase/.temp`, `test-results`, `playwright-report`, `blob-report`, `*.log`, `.DS_Store`, `Thumbs.db`, `desktop.ini`, `.atl`, plus `.husky/_` and `.codegraph`), symlinks, and files byte-identical to the file at the same path in the main checkout. Every other entry, including an ignored folder outside that list, is at risk. The command compares bytes in memory and prints only paths, never contents.
- S7. When files are at risk, the command refuses and lists them (maintainer's choice, 2026-12-15: "Rechaza, salvo una flag explícita"). `--discard-ignored` accepts deleting them: the plan then warns with the list. When git cannot list the ignored files, the command refuses unless `--discard-ignored` is given.
- S8. `docs/worktrees.md` and `--help` describe the trash, the leftovers, the ignored-file check, and `--discard-ignored`. Existing refusals and outputs not named above hold.
- S9. Issue #84. The maintainer, verbatim: "no quiero hacer nada manual, osea literal que el comando borre y cierre todo lo que dejo el worktree". When `git worktree move` fails, and only after every check passed, the command finds the processes holding the folder with `FileLocksmithCLI.exe --json` (`%LOCALAPPDATA%/PowerToys` or `C:/Program Files/PowerToys`). For each one it climbs to the highest ancestor that also holds the folder (maintainer's choice, 2026-12-15: "Hasta el ancestro más alto que bloquea") and kills that tree with `taskkill /T /F /PID`. It never kills the process that runs the command or its ancestors. It prints each killed process (PID, name, command line), then retries the move once. Without File Locksmith, or when the folder is still locked afterwards, it fails as in S3. Without `--yes` (plan mode), it runs File Locksmith on the folder and lists the trees it would kill, and kills nothing. Tests inject the process and File Locksmith calls and never kill real processes. The File Locksmith section in `docs/worktrees.md` describes what the command does instead of manual steps.

## Tasks

| ID  | Specs         | Route                                                                                        | Commit |
| --- | ------------- | -------------------------------------------------------------------------------------------- | ------ |
| T1  | S1, S3-S5, S8 | parent inline: `scripts/dev/worktree-clean.ts`, its tests, `docs/worktrees.md`; risk item 1  |        |
| T2  | S2, S6-S8     | parent inline after T1: same files                                                           |        |
| T4  | S9            | parent or worker after T2: same files; third commit, closes #84                              |        |
| T3  | S3-S9         | `gentle-ai-verify` (risk item 1: the command deletes folders), then native review per commit |        |

## Log

- L1 (2026-12-15): Maintainer's request: "#41 y #40 son los issues que trabajremos en este woktree o en esta seison si no es mucho trabajo, o uno en esta seiosn y otro en otra. ANETS DE EMPEZAR DALES UNA SEGUNDA PASADA, DIME QUE OPINAS, AY QUE NO NOS PODEMOS CONFIAR QUE EL ISSUE ESTE 100% CORRECTO TANTO EN EL ISSUE COMO EN La solucion que propne. Cabe recalcar que etsoy dispuestos a cambios de 360 grados, asiq ue no te achiques en nada."
- L2 (2026-12-15): Review: #41 item 1 can be fixed in code (the branch is deletable once git drops the registration); items 2 and 3 are real but rare, and both come from the marker. #40 as written only lists files in the plan, which `--yes` skips. Research: Orca PR #41446 (ignored files at risk, skipping regenerable output and files identical to the main checkout, as an approval blocker), Worktrunk `wt remove` (rename into a trash folder, then delete), chroxy #5244 (`.env.local` lost to `git worktree remove`). Experiment on Windows: `git worktree move` fails with "Permission denied" and deletes nothing when a process has its working folder or an open file in the worktree.
- L3 (2026-12-15): Maintainer chose the trash approach, refusal with an explicit flag for ignored files, and both issues in one pull request with two commits.
- L4 (2026-12-15): The maintainer's request to kill whatever locks the folder came through session 01a27858 (#47). Confirmed directly with the maintainer: a third commit in this pull request, climbing only to the highest ancestor that also holds the folder, so Gentle Shell is never killed. Opened as #84. With `--yes`, a failed move is the only point where the command kills anything. `FileLocksmithCLI.exe` has `--json`. Main moved to 9ca0189 (PR #82 edited `docs/worktrees.md`): rebase before the first commit.
- L5 (2026-12-15): T1 committed and rebased on 9ca0189 as 1280a7e (989 changed lines, about half deleted marker code; kept as one unit so code and tests stay together). `bun test scripts` 333 pass, `bun run check` exit 0. Native review (lenses risk, resilience, reliability) approved, lineage review-4b5b31fc80bcb2dd, with five advisory findings. Independent verify: S1, S3, S4, S5 and the T1 part of S8 met, no blocking defect. The advisories and the verifier's notes go into one hardening change before T2: re-check registration by real path just before deleting a leftover (concurrent runs, a junctioned `.trash`), check the destination is free before a move, a locked leftover warns instead of blocking unrelated runs, a worktree stuck in the trash is found by its name, tests for the move-back and list-failure paths.
- L6 (2026-12-15): Hardening committed as 10ee419 (`bun test scripts` 346 pass, `bun run check` exit 0 per worker). Native review approved, lineage review-d06dbbbd2b1f49de, with three advisories: the trash name is only the basename, so nested targets that share one can collide and the resume path can adopt the other worktree (R1-001, R4-001); the named-locked-leftover exit 1 path has no test (R3). To do after T2: name the trash entry `<basename>-<8 hex of sha256 of the normalized relative path>` (bounded, unique per target) and add the missing test.
- L7 (2026-12-15): T2 committed as 58d3e7d (worker: 79 focused, `bun test scripts` 363 pass, `bun run check` exit 0). Finding while testing: git 2.51.2.windows.1 follows an ignored junction during `git worktree remove` and deletes its target's files outside the worktree, so the command unlinks top-level ignored links first (parent's choice, option B). Native review approved, lineage review-e3491de279acafc1, with six advisories, queued for one hardening change after the trash-name fix: recreate the unlinked links on a move-back and list them in the failure report (R1-001, R4-001); scan the top-level entries for links with lstat when `git ls-files` fails (R1-002); put git's error in the "could not list" message (R4-002); test the unlink-failure path (R3-001). R1-003 (links nested in node_modules) was checked on this worktree: 2,614 links under node_modules, none resolving outside the worktree, so it stays a documented limit.
- L8 (2026-12-15): Independent verify of T2 (58d3e7d): S2, S6, S7 and the T2 part of S8 met, no blocking defect. It probed regenerable look-alikes, byte comparison up to 64 MiB, junctions, a failed unlink and the resumed in-trash path. Two notes join the T2 hardening. (1) `--directory` lists untracked parent folders as at-risk entries, so a folder holding only `node_modules` (for example after a branch switch) is a false refusal. (2) A junction inside an at-risk folder accepted with `--discard-ignored` is followed by git and its outside target is deleted. Fix both by walking at-risk folders with a bound: classify the files inside them, unlink links found there, and count the folder at risk as a whole only when the walk passes the bound. Add the verifier's regression tests.
- L9 (2026-12-15): Unique trash name committed as fedb237: `<basename>-<8 hex of sha256 of the normalized relative path>`, plus the named-locked-leftover test (worker: 84 focused, `bun test scripts` 368 pass, `bun run check` exit 0). Native review approved, lineage review-296f999455d04aad, with one advisory (R3-001: a basename of 247 or more characters would pass the 255-character limit, which refuses but loses nothing). The fix, capping the basename at 64 characters, goes into the T2 hardening change.
- L10 (2026-12-16): The T2 hardening, cut off by the quota and then resumed, adds:
  - a bounded walk of at-risk folders (2,000 entries), so a folder holding only `node_modules` is no longer refused;
  - links inside at-risk folders unlinked;
  - unlinked links recreated on a move-back and named in every failure report;
  - git's error in the "could not list" message;
  - a top-level link scan when `git ls-files` fails;
  - the trash basename capped at 64 characters.

  Worker results: 102 focused tests, `bun test scripts` 386 pass, `bun run check` exit 0.

- L11 (2026-12-16): Native review of 95b776a approved, lineage review-20bc80113bc37500. Its four advisories describe one gap: a link scan that runs out of budget let `--discard-ignored` go on silently. Fixed with T4: an incomplete scan now refuses even with the flag. T4 implemented by the worker:
  - `planKills` climbs only through lockers;
  - File Locksmith `--json` parsing, from its observed shape `{"processes":[{"pid","name","user","files"}]}`;
  - the PowerShell process list, and `taskkill` through an args array;
  - a plan listing; one retry of the move;
  - fakes through `FAKE_LOCKS` and `FAKE_KILL_LOG`.

  Worker results: 130 focused tests, `bun test scripts` 414 pass, `bun run check` exit 0. main moved to 5f89ac2 (PR #85, controls-guard required). This branch touches no control path, so it needs no `maintainer-approved` label.

- L12 (2026-12-16): T4 committed as 424ddd0. Native review (all four lenses) approved, lineage review-14053cec9348c43f, with seven advisories, queued for one T4 hardening change because closing a process cannot be undone:
  - do not close anything when the plan refuses a locker, because the retry cannot succeed (R1-001, R4-002);
  - close only when git's move error is a lock (Permission denied, a busy resource, a file in use), and fail as today for other errors (R3-001);
  - check again that each PID still has the same name and command line just before `taskkill` (R1-002);
  - wait for every PID in each tree, root and lockers inside, report any survivor, and retry the move with a short backoff (R4-001, R2-001);
  - extract the failed-move branch into a named helper (R2-002).
- L13 (2026-12-16): Independent verify of T4 found one blocker: `taskkill /T` also closed descendants that do not hold the folder, and the command did not print them. The T4 hardening fixes it together with the L12 advisories:
  - every descendant is listed and printed;
  - nothing is closed when a locker is refused, and the plan then lists nothing to close;
  - processes are closed only on a lock error;
  - a fresh snapshot is taken before each `taskkill`;
  - the command waits for the whole tree (Bun's `process.kill(pid, 0)` is reliable on Windows: ESRCH when gone, EPERM when protected) and retries the move up to 3 times;
  - the failed-move branch is the `closeHoldersAndRetry` helper;
  - the plan shows a note when File Locksmith is missing;
  - the refusal for a link scan cut off after a git failure has new wording.

  Worker results: 155 focused tests, `bun test scripts` 439 pass, `bun run check` exit 0.

- L14 (2026-12-16): Rebased on 5f89ac2: `bun test scripts` 580 pass, `bun run check` exit 0. The maintainer chose one pull request with the seven commits, and a real plan-only run. `controls-guard` was already gone. Plan mode on this worktree, run from the main checkout, listed this session's ten processes (agent, node servers, bash) as `cannot close` and did not list Gentle Shell. Plan mode on `gate-tests` refused because of its open pull request #90. The T4 hardening's native review approved with no findings (lineage review-64552e8d9d3ffbca).
