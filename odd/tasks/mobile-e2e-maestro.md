# Mobile end-to-end tests with Maestro

Status: active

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

| ID  | Specs          | Route                                                                       | Commit |
| --- | -------------- | --------------------------------------------------------------------------- | ------ |
| T1  | S2, S9         | inline: `app.json` to `app.config.ts`, e2e variant, `expo-build-properties` |        |
| T2  | S4             | inline: `testID` on the sign-in, code, invitation, and home screens         |        |
| T3  | S3, S5, S6, S7 | inline: seed script, runner script, root `package.json` script, tests       |        |
| T4  | S4             | inline: the first flow; build the APK and run it on the emulator            |        |
| T5  | S8             | inline: docs                                                                |        |

## Log

- L1 (2026-12-17): The maintainer's request, verbatim: "si arraquemos con eso y ahorita nos rpocupamos con lo demas, ya con maetsro nos quitamos esa espina. ANtes de empezar, ivestiga como le hacen los equipos pros o oslo devs pros para el setup profseional y recomendado y vanguardista para instalar maestro, tal vez ellos tienen tips o trucos que podemos copiar o adaptar a nuestro nivel. Ivestiga eso y mandame tu plan"
- L2 (2026-12-17): Research: Expo's E2E guide builds an APK (`buildType: apk`) for Maestro; mybiblelog documents that a dev-client build breaks `clearState` and that its dev-menu button steals taps, so release builds; DevXTools scopes plain HTTP to the e2e build with `expo-build-properties`; `adb reverse` keeps the host URL; Maestro runs natively on Windows (not WSL) with Java 17 or later; the EAS Workflows `maestro` job is alpha and cannot reach a local stack.
- L3 (2026-12-17): Maintainer decisions: approved converting `app.json` to `app.config.ts` and adding `expo-build-properties` for the e2e variant; the maintainer installs Maestro by hand; the APK builds on the maintainer's machine. Maestro pinned to 2.13.0 (2.14.0 was 3 days old).
