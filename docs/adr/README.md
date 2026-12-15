# Architecture decision records

One file per decision that people, CI, or agents must follow or audit: a money or data rule, an architecture choice, a product scope limit, or a workflow rule. Write one when the maintainer settles a question that the code alone cannot explain.

Engram keeps how a decision was reached (the discussion, the dead ends). The record here keeps the decision itself.

## Write one

1. Copy [`template.md`](template.md) to a new file named with the next free number and a short kebab-case title, such as `0008-short-title.md`.
2. Fill it from the conversation. List only alternatives someone actually considered.
3. Add it to the table below in the same commit as the change it governs.
4. Never rewrite the decision of an `Accepted` record. A new record replaces it. Set the old status to `Superseded by NNNN`, in its file and in the table below, and link back.
5. If `main` gained a record with your number while your branch was open, take the next free number when you rebase and fix every link to it.

## Records

| Number                                                                             | Decision                                                              | Status                                                                                           |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [0001](0001-record-decisions-as-adrs.md)                                           | Record decisions as one file each                                     | Accepted                                                                                         |
| [0002](0002-build-a-bun-and-turborepo-monorepo.md)                                 | Build a Bun and Turborepo monorepo with Oxlint and Prettier           | Accepted                                                                                         |
| [0003](0003-scope-every-row-to-a-company.md)                                       | Scope every row to a company with `company_id` and RLS                | Accepted                                                                                         |
| [0004](0004-store-exact-numbers-with-their-units.md)                               | Store money in cents, percentages in basis points, and units in names | Accepted                                                                                         |
| [0005](0005-version-tariffs-and-freeze-them-in-quotes.md)                          | Version tariffs and keep each quote's version and prices              | Accepted                                                                                         |
| [0006](0006-own-the-brand-with-semantic-tokens.md)                                 | Own the product brand with semantic tokens                            | Accepted                                                                                         |
| [0007](0007-negotiate-above-a-margin-floor-per-volume.md)                          | Negotiate above a margin floor per order volume, with owner approval  | Accepted as a model                                                                              |
| [0008](0008-build-own-components-on-headless-layers.md)                            | Build our own components on our tokens and headless layers            | Accepted                                                                                         |
| [0009](0009-merge-delicate-pull-requests-after-an-independent-verdict.md)          | Merge delicate pull requests only after an independent verdict        | Superseded by [0010](0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md) |
| [0010](0010-let-the-writing-session-ask-a-fresh-subagent-for-the-merge-verdict.md) | Let the writing session ask a fresh subagent for the merge verdict    | Accepted                                                                                         |
