# CodeRabbit reviews

CodeRabbit reviews a pull request only on request, and only critical pull requests need a review. Its review budget is shared with every session and the maintainer's other repository. A critical pull request therefore gets a CodeRabbit CLI review on your machine first. The CLI stops after 2 rounds. After 2 pull request rounds, only a critical or major finding changes code, and `coderabbit-gate` still needs a review of that new commit ("Round cap" below).

## Which pull requests use CodeRabbit

One rule decides it: whether `isCriticalPath` matches a changed path.

| Pull request changes a critical path | CodeRabbit CLI (`review:local`)          | CodeRabbit pull request review                     |
| ------------------------------------ | ---------------------------------------- | -------------------------------------------------- |
| Yes                                  | Required, at most 2 rounds               | Required: comment `@coderabbitai review` per round |
| No                                   | Optional; recommended for CI and scripts | None. Do not request one                           |

The native Gentle review does not decide this. It runs on the agent's machine and CI cannot enforce it.

## Review budget

CodeRabbit counts pull request reviews per developer, and every session uses the maintainer's account. The hourly allowance shrinks with the reviews of the past 7 days: on the Essentials plan, 0 to 29 reviews give 5 per hour, 30 to 39 give 4, 40 to 49 give 3, 50 to 59 give 2, and 60 or more give 1 at a time ([rate limits](https://docs.coderabbit.ai/management/rate-limits)). The CLI has its own quota, so `coderabbit usage --agent` can show reviews left while pull request reviews are refused. CodeRabbit then comments "Review limit reached" and drops every `@coderabbitai review` until the time it names. It does not queue them. While the limit lasts, CodeRabbit edits its first comment on the pull request to say when the review becomes available. Read that time instead of guessing, then comment `@coderabbitai review` again.

CodeRabbit also skips a pull request with more changed files than the plan allows, counted after `reviews.path_filters` ([plans](https://docs.coderabbit.ai/management/plans)). Split it into smaller pull requests.

Each `@coderabbitai review` costs one review. A new commit that changes reviewed paths needs another one; a merge of `origin/main` that touches other paths, or a commit only to excluded paths, keeps the review. Check `coderabbit-gate` before you request one. To save them:

- Open the pull request after `review:local` is clean. Pushes to a branch with no pull request cost nothing.
- Push the fixes of one round together, then request one review.
- Do not push, rebase, or click "Update branch" while a review runs: CodeRabbit discards it and still counts it.
- Request reviews one pull request at a time, so a request does not hit the limit and get dropped. When several sessions wait for a review, agree on the order.

When a critical pull request cannot wait for a slot, the maintainer can authorize a usage-based "On demand" review. It costs 0.25 USD per reviewed file. The maintainer authorizes it one review at a time; agents never enable it.

A critical path is one that `isCriticalPath` in [`scripts/ci/coderabbit-gate.ts`](../scripts/ci/coderabbit-gate.ts) matches: SQL and migrations, RLS and grants, pricing, `auth` folders, and the workflows in `.github/workflows/`, which hold secrets and token permissions. A mistake there is silent or hard to undo. A mistake in other scripts is cheaper to undo, and tests, CI and the CLI catch most of them. A broken guard in `scripts/ci/` can still pass silently, so CI, hooks and agent rules are delicate under [ADR 0010](adr/0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md) and get the `pr-reviewer` verdict. Changes only to the `!` entries of `.coderabbit.yaml` `reviews.path_filters` (generated files, `bun.lock`, `design/**`) need no review.

## The flow for a critical pull request

1. Commit your change. `review:local` refuses to run with uncommitted tracked changes, because its stamp must match the committed diff.
2. Run `bun run review:local`. It runs `coderabbit review --agent --committed --base origin/main`, prints one line per finding, and keeps the full text of every finding in `<git common dir>/coderabbit-cli/<fingerprint>.findings.md`. When the review completes, it writes `<fingerprint>.json` next to it: the diff fingerprint, the head commit, and the round number. Read the findings file before you fix or answer a finding. It writes no stamp when the diff changed while the CLI ran, through a new commit or a fetch of `origin/main`. It runs no review when the branch's `.coderabbit.yaml` excludes changed paths that the one on `origin/main` reviews, or adds a positive filter that leaves them out, because the CLI reads the branch's copy and would skip them. CodeRabbit matches these filters without case, so it also refuses a changed path that an exclusion on `origin/main` matches only in another case, such as `Bun.lock`. It runs no review when the branch has no `.coderabbit.yaml`, because the CLI would then read another file, such as `.coderabbit.yml`, that `review:local` does not check. Move the filter change to its own pull request, fix the path's case, or push with `CODERABBIT_CLI_SKIP`.
3. Fix the findings in a new commit and run `bun run review:local` again. When the branch has a stamp for an earlier commit, this round reviews only the commits since that commit, which needs CLI 0.9.9 or later when that commit is not pushed. After a merge commit, or when a change to the exclusions on `origin/main` changed the diff of that commit, it reviews the whole diff.
4. Push. The pre-push hook runs `bun scripts/dev/review-local.ts --pre-push` before the tests. It refuses a push that changes a critical path without a stamp for that exact diff, and lists the paths. A push without critical paths passes. A merge of `origin/main` that touches other paths keeps the stamp. `git push --no-verify` skips the hook, so it skips this check without a message. `coderabbit-gate` still requires a CodeRabbit review of the pull request.
5. Open the pull request and comment `@coderabbitai review` once. The required check `coderabbit-gate` stays red until a completed CodeRabbit review covers the head commit's diff: a review of an earlier commit with the same diff counts. After you push fixes, comment `@coderabbitai review` once again if `coderabbit-gate` asks for a review.

`coderabbit usage --agent` shows how many CLI reviews are left this hour. `coderabbit doctor` checks the CLI install and login. When the CLI cannot run or its quota is spent, push with a reason, which the hook prints:

```bash
CODERABBIT_CLI_SKIP="<reason>" git push
```

## Round cap

At most 2 CLI rounds per branch. A pull request gets 2 full CodeRabbit rounds, and later rounds review only fixes of critical or major findings. On PR #3, rounds after the second found only minor edge cases while the shared quota ran out.

- CLI: from round 3, `review:local` runs no review and exits 1. Fix only critical or major findings, file the others as an issue, and push with the command it prints:

  ```bash
  CODERABBIT_CLI_SKIP="CLI round cap: round <N>: <what the fix changes>" git push
  ```

- Pull request: after round 2, only critical or major findings change code. Answer each minor finding in its thread, resolve it, and file it as an issue. A new commit needs a new review before `coderabbit-gate` passes, so an unchanged branch keeps the review it has. From round 3, `coderabbit-gate` prints `CodeRabbit review round <N> of 2: minor findings after round 2 go to an issue`. It never blocks on the round. When it cannot read the older commits of a pull request whose head is reviewed, or GitHub lists only its first 250 commits, it still passes, prints that it could not count the rounds, and prints the round it counted as `<N> or later`.

A finding that describes an unfixed vulnerability never goes to an issue or a thread answer: tell the maintainer in the session ([`docs/findings.md`](findings.md)).

When a finding does not apply, say why in its thread. CodeRabbit keeps the answer as a learning for later reviews.

## Code scanning alerts on a pull request

CodeQL and zizmor open a review thread for each new alert on lines that the pull request changes, and the `main` ruleset requires every thread resolved before the merge. An alert on other lines appears only in the **Security** tab, where the weekly routine reads it. Fix the alert. If it is not real, say why in the thread and resolve it. An accepted zizmor exception goes in `.github/zizmor.yml` with its reason.

## Maintainer approval for changes to the controls

The required check `controls-guard` ([`scripts/ci/controls-guard.ts`](../scripts/ci/controls-guard.ts)) fails a pull request that changes a control until the maintainer adds the `maintainer-approved` label. A pull request without a control passes at once. When it fails, it lists every control path and prints the command the maintainer runs.

The maintainer adds the label after reviewing the pull request:

```bash
gh pr edit <number> --add-label maintainer-approved
```

`CONTROL_PATHS` in the script is the full list. It covers:

- CI and hooks: `.github/`, the Git hooks in `.husky/`, `scripts/ci/`, `scripts/guards/`, and every lint-staged config file (`.lintstagedrc*`, `lint-staged.config.*`, and a package.yaml or package.yml file, whose `lint-staged` key lint-staged reads), which names the commands each commit runs.
- What a required check or hook runs: `scripts/dev/review-local.ts` (the pre-push hook), and `scripts/dev/database-types.ts`, `scripts/verify/run-harnesses.ts` and each `scripts/verify/<name>.harness.ts` (the required `database` job).
- Review rules: `.coderabbit.yaml`.
- Lint, type check and format rules: the Oxlint, TypeScript and Prettier configs at any depth, `tooling/`, every `turbo.json` and its JSONC form, `.squawk.toml`, and `playwright.config.ts`.
- Builds and installs: the EAS workflows in `apps/mobile/.eas/workflows/`, `bunfig.toml`, every `.npmrc` (Bun reads it, and it can change the registry), `renovate.json`, and every `.patch` file at any depth, because `patchedDependencies` can point at a patch anywhere, not only in the root `patches` folder where `bun patch` keeps them.
- Agent rules: every `AGENTS.md`, every CLAUDE.md and CLAUDE.local.md file, `.pi/`, every .claude folder (Claude Code settings, whose hooks run commands) and .mcp.json file (MCP servers, which start commands), `skills-lock.json`, and the vendor skill `pr-review-discipline`. Our own skills under `.agents/skills/` are not controls, except a file in them that makes a tool run commands or changes installed code: a patch, an .npmrc file, a .claude folder, an .mcp.json file, or a lint-staged config file (`COMMAND_PATHS` in `scripts/ci/controls-guard.ts`).

A `package.json` counts only when one of these fields differs between the base and the head: `scripts`, `lint-staged`, `prettier`, `trustedDependencies` (which dependencies may run install scripts), `overrides`, `resolutions`, or `patchedDependencies`. A dependency update needs no label. The check names the fields that changed, such as `control path: package.json (trustedDependencies changed)`. The old name of a moved file counts too.

A new push revokes the approval. When a pull request opens, gets a push, reopens, or gets a new base branch, the workflow removes the label, and a pull request opened with the label loses it too. The check also accepts the label only when the maintainer added it after GitHub first saw the head commit, measured by the earliest check suite of that commit, and after the latest change of the base branch. That covers a removal run that GitHub dropped from the queue. GitHub may have seen a commit earlier on another branch, so after a force-push back to an earlier head only the removal step revokes the approval. If the check says the label predates the head commit or the base change, remove the label and add it again. A label added while a removal run is still going can be removed by that run; the check then fails, so add the label again.

The workflow runs on `pull_request_target`, so GitHub reads `.github/workflows/controls-guard.yml` from the default branch and a pull request that edits it cannot change its own check. A change to that file takes effect only after it merges. A pull request that adds another workflow with a passing job named `controls-guard` does not pass either: when runs of different workflows report that name, GitHub requires all of them to pass, and the guard's run still fails.

GitHub blocks `pull_request_target` in public repositories unless an Actions policy allows it. The repository has a policy that allows it for `controls-guard.yml` only, so other workflows stay blocked. Without that policy the guard never starts and no pull request can merge, and a workflow with a job named `controls-guard` would then pass alone. To check it, or to create it again under Settings, Actions, Policies or with the API:

```bash
gh api repos/ydafy/cotizador/actions/policies
gh api -X POST repos/ydafy/cotizador/actions/policies --input - <<'EOF'
{"name":"controls-guard on pull_request_target","enforcement":"active",
 "conditions":{"workflow_path":{"include":[".github/workflows/controls-guard.yml"],"exclude":[]}},
 "rules":[{"type":"restrict_action_events","parameters":{"allowed_events":["pull_request_target"]}}]}
EOF
```

The check leaves out these paths on purpose:

- `.gitignore`, `.editorconfig`, and `.gitattributes`. Prettier reads them, but they change often and the risk is low.
- `supabase/config.jsonc`. It is already a critical path for `coderabbit-gate`.
- `apps/mobile/eas.json`. It is the app build config, not enforcement. The EAS workflows in `apps/mobile/.eas/workflows/` are controls.
- The other files in `scripts/dev/` and `scripts/verify/`. They are developer tools, plus the README and tests of the harness runner. A required check runs them only as tests (`bun test scripts`), never as a gate. A harness file in `scripts/verify/` (named `<name>.harness.ts`) is a control, because the `database` job runs each one.

The check fails with exit code 2 when GitHub lists fewer changed files than the pull request has, such as past its 3000-file limit. The label does not clear that failure: split the pull request until GitHub lists every changed file.

### Accepted limits

- The step in `controls-guard.yml` that removes the label is inline shell with no tests. It fails closed: when it cannot read or remove the label, the job fails and the pull request stays blocked.
- Re-running an old failed run can remove a valid label, because the re-run reuses the old event, such as a push. It fails closed: the check fails, so add the label again.
- `--pr` accepts any number that `Number()` parses, such as `7.0` or `0x7`. Its only caller is the workflow, which passes the pull request number from the event.
- A `patchedDependencies` entry can name a file that does not end in `.patch`, and a later edit to that file is not a control. Adding or changing the entry is a control, so the maintainer sees the file name when approving it, and `bun patch` always writes `.patch` files.

When a second maintainer with write access joins, replace the label with a `CODEOWNERS` file that owns the control paths and a ruleset that requires a code owner's review. The label exists because a solo maintainer cannot approve their own pull request.

The label stops mistakes, not bad intent. Agents use the maintainer's GitHub token, so GitHub cannot tell who added the label, and the check does not try. Selene #970 tracks a separate identity for agents, which would let the check require the maintainer.
