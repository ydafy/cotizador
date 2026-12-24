# Go-live checklist

What production needs before the pilot company uses the app. The pilot company works on production: the production Supabase project, the `production` EAS profile, and a real WhatsApp and SMS provider. Staging is for the maintainer's own tests. The mobile app ships on Android only, through the Google Play internal testing track. v1 also includes the owner's web panel, `apps/admin` (#14). The iOS items wait in [After v1: iOS](#after-v1-ios). Whenever a change adds a secret, an account, an environment variable, or a Dashboard setting, add it here in the same commit. Tick an item only when it is done and checked.

## Accounts and ownership

The maintainer creates these accounts. Agents never create or change them.

- [ ] Supabase organization with the staging and production projects.
- [x] Sentry projects for `apps/mobile` and `apps/admin`, with the alert rule "new issue, send an email". Organization `unu-zl`, alerts `Page: new or regressed issue` and `Page: high volume` (more than 100 events in an issue within an hour), both on all projects and environments, emailing the maintainer.
- [x] Expo account and EAS project for `apps/mobile`: project `cotizador` in the organization `unu-mx` (Free plan), separate from the maintainer's personal account so its build quota is its own.
- [ ] Google Play Console organization account, verified with the company's D-U-N-S number before the first upload. An organization account needs the D-U-N-S number, and Google's check can take days.
- [ ] Twilio account for the sign-in codes, with billing alerts (Usage Triggers) that email the maintainer.
- [x] GitHub repository ruleset on `main`: pull requests only, required checks, no force-push, no deletion.
- [ ] Record who owns each account and where its billing goes.

## CI and deploy setup

The workflows in `.github/workflows/` and `apps/mobile/.eas/workflows/` need these. Secrets go only in the place named, never in the repository.

GitHub:

- [x] Environments `staging` and `production` (Settings, Environments), each limited to the `main` branch. `production` lists the maintainer as a required reviewer. Before that approval, `deploy-production.yml` refuses a commit whose `ci` run on main or whose `deploy-staging` deploy did not succeed.
- [ ] Secrets in `staging`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_STAGING_PROJECT_REF`, `SUPABASE_STAGING_DB_PASSWORD`. Secrets in `production`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PRODUCTION_PROJECT_REF`, `SUPABASE_PRODUCTION_DB_PASSWORD`. The access token is a Supabase personal access token; the deploy fails and names any secret that is missing.
- [ ] Secrets for `bootstrap-company.yml` in `staging` and in `production`: `SUPABASE_URL`, the project URL, and `SUPABASE_SECRET_KEY`, a secret key (`sb_secret_...`) created for this workflow in the Dashboard (Project Settings, API Keys), each of that environment's own project. The run fails and names any secret that is missing.
- [x] Required checks in the `main` ruleset: `check`, `database`, `e2e`, `commits`, `migration-order`.
- [ ] Renovate GitHub app installed on this repository only, and its onboarding pull request merged.
- [x] CodeRabbit app enabled for this repository.
- [x] Add `coderabbit-gate` to the `main` ruleset's required checks once CodeRabbit has reviewed one pull request.
- [ ] The maintainer watches the repository, so the `ci-failure` issue that `main-failure-alert.yml` opens when `ci`, `deploy-staging`, `deploy-admin`, `deploy-production` or `zizmor` fails on main reaches their email.

Supabase:

- [ ] Staging and production projects in the same region, each with its database password saved only in its GitHub environment.
- [ ] Repository variable `STAGING_CONFIGURED` set to `true` once the `staging` environment holds its values. Until then `deploy-staging` passes with a notice instead of failing on every push to main.

Phone sign-in. `supabase/config.jsonc` sets these only for the local stack. Set them on each remote project in the Dashboard (Authentication). The Twilio auth token stays in the Dashboard, never in the repository.

- [ ] Twilio Verify service with the WhatsApp channel, and SMS as the fallback channel.
- [ ] WhatsApp sender confirmed: Twilio Verify sends WhatsApp codes to Mexican numbers from the sender this account uses. If it needs a WhatsApp sender registered with Meta, register it before the pilot.
- [ ] Phone provider on staging and production: Twilio Verify, with the account SID, the auth token, and the Verify service SID. Phone confirmations on. Pick "Twilio Verify", not "Twilio": the "Twilio" option sends Supabase's own text, which a Twilio trial refuses (error 572006).
- [ ] Code settings in the Twilio Verify service: a 6-digit code. Twilio generates the code, so Supabase does not apply its own expiry to it ([Supabase, Twilio Verify](https://supabase.com/docs/guides/auth/phone-login/twilio)). A code lasts 10 minutes, not the 300 seconds of `auth.sms` on the local stack. Twilio Support can set a lifetime from 2 minutes to 24 hours for the service ([Twilio, code validity period](https://www.twilio.com/docs/verify/api/rate-limits-and-timeouts)). Keep the default unless the maintainer asks for a shorter lifetime.
- [ ] Before User Created hook enabled on staging and production (Authentication, Hooks): Postgres function `private.before_user_created`. Without the hook, any phone number gets a code and an account. Then request a code for a number that has no account on that project and no invitation, and check that Auth answers 403 with the hook's message. The hook runs only when Auth would create an account, so a number that already signed in once gets a code without it.
- [ ] Rate limit for SMS sent per hour set on each project (Authentication, Rate Limits). The local stack uses 10 (`auth.rate_limit.sms_sent`).
- [ ] No test phone numbers on production. The only exception is one number for a review account that an owner invited on purpose, such as the Google Play review account. Staging keeps only the test numbers the maintainer uses.

Sentry:

- [x] Projects for the mobile app (React Native) and the admin (React): slugs `cotizador-mobile` and `cotizador-admin` in the organization `unu-zl`. These slugs are the values of `SENTRY_PROJECT` and `SENTRY_ORG`, not DSNs. Each project's DSN, a URL from its Client Keys (DSN) settings, goes in `EXPO_PUBLIC_SENTRY_DSN` or `VITE_SENTRY_DSN`.
- [x] Organization settings, Security & Privacy: Require Data Scrubber, Require Using Default Scrubbers, and Prevent Storing of IP Addresses on.
- [ ] An organization auth token for source map uploads, stored as `SENTRY_AUTH_TOKEN` in EAS (sensitive) and in the GitHub environment `admin-staging`, next to `SENTRY_ORG` and `SENTRY_PROJECT`.

Expo and EAS:

- [x] `bunx eas-cli init` run in `apps/mobile`, and the `extra.eas.projectId` and `owner` it writes to `app.json` committed through a pull request.
- [ ] Final app identifier chosen before the first Google Play upload. `apps/mobile/app.json` holds the placeholder `mx.cotizador.app` for `ios.bundleIdentifier` and `android.package`. EAS builds work with the placeholder. Neither identifier can change after the first upload to its store. The identifier needs no domain. The reverse-domain form is a convention that the stores do not verify.
- [x] GitHub repository connected in the Expo project settings with base directory `apps/mobile`, so the EAS workflows can run. Preview builds are manual for now (`build-preview-android.yml`); make them run on push to main once testers install them.
- [x] EAS environment variables in `preview`: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` of staging. In `preview` and `production`: `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, and `SENTRY_PROJECT` as plain text, and `SENTRY_AUTH_TOKEN` as sensitive. `EXPO_PUBLIC_APP_ENV` comes from `eas.json`. When the rename of the key variable (issue #51) merges, the maintainer renames it in the EAS `preview` environment.
- [ ] `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the EAS `production` environment, once the production Supabase project exists.
- [ ] Google Play: the app created, its first build uploaded by hand (Google requires it before uploads through the API), and a service account key added to the EAS credentials.

Cloudflare, for the admin. `deploy-admin.yml` builds `apps/admin` and deploys it with Wrangler to Cloudflare Workers static assets. A push to main updates the staging Worker `cotizador-admin-staging`, and each pull request from this repository gets a Worker Preview named `pr-<number>`.

- [x] Cloudflare account on the Workers Free plan, with the `workers.dev` subdomain `alvaro-estrada-dev`. The staging panel is at `https://cotizador-admin-staging.alvaro-estrada-dev.workers.dev`.
- [x] API token `github-actions-cotizador-admin` from the **Edit Cloudflare Workers** template, with the account policy set to this account only and the zone policy removed: a `workers.dev` deploy needs no zone permission. It expires after a year (December 2027): renew it and replace `CLOUDFLARE_API_TOKEN` before then.
- [x] GitHub environment `admin-staging` (Settings, Environments) with no branch restriction, because pull request previews deploy from their own branches. Secrets: `CLOUDFLARE_API_TOKEN` and `SENTRY_AUTH_TOKEN`. Variables: `CLOUDFLARE_ACCOUNT_ID`, `VITE_APP_ENV` (`staging`), `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` of the staging Supabase project, `VITE_SENTRY_DSN`, `SENTRY_ORG`, and `SENTRY_PROJECT`. The run fails and names any value that is missing, and a build with a missing or invalid `VITE_*` variable fails.
- [x] Repository variable `ADMIN_STAGING_CONFIGURED` set to `true` once `admin-staging` holds its values. Until then every `deploy-admin` job is skipped.
- [ ] Production Worker for the admin, once the production Supabase project exists. It needs its own Worker name, a GitHub environment limited to `main`, and the production values.

## Environments

- [ ] Every environment variable of both apps validated at startup. A missing one stops the app or the deploy.
- [ ] Staging and production keys kept apart. The apps hold only public keys.
- [ ] Secrets stored in the EAS environments and the GitHub environments, never in the repository. Cloudflare holds no secret of the admin.

## Database

- [ ] Production project created in its final region. The region cannot change later.
- [ ] Migrations applied by CI only, first to staging, then to production.
- [ ] Supabase security and performance advisors clean on production.
- [ ] Backups and their retention confirmed for the production plan.
- [ ] The pilot company and its owner invitation created by the `bootstrap-company` workflow, never by hand or in a migration. Each run takes four inputs: the environment, the company name, the owner's phone, and the owner's name. A Mexican phone is `+52` and its 10 digits. [`scripts/ops/README.md`](../scripts/ops/README.md) explains each input and what the run prints.
  1. Run it on staging, for the maintainer's own tests: Actions, **bootstrap-company**, **Run workflow**, with `environment` set to `staging`.
  2. Run it on production, for the pilot: the same workflow, with `environment` set to `production`. The run waits for the maintainer's approval.
  3. The owner signs in to the app with that phone. The app claims the invitation and gives the owner the owner membership.

## Privacy and terms

- [ ] Aviso de privacidad under the LFPDPPP, in Spanish, reachable from the mobile app, the admin, and the store listings.
- [ ] Términos y condiciones accepted by each company.
- [ ] Google Play data safety form filled from what the apps actually collect.
- [ ] Account deletion checked against Google Play's account deletion policy: a user can ask to delete their account from the app and from a web link that the store listing shows. It applies because the app creates an account when an invited person signs in. Deleting an account keeps the company's history: `memberships.user_id` refuses a silent delete (`on delete restrict`), so the deletion flow decides what to anonymize.

## Observability

- [ ] Sentry receives errors from both apps with the environment tag and source maps for each build.
- [ ] A code that WhatsApp and SMS cannot deliver makes two Sentry issues from a staging build of the app, one per `sendChannel`.
- [ ] An Auth outage reaches Sentry as "Sign-in step refresh failed" from an installed build of the app with `EXPO_PUBLIC_APP_ENV=staging`, not from Expo Go (#258). To cause one, build it with `EXPO_PUBLIC_SUPABASE_URL` pointing at a fake Auth that answers 503 to the token refresh, and open the app with an expired session.
- [ ] Personal data is off in Sentry.
- [ ] An alert reaches the maintainer when a CI run on `main` fails.

## Mobile distribution

- [ ] First builds go to Google Play internal testing, not to the public store. The pilot company installs the app from that track.
- [ ] The minimum supported app version is set, and a force update works on a real device.
- [ ] OTA updates go through EAS Workflows only.

### Raise the minimum app version

The mobile app reads the minimum supported version for its platform from `public.app_versions` at startup. An installed version below it shows the force-update screen. A row with a null `min_version` sets no minimum, and a failed read lets the app run.

1. Check the version live in the store for that platform, in Google Play Console or App Store Connect. The new minimum must not exceed it, or users have no build to update to.
2. Write a migration in a pull request that updates the row, for example `update public.app_versions set min_version = '1.2.0' where platform = 'android';`. The value is `major.minor.patch`, and the table's check refuses any other form. Write it as a plain `update` statement, not inside a `do` block or a function: the guard in `scripts/guards/min-app-version.ts` reads migrations as text and fails CI when a minimum exceeds the version in `apps/mobile/app.json`, but it cannot read inside a block.
3. CI applies the migration to staging and then to production when the pull request merges. Never edit the row on a remote project by hand, in the Dashboard or with SQL.

`bun test scripts` fails when a migration sets a minimum above the version in `apps/mobile/app.json` (`scripts/guards/min-app-version.ts`). It cannot see the store, so step 1 is still a manual check.

## Verification

- [ ] The maintainer runs the main journeys once on staging, on a real Android phone: the owner publishes a tariff, a seller quotes, a seller asks for approval below the floor, and the owner answers.
- [ ] A user of another company sees no data of the pilot company.

## After v1: iOS

In v1 the mobile app ships on Android only. These items wait until the iOS release.

- [ ] Apple Developer Program account.
- [ ] App Store Connect: the app created, and its credentials set with `bunx eas-cli credentials` so the release workflow can submit to TestFlight.
- [ ] First iOS builds go to TestFlight, not to the public App Store.
- [ ] App Store privacy details filled from what the apps actually collect.
- [ ] Account deletion checked against the App Store rule. It applies when the app lets users create accounts.
- [ ] The maintainer runs the main journeys once on staging, on a real iPhone. Also remove a test seller while the app is in the background: on the return, the app checks the access again and shows that they have none (#258).
