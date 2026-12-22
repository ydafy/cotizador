# Maintenance routine

A light weekly check of the project's state. An agent collects the data, reports what needs a decision with a recommendation, and the maintainer decides. Start it by telling an agent "Hoy es lunes, hagamos la rutina". The `maintenance-routine` skill runs this page.

Nothing changes until the maintainer decides. The one exception: the agent opens Finding or Idea issues, as [`findings.md`](findings.md) says.

## Weekly checks

1. **Renovate.** List the open Renovate pull requests and the Dependency Dashboard issue. Report each pull request that failed CI or waits for a review. Majors and Expo SDK updates go to the `dependency-review` skill.
2. **Audit.** Run `bun audit --audit-level=high`. Report each advisory with the package, the path that pulls it in, and whether a fixed version exists. `.github/workflows/dependency-audit.yml` lists the accepted exceptions: report each one whose check date has passed.
3. **Supabase advisors.** Read the security and performance advisors of the staging and production projects in the Dashboard, or through the read-only Supabase MCP when it is configured. Never run SQL against a remote project.
4. **Sentry.** List the issues first seen this week in the mobile and admin projects. For each one, say whether it is new behavior or noise.
5. **Local Supabase stacks.** From the main checkout, run `bun run worktree:clean --stale-stacks` without `--yes`, which only prints its plan, and `docker ps --filter name=supabase_db_ --format "{{.Names}}"`. The first one covers the stack mode stacks, and the second one lists the running classic stacks, whose database container is named `supabase_db_<project>`. A name that ends in `_cotizador` is this repository's. Report each running stack with its folder and branch, each stale stack, and each running classic stack, with the command that stops or destroys it. A forgotten stack takes about 2 GB of memory and fails silently: the machine slows down and native review START times out (#96).
6. **controls-guard enforcement.** With the maintainer's own `gh` session, run these read-only commands. No admin token goes into CI, so nothing else notices a deleted setting ([`reviews.md`](reviews.md), "Maintainer approval for changes to the controls").

   ```bash
   gh api repos/ydafy/cotizador/actions/permissions --jq '.enabled'
   gh api repos/ydafy/cotizador/actions/policies --jq '.policies[] | select(.name == "controls-guard on pull_request_target") | .id' | xargs -I{} gh api repos/ydafy/cotizador/actions/policies/{} --jq '{enforcement, include: .conditions.workflow_path.include, exclude: .conditions.workflow_path.exclude, events: [.rules[] | select(.type == "restrict_action_events") | .parameters.allowed_events[]]}'
   gh api repos/ydafy/cotizador/rules/branches/main --jq '.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[] | select(.context == "controls-guard")'
   ```

   Expected output, in order: `true`; `{"enforcement":"active","events":["pull_request_target"],"exclude":[],"include":[".github/workflows/controls-guard.yml"]}`; `{"context":"controls-guard","integration_id":15368}`. Empty output or any other value is a decision for the maintainer. Without the policy, or with the guard's workflow in its `exclude` list, the guard never starts and every pull request is blocked. Without the required check, or with another `integration_id`, a pull request that changes a control merges without the label.

A check that cannot run is "Could not check" with the exact blocker. Never fill it from memory.

## Report format

1. Decisions first: each item with a recommendation and the reason.
2. Then one short section per check, with the data that backs each decision.
3. Then the issues opened during the routine.

A new check enters only when it catches something that would otherwise fail silently. To add one, remove or merge another. Checks 5 and 6 are the exceptions. Check 5 watches the maintainer's machine, not the project, so it merges with no other check (decided on 2026-12-16, #96). Check 6 protects the review gates themselves, and no other check reads GitHub settings, so it merges with nothing (decided on 2026-12-17, #86).
