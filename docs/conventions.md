# Conventions for new code

Reference for structure, naming, and test placement. Apply these rules to every new file. `AGENTS.md` wins if the two disagree.

## Design target

Design for the volume the product has: one developer, one pilot company, and a few dozen users. Do not build for more until a measurement shows the need.

At this volume Postgres is not the limit. Manual work and data that can no longer be fixed break first. A design meets the target when:

- No routine flow needs a person to look up or repair data by hand.
- History is appended, never overwritten. A tariff change, a quote, and an approval decision each leave their own row.
- Every table that grows with use has a retention rule, or a stated reason to keep its rows forever.
- Adding a second company changes no schema ([ADR 0003](adr/0003-scope-every-row-to-a-company.md)).

## Build a foundation now, a capacity later

A foundation is cheap now and expensive later. A capacity solves a problem the product does not have yet. Build the foundation now. Wait for the problem before you build a capacity. A tool that exists replaces a custom script.

| Cost now | Cost later                                                    | Decision                                                              |
| -------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| Low      | High: migrating live data, lost history, money in flight      | Build it now, even if the pilot barely needs it                       |
| Low      | Low: purely additive (a column, table, index, job, or screen) | Build it when a feature needs it                                      |
| High     | Any                                                           | Build it now only for money, security, or data that cannot be rebuilt |

Examples of foundations: `company_id` and RLS, money in cents, versioned tariffs. Examples of capacities: caches, read replicas, partitions, white labeling.

## Money and numbers

Money is integer cents, percentages are basis points, and nothing is a float ([ADR 0004](adr/0004-store-exact-numbers-with-their-units.md)). Never invent a pricing formula, floor, or rate. The partners provide them ([ADR 0007](adr/0007-negotiate-above-a-margin-floor-per-volume.md)).

## Database access

A table, view, sequence, or function that a migration creates in `public` grants nothing to `anon`, `authenticated`, or `service_role` until the migration grants it. `supabase/schemas/00_defaults.sql` revokes the Supabase defaults, and the migrations apply it to the local stack and to every remote project. Two other controls are partial. `api.auto_expose_new_tables = false` in `supabase/config.jsonc` and the remote projects' **Default privileges for new entities** setting (off) both leave some privileges in place, such as `truncate`, `references`, `trigger`, and `maintain` on tables. The schema file is the control that removes them.

Every migration that creates a table enables RLS on it. Write `enable row level security` in the schema file: the remote projects enable RLS on new tables on their own, and the local stack does not. The same migration grants each of the three roles exactly the privileges it needs, next to the table's policies. `supabase/tests/database/relation_privileges.test.sql` and `function_privileges.test.sql` create probe objects as `postgres`, the role that runs the migrations. They fail when a probe grants one of those roles, or PUBLIC, anything by default. They do not check objects that another role creates.

Views in `public` use `security_invoker = true`, so the RLS of the tables beneath them applies. SECURITY DEFINER functions are the exception: each one is listed in the allowlist of `supabase/tests/database/security_definer_functions.test.sql` with its `company_id` check and the pgTAP test that proves it.

Extensions are created `with schema extensions`, never in `public`. An extension's functions belong to its own owner, so the execute defaults in `supabase/schemas/00_defaults.sql` do not cover them and `anon` could call them through the Data API. `supabase/tests/database/extensions_schema.test.sql` fails on an extension in a schema the Data API exposes.

A list read asks for every page, or tells the user that the list is cut. In the apps, use `readAllPages` (`packages/costs/src/read-all-pages.ts`), because the Data API cuts a select at `max_rows` with no error.

## Naming

- Files use kebab-case: `quote-card.tsx` exports `QuoteCard`. Windows and macOS ignore case in file names and the Linux CI does not, so lowercase names avoid imports that work only locally.
- Expo Router files are the exception. Their names are URLs.
- Database tables and columns use snake_case. Money columns end in `_cents`, basis points in `_bps`, and quantities in their unit (`_m3`, `_kg`).
- Enum types are named after what they hold, without an `_enum` suffix. Their values are lowercase snake_case.
- Indexes and constraints keep the names Postgres generates, such as `<table>_<columns>_idx` and `<table>_<column>_fkey`.

## Folders by feature

Each app groups code by feature, not by file type:

```text
src/
  app/                  routes: read params, render one screen
  features/<domain>/
    screens/  components/  hooks/
    logic/              pure domain code, no React
    lib/                I/O wrappers: Supabase calls, device APIs
  shared/               code that two or more features use
```

- Imports go one way: `shared -> features -> app`. A feature never imports another feature. Move shared code to `shared/`.
- Routes stay thin. A route file holds no business logic or data fetching.
- Code that both apps use goes in a workspace under `packages/`.
- Do not add an index file that only re-exports.

## Tests

- A unit test sits next to the file it tests: `<name>.ts` and `<name>.test.ts`.
- A test runs the code it tests. It never checks the text of a source file.
- SQL behavior is tested with pgTAP under `supabase/tests/`, run by `supabase test db`. Each test creates its own rows and depends on no seed.
- The tests of a guard, such as a CI check, a Git hook, or a path filter, include an input that tries to get around it, such as a renamed file, a path in another letter case, or the same setting in another config file.
- A write that two people can make to the same data at once, such as two sellers editing the same quote, has a test that runs it from two sessions and checks what each one gets. A pgTAP test has one session, so write that test as a harness ([`scripts/verify/README.md`](../scripts/verify/README.md)).

## Language

- UI copy is Spanish for Mexico. Address the user with "tú", never voseo: "Ingresa tu correo", not "Ingresá tu correo".
- Copy about costs that both apps show lives in `packages/costs/src/es-MX.json`, and each app reads it under the key `costs`. Screen copy, such as titles and hints, stays in each app.
- Prices in the UI include IVA.

## Docs

Markdown goes under `docs/`. A decision and its reason go in `docs/adr/` ([`adr/README.md`](adr/README.md)). What a feature asks goes in `odd/tasks/<feature>.md`. Other Markdown homes are `odd/`, `.agents/`, `.github/`, `.pi/`, the root `AGENTS.md`, `DESIGN.md`, `README.md`, and `SECURITY.md`, `design/system.md`, `scripts/ops/README.md`, and `scripts/verify/README.md`. Write docs with the `technical-writing` skill.

## Screens

For UI work, read the root `DESIGN.md` for the brand, shapes, and components, and take every value from `packages/design-tokens/tokens.json`, the source of truth that `DESIGN.md` mirrors.

A screen that loads data shows the shape of its content with `Skeleton` (`apps/mobile/src/shared/ui/skeleton.tsx`) until the first answer arrives. It never shows a bare loading text.

When a refresh fails, the screen keeps its data and says that the refresh failed. A save that fails always tells the user, and a screen never shows the data of another record while the new one loads.
