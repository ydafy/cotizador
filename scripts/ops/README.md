# Operations scripts

A script here changes data on a Supabase project through its Data API, for a step that no screen of the app does yet. On staging and production it runs only from a manual GitHub workflow, so its inputs and secrets never go into the repository. On the local stack you run it yourself.

| Script                 | What it does                                                                                                                                                    | Workflow                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `bootstrap-company.ts` | Creates a company and a pending owner invitation for its first owner (S5 of [`companies-roles-invitations.md`](../../odd/tasks/companies-roles-invitations.md)) | `bootstrap-company.yml` |

## Bootstrap a company

The owner of a new company needs an invitation before they can sign in, and only an owner invites. This script creates the company and that first invitation. The owner then signs in with the invited phone, and the app claims the invitation, which gives them the owner membership.

On staging or production, open Actions, **bootstrap-company**, **Run workflow**, and fill in:

- `environment`: `staging` or `production`. The GitHub environment holds `SUPABASE_URL` and `SUPABASE_SECRET_KEY` of that project ([`docs/go-live.md`](../../docs/go-live.md)), and a production run waits for the maintainer's approval.
- `company_name`: the company's name, exactly as it should appear.
- `owner_phone`: the owner's phone in E.164, such as `+525512345678`. A Mexican number is `+52` and the 10 digits the owner types in the app, without the old `1` of mobile numbers: the app signs in with that form and the invitation must match it exactly. The script refuses any other `+52` form. The run masks the phone in the logs.
- `owner_name`: the owner's name as the team list shows it.

On the local stack of this worktree (`bun run db:start`), clear `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from your shell first, and run the script with `bun --no-env-file`, so Bun does not load them again from a `.env` file of the repository. It finds the stack and says so:

```bash
unset SUPABASE_URL SUPABASE_SECRET_KEY
bun --no-env-file scripts/ops/bootstrap-company.ts --company-name "Concretos de prueba" --owner-phone +525500000080 --owner-name "Dueño de prueba"
```

The example phone has no test code in `supabase/config.jsonc`, so nobody signs in with it. Do not use the test numbers there for a sample: the harnesses invite them, and a pending invitation left on the stack stops a harness in its preflight.

`--help` prints the usage. The script never prints the secret key, and prints the phone masked except its last 4 digits.

### Running it again

It is safe to run twice with the same inputs. It looks for a company with exactly that name and reuses it, so it never creates a second one. Then:

| What it finds for that company and phone                                    | What it does                                                            | Exit |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---- |
| No company with that name                                                   | Creates the company and the owner invitation                            | 0    |
| A pending owner invitation that has not expired                             | Nothing                                                                 | 0    |
| An active owner membership                                                  | Nothing                                                                 | 0    |
| The company, and no pending owner invitation (revoked or expired)           | Creates a new pending owner invitation; the old row stays               | 0    |
| The company without any invitation, from a run that stopped                 | Creates the owner invitation                                            | 0    |
| Two companies with that name                                                | Refuses and changes nothing                                             | 1    |
| An active membership of the phone in another company, or as seller          | Refuses and changes nothing: a user belongs to one company (v1)         | 1    |
| A pending seller invitation for the phone in that company                   | Refuses and changes nothing: the owner revokes it first                 | 1    |
| An active owner, or a pending unexpired owner invitation, for another phone | Refuses and changes nothing: adding a second owner is not supported yet | 1    |

The database enforces the last row too (`invitations_check_target` in [`supabase/schemas/10_companies.sql`](../../supabase/schemas/10_companies.sql)), so two runs at once, or a run during the owner's claim, cannot give a company a second owner. When the database refuses, the run gives the same refusal.

When a run creates the company and then the Data API refuses the invitation, it exits 1 and says that the company exists without it. Run the same command again: it finishes the job.

When a write fails in a way that it may still have committed (the connection broke after the request was sent, or the API answered 5xx, a gateway error, or a proxy's 408 or 499), the run exits 1 with `Unknown outcome` instead of `Nothing was changed`. Running the same command again is safe: it reuses the company and does nothing when the invitation exists. Any other 4xx answer is a refusal before any write, and only that says `Nothing was changed`. A company name or owner name with a control character, such as a line break, is refused, so no printed line can start a GitHub Actions workflow command.

Bad input, a missing secret, and an error from the Data API also exit 1 with a message.

`scripts/verify/bootstrap-company.harness.ts` runs this script against the local stack on every pull request ([`scripts/verify/README.md`](../verify/README.md)).
