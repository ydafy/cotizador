# AGENTS.md

<!-- Maintainer note:
Every line loads into every agent session. Add a rule only when an agent made the
same mistake twice or when the code cannot show it. Prefer pointers to docs over
copies. Keep this file at most 120 lines. -->

Cotizador (working name) is a B2B app for ready-mix concrete plants in Mexico. The owner of a plant enters costs and mix designs and publishes versioned tariffs. Sellers quote from their phones and negotiate above a minimum margin floor per order volume, and below the floor they ask the owner for approval in the app. The pilot runs with one company, and the data model holds many companies from day one.

## Map

Each workspace's `package.json` is the source of truth for versions. Read it instead of assuming one.

| Path           | What                                                                                                                                          | Read first                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/mobile/` | Expo app for sellers and the owner                                                                                                            | [`docs/conventions.md`](docs/conventions.md)                                                                                 |
| `apps/admin/`  | React + Vite admin for the owner                                                                                                              | [`docs/conventions.md`](docs/conventions.md)                                                                                 |
| `packages/`    | Shared code, such as Zod contracts and pricing logic                                                                                          | [`docs/conventions.md`](docs/conventions.md)                                                                                 |
| `tooling/`     | Shared configs for TypeScript, Oxlint, and Prettier                                                                                           |                                                                                                                              |
| `supabase/`    | Declarative schema, migrations, pgTAP tests, local stack                                                                                      | [ADR 0003](docs/adr/0003-scope-every-row-to-a-company.md), [ADR 0004](docs/adr/0004-store-exact-numbers-with-their-units.md) |
| `docs/`        | Decisions, conventions, launch checklist, maintenance                                                                                         | [`docs/adr/README.md`](docs/adr/README.md)                                                                                   |
| `odd/tasks/`   | One document per feature. Its `## Specs` and `## Log` say what it asks. Each starts with `Status: active` or `Status: closed` after its title |                                                                                                                              |

## Verifying a change

Choose and run these checks based on what your change touches, without being asked. Unit tests alone do not prove SQL or permissions. If Docker is not running or a tool fails, report the exact blocker instead of skipping the check. Report which checks you ran and their results.

| Your change touches          | Check                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQL, migrations, RLS, grants | `bun run test:db` on the local stack, then `bun run db:types:check` and `bun run db:lint:migrations`. Every table has a test per role: owner, seller, another company, anonymous |
| `apps/mobile/`               | `bun test` for the touched behavior, then `bun run check`                                                                                                                        |
| `apps/admin/`                | `bun test` for the touched behavior, then `bun run check` and `bun run test:e2e`                                                                                                 |
| Pricing logic                | Unit tests with the exact expected cents for every case the partners gave, then `bun run check`                                                                                  |
| `.github/`, `scripts/`       | `bun test scripts`, then `bun run check`                                                                                                                                         |

Never ask the maintainer to repeat by hand what these checks prove. Ask for a manual check only for what no tool here can see, such as copy, layout, or behavior on a real device, and say exactly what to look at.

## Where truth lives

| Question                                                     | Source                                                                                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| How does the product behave today?                           | The code and its tests                                                                                                                   |
| What was decided before, and why?                            | [`docs/adr/`](docs/adr/README.md). Engram keeps how a decision was reached                                                               |
| What does a feature ask?                                     | `odd/tasks/<feature>.md`, `## Specs` and `## Log`                                                                                        |
| Which tables, columns, and enums exist?                      | The generated Supabase types. Never invent a name                                                                                        |
| What does a domain term mean, and what is it called in code? | [`docs/glossary.md`](docs/glossary.md). Read it before you name a table or column                                                        |
| Which pricing formulas, floors, and rates apply?             | The partners. Never invent one ([ADR 0007](docs/adr/0007-negotiate-above-a-margin-floor-per-volume.md))                                  |
| Which questions wait for the partners or the maintainer?     | [Issue #15](https://github.com/ydafy/cotizador/issues/15). Add a new one there when it comes up ([`docs/findings.md`](docs/findings.md)) |
| What does production need?                                   | [`docs/go-live.md`](docs/go-live.md)                                                                                                     |
| Which conventions apply to new code?                         | [`docs/conventions.md`](docs/conventions.md)                                                                                             |
| What does the weekly routine check?                          | [`docs/maintenance.md`](docs/maintenance.md)                                                                                             |
| How do I create or remove a parallel worktree?               | [`docs/worktrees.md`](docs/worktrees.md)                                                                                                 |
| Which doc answers my question?                               | [`docs/README.md`](docs/README.md)                                                                                                       |

## Boundaries

Always:

- Test first. Write the failing test, watch it fail, then implement.
- Make the smallest complete change. Do not refactor, reformat, or "improve" files outside the request.
- Preserve uncommitted changes you did not make.
- Load the `engineering-principles` skill for money, pricing, tariffs, negotiation, RLS, grants, or a new table.
- Before you use an Expo SDK or Expo Router API that this repository does not already use, read its page in the docs of the installed SDK: `https://docs.expo.dev/versions/v<major>.0.0/`, with the major version of `expo` in `apps/mobile/package.json`.

Ask first:

- Changing TypeScript, Oxlint, Prettier, test runner, Git hook, build, Renovate, or CI configuration. Never change it to make a change pass.
- A pull request that changes a control, as `controls-guard` defines it, needs the maintainer to add `maintainer-approved` ([`docs/reviews.md`](docs/reviews.md)).

Never:

- Touch a remote database by hand. Run data-changing SQL only on the local stack.
- Apply migrations or deploy by hand. CI applies migrations.
- Put secrets in client code or logs. The apps get only public keys.
- Add AI attribution or `Co-Authored-By` lines to commits, pull requests, or issues. The commit-msg hook and CI reject them in commits.

## Skills

`.agents/skills/` holds our skills: `technical-writing`, `engineering-principles`, `dependency-review`, and `maintenance-routine`. `pr-review-discipline` is third-party, installed with the `skills` CLI and pinned in `skills-lock.json`: never edit it, and load it only inside the `pr-reviewer` subagent, never for your own pushes or pull requests. This file wins over any skill.

## Commands

Run from the repository root. `package.json` is the source of truth for scripts. Read it before you run one that is not listed here.

- `bun run mobile` starts the Expo app, `bun run admin` starts the admin panel, and `bun run dev` starts both through Turbo.
- `bun run check` runs lint, the format check, typecheck, and tests through Turbo. It passes with zero errors before every commit.
- `bun test` runs the tests. Run one file with `bun test <path>`.
- `supabase test db` runs the pgTAP tests against the local stack.
- `bunfig.toml` blocks package versions newer than 3 days. If an install fails, pick an older version. Do not change the setting.

## Git

- A delicate pull request, as [ADR 0010](docs/adr/0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md) defines it, merges only after the `pr-reviewer` subagent returns "merge". The writing session may launch it with only the pull request number, posts every verdict on the pull request, and follows it. It launches it again only for a new head commit. "do not merge" or a second "merge after changes" goes to the maintainer.
- Use Conventional Commits. The commit-msg hook rejects other headers.
- Target about 400 changed lines per commit, generated files included. Plan the split when you plan the task, one commit per layer (SQL, shared code, UI).
- Generated files, such as the Supabase types, go in the same commit as the migration that produced them.
- Keep commits scoped: code, tests, and migration for one behavior go together.

## Findings outside the current work

When you find a bug, gap, or idea that is not part of the task, do not fix it. Open a GitHub issue with `bun run issue:new` without asking first and continue. Search for a duplicate first, attach the issue to its roadmap, and relate it to the connected issues so the context is not lost. A vulnerability is the exception: while it is unfixed, never describe it in an issue, a pull request, a commit message, or any repository file. Tell the maintainer in the session. The procedure is in [`docs/findings.md`](docs/findings.md).

## How we work

- Code, identifiers, comments, tests, commits, and docs are in English. UI copy is Spanish for Mexico with "tú" ([`docs/conventions.md`](docs/conventions.md)).
- Speak up. When you see a risk or a better practice, say so with a recommendation and ask for a decision. Sort it by the foundation-versus-capacity rule in [`docs/conventions.md`](docs/conventions.md).
- CodeRabbit reviews only on request, and only critical pull requests need it. The `coderabbit-gate` check blocks a pull request that touches a critical path (SQL, pricing, auth, workflows: [`scripts/ci/coderabbit-gate.ts`](scripts/ci/coderabbit-gate.ts)) until a completed review covers the head commit's diff. Open the pull request after `review:local` is clean. Comment `@coderabbitai review` once per round, only when the gate asks for a review. Do not request a review for other pull requests: the weekly budget is shared ([`docs/reviews.md`](docs/reviews.md)).
- Before you push a critical pull request, run `bun run review:local`. The pre-push hook refuses the push otherwise. The CLI stops after 2 rounds. After 2 pull request rounds, only critical or major findings change code, and the gate still needs a review of each new commit. Answer minor findings, resolve them, and file them as an issue ([`docs/reviews.md`](docs/reviews.md)).
- If an unrelated failure blocks verification, report the command and its output and stop for a decision. Never weaken a test to get green.
