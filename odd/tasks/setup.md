# Repository setup

Day-one foundation for the concrete quoting app: monorepo, tooling, docs, database, CI. No product feature lands here; product work starts in its own feature document once this one closes.

Rule for every task: a foundation (cheap now, expensive later) goes in now; a capacity (a problem we do not have yet) waits for the problem. A tool that exists replaces a custom script.

## Specs

- S1. "quiero una base solida desde el inicio, y que no me pase como selene que contrui una base mala el dia una y la fui arregllando duarnte crecia el repo"
- S2. Monorepo with Bun workspaces and Turborepo ("luz verde para turbo"): `apps/mobile` (Expo, sellers and owner), `apps/admin` (React + Vite), `packages/*`, `tooling/*` (shared configs), `supabase/`, `docs/`, `odd/tasks/`.
- S3. TypeScript strict with `noUncheckedIndexedAccess` and zero errors from the first commit. Oxlint (with Expo's `oxlint-config-universe` for the mobile app) for lint, Prettier for formatting. One `bun run check` runs lint, format check, typecheck and tests through Turbo.
- S4. Husky: pre-commit runs lint-staged, commit-msg rejects non-Conventional headers and attribution lines, pre-push runs `turbo run test --affected`. CI is the real gate.
- S5. Supabase: local stack through the Supabase CLI (its Docker only, no own docker-compose), ports distinct from Selene's so both stacks can run at once, declarative schemas, migrations only through CI, pgTAP through `supabase test db` with tests that create their own rows (no seed dependency), generated types kept current and checked in CI. Remote: staging and production projects. "nunca tocar la base remota a mano".
- S6. Every table arrives with its RLS test per role (owner, seller, another company, anonymous).
- S7. Docs from day 1, small, one owner per topic: `AGENTS.md`, `docs/adr/` (template plus ADRs for decisions already taken), `docs/conventions.md`, `docs/go-live.md` (privacy notice under LFPDPPP), `docs/findings.md`. No `decision-log.md`.
- S8. Skills adapted from Selene: technical writing, verify (local stack per role), engineering principles (new content), dependency review, a light maintenance routine. No Envia skill.
- S9. CI on GitHub Actions: install, `bun run check`, `supabase test db`, types check, migration lint, commit messages, migration-order check, alert when a run on `main` fails. EAS Workflows for mobile builds, store submission and OTA updates. Admin web previews per pull request.
- S10. Renovate: one grouped pull request a month for patch and minor updates, `minimumReleaseAge` 3 days, automerge for devDependencies after CI, Expo packages excluded (updated with `expo install --fix`). Verify Renovate reads `bun.lock`. No custom dependency report script. `bunfig.toml` keeps `minimumReleaseAge = 259200`.
- S11. Sentry free Developer plan, minimal: SDK in mobile and admin, source maps per build, environment tag, PII off, one alert rule "new issue → email".
- S12. Environment variables validated with Zod at startup; a missing variable stops the app or the deploy.
- S13. Shared Zod contracts between apps and server; minimum supported app version (force update) in the mobile app from day 1.
- S14. Harness convention ready (`scripts/verify/` and a `verify:harnesses` runner) with no harness until a flow crosses several components.
- S15. Repository private in the maintainer's GitHub account (`ydafy`), transferred to an organization once the product has a name. Ruleset on `main`: pull requests only, required checks, no force-push, no deletion.
- S16. Product rules already decided (recorded as ADRs, not built here): multi-company data model with `company_id` and RLS from day 1; money as integer cents, percentages as basis points, physical quantities as exact numerics with units in the column name, no floats; tariffs versioned and every quote keeps its tariff version; own product brand with semantic tokens (a company later sets logo and one accent color); negotiation by a minimum margin floor per order volume, with an in-app approval request to the owner below the floor. Never invent pricing formulas: the partners provide them.

## Tasks

| ID  | Specs        | Work                                                                                                                                          | Route  | Commit                    |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------- |
| T1  | S2-S4, S10   | Monorepo skeleton: root config, `tooling/`, Turbo, Oxlint, Prettier, Husky, commit-message check with tests, `bun run check`, Renovate config | worker | d557bc4                   |
| T2  | S7, S8, S16  | `AGENTS.md`, docs, ADRs, skills, issue and PR templates, `SECURITY.md`                                                                        | worker | e9b14c5                   |
| T3  | S5, S6       | Supabase init (ports, declarative schemas, pgTAP harness, `db:types`, migration lint)                                                         | worker | ea7f4c0, 83e54bf, 9d60903 |
| T4  | S11-S13      | `apps/mobile` from the prototype: Restyle tokens, env validation, Sentry, minimum app version, tests                                          | worker |                           |
| T5  | S3, S11, S12 | `apps/admin`: Vite + React, env validation, Sentry, Playwright smoke                                                                          | inline |                           |
| T6  | S9, S14, S15 | GitHub Actions, EAS Workflows, harness runner, GitHub repository and ruleset                                                                  | inline |                           |

Maintainer steps (accounts only the maintainer can create): Supabase staging and production projects, Sentry projects, Expo/EAS project, Apple and Google developer accounts.

## Log

- L1 (2026-12-13, maintainer): "perfecto master, ya te vas dando una idea,. digo no vamos a podeer aterrizar todo ahorita, asi que mejor emepzamos y mediante avanazmos ocn todo el setup vamos dscrubriendo cosas y mejorando cosas agregano o descarrtando. Enotnces sin mas, puedes emepzar, si ocupas ayuda mia en algo o lo que sea me avisas, tamebin peuds apoyarte de la memoria y el repo selene sobre cosas, ejemplo el setup con github, como esta mi config con expo, snetry, doker, supabase, osea ahi pueds sacr conetxto antes d pregunatrme a mi. entocnes sin mas, podemos empexzar"
- L2 (2026-12-13): Decisions from the 2026-12-11 and 2026-12-13 conversations (Engram `cotizador-concreto/product-and-stack-decisions`): Bun, Turborepo from day 1, repository in the maintainer's account, Oxlint instead of ESLint (type-aware stable since July 2026; Expo ships `oxlint-config-universe`), Prettier until oxfmt reaches 1.0 (0.82 on 2026-12-07), Renovate instead of Selene's dependency report, Sentry Developer plan (one user).
- L4 (2026-12-13): Formal specification (TLA+/TLC) is a capacity, not part of this setup. The approval flow (seller requests a price below the floor, owner approves or rejects, requests expire, tariffs get republished, the seller edits the quote while waiting) is the first candidate: its feature document evaluates a small TLA+ model before the SQL is written.
- L3 (2026-12-13): The 2026-12-11 throwaway prototype (no tests, example numbers) moved out of the repository to `C:/dev/cotizador-prototype-mobile`; T4 builds `apps/mobile` fresh and reuses its theme and screens as a reference.
- L5 (2026-12-13): T3 native review (lineage review-cbad0faf32288f9f, lenses risk and reliability) approved ea7f4c0..83e54bf. Advisory findings fixed as follow-ups: R1-001 (views and materialized views escape the RLS guard), R1-002 (SECURITY DEFINER functions executable by `authenticated` need an allowlist with a tenant check), R3-lockfile-missing-workspace (fixed in 9d60903), R3-spawn-enoent-unhandled.
