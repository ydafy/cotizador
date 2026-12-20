# Host and deploy the admin panel shell (#146)

Status: active

Deploy the current `apps/admin` placeholder to Cloudflare Workers static assets from GitHub Actions: a staging Worker from `main` and one Worker Preview per pull request, both built with staging variables. Issue #146, roadmap #145. Branch `feat/admin-hosting`.

## Specs

- S1. Issue #146: "Research the host in depth and confirm Cloudflare or pick another (#14, comment of 2026-12-19): current free plan limits and commercial use, preview deploys per pull request, custom domain, security headers. Deploy the current placeholder to staging with per-PR previews. Make `apps/admin/src/shared/env.ts` independent of the host (it keys on `VERCEL` today), and update `docs/go-live.md`, `docs/architecture/c4-containers.md` and `odd/tasks/setup.md` (they still say Vercel and \"not in version 1\"). Rule: no host-specific features unless decided on purpose."
- S2. Host: Cloudflare Workers with static assets only, no Worker script (L3). The Worker config (`wrangler.jsonc`) lives in `apps/admin` and serves the Vite build with `not_found_handling: "single-page-application"`.
- S3. Deploy from GitHub Actions with wrangler, not Workers Builds (L4): pushes to `main` deploy the staging Worker; each pull request from this repository creates or updates a Worker Preview named after the pull request and deletes it when the pull request closes. Forks and bots never get the Cloudflare credentials, which live in a GitHub environment.
- S4. The staging build and the previews use the staging values of `VITE_APP_ENV`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SENTRY_DSN`, and upload source maps to Sentry. The production Worker waits for the production Supabase project (go-live).
- S5. A deploy build with a missing or invalid `VITE_*` variable fails, on any host: the check in `env.ts` no longer keys on `VERCEL`.
- S6. Security and cache headers in a `_headers` file in the build output: a Content Security Policy that allows only what the panel uses (Supabase, Sentry), `X-Content-Type-Options: nosniff`, frame denial, a strict referrer policy, HSTS, and a long immutable cache only for hashed files under `/assets/`.
- S7. Docs: `docs/go-live.md`, `docs/architecture/c4-containers.md` and `odd/tasks/setup.md` name Cloudflare and say the panel is part of v1.

## Tasks

| ID  | Specs  | What                                                                    | Route  | Commit |
| --- | ------ | ----------------------------------------------------------------------- | ------ | ------ |
| T1  | S5     | Host-independent deploy check in `env.ts` and its tests                 | inline |        |
| T2  | S2, S6 | `wrangler.jsonc`, `_headers`, and a test of the built output            | inline |        |
| T3  | S3, S4 | Deploy workflow (staging and previews) and the maintainer's setup steps | inline |        |
| T4  | S1, S7 | Docs                                                                    | inline |        |

## Log

- L1 (2026-12-19): Maintainer: "okey si me gusta, has el roadmap, y ene sta esion atacamos el #0 que te aperec? obivo creas un woktree,"
- L2 (2026-12-19): Roadmap #145 created with sub-issues #146-#151 under #14. Worktree `admin-hosting`.
- L3 (2026-12-19): Research (Cloudflare docs and changelog, December 2026): Cloudflare recommends Workers static assets over Pages for new projects; static asset requests are free and unlimited, commercial use allowed, 100,000 Worker invocations a day only when code runs; 20,000 files per version; Worker Previews (Wrangler 4.135.0+) give each branch a stable URL with its own variables; Version URLs run against production resources and are not for pull requests; previews are public unless Cloudflare Access protects them; `_headers` applies only to asset responses. Cloudflare confirmed as the host.
- L4 (2026-12-19): Maintainer chose GitHub Actions with wrangler over Workers Builds (config in the repository and reviewed; Workers Builds stores preview build variables apart and has an open bug that wipes them, cloudflare/workers-sdk#15349).
