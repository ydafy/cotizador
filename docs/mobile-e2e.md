# Mobile end-to-end tests

Maestro taps the real screens of the mobile app on an Android emulator, against this worktree's local Supabase stack. Unit tests and the HTTP harnesses in `apps/mobile/scripts/` call the same functions as the screens, but only Maestro sees what the user sees: the auth gate, the keyboard, double taps, and the navigation between screens.

Today the tests run on your machine. CI comes later (see "Decisions").

## Set up once

1. Install Java 17 or later and set `JAVA_HOME`. Temurin 21 works.
2. Install Android Studio and create an emulator in Device Manager. Check that `adb` and `emulator` run from a terminal.
3. Install Maestro 2.13.0, the version that `MAESTRO_VERSION` in [`scripts/dev/mobile-e2e.ts`](../scripts/dev/mobile-e2e.ts) pins. On Windows, Maestro runs natively; do not use WSL.
   1. Download `maestro.zip` from the [2.13.0 release](https://github.com/mobile-dev-inc/maestro/releases/tag/cli-2.13.0).
   2. Extract it to `C:\maestro`, so that `C:\maestro\bin\maestro.bat` exists.
   3. Add `C:\maestro\bin` to `PATH` under Settings, System, About, Advanced system settings, Environment Variables. Do not use `setx`: it cuts a long `PATH`.
   4. In a new terminal, `maestro --version` prints `2.13.0`.
4. Sign in to Expo, because the build runs on EAS: run `bunx eas-cli login` in `apps/mobile`, then check that `bunx eas-cli whoami` lists the `unu-mx` account. Where nobody can sign in, such as CI, set `EXPO_TOKEN` to an access token instead.

To move to a newer Maestro, change `MAESTRO_VERSION` and these steps in the same pull request.

## Run the tests

1. Start this worktree's stack with `bun run db:start`, and start the emulator.
2. Build and install the app: `bun run mobile:e2e:build`. It builds the `e2e` profile of [`apps/mobile/eas.json`](../apps/mobile/eas.json) on EAS, waits for it, downloads the APK, and installs it on the emulator. A build waits in the EAS queue and counts against the plan, so rebuild only after a change to the app's code. The build calls `http://127.0.0.1:54321` with the local publishable key, which the Supabase CLI sets the same on every machine, so one build serves every worktree and branch.

   The build runs on EAS because it fails on Windows: Bun keeps packages in a store with long folder names, and CMake repeats that path inside the build folder of every native C++ library, past the 260 characters that the Android build tools accept.

3. Run the flows: `bun run test:mobile-e2e`.

The command stops before it touches the emulator or the data when Maestro, an emulator, the stack, or the installed app is missing, and names the step that fixes it. Then it forwards the stack's port to the emulator, turns off animations and stylus handwriting, creates the flow's company and invitation, runs every flow in `apps/mobile/.maestro/`, and deletes what it created, whether the flows passed or not. The JUnit report goes to a `report.xml` file next to the flows, which Git ignores. Maestro keeps the screenshots and logs of failed flows in the `.maestro` folder of your home folder.

The flows use the test number `+525500000001` with the code `111111` from `supabase/config.jsonc`. The command refuses to start when that number already has an account or a pending invitation on the local stack, because it never deletes rows it did not create. `apps/mobile/scripts/sign-in.harness.ts` uses the same number, so do not run both at once. If a run was killed before it cleaned up, run `bun run db:reset`.

## Write a flow

- Put one flow per file in `apps/mobile/.maestro/`. `config.yaml` there is the workspace config, not a flow.
- Select elements by `testID`, as `id:` in the flow. Add a `testID` to the component when it has none. `Button` takes one.
- Wait with `extendedWaitUntil` or Maestro's own waiting. Never use a fixed sleep.
- Pass test data with `-e NAME=value` in `scripts/dev/mobile-e2e.ts` and read it as `${NAME}`.
- Start each flow with `launchApp` and `clearState: true`, so no flow depends on another.

## Decisions

- A release APK, not Expo Go or a development build. A development build sends `clearState` back to the Expo launcher, and its dev menu button takes taps. A release build bundles the JavaScript, so no Metro server is needed. Expo's own Maestro guide also tests a built APK.
- The e2e variant (`APP_VARIANT=e2e` in [`apps/mobile/app.config.ts`](../apps/mobile/app.config.ts)) installs as `mx.cotizador.app.e2e`, next to the normal app. It is the only build that allows plain HTTP, which the local stack needs. Every other build gets `app.json` unchanged.
- `adb reverse` forwards the emulator's port 54321 to the running stack's port, which differs per worktree and branch. `bun run test:mobile-e2e` checks that the stack's publishable key matches the `e2e` profile's before it runs a flow.
- The `e2e` profile uses the `development` environment of EAS, which holds no variables, and sets every variable itself, so no staging or production value, such as the Sentry DSN, reaches the build.
- Local runs come first. CI will run the flows with GitHub Actions and an Android emulator, because a CI job can start the local stack. The `maestro` job of EAS Workflows cannot reach a local stack and is in alpha, and Maestro Cloud needs a hosted backend and a paid plan.
