# Minimum supported app version (#22)

Status: closed

The database stores the minimum supported mobile version per platform, and the mobile version gate reads it. Issue #22, roadmap #14. Branch `feat/min-app-version`.

## Specs

- S1. Issue #22: "The database row the mobile version gate reads (`min_version_android`, `min_version_ios`, readable by anon and authenticated). Source: setup L7." Decided shape: table `public.app_versions` with one row per platform (`platform` is `android` or `ios`, primary key; `min_version` is a semver `major.minor.patch` string checked by a constraint, or null for no minimum).
- S2. The table is global, not scoped to a company: the store binary is the same for every company and the gate runs before sign-in. This is a documented exception to ADR 0003 (one line in the ADR and in the schema comment).
- S3. `anon` and `authenticated` may only read it. No client role may insert, update, or delete. pgTAP tests per role: anon, authenticated (owner and seller), another company's member, and that writes are refused.
- S4. The minimum changes only through a migration in a pull request, which CI applies. Never edit the remote row by hand. Document the procedure (where to look: `docs/go-live.md` or the release doc).
- S5. A test fails when a minimum in the migrations or seed is greater than the version in the mobile app config (`app.json`/`app.config.ts`), so the minimum never locks out every installed version.
- S6. `fetchMinimumVersion` in `apps/mobile/src/features/app-version/lib/fetch-minimum-version.ts` reads the row for `Platform.OS` with the existing Supabase client and returns its `min_version` or null. Any error throws, and the existing gate already fails open (`resolveVersionGate`). Other platforms return null.
- S7. Out of scope: the recommended (soft) version and its dismissible prompt, tracked as its own idea issue.

## Tasks

| ID  | Specs | What                                                                 | Route  | Commit  |
| --- | ----- | -------------------------------------------------------------------- | ------ | ------- |
| T1  | S1-S5 | Schema, migration, generated types, pgTAP tests, ADR 0003 line, docs | worker | 71c5da3 |
| T2  | S6    | Mobile fetcher and its tests                                         | worker | 44045b7 |

## Log

- L1 (2026-12-17): Maintainer: "okey me gutsa el 17 y 22, sobre todo porue ya arrancamos algo visual de la app ... y sobre 22, creo que poemos usar esta seison no?"
- L2 (2026-12-17): Research (Firebase Remote Config minimum-version guide, Supabase app_config pattern, release-engineering guides): apps read a small config at startup and fail open; a hard floor moves rarely and on evidence; the floor must never exceed the version live in the store. A generic key/value `system_settings` table was rejected for now: it loses column types and checks, and mixes public and private settings under one policy.
- L3 (2026-12-17): Maintainer chose "Sí, así": global table per platform, changed by migration, the S5 test, soft floor as a separate issue.
- L4 (2026-12-17): T1 and T2 implemented by the worker, not committed (the worker may not commit; the Commit column waits for the parent's commits). `public.app_versions` (enum `app_platform`, semver check, select-only grant and policy for anon and authenticated, nothing for service_role) in `supabase/schemas/20_app_versions.sql`, migration `20261218003649_store_minimum_app_version.sql` with both rows at null (no seed in this repository). `bun run test:db`: 10 files, 200 tests, pass (`app_versions.test.sql` 33, failed 33/33 before the table existed). `db:types:check` matches; `db:lint:migrations` 0 issues. S5 guard `scripts/guards/min-app-version.test.ts`: 9 pass (3 probes failed on a stub first). S6 `fetch-minimum-version.test.ts`: 6 pass (4 failed on the old fetcher first); the hook now passes the Supabase client and `Platform.OS`. `bun run check`: 13/13 tasks, root 729 pass, mobile 207 pass.
- L5 (2026-12-17): Native review approved (lineage review-b76e1b087c458ad5, lenses risk, reliability, readability). Of its three advisories, the hook one does not apply (`VersionGatedStack` renders inside `SupabaseProvider`), and the two guard ones were fixed in b1221c9. An independent verification (security item 2) found S1-S6 met: anon and authenticated only read, service_role has no access, and the migration exposes nothing else. Its advisories were fixed in 820243b: pgTAP pins truncate refusals (204 tests), the guard reads `UPDATE ONLY`, and docs/go-live.md asks for a plain update.
- L6 (2026-12-17): Delivered in PR #121, merged after the pr-reviewer verdict "merge" and the maintainer's `maintainer-approved` label. `review:local` round 1 found 3 issues, fixed in 627744b (self-contained pgTAP rows, quote-aware guard). Round 2 found 0. CodeRabbit's pull request review found one minor issue (a minimum written as an expression gets past the text guard), declined with a reason and tracked in #122. Follow-ups: #119 (recommended version), #122 (check the migrated database in CI).
