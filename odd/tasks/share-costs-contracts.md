# Share costs and mix design rules between mobile and admin (#149)

Status: active

Move the platform-free rules and the Spanish copy of materials, prices and mix designs from `apps/mobile` to a new `packages/costs`, so the panel (#150, #151) uses the same code. Issue #149, roadmap #145. Branch `feat/share-costs-contracts`.

## Specs

- S1. Issue #149: "Put the Zod contracts and Spanish error messages for materials, material prices and mix designs in `packages/`, so the mobile app (#17) and the panel validate the same way and do not drift. Coordinate with the session that works on #17 in mobile."
- S2. A new `packages/costs`, in the shape of `packages/auth`: one subpath export per file, no index file, a boundary test, and nothing from an app, React Native, Expo or Sentry. `packages/contracts` stays as it is (L2, L3).
- S3. These modules move with their tests and with no change in behavior: `amounts`, `dated-prices`, `sorted-copy`, `local-date`, `material-error`, `material-form`, `price-form`, `material-rows`, `mix-design-error`, `mix-design-form`, `mix-design-rows`. The mobile app imports them from the package, with no re-export left behind.
- S4. One file, `packages/costs/src/es-MX.json`, holds the copy both apps show: field errors, save and load errors, kinds, units, price statuses and month names. Each app adds it to its i18next resources under the key `costs`. The strings do not change, and neither app keeps a copy of them. Screen copy, such as titles, hints and "Desliza hacia abajo", stays in each app.
- S5. A test fails when a message key that the package can return has no text in that file.
- S6. The package typechecks with `lib` ES2022, because Hermes lacks `Array#toSorted`.
- S7. These stay in mobile: the date picker helpers (`pickedValidFrom`, `validFromPickerDate`), the setup wizard, the screens, the role checks and the label hooks. The Supabase calls move in #150, when the panel uses them (L3).

## Tasks

| ID  | Specs          | What                                                                                               | Route  | Commit |
| --- | -------------- | -------------------------------------------------------------------------------------------------- | ------ | ------ |
| T1  | S2, S3, S4, S6 | The package with money, dates, current price and month names; the shared copy wired into both apps | worker |        |
| T2  | S3, S4, S5, S7 | Materials and prices: forms, rows, errors and their copy                                           | worker |        |
| T3  | S3, S4, S5     | Mix designs: form, rows, errors and their copy                                                     | worker |        |

The tasks run in order. Each one ends with `bun run check` green and its own commit.

## Log

- L1 (2026-12-21): Maintainer: "okey, arraquemos con 149, como dices aqui mismo en esta sesion, igual que simepre, echale una segundo ojoe invetiga en interet y bla bbla, como lo venimos ahciendo, leugo regersas con tus apuntes y recomendaciones. TE PEUDES COMUNICAR CON LAS OTRAS SEIONES si es que lo encesitas"
- L2 (2026-12-21): Research. `packages/contracts` already returns stable codes with no text, which is the approach Zod documents for apps with their own translator (https://zod.dev/error-customization). The message keys belong to the form modules, not to the contract codes, so the copy goes with the forms. i18next cannot merge `CustomTypeOptions.resources` from two packages, so each app builds one merged resource object and types it. Money and dates are built from integer cents and our own month names, not from `Intl`, so the text is the same on Hermes and in a browser. The admin session has not started #149 or #150 and agreed to a new dependency in `apps/admin`.
- L3 (2026-12-21): Maintainer, to the proposal of a new `packages/costs`, one shared copy file, the Supabase calls left for #150 and the existing gaps left for an issue: "si master, luz vrede"
