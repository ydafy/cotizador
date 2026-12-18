# controls-guard follow-ups (#86)

Status: active

Closes the open items of #86 after PR #107: tighter workflow test, a weekly check that the guard is still enforced, supply-chain manifest fields as controls, and the rest recorded as accepted limits. Branch `fix/controls-guard-followups`.

## Specs

- S1. The workflow test fails unless `.github/workflows/controls-guard.yml` has exactly one `actions/checkout` step and exactly one `ref:` key, whose value is `${{ github.event.pull_request.base.sha }}`. A `refs/pull/<n>/merge` ref or `merge_commit_sha` must fail it (pr-reviewer verdict on #107, item 1).
- S2. The weekly routine (`docs/maintenance.md`, and `.agents/skills/maintenance-routine/SKILL.md` only if it needs a pointer) gains a check, run with the maintainer's own `gh` session: the repository Actions policy that lets `controls-guard` run on `pull_request_target` exists, `controls-guard` is a required check of the main ruleset, and it is pinned to GitHub Actions (`integration_id` 15368). A missing piece is reported as a decision. No admin token goes into CI.
- S3. `trustedDependencies`, `overrides`, `resolutions` and `patchedDependencies` in a `package.json` count as controls, and so does `patches/**`. The guard's message names the manifest fields that changed instead of always saying "(scripts or lint-staged changed)" (#86 native review addition).
- S4. `docs/reviews.md` records as accepted limits, each with its reason: the revoke step is inline shell without tests (fails closed), re-running an old failed run can remove a valid label (fails closed; add it again), `--pr` accepts loose numbers (its only caller is the workflow). It groups the control paths into bullets, and says that when a second maintainer with write access joins, `CODEOWNERS` with required code-owner review replaces the label (a solo maintainer cannot approve their own pull request).
- S5. Out of scope: Allstar, safe-settings, or a scheduled CI check of the ruleset (needs an admin token in CI).

## Tasks

| ID  | Specs | What                                                | Route  | Commit                                                                                   |
| --- | ----- | --------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------- |
| T1  | S1-S4 | Workflow test, manifest fields, routine check, docs | worker | `fix(ci): close the controls-guard follow-ups` (one commit; SHA recorded after it lands) |

## Log

- L1 (2026-12-17): Maintainer: "okey, arranquemos master, empeiza con ese iisue, Igual anets de emepzar, dale una segunda ojeada a loq ue dice el issue, ibetsiga como lo atacrian o lo atacan los equipos pros o solo devs pros y leugo me persentas el plan".
- L2 (2026-12-17): Research: CODEOWNERS with required code-owner review is the standard, but a solo maintainer cannot approve their own pull request, so the label guard stays. Drift tools (Allstar now self-hosted only; safe-settings misses removed ruleset rules, github/safe-settings#655) are heavy for one maintainer; a weekly `gh api` check fits. Bun runs lifecycle scripts only for `trustedDependencies`.
- L3 (2026-12-17): Maintainer approved the plan: "arranca".
- L4 (2026-12-17): T1 done. S1: `checksOutOnlyTheBase` in `scripts/ci/controls-guard.test.ts` requires one `actions/checkout` and one `ref:` equal to the base SHA; with the old `toContain` logic the variants with a second checkout of `refs/pull/1/merge` or `merge_commit_sha` passed (RED), with the strict logic all four variants fail and the real workflow passes. S3: four manifest fields and `patches/**` are controls; the line names the changed fields, e.g. `(trustedDependencies changed)`. RED 11 failing of 135, GREEN 135 of 135. S2: `docs/maintenance.md` check 6; live read-only results: Actions enabled `true`; policy 34796 active, `pull_request_target`, include `.github/workflows/controls-guard.yml`; ruleset 29442979 on main requires `{"context":"controls-guard","integration_id":15368}`. S4: accepted limits, bulleted control paths and the `CODEOWNERS` note in `docs/reviews.md`. Checks: `bun test scripts/ci/controls-guard` 135 pass, `bun test scripts` 749 pass, `bun run check` 13 of 13 tasks and Prettier clean.
