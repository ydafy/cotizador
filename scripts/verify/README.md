# Verification harnesses

A harness is a script that drives one real flow end to end against the local stack and fails when the flow breaks. It proves what a unit test or a pgTAP test cannot see on its own: several components working together.

Write one only when a flow crosses several components (for example the app, the database and an Edge Function) and depends on time, on concurrency, or on an external service. Examples: an approval request that expires, two sellers editing the same quote, a webhook that arrives twice. A flow that one unit test or one pgTAP test can prove does not get a harness.

The harnesses in this folder:

| Harness                        | Flow                                                                                                                                                                                                                                                                                          | Stack services          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `bootstrap-company.harness.ts` | `scripts/ops/bootstrap-company.ts` creates a company and a pending owner invitation, and a second run changes nothing. The invited test phone signs in and claims an owner membership. A later run finishes a half-finished run and replaces a revoked or expired invitation.                 | database, auth and rest |
| `mix-design-saves.harness.ts`  | Two sessions save the same mix design at once, one over the Data API and one that holds its transaction open until the other waits for it. Of two edits from one revision, one is saved and the other refused. An edit and an archive both stay. Of two creates with one name, one row stays. | database, auth and rest |
| `phone-sign-in.harness.ts`     | Auth refuses a phone or email without an invitation through the Before User Created hook. An invited test phone signs in with its fixed code and claims its invitation once (`claim_invitation`).                                                                                             | database, auth and rest |

## Convention

- One file per flow, named `<flow>.harness.ts`, in this folder. It runs with `bun`, exits 0 when the flow holds and non-zero when it breaks, and prints what it checked.
- A harness creates its own data on the local stack (`bun run db:start`) and never touches a remote project.
- `bun run verify:harnesses` runs every harness in name order and stops at the first failure. With no harness it exits 0.
