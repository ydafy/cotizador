# Session on resume and on an offline start

Status: closed

Closes issue #108: the mobile app keeps a stored session when it starts with no network, checks the membership again when the user comes back, and fixes two leftovers of the sign-in work: English router screens and the phone input.

## Specs

- S1. Issue #108: "an offline start with a stored session waits for the network instead of signing out". The app tells the user that it cannot connect and goes on by itself when the network returns, with no new code.
- S2. Issue #108: "The membership is re-checked when the app returns to the foreground and on a token refresh". The check is silent: the screen stays, so a half-written quote is not lost. A removed member leaves for the no-access screen, a changed role applies, and a check that fails, such as offline, keeps the member.
- S3. Issue #108: "`_sitemap` is off in production and `+not-found` has Spanish copy".
- S4. Issue #108: "the phone input refuses trailing characters and accepts or explains the old formats". The formats are `+52 1` and `044`, and `045`, its long-distance twin.
- S5. What works today stays: a user with no stored session sees the sign-in screen at once, a sign-out and a session that Auth rejects end there too, and the admin panel does not change.

## Design

- **Why it signs out today.** With an expired access token and no network, auth-js retries for about 25 s and then reports `INITIAL_SESSION` with a null session. The session is still stored. The provider reads every null as signed out.
- **Telling them apart.** `getSession()` answers a retryable error when a session is stored but cannot be refreshed, and no error when there is none. The provider asks it, outside the listener, only for a null `INITIAL_SESSION`.
- **Trying again.** auth-js caches a failed refresh for 60 s per token, and no public call skips that cache. The app builds a new client instead, which reads the same storage with an empty cache. The old client is disposed first.
- **No new status.** The state stays `loading` until Auth gives an answer, so the shared reducer and the admin keep their statuses. The loading screen adds the message after a few seconds.
- **No retry button.** The client is already trying, so a button would do nothing the app is not doing.
- **Silent check.** The reducer gains one event, `recheck`. It keeps what is on screen until the answer arrives.
- **Offline with a token that is still valid.** The first membership check fails and shows the access screen. The app checks again 5 s after each answer, never while a check runs.

## Tasks

| ID  | Specs  | Work                                                                                     | Route  | Commit                          |
| --- | ------ | ---------------------------------------------------------------------------------------- | ------ | ------------------------------- |
| T1  | S1, S5 | Keep a stored session through an offline start, and say so on the loading screen         | worker | `6b5dd2e`, `af450e2`, `b6a6b97` |
| T2  | S2, S5 | Check the membership again on return to the foreground and on a token refresh            | worker | `d4fd5dd`, `6b5dd2e`, `de74944` |
| T3  | S3     | Turn `_sitemap` off and add a `+not-found` screen in Spanish                             | inline | `cb2c540`, `af450e2`            |
| T4  | S4     | Phone input: refuse other characters, accept `+52 1`, `044` and `045`                    | inline | `df5c9d9`, `af450e2`            |
| T5  | S1-S5  | Independent verify, Android check with airplane mode, Maestro, reviews, and pull request | inline | `af450e2`, `de74944`, `ef820d6` |

## Log

- L1 (2026-12-22): Maintainer, asked whether to take #108 next: "si dale con el 108 master. luego cunado temrines cheoc lo de los skeletos pero no es de prioridad alta asi qeu conitnua".
- L2 (2026-12-22): The issue splits its items by launch: items 2 (offline start) and 3 (router screens) before the pilot company uses the app, items 1 and 4 after. All four go here, because items 1 and 2 change the same provider.
- L3 (2026-12-22): Independent verify of `5cc0b8b`: S1 not met, because a check slower than the 5 s pause was canceled by the next one. It also found that "Ir al inicio" did nothing signed out, that `(+52)` was newly refused, and that the once-only reports hid later, different failures. All four are fixed.
- L4 (2026-12-22): Accepted from the same verify: if two checks overlap and the second fails offline, a removal waits for the next check, and RLS blocks the data meanwhile. auth-js deletes an expired session when a refresh gets a 403, 429 or 511, so some captive portals can still sign a user out.
- L5 (2026-12-22): Android emulator, Expo Go, `5cc0b8b`: a volume typed before leaving the app was there on return; a seller removed meanwhile saw the no-access screen on return; `0445500000012` signed in; an unknown link and `_sitemap` showed the Spanish screen.
- L6 (2026-12-22): Android emulator, e2e build of `149012f`, airplane mode: with a valid and with an expired access token the app says that it cannot connect, never shows the sign-in screen, and enters by itself when the network returns. With the phone clock 2 hours ahead it then refreshed the session about 4 times a second without end, because each check refreshed the session and each refresh asked for a check. A refresh during a check no longer asks for another.
- L7 (2026-12-22): Native review of `de74944` approved it with three non-blocking suggestions, filed as #229 with the overlap from L4. Expo Go with the clock 2 hours ahead: 7 refreshes on entering and then none until the next 30 s tick.
- L8 (2026-12-22): The hashes in L3, L5 and L6 are from before the rebase onto `f7843b7`: `5cc0b8b` is `6b5dd2e` and `149012f` is `b6a6b97`. The final e2e build, of `de74944`, passed Maestro 3 of 3. CI caught two errors that the local Turbo cache hid (#233): the waiting message sat in the strings shared with the admin panel (`ef820d6`), and this document was closed with T5 without a commit.
