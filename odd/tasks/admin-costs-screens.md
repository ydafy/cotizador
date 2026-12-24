# Admin costs screens (#150)

Status: closed

The owner sees materials and their price history on the web, and adds materials and prices. Issue #150, roadmap #145. Web side of #17.

## Specs

- S1. Issue #150: "Part of #145, web side of #17. Materials and their price history (append-only, prices before IVA, per ADR 0004). This is the minimal v1 panel: the owner enters prices from the web."
- S2. Insumos (`design/admin-desktop/05-a-fichas-con-tendencia.html`, frames 1d and 1e): "one grid of compact cards, four per row at 1280 px, filter chips Todos, Para revisar and one per kind, no search field in the page". Three per row at 1024 px.
- S3. The drawer with the timeline history (05-a, frames 2, 2b and 2c): "a long history expands in place by year, no modal". A link opens it and Back closes it.
- S4. "'Para revisar' counts prices older than 90 days plus materials without a price; 90 days is a provisional default (S13). Changes between prices show in pesos, never as a percentage."
- S5. A change shows only between two prices with the same purchase unit, and for bags the same kg. Otherwise the history says "Cambió la unidad de compra", with no amount, and the trend starts at the current unit (L2). No conversion, because no partner gave a rule (ADR 0007).
- S6. The trend is a step line over real time, because a price holds until the next one. It has a text alternative.
- S7. New price and new material forms (`02-lista-y-panel-lateral.html`, frames 3 to 6) and the empty, loading and error states. "One price at a time; entering several at once is #163."
- S8. A save that ends with no answer, or with one that does not say whether it was made (a gateway error, or a success that cannot be read), may have reached the server. The panel reads the prices again before it reports a failure: the same price on that day counts as saved, and a different one shows the duplicate date message.
- S9. Inicio (`07-inicio.html`) shows "Necesita tu atención" for missing prices, as the mobile app does, and not the setup card once a company has an active mix design (L2).
- S10. The list reads again when the owner comes back to the browser tab, because prices also change from the phone.
- S11. The materials calls move to `packages/costs` with no change in behavior. A connection error in a browser shows the network message, and a test proves it.
- Out of scope: the setup wizard (goes with #151) and the Ctrl K palette (L2).

## Tasks

| ID  | Specs               | What                                                       | Route  | Commit                    |
| --- | ------------------- | ---------------------------------------------------------- | ------ | ------------------------- |
| T1  | S11                 | Move the materials calls and paging to `packages/costs`    | inline | 47b9acf                   |
| T2  | S2, S4, S5, S6, S10 | Rules (review, change, trend), the Insumos grid and states | worker | ec64f0a, f247875, fd3749c |
| T3  | S3, S5              | The drawer with the history                                | worker | bf8c50e, f9e0e4c          |
| T4  | S7, S8              | New price and new material forms                           | worker | 938302b, 6ad8414, d7a0098 |
| T5  | S9                  | Inicio                                                     | worker | e5bc928                   |

One pull request per task.

## Log

- L1 (2026-12-21): Maintainer, asked whether to start #150 after #149: "si master todo luce bien, veo detalles que todavia creo que podemos refinar pero en geenral pasa, no os despitemos saco un 9/10, asi que podemos seguir, ya cuando tegamos como que todo listo ahi si hacemos como una sesio para los detalles, pero en geeral bien"
- L2 (2026-12-22): Maintainer, to the plan of four pull requests, the wizard and the palette left for later, "Cambió la unidad de compra" with no amount when the unit changes, and "Necesita tu atención" on Inicio instead of the setup card coming back: "no dale asi master, tu dale"
- L3 (2026-12-22): Research. The existing grants and policies cover every read and insert, so no SQL changes. No query library: one read brings every material and price, and a small hook keeps the last good answer, which the design shows with its time when a refresh fails. postgrest-js answers a failed request with status 0 in every browser, which `materialErrorKey` already maps to `network`; the note on #150 about browser wording applies only to thrown errors. Base UI has Dialog and Drawer. ADR 0008 names React Aria for date pickers, because a native date input shows the browser's locale, not es-MX.
- L4 (2026-12-22): Where the parent's instructions and the approved artboard differed, the artboard won: the age turns to months at one whole calendar month, every card's line shares one time axis, and the next scheduled price is drawn dashed when it compares with the current one. The filter lives in the address as `?filtro=`.
- L5 (2026-12-22): The open material lives in the address as `?insumo=`. A long history never splits a year: whole years stay open until at least 3 previous prices show, and one button opens the rest. T3 also carries two fixes from the review of #197: focus after "Reintentar", and a filter with no materials leaves the address.
- L6 (2026-12-22): The open form lives in the address as `?nuevo=`. The date is the browser's own date field with the chosen date in Spanish next to it, in `shared/ui/date-field.tsx`; ADR 0008 names React Aria, and the maintainer has the question. After a save with no answer, a later duplicate refusal for the same material and day also reads the prices, because it can be the owner's own first attempt. T4 also carries two fixes from the review of #200: the failed refresh notice shows inside the open panel, and a second identical failure is announced again.
- L7 (2026-12-22): Inicio lists at most 5 materials in "Necesita tu atención", the ones without a price first and then the oldest price. It shows active mix designs as a count, read without their lines, so the mobile sentence about mix designs that use a material without a price is not in the panel. A material opened from Inicio opens in Insumos, and closing it returns to Inicio.
- L8 (2026-12-22): Maintainer, after trying Inicio: "siento qeu todo esat muy junto o mejor dicho como que no noto que separa cada seccion", then "lo unico que me atreveria a tocar es eso del espacio que te dije". The sections of Inicio are 32 px apart instead of 16, and their headings use the title style instead of the small gray label of the artboard. A friend of the maintainer who knows the plant's work validates the content of Inicio.
- L9 (2026-12-23): After closing: a new price refuses a date before 1 January 2020 (#15 question 28, chosen by the maintainer and provisional until a partner confirms it), and S8 also covers an unclear answer (#246).
