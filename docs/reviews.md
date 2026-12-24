# CodeRabbit reviews

CodeRabbit reviews a pull request only on request, and only critical pull requests need a review. Every session and the maintainer's other repository share its review budget, so the CodeRabbit CLI reviews a critical pull request on your machine first.

## Which pull requests use CodeRabbit

A pull request is critical when `isCriticalPath` in [`scripts/ci/coderabbit-gate.ts`](../scripts/ci/coderabbit-gate.ts) matches a changed path: SQL and migrations, RLS and grants, pricing, `auth` folders, and the workflows in `.github/workflows/`. A mistake there is silent or hard to undo.

| Pull request changes a critical path | CodeRabbit CLI (`review:local`)          | CodeRabbit pull request review                     |
| ------------------------------------ | ---------------------------------------- | -------------------------------------------------- |
| Yes                                  | Required, at most 2 rounds               | Required: comment `@coderabbitai review` per round |
| No                                   | Optional; recommended for CI and scripts | None. Do not request one                           |

CI scripts, hooks, and agent rules are not on that list. They are delicate under [ADR 0010](adr/0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md), so they get the `pr-reviewer` verdict.

The native Gentle review does not decide which pull requests need CodeRabbit. It runs on the agent's machine and CI cannot enforce it.

Changes only to the `!` entries of `.coderabbit.yaml` `reviews.path_filters` (generated files, `bun.lock`, `design/**`) need no review.

## Review budget

CodeRabbit counts pull request reviews per developer, and every session uses the maintainer's account. The hourly allowance shrinks with the reviews of the past 7 days: on the Essentials plan, 0 to 29 reviews give 5 per hour, 30 to 39 give 4, 40 to 49 give 3, 50 to 59 give 2, and 60 or more give 1 at a time ([rate limits](https://docs.coderabbit.ai/management/rate-limits)). The CLI has its own quota, so `coderabbit usage --agent` can show reviews left while pull request reviews are refused. CodeRabbit then comments "Review limit reached" and drops every `@coderabbitai review` until the time it names. It does not queue them. While the limit lasts, CodeRabbit edits its first comment on the pull request to say when the review becomes available. Read that time instead of guessing, then comment `@coderabbitai review` again.

CodeRabbit also skips a pull request with more changed files than the plan allows, counted after `reviews.path_filters` ([plans](https://docs.coderabbit.ai/management/plans)). Split it into smaller pull requests.

Each `@coderabbitai review` costs one review. To save them:

- Push the fixes of one round together, then request one review.
- Do not push, rebase, or click "Update branch" while a review runs: CodeRabbit discards it and still counts it.
- Request reviews one pull request at a time, so a request does not hit the limit and get dropped. When several sessions wait for a review, agree on the order.

When a critical pull request cannot wait for a slot, the maintainer can authorize a usage-based "On demand" review. It costs 0.25 USD per reviewed file. The maintainer authorizes it one review at a time; agents never enable it.

## The flow for a critical pull request

1. Commit your change and run `bun run review:local`. A completed review writes a stamp for the exact diff. Otherwise the command prints why there is no stamp.
2. Read the findings file it names before you fix or answer a finding. The printed lines are only summaries.
3. Fix the findings in a new commit and run `bun run review:local` again.
4. Push. The pre-push hook refuses a critical change without a stamp, and prints how to push with a reason when the CLI cannot run. `git push --no-verify` skips this check without a message, but `coderabbit-gate` still requires a review of the pull request.
5. Open the pull request and comment `@coderabbitai review` once. The required check `coderabbit-gate` stays red until a completed CodeRabbit review covers the head commit's diff. A merge of `origin/main` that touches other paths, or a commit only to excluded paths, keeps the review. After you push fixes, comment `@coderabbitai review` once again only if `coderabbit-gate` asks for a review.

## Round cap

At most 2 CLI rounds per branch. A pull request gets 2 full CodeRabbit rounds, and later rounds review only fixes of critical or major findings. On PR #3, rounds after the second found only minor edge cases while the shared quota ran out.

- CLI: from round 3, `review:local` runs no review and prints the push command. Fix only critical or major findings and file the others as an issue.
- Pull request: after round 2, only critical or major findings change code. Answer each minor finding in its thread, resolve it, and file it as an issue. A new commit needs a new review before `coderabbit-gate` passes, so an unchanged branch keeps the review it has. The gate prints the round but never blocks on it.

A finding that describes an unfixed vulnerability never goes to an issue or a thread answer: tell the maintainer in the session ([`docs/findings.md`](findings.md)).

When a finding does not apply, say why in its thread. CodeRabbit keeps the answer as a learning for later reviews.

## Code scanning alerts on a pull request

CodeQL and zizmor open a review thread for each new alert on lines that the pull request changes, and the `main` ruleset requires every thread resolved before the merge. An alert on other lines appears only in the **Security** tab, where the weekly routine reads it. Fix the alert. If it is not real, say why in the thread and resolve it. An accepted zizmor exception goes in `.github/zizmor.yml` with its reason.

## Maintainer approval for changes to the controls

The required check `controls-guard` ([`scripts/ci/controls-guard.ts`](../scripts/ci/controls-guard.ts)) fails a pull request that changes a control until the maintainer reviews it and adds the `maintainer-approved` label. When it fails, it lists every control path and prints the command the maintainer runs.

`CONTROL_PATHS` in the script is the full list: CI and Git hooks, the scripts that a required check or hook runs, the review rules, the lint, type check, and format configs, the build and install settings, and the agent rules. Our own skills under `.agents/skills/` are not controls, except a file in them that makes a tool run commands or changes installed code (`COMMAND_PATHS`). A `package.json` counts only when a field in `MANIFEST_FIELDS` changes, such as `scripts` or `overrides`, so a dependency update needs no label. `LEFT_OUT` lists the paths that are not controls on purpose, each with its reason.

A new push, a reopened pull request, or a new base branch revokes the approval: the workflow removes the label. The check also rejects a label that is older than the head commit or the base change, and prints what to do.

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

The check also fails when GitHub lists fewer changed files than the pull request has, such as past its 3000-file limit. The label does not clear that failure: split the pull request until GitHub lists every changed file.

### Accepted limits

- The step in `controls-guard.yml` that removes the label is inline shell with no tests. It fails closed: when it cannot read or remove the label, the job fails and the pull request stays blocked.
- Re-running an old failed run can remove a valid label, because the re-run reuses the old event, such as a push. It fails closed: the check fails, so add the label again.
- `--pr` accepts any number that `Number()` parses, such as `7.0` or `0x7`. Its only caller is the workflow, which passes the pull request number from the event.
- A `patchedDependencies` entry can name a file that does not end in `.patch`, and a later edit to that file is not a control. Adding or changing the entry is a control, so the maintainer sees the file name when approving it, and `bun patch` always writes `.patch` files.

When a second maintainer with write access joins, replace the label with a `CODEOWNERS` file that owns the control paths and a ruleset that requires a code owner's review. The label exists because a solo maintainer cannot approve their own pull request.

The label stops mistakes, not bad intent. Agents use the maintainer's GitHub token, so GitHub cannot tell who added the label, and the check does not try. Selene #970 tracks a separate identity for agents, which would let the check require the maintainer.
