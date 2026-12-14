# Maintenance routine

A light weekly check of the project's state. An agent collects the data, reports what needs a decision with a recommendation, and the maintainer decides. Start it by telling an agent "Hoy es lunes, hagamos la rutina". The `maintenance-routine` skill runs this page.

Nothing changes until the maintainer decides. The one exception: the agent opens Finding or Idea issues, as [`findings.md`](findings.md) says.

## Weekly checks

1. **Renovate.** List the open Renovate pull requests and the Dependency Dashboard issue. Report each pull request that failed CI or waits for a review. Majors and Expo SDK updates go to the `dependency-review` skill.
2. **Audit.** Run `bun audit --audit-level=high`. Report each advisory with the package, the path that pulls it in, and whether a fixed version exists.
3. **Supabase advisors.** Read the security and performance advisors of the staging and production projects in the Dashboard, or through the read-only Supabase MCP when it is configured. Never run SQL against a remote project.
4. **Sentry.** List the issues first seen this week in the mobile and admin projects. For each one, say whether it is new behavior or noise.

A check that cannot run is "Could not check" with the exact blocker. Never fill it from memory.

## Report format

1. Decisions first: each item with a recommendation and the reason.
2. Then one short section per check, with the data that backs each decision.
3. Then the issues opened during the routine.

A new check enters only when it catches something that would otherwise fail silently. To add one, remove or merge another.
