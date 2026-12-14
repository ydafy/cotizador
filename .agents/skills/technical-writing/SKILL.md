---
name: technical-writing
description: 'Trigger: writing or reviewing repository docs: docs/, odd/tasks feature documents, AGENTS.md, ADRs, READMEs, skill files. Plain technical English without AI tells.'
license: MIT
metadata:
  author: 'cotizador'
  version: '1.0'
  source: "Adapted from pstack technical-writing and unslop (backnotprop/pstack, MIT) through the maintainer's Selene project; see LICENSE"
---

## Activation Contract

Load when you write or review a document a person reads to understand or operate this repository: anything under `docs/`, an `odd/tasks/<feature>.md`, an `AGENTS.md`, an ADR, a README, or a skill file.

Skip for code comments, user-facing UI copy (Spanish for Mexico, `docs/conventions.md`, "Language"), commit messages, and pull request descriptions.

## Hard Rules

- `AGENTS.md` wins. This skill changes wording only. It never adds, drops, or reorders requirements, steps, or warnings.
- Never rewrite quoted text. `## Specs` and `## Log` entries in `odd/tasks` quote the maintainer verbatim, typos and Spanish included. Edit only the prose around a quote.
- Repository docs are in English. Keep real names: write the symbol, file, command, table, or enum exactly as the code has it, never a synonym or a description of it.
- Every count, path, or command in a doc must be true at the commit that lands it. Include the command that regenerates a count.
- If a rule makes a sentence worse, fix the sentence another way or leave it alone.
- After writing, run the checklist in `references/unslop.md` over the text you touched.

## Pick one mode per document

Ask: does the reader need to act or to understand, and are they learning or working?

| Mode        | Reader               | Examples here                            | Write                                                                     |
| ----------- | -------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| How-to      | Acting, at work      | `docs/go-live.md`, `docs/maintenance.md` | Numbered steps toward one goal. No background. Link it.                   |
| Reference   | Looking something up | `docs/conventions.md`, a token table     | Facts, options, limits, errors. Mirror the code's structure. No opinions. |
| Explanation | Understanding why    | `docs/adr/` records                      | Context, constraints, trade-offs. A view is allowed here.                 |
| Tutorial    | Learning by doing    | Onboarding a new contributor (rare)      | Steps that each show a visible result.                                    |

Do not mix modes. Split the document and link the parts. An `odd/tasks` feature document is reference (specs, tasks, log). Keep decisions and their reasons in `## Log` or an ADR.

## Write to the reader

- Use "you" and the present tense. Use "will" only for something that happens later.
- Name the actor: "the policy filters rows by `company_id`", not "rows are filtered".
- Write steps as commands: "Run `supabase test db`." Put the condition first: "If Docker is not running, start it."
- Put the common case first and the exceptions after it.
- One instruction per sentence. Split instructions longer than about 20 words and other sentences longer than about 25.
- Put a warning before the step it guards.
- Use one word per thing and per action everywhere. If it is a "quote" once, it is never an "estimate" later. If it is a "tariff", it is never a "price list".
- Keep articles and small words. Keep "only" and "not" next to the word they change.
- Make every "it", "this", and "they" point at one thing. Repeat the noun when in doubt.
- Use periods, not semicolons or em dashes. No slashes ("a, b, or both", not "a/b").
- Be specific: "a missing `company_id` fails the RLS test for another company", not "schema changes can cause issues".

## Structure

- Headings carry the point and use sentence case. A task heading is a verb phrase.
- Numbered lists for sequences, bullets for the rest. Introduce a list with a full sentence and keep its items parallel.
- Code, paths, commands, and identifiers in code font. UI labels in bold.
- Link text says where it goes, never "here".
- Prefer one sentence of context over a link off the page.

## Worked example

Before:

> In order to verify the policies, it's important to note that the stack should be started first, and then the tests can be utilized to basically check every role — this ensures robust isolation.

After:

> Start the local stack, then run `supabase test db`. Each table's test signs in as owner, seller, a user of another company, and anonymous, and checks which rows each one sees.
