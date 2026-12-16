# Go-live checklist

What production needs before the pilot company uses the app. Whenever a change adds a secret, an account, an environment variable, or a Dashboard setting, add it here in the same commit. Tick an item only when it is done and checked.

## Accounts and ownership

The maintainer creates these accounts. Agents never create or change them.

- [ ] Supabase organization with the staging and production projects.
- [x] Sentry projects for `apps/mobile` and `apps/admin`, with the alert rule "new issue, send an email". Organization `unu-zl`, alerts `Page: new or regressed issue` and `Page: high volume` (more than 100 events in an issue within an hour), both on all projects and environments, emailing the maintainer.
- [x] Expo account and EAS project for `apps/mobile`: project `cotizador` in the organization `unu-mx` (Free plan), separate from the maintainer's personal account so its build quota is its own.
- [ ] Apple Developer Program account.
- [ ] Google Play Console account.
- [x] GitHub repository ruleset on `main`: pull requests only, required checks, no force-push, no deletion.
- [ ] Record who owns each account and where its billing goes.

## CI and deploy setup

The workflows in `.github/workflows/` and `apps/mobile/.eas/workflows/` need these. Secrets go only in the place named, never in the repository.

GitHub:

- [x] Environments `staging` and `production` (Settings, Environments), each limited to the `main` branch. `production` lists the maintainer as a required reviewer. Before that approval, `deploy-production.yml` refuses a commit whose `ci` run on main or whose `deploy-staging` deploy did not succeed.
- [ ] Secrets in `staging`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_STAGING_PROJECT_REF`, `SUPABASE_STAGING_DB_PASSWORD`. Secrets in `production`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PRODUCTION_PROJECT_REF`, `SUPABASE_PRODUCTION_DB_PASSWORD`. The access token is a Supabase personal access token; the deploy fails and names any secret that is missing.
- [x] Required checks in the `main` ruleset: `check`, `database`, `e2e`, `commits`, `migration-order`.
- [ ] Renovate GitHub app installed on this repository only, and its onboarding pull request merged.
- [x] CodeRabbit app enabled for this repository.
- [x] Add `coderabbit-gate` to the `main` ruleset's required checks once CodeRabbit has reviewed one pull request.
- [ ] The maintainer watches the repository, so the `ci-failure` issue that `main-failure-alert.yml` opens when `ci`, `deploy-staging` or `deploy-production` fails on main reaches their email.

Supabase:

- [ ] Staging and production projects in the same region, each with its database password saved only in its GitHub environment.
- [ ] Repository variable `STAGING_CONFIGURED` set to `true` once the `staging` environment holds its values. Until then `deploy-staging` passes with a notice instead of failing on every push to main.

Sentry:

- [x] Projects for the mobile app (React Native) and the admin (React): slugs `cotizador-mobile` and `cotizador-admin` in the organization `unu-zl`. These slugs are the values of `SENTRY_PROJECT` and `SENTRY_ORG`, not DSNs. Each project's DSN, a URL from its Client Keys (DSN) settings, goes in `EXPO_PUBLIC_SENTRY_DSN` or `VITE_SENTRY_DSN`.
- [x] Organization settings, Security & Privacy: Require Data Scrubber, Require Using Default Scrubbers, and Prevent Storing of IP Addresses on.
- [ ] An organization auth token for source map uploads, stored as `SENTRY_AUTH_TOKEN` in EAS (sensitive) and Vercel, next to `SENTRY_ORG` and `SENTRY_PROJECT`.

Expo and EAS:

- [x] `bunx eas-cli init` run in `apps/mobile`, and the `extra.eas.projectId` and `owner` it writes to `app.json` committed through a pull request.
- [ ] Final app identifier chosen before the first store upload, together with the Apple and Google accounts. `apps/mobile/app.json` holds the placeholder `mx.cotizador.app` for `ios.bundleIdentifier` and `android.package`; EAS builds work with it, but neither can change after the first store upload. It needs no domain: the reverse-domain form is a convention that the stores do not verify.
- [x] GitHub repository connected in the Expo project settings with base directory `apps/mobile`, so the EAS workflows can run. Preview builds are manual for now (`build-preview-android.yml`); make them run on push to main once testers install them.
- [x] EAS environment variables in `preview`: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` of staging. In `preview` and `production`: `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, and `SENTRY_PROJECT` as plain text, and `SENTRY_AUTH_TOKEN` as sensitive. `EXPO_PUBLIC_APP_ENV` comes from `eas.json`. When the rename of the key variable (issue #51) merges, the maintainer renames it in the EAS `preview` environment.
- [ ] `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the EAS `production` environment, once the production Supabase project exists.
- [ ] Google Play: the app created, its first build uploaded by hand (Google requires it before uploads through the API), and a service account key added to the EAS credentials.
- [ ] App Store Connect: the app created, and its credentials set with `bunx eas-cli credentials` so the release workflow can submit to TestFlight.

Vercel:

- [ ] Project with root directory `apps/admin` and the Vite preset. Variables for Production and Preview: `VITE_APP_ENV` (`production` or `staging`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`. A build with a missing or invalid `VITE_*` variable fails.

## Environments

- [ ] Every environment variable of both apps validated at startup. A missing one stops the app or the deploy.
- [ ] Staging and production keys kept apart. The apps hold only public keys.
- [ ] Secrets stored in the EAS environments, the admin host, and GitHub Actions, never in the repository.

## Database

- [ ] Production project created in its final region. The region cannot change later.
- [ ] Migrations applied by CI only, first to staging, then to production.
- [ ] Supabase security and performance advisors clean on production.
- [ ] Backups and their retention confirmed for the production plan.
- [ ] The pilot company and its owner created through the app or a reviewed migration, never by hand.

## Privacy and terms

- [ ] Aviso de privacidad under the LFPDPPP, in Spanish, reachable from the mobile app, the admin, and the store listings.
- [ ] Términos y condiciones accepted by each company.
- [ ] App Store privacy details and Google Play data safety form filled from what the apps actually collect.
- [ ] Account deletion checked against the App Store rule. It applies when the app lets users create accounts.

## Observability

- [ ] Sentry receives errors from both apps with the environment tag and source maps for each build.
- [ ] Personal data is off in Sentry.
- [ ] An alert reaches the maintainer when a CI run on `main` fails.

## Mobile distribution

- [ ] First builds go to TestFlight and Google Play internal testing, not to the public stores.
- [ ] The minimum supported app version is set, and a force update works on a real device.
- [ ] OTA updates go through EAS Workflows only.

## Verification

- [ ] The maintainer runs the main journeys once on staging, on a real iPhone and a real Android phone: the owner publishes a tariff, a seller quotes, a seller asks for approval below the floor, and the owner answers.
- [ ] A user of another company sees no data of the pilot company.
