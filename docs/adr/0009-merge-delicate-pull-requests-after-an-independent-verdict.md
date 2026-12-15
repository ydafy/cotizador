# 0009. Merge delicate pull requests only after an independent verdict

- Status: Superseded by [0010](0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md)
- Date: 2026-12-14
- Source: issue #27; [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S9

## Context

Agents write most pull requests here and often merge them. CI proves what tests can prove, CodeRabbit gives a broad first pass on the diff, and the native Gentle review looks at the risk of single commits. None of them answers the merge question for the whole pull request: should it merge, and is it worth what it costs. When the session that wrote the code also decides the merge, nobody independent makes that call.

## Decision

- A pull request is delicate when it touches money or pricing, SQL or migrations, RLS or grants, auth, or a control (CI workflows, the ruleset, a Git hook, a required check, agent instructions).
- A delicate pull request merges only after the `pr-reviewer` subagent (`.pi/agents/pr-reviewer.md`) returns "merge", run from a session that did not write the code. A "merge after changes" verdict means the changes land and the verdict is asked again.
- `pr-reviewer` runs the third-party skill `pr-review-discipline` unmodified. Project rules live in the subagent and in `AGENTS.md`, never in an edited copy of the skill.
- Other pull requests need no verdict: CI and CodeRabbit are enough.

## Alternatives considered

- **No merge verdict.** The writing session judges its own work, which is the blind spot this closes.
- **A verdict on every pull request.** A fourth review on docs or style changes costs model runs and time for little gain.
- **An edited copy of the skill.** Loses upstream fixes and adds a skill to maintain.

## Consequences

- Merging a delicate pull request takes one more model run and a few minutes.
- The verdict package is posted in the session before the merge; findings outside the pull request become issues.
- `skills-lock.json` pins the skill; updating it follows the dependency review like any other third-party code.
