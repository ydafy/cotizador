# Admin router, Supabase client, phone sign-in and owner gate (#148)

Status: active

Sign the owner into `apps/admin` with the same phone code and invitations as the mobile app, and keep sellers and users without a company out. Issue #148, roadmap #145. Branch `feat/admin-auth`.

## Specs

- S1. Issue #148: "Add routing, the Supabase client and sign-in with the phone code (#16). Only owners get in: a seller who signs in sees "Este panel es solo para el dueño, usa la app". Auth e2e against the local stack. Base UI and TanStack per ADR 0008."
- S2. Issue #148, comment (sign-in): "Sign-in: `design/admin-desktop/01-entrar.html`. Phone, then one code input with `autocomplete="one-time-code"` and `inputmode="numeric"`, the masked number, resend, SMS and change number, the seller gate "Este panel es solo para el dueño, usa la app", and no access. Copy is the mobile `auth.*` strings."
- S3. Issue #148, comment (shell), limited by L2: "Shell: the top bar, side navigation (only the sections that exist: Inicio and Insumos), the Ctrl K palette and the drawer in `05-a-fichas-con-tendencia.html`. At 1024 px the navigation becomes an icon rail." This feature ships the top bar, the side navigation and the icon rail. The Ctrl K palette and the drawer go with #150.
- S4. The sign-in logic that does not depend on React Native moves from `apps/mobile/src/features/auth/{lib,logic}` to a new `packages/auth`, with its tests, and the mobile app imports it from there with no change in behavior (L2).
- S5. The router is TanStack Router (L2). Every route except `/entrar` requires a session and an owner membership.
- S6. The six states of `01-entrar.html`: phone, code, wrong code, seller gate, no access with a failed access check and **Reintentar**, and the dark theme at 1024 px.
- S7. Desktop layout values come from the tokens of #170 (`packages/design-tokens`), never literals.

## Tasks

| ID  | Specs      | What                                                                                | Route  | Commit           |
| --- | ---------- | ----------------------------------------------------------------------------------- | ------ | ---------------- |
| T1  | S4         | Extract `packages/auth` and switch the mobile imports                               | worker | fee3f7f          |
| T2  | S3, S5, S7 | TanStack Router, the app shell (top bar, side navigation, icon rail), UI primitives | worker | 52fd6d0, dadba38 |
| T3  | S1, S2, S6 | Supabase client, session provider, owner gate, sign-in screens, Playwright e2e      | worker |                  |

T1 and T2 run in parallel. T3 needs both.

## Log

- L1 (2026-12-20): Maintainer: "Sesión para #148. Leé #145, #148, ADR 0008 y design/admin-desktop/01-entrar.html. Proponeme alcance y plan antes de escribir. recurda que podemos si es que se puede trabajar simultanea mente en varios issues , para no ir tan lento, digo no se si podmaos pero tomalo en ceunta"
- L2 (2026-12-20): Maintainer chose, from the proposed plan: extract the auth logic to `packages/auth` instead of copying it; TanStack Router over React Router; only the top bar, side navigation and icon rail in #148, with the Ctrl K palette and the drawer in #150; T1 and T2 as two parallel workers. #150 can start in another worktree once T2 is on `main`.
- L3 (2026-12-20): Exploration for T3. `supabase/config.jsonc` `auth.sms.test_otp` maps `525500000001`, `525500000002` and `525500000003` to `111111`, `222222` and `333333`. No seed exists, so each test inserts its own company and invitations as `postgres`, as `scripts/dev/mobile-e2e.ts` does. `claim_invitation()` returns a `memberships` row whose `role` is `company_role` (`owner` or `seller`). Playwright today builds the admin against `https://supabase-e2e.invalid` and blocks external traffic, and the CI `e2e` job starts no stack. A sign-in e2e needs a build against the local stack and a CI change, which touches `.github/` and asks for the maintainer first (AGENTS.md). The CSP in `_headers` does not apply to `vite preview`.
- L4 (2026-12-20): The parent installed every dependency before T1 and T2, so neither worker touches `bun.lock`: `@tanstack/react-router` 1.171.0, `@base-ui/react` 1.9.0, `react-hook-form` 7.93.0, `@hookform/resolvers` 7.0.16 and `@supabase/supabase-js` 2.120.0 in the admin, and `@cotizador/auth` in both apps.
- L5 (2026-12-20): Maintainer chose, for the sign-in e2e in CI: a separate Playwright project for admin sign-in, run in the `database` job of `ci.yml`, which already starts the stack. The current smoke project stays as it is, with no network.
- L6 (2026-12-20): T1 in fee3f7f: 45 tests moved to `packages/auth`, 452 tests in total before and after. `auth-api.test.ts` stays in the mobile app because it tests through `createAppClient`. T2 in 52fd6d0 (primitives) and dadba38 (router and shell): `bun test src` in the admin runs 60 tests with 0 failures, and `bun run test:e2e` passes 4. The icon rail starts below the `breakpoint.wide` token (1280 px), so it shows at 1024 px. The values without a token (the 44 px target, icon sizes 16, 18 and 20 px, and the focus offset inside a chamfer) are stopgap `--admin-*` variables in `global.css`. The not-found copy "No encontramos esta página" and "Ir a Inicio" is new and waits for the maintainer.
- L7 (2026-12-20): The parent context passed its backstop, so T3 goes to a worker instead of inline. The branch has 1,740 authored lines in 3 commits before T3: slice boundary after dadba38.
- L8 (2026-12-20): T3, uncommitted. The admin builds its Supabase client with the request timeout, now `withTimeout` in `packages/auth/src/fetch-timeout.ts`; the mobile app keeps its own copy until a later change switches it. The session provider is the web version of the mobile one. The owner gate is `ownerGate()` in `apps/admin/src/features/auth/logic/owner-gate.ts`; the router reads it through the `RouterAuth` seam, which gains `beforeSignInRoute`, and the app invalidates the router on every gate change. A path that matches no route gets the gate of the panel's routes: only an owner sees the not-found page, everyone else goes to `/entrar` (`GatedNotFound`; a `beforeLoad` on the root route makes the route tree's type refer to itself). The mobile app parses phones with libphonenumber-js, which the admin lacks, so `parsePhone()` in the admin reads 10 digits as +52 and a number with + as E.164 by its shape, and passes the mobile test cases. The admin's `auth.*` strings equal the mobile app's, and a test compares them. The no-network specs of `playwright.config.ts` now sign in a faked owner (`e2e/admin/fake-owner-session.ts`), because `/` needs an owner. `bun run test:e2e:auth` (`playwright.auth.config.ts`) signs in against the local stack with the test numbers `+525500000001` and `+525500000002` and `+525500000003`, and refuses `+525500000099`; it runs with no retries, because Auth sends one code per number every 60 s. CI runs it in the `database` job after the harnesses. A `TextField` with an empty `error` is now valid.
