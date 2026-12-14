# Go-live checklist

What production needs before the pilot company uses the app. Whenever a change adds a secret, an account, an environment variable, or a Dashboard setting, add it here in the same commit. Tick an item only when it is done and checked.

## Accounts and ownership

The maintainer creates these accounts. Agents never create or change them.

- [ ] Supabase organization with the staging and production projects.
- [ ] Sentry projects for `apps/mobile` and `apps/admin`, with the alert rule "new issue, send an email".
- [ ] Expo account and EAS project for `apps/mobile`.
- [ ] Apple Developer Program account.
- [ ] Google Play Console account.
- [ ] GitHub repository ruleset on `main`: pull requests only, required checks, no force-push, no deletion.
- [ ] Record who owns each account and where its billing goes.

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
