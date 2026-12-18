# Mobile end-to-end tests with Maestro

Status: closed

Issue #105. Maestro taps the real screens of a release build of the mobile app on a local Android emulator, against the worktree's local Supabase stack. MVP: one flow, run by hand with one command. CI comes later.

## Specs

- S1. The maintainer's request, verbatim: "que piensas de primero hacer el setuo de maestro en el proyefctp anets de continuar?" and "si arraquemos con eso y ahorita nos rpocupamos con lo demas, ya con maetsro nos quitamos esa espina. ANtes de empezar, ivestiga como le hacen los equipos pros o oslo devs pros para el setup profseional y recomendado y vanguardista para instalar maestro, tal vez ellos tienen tips o trucos que podemos copiar o adaptar a nuestro nivel."
- S2. The tests run on a release APK with the JavaScript bundled in, never on Expo Go or a development client. The e2e variant (`APP_VARIANT=e2e`) is the only build that allows plain HTTP, and it installs as its own package next to the normal app. The normal builds keep their package and refuse plain HTTP.
- S3. The app reaches the local stack through `adb reverse`, at the same URL the host uses.
- S4. The first flow: sign in with the test number +525500000001 and the code 111111, claim the invitation, and see the home screen. It selects elements by `testID`, waits with Maestro's own waits, and never sleeps.
- S5. A script creates the flow's company and invitation in the local stack before the flow and deletes them, the memberships, and the auth user afterwards, whether the flow passed or not.
- S6. `bun run test:mobile-e2e` runs the whole check: it checks the Maestro version, Java, an emulator, and the stack, then sets up the emulator (`adb reverse`, animations off), seeds the data, runs the flows, writes a JUnit report, and cleans up. A missing tool stops it with the step that fixes it.
- S7. The Maestro CLI version is pinned (2.13.0) in one place that the script checks.
- S8. A doc says how to install Maestro on Windows, build the e2e APK, and run the tests. The decisions are recorded with their reasons: release APK, `adb reverse`, local runs first, CI through GitHub Actions later.
- S9. Existing behavior holds: the normal builds, `bun run check`, and the existing tests are unchanged.

## Tasks

| ID  | Specs          | Route                                                                         | Commit  |
| --- | -------------- | ----------------------------------------------------------------------------- | ------- |
| T1  | S2, S9         | inline: `app.config.ts` over `app.json`, e2e variant, `expo-build-properties` | 66e2b0a |
| T2  | S4             | inline: `testID` on the sign-in, code, and home screens                       | 66e2b0a |
| T3  | S3, S5, S6, S7 | inline: seed script, runner script, root `package.json` script, tests         | 24cd141 |
| T4  | S4             | inline: the first flow; build the APK on EAS and run it on the emulator       | fb7ffdb |
| T5  | S8             | inline: docs                                                                  | 24cd141 |

## Log

- L1 (2026-12-17): The maintainer's request, verbatim: "si arraquemos con eso y ahorita nos rpocupamos con lo demas, ya con maetsro nos quitamos esa espina. ANtes de empezar, ivestiga como le hacen los equipos pros o oslo devs pros para el setup profseional y recomendado y vanguardista para instalar maestro, tal vez ellos tienen tips o trucos que podemos copiar o adaptar a nuestro nivel. Ivestiga eso y mandame tu plan"
- L2 (2026-12-17): Research: Expo's E2E guide builds an APK (`buildType: apk`) for Maestro; mybiblelog documents that a dev-client build breaks `clearState` and that its dev-menu button steals taps, so release builds; DevXTools scopes plain HTTP to the e2e build with `expo-build-properties`; `adb reverse` keeps the host URL; Maestro runs natively on Windows (not WSL) with Java 17 or later; the EAS Workflows `maestro` job is alpha and cannot reach a local stack.
- L3 (2026-12-17): Maintainer decisions: approved converting `app.json` to `app.config.ts` and adding `expo-build-properties` for the e2e variant; the maintainer installs Maestro by hand; the APK builds on the maintainer's machine. Maestro pinned to 2.13.0 (2.14.0 was 3 days old).
- L4 (2026-12-17): `app.json` stays; `app.config.ts` receives it and changes it only for `APP_VARIANT=e2e`, so the other builds and the `min-app-version` work that reads `app.json` are untouched. The invitation is claimed on sign-in, so the flow has no invitation screen.
- L5 (2026-12-17): The first local builds failed in `C:\dev\cotizador-worktrees\controls-guard-hardening`: Sentry's CMake build inside Bun's package store reached 279 characters, and the Android SDK's ninja stops at 260 even with Windows long paths on. A `subst` drive did not help (Bun's links resolve to the real path), nor a short CMake staging folder (object paths embed the source path). Maintainer decision: build from a worktree with a short path; the work moved to `C:\dev\e2e`, and the build command refuses a repository path longer than 32 characters on Windows. The build now calls `127.0.0.1:54321` and `adb reverse` maps it to the stack's port: the CLI's local publishable key is the same on every machine, so one build serves every worktree. `expo prebuild` rewrote the `android` and `ios` scripts of `apps/mobile/package.json`; the build command puts the file back.
- L6 (2026-12-17): Slice boundary: 66e2b0a and 24cd141 hold 831 authored lines, past the ~400-line slice. Choose the delivery shape (one pull request or two chained ones) when publishing.
- L7 (2026-12-17): The short path was not enough: CMake embeds the absolute path of Bun's package store inside the build folder of every native C++ library (Sentry, then react-native-screens once Sentry was left out), so local Android builds on Windows fail with any repository path. Maintainer decision: build the e2e APK on EAS. The `e2e` profile of `apps/mobile/eas.json` uses the empty `development` EAS environment (preview and production hold the Sentry DSN and the staging URL) and sets every variable itself; `bun run mobile:e2e:build` waits for the build, downloads the APK, and installs it; `bun run test:mobile-e2e` checks that the stack's publishable key matches the profile's. The local Gradle path, the path-length check, and the package.json restore were removed.
- L8 (2026-12-17): T4 verified: the EAS build (17 min) installed the APK, and `bun run test:mobile-e2e` passed twice in a row on the Pixel_9a emulator (1 flow, 25 s each), with no rows left behind. `bun run check` passes. Delivery: one pull request with three commits (variant and test ids, runner and flow, EAS build), because neither part works alone.
- L9 (2026-12-18): Merged in PR #125 (cfb40ca) with three fixes after the reviews: the seed cleans up after a partial failure (48a0a1a), a missing tool names its install step (75e9835), the downloaded APK is deleted (ef7f31a), and adb errors are kept, Maestro is bounded to 15 minutes, and the setup signs in to Expo (855642b). The first native review lineage was abandoned with the maintainer's authorization because its base was a stale `main`; `review-852f307d0f58c941` approved the real diff. pr-reviewer: merge after changing `Closes #105` to `Part of #105`. Follow-ups: #124 (seed test, stale APK check, readability) and #126 (owner flows, CI run, eas-cli pin, EAS environment guard).
