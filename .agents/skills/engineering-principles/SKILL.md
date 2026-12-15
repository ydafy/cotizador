---
name: engineering-principles
description: 'Trigger: pricing, tariffs, quotes, margin floors and approval requests, money or numeric columns, a new table, RLS or grants, auth or role checks, parsing external data, a bug fix, new cross-module code, a repeated agent mistake. Engineering principles for this product.'
license: MIT
metadata:
  author: 'cotizador'
  version: '1.0'
---

## Activation Contract

Load when the task touches pricing, tariffs, quotes, negotiation (margin floors and approval requests), a money, percentage, or quantity column, a new table, an RLS policy or a grant, an auth or role check, parsing of external data (request bodies, environment variables, Supabase responses), a bug fix, or new code that crosses a module boundary. Load it as well when you write the specs of a feature with state.

Skip for copy changes, styling, and trivial edits.

## Hard Rules

- `AGENTS.md` and the active workflow win. This skill supplies engineering judgment only. Apply it to code the task touches, never as a reason to refactor outside the request.
- **Never invent pricing formulas.** Formulas, margin floors, volume ranges, rates, and rounding rules come from the partners ([ADR 0007](../../../docs/adr/0007-negotiate-above-a-margin-floor-per-volume.md)). If the feature document does not give a number or a formula, stop and ask. Never add a code default, a placeholder number, or a "reasonable" guess. Test fixtures with example numbers say so in their names.
- **Exact numbers.** Money is integer cents, percentages are basis points, and quantities are exact `numeric` with the unit in the name. No floats, in SQL or TypeScript ([ADR 0004](../../../docs/adr/0004-store-exact-numbers-with-their-units.md)). Round once, at the step the partners name.
- **Every row belongs to a company.** A new table has `company_id`, RLS on, and pgTAP tests per role (owner, seller, another company, anonymous) in the same commit ([ADR 0003](../../../docs/adr/0003-scope-every-row-to-a-company.md)). A unique constraint on company data includes `company_id`.
- **The server decides prices and floors.** Never trust a price, margin, or approval sent by a client. The server recomputes it from the tariff version and checks the floor.
- **History is appended.** A published tariff version is never edited. A quote keeps its tariff version and the exact prices it showed ([ADR 0005](../../../docs/adr/0005-version-tariffs-and-freeze-them-in-quotes.md)). An approval request and its answer are their own rows.
- **A seller never approves their own request.** Only an owner of the same company answers it, and the policy enforces that, not the UI.
- **Idempotency.** A state-changing step is safe to run twice: approving an approved request, publishing a published version, or retrying a quote save changes nothing the second time.
- **Parse at the boundary.** Treat external data as `unknown` and parse it with the shared Zod contracts. No `as` except after validation. Exhaustive switches over states. Ids that mean different things get distinct types.
- **Never invent names.** Use the generated Supabase types for tables, columns, and enums.
- **Tests assert observable behavior.** Never weaken or delete a test to get green.

## Decision gates

| Situation                                         | Do this                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A pricing rule, floor, or rate is missing         | Stop and ask the maintainer. Record the answer in the feature's `## Log` before any code                                                                                                                                                                          |
| Adding a table                                    | `company_id`, RLS, four role tests, a retention rule or a reason to keep rows forever                                                                                                                                                                             |
| Granting access to a table, view, or function     | What a migration creates in `public` grants nothing by default (extension functions differ: `docs/conventions.md`). Grant each of `anon`, `authenticated`, `service_role` only what it needs, next to the RLS policies (`docs/conventions.md`, "Database access") |
| Adding a state or status                          | An enum or a discriminated union. List the states the spec forgets, such as a retry or an abandoned request                                                                                                                                                       |
| Building or changing a control (RLS, grant, role) | List the ways past it: another company, another role, anonymous, a direct API call                                                                                                                                                                                |
| Writing pricing logic                             | A pure function in a `packages/` workspace, tested with exact expected cents                                                                                                                                                                                      |
| Fixing a bug                                      | Reproduce it, write the failing test and watch it fail, fix the root cause, rerun the test                                                                                                                                                                        |
| A second fix failed the same check                | Write the premise as one sentence and test it directly before a third fix                                                                                                                                                                                         |
| An agent repeats a corrected mistake              | Propose a fix in structure first: types, a lint rule, a test. A rule in `AGENTS.md` comes last                                                                                                                                                                    |
| Choosing whether to build something now           | The foundation-versus-capacity rule in `docs/conventions.md`                                                                                                                                                                                                      |

## Steps

1. Match the task to the gates and apply only the rows that fit.
2. For state-changing work, answer two questions: what if this runs twice, and what if the previous run stopped halfway? Test both.
3. For cross-module code, write the caller's usage first, then the types, then the implementation.
4. Check the touched code against the Hard Rules before you hand it off.

## Output

Report only what applies: the role tests added and what each proves, how idempotency was tested, the pricing inputs and where they came from, and for a bug the root cause with RED then GREEN output.
