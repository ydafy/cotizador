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

To move to a newer Maestro, change `MAESTRO_VERSION` and these steps in the same pull request.

## Run the tests

1. Start this worktree's stack with `bun run db:start`, and start the emulator.
2. Build and install the app: `bun run mobile:e2e:build`. The first build takes several minutes. Rebuild after a change to the app's code. The build calls `http://127.0.0.1:54321` and holds the local publishable key, which the Supabase CLI sets the same on every machine, so one build serves every worktree and branch.

   On Windows, the Android native build fails when a path passes 260 characters, and the paths inside the store where Bun keeps the installed packages are long. The command refuses a repository path longer than 32 characters. Build from a worktree with a short path, such as `git worktree add C:\dev\e2e <branch>`.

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
- `adb reverse` forwards the emulator's port 54321 to the running stack's port, which differs per worktree and branch. The build gets the URL and the publishable key as environment variables, never through an env file. It builds only the emulator's ABI, and it puts back `apps/mobile/package.json`, whose scripts `expo prebuild` rewrites.
- Local runs come first. CI will run the flows with GitHub Actions and an Android emulator, because a CI job can start the local stack. The `maestro` job of EAS Workflows cannot reach a local stack and is in alpha, and Maestro Cloud needs a hosted backend and a paid plan.
