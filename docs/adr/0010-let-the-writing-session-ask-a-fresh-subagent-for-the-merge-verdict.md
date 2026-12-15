# 0010. Let the writing session ask a fresh subagent for the merge verdict

- Status: Accepted
- Date: 2026-12-14
- Source: issue #69. Replaces [0009](0009-merge-delicate-pull-requests-after-an-independent-verdict.md)

## Context

[ADR 0009](0009-merge-delicate-pull-requests-after-an-independent-verdict.md) requires a `pr-reviewer` verdict before a delicate pull request merges, run from a session that did not write the code. In practice the maintainer opens another session for every delicate pull request and asks for the verdict there. That breaks the usual flow, where the maintainer gives an issue number and one session takes it to the merge.

The verdict needs a reviewer that does not share the reasoning of the writing session. A different session is one way to get that, and a subagent is another: it starts with an empty context and reads the pull request from GitHub. The writing session can still bias a subagent through its request, because a summary or a justification carries the author's view into the verdict. The writing session also decides when to ask, so without a limit it could ask again until it gets "merge".

## Decision

- A pull request is delicate when it touches money or pricing, SQL or migrations, RLS or grants, auth, or a control (CI workflows, the ruleset, a Git hook, a required check, agent instructions).
- A delicate pull request merges only after the `pr-reviewer` subagent (`.pi/agents/pr-reviewer.md`) returns "merge" for its current head commit.
- The session that wrote the code may launch `pr-reviewer` itself. The request holds only the pull request number, with no summary, opinion, or justification. Another session may still launch it.
- `pr-reviewer` stays read-only and reads the diff and the files from GitHub.
- The writing session posts every verdict package it receives unchanged as a comment on the pull request, before it acts on it.
- The writing session launches `pr-reviewer` again only for a new head commit.
- The writing session follows the verdict. "merge" lets it merge. "merge after changes" means it lands the changes and launches `pr-reviewer` again with a new request. "do not merge" goes to the maintainer.
- A second "merge after changes" on the same pull request goes to the maintainer too.
- `pr-reviewer` runs the third-party skill `pr-review-discipline` unmodified. Project rules live in the subagent and in `AGENTS.md`, never in an edited copy of the skill.
- Other pull requests need no verdict: CI and CodeRabbit are enough.

## Alternatives considered

- **Keep ADR 0009: only another session asks.** It is independent too, but the maintainer has to open a session for every delicate pull request.
- **No merge verdict.** The writing session judges its own work, which is the blind spot ADR 0009 closed.
- **A verdict on every pull request.** A fourth review on docs or style changes costs model runs and time for little gain.
- **An edited copy of the skill.** Loses upstream fixes and adds a skill to maintain.

## Consequences

- Merging a delicate pull request still takes one more model run and a few minutes, and the maintainer no longer opens a session for it.
- Each verdict package stays on its pull request, so the maintainer can check after the merge which verdict allowed it. Findings outside the pull request become issues.
- The writing session chooses when to ask and reads the verdict itself. The rule depends on it following the verdict, and the posted comments show when it did not.
- `skills-lock.json` pins the skill. Updating it follows the dependency review like any other third-party code.
- `AGENTS.md`, `.pi/agents/pr-reviewer.md`, and `docs/reviews.md` point here and must stay in sync with this record.
