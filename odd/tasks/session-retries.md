# Session retries

Status: closed

Closes issue #229: the follow-ups of the session work in `odd/tasks/session-resume.md` (#108). It changes how often the app tries again and what it reports, never who has access.

## Specs

- S1. Issue #229, item 1: "A retryable Auth error with an HTTP status is reported once". A plain lack of network has no status and is not reported. The report is sent once per app start, not once per new client.
- S2. Issue #229, item 2: "the automatic checks slow down up to a cap". On the access screen the pause doubles from 5 s to at most 60 s, with up to 20 % of random variation. It starts again at 5 s when a check succeeds, when the user taps "Reintentar", or when the user returns to the app.
- S3. Issue #229, item 3: "a failed silent check is repeated once after a pause". After a failed check of a current member, one more check runs 15 s later. If it fails too, the next one waits for a return or a token refresh, as today.
- S4. Issue #229, item 4: an automatic check never replaces a check that is still running, and a skipped one never leaves the access screen without a next check.
- S5. Issue #229, item 5: the version check reports the same failure again after a check that succeeded.
- S6. Issue #229, item 6: "Keep retrying in that case". On the access screen every failed check is followed by another one, whatever its error, because a check sent during the refresh cooldown of auth-js fails as `unknown`.
- S7. What works today stays: the texts, the buttons, who enters and who leaves, and the admin panel.

## Tasks

| ID  | Specs | Work                                                                 | Route  | Commit    |
| --- | ----- | -------------------------------------------------------------------- | ------ | --------- |
| T1  | S1-S7 | Retry timing, the repeated silent check, and the reports, with tests | worker | `d4ec836` |
| T2  | S1-S7 | Independent verify, Android check, reviews, and pull request         | inline | `8e18232` |

## Log

- L1 (2026-12-22): Maintainer's words, passed on by another session before going to sleep: "que sigan lo mas que pudan si necesidad de pregunatre algo". This session took #229 because it finishes the work of #108.
- L2 (2026-12-22): Independent verify of `d4ec836`: no sequence leaves the access screen without a next check. It found one race, fixed: a planned check whose pause ended in the background could fire right on return and take the place of the return's own check. The reports also drop URLs now, because the new `refresh` report can carry a gateway's message.
- L3 (2026-12-22): Android emulator, Expo Go, `d4ec836`, with the membership function broken on the local stack: a failed silent check was repeated once after 15.1 s and the quote stayed; the access screen checked again after 4.8, 9.0 and 18.6 s, and entered by itself once the function was back.
