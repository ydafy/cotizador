# Admin desktop design (issue #147)

Status: active

Issue #147 of roadmap #145: desktop artboards for the owner's web panel (`apps/admin`): sign-in, the app layout and the costs screens. Design only, no code in `apps/admin`. Branch `feat/admin-desktop-design`, worktree `cotizador-worktrees/admin-desktop-design`. Read `design/system.md`, `odd/tasks/costs-mix-designs.md` (S3, S4, S8, S11, S12) and the scope comment on #147 of 2026-12-20 before working here.

## Specs

- S1. Issue #147: "The costs and mix design artboards in `design/costs-mix-designs/` are phone frames. The panel needs desktop artboards for sign-in, the app layout and the costs screens, built from the design tokens."
- S2. The desktop design translates the costs flow decided for mobile (`odd/tasks/costs-mix-designs.md` S12) to a wide screen. It does not redesign it: same data, same Spanish copy as `apps/mobile/src/shared/i18n/locales/es-MX.json`, same rules. Prices are append-only, the current price is the latest non-future row, the statuses are "Programado", "Vigente" and "Anterior", prices show "sin IVA", and no cost per m³ is shown (costs S4, S8).
- S3. Sign-in is one artboard: phone, code and the seller gate. The code is one input with `autocomplete="one-time-code"` and `inputmode="numeric"`. It shows the masked number, "Reenviar código", "Enviar por SMS", "Cambiar número", the errors from mobile and the message from #148: "Este panel es solo para el dueño, usa la app".
- S4. Layout and costs come in three directions that differ in the real decision. Maintainer, 2026-12-20, on exploring batch price entry: "Sí, como una de las 3 direcciones".
  - A. Sidebar, materials list, material detail in a side drawer.
  - B. Sidebar and master-detail in two columns, with the price history always visible.
  - C. Sidebar and an editable price table, so the owner enters the supplier's new prices for many materials at once. Every edit adds a price row and never changes one.
- S5. The panel includes the setup wizard and the home summary. Maintainer, 2026-12-20: "Asistente y resumen". They are drawn in the chosen direction, after the maintainer picks it. The wizard's third step (mix designs) is drawn but ships with #151.
- S6. The sidebar shows only the sections that exist. Maintainer, 2026-12-20: "Solo las que existan". Today that is Inicio and Insumos. The layout leaves room for Mezclas and Tarifas.
- S7. Built only from the tokens in `design/system.md`. A token the desktop needs and the system lacks is listed for an issue, not invented as a new token. Each direction shows the empty, loading and error states, a scheduled price, and dark mode. Frames are 1280 px wide, with one frame at 1024 px.
- S8. Maintainer, 2026-12-20: "Igual me gusta mas siempre cuando ya esta como el boseto para opinar". The maintainer gives feedback on drawn artboards, not on descriptions.
- S10. Second round on direction A, maintainer 2026-12-20 ("Fichas con tendencia", "Lista agrupada por tipo", "Historial en línea de tiempo", "Antigüedad del precio + Ctrl+K"). Direction C is not chosen; batch entry is deferred to #163. The change between two prices shows as an amount in pesos, never a percentage, because a percentage needs a rounding rule (costs S8).
- S9. Out of scope: code in `apps/admin` (#148, #150), mix design screens (#151), tariffs (#18), team and invitations on the web, and changes to `packages/design-tokens/tokens.json`.

## Tasks

| ID  | Specs          | Work                                                                                         | Route  | Commit  |
| --- | -------------- | -------------------------------------------------------------------------------------------- | ------ | ------- |
| T1  | S1-S3, S7      | This document; `design/admin-desktop/01-entrar.html` with the shared desktop CSS             | inline | eb740d7 |
| T2  | S2, S4A, S6-S7 | Direction A: sidebar and detail drawer                                                       | worker | 28a45a4 |
| T3  | S2, S4B, S6-S7 | Direction B: master-detail                                                                   | worker | a32376f |
| T4  | S2, S4C, S6-S7 | Direction C: batch price table                                                               | worker | ea2baf3 |
| T9  | S2, S6-S7, S10 | A with cards and a price trend: `05-a-fichas-con-tendencia.html`                             | worker |         |
| T10 | S2, S6-S7, S10 | A with a list grouped by kind: `06-a-lista-por-tipo.html`                                    | worker |         |
| T5  | S8             | Maintainer reviews on the canvas and picks a direction                                       | human  |         |
| T6  | S5, S7         | Setup wizard and home summary in the chosen direction                                        | inline |         |
| T7  | S7             | Record the choice (`handoffs.json`, Log), comment on #148 and #150, issue for missing tokens | inline |         |
| T8  | S9             | Pull request with the design and this document                                               | inline |         |

## Log

- L1 (2026-12-20): Maintainer: "Buenas master, esta sesio es para atacar el issue #147. del roadmap 145. Obio abriremos u woktree uevo para lo que etre aqui, pero priemro anets d emepezar a trabajar en algo, ehcale un segundo ojo al issue, dime que opinas, y proponme el plan, ya que no ae que tomar el issue o lo que dice como algo absoluto o 100% correcto, siempre me gustsa qque le des una segunda ojeada y que invetigues en iternet como lo hacen los equipos pros o los solo devs mas pros, osea, ellos si atacaran este issue o parecido como le hace que recomeinda etc etc,, y cone so os poedemos inspirar en los que mas sabe y aterrizarlo a uestro nievl."
- L2 (2026-12-20): Research. Basecamp's fidelity curve: spend fidelity where the risk is, so three directions for the layout and costs and one artboard for sign-in. Admin navigation: a sidebar scales past a few flat sections. Inline table editing fits short values changed often with few fields per row, which is a price; a new material with four fields fits a form. web.dev and MDN on SMS codes: one input with `autocomplete="one-time-code"`, a masked number, a clear resend path. Price history as a ledger with an effective date. Maintainer answers: S4, S5, S6. Scope comment posted on #147.
- L3 (2026-12-20): Maintainer approved the plan: "me cierra, luz vrede. Igual me gusta mas siempre cuando ya esta como el boseto para opinar, epro luz verde master dale." (S8).
- L4 (2026-12-20): Tokens the desktop needs that `design/system.md` lacks, for the issue in T7: breakpoints (the 1024 px layout), sidebar widths, table row height, a content max width, and elevation for the drawer (no shadow tokens exist; the artboards use a scrim and a border). The 44 px target in ADR 0008 is written for touch; the artboards keep it.
- L5 (2026-12-20): Design `design/admin-desktop/` with `01-entrar.html` (sign-in, six frames) and three directions for the layout and costs: `02-lista-y-panel-lateral.html` (A), `03-maestro-detalle.html` (B) and `04-carga-en-lote.html` (C). Each direction has the same frames: list, key interaction, new price with a save error, new material with a field error, empty, loading and list error, and dark mode at 1024 px. Open questions from the drawing: B opens a material on landing or asks to pick one; C saves a batch all-or-none (recommended) with one date per batch, a bag unit inside a row and leaving with unsaved prices are not drawn; new copy not in mobile `es-MX.json` ("Buscar insumo", the stale-list notice, the batch strings). Waiting for the maintainer's review (T5).
- L6 (2026-12-20): Maintainer: "hm master, la c de plano no me gusto, osea no se si es la emjor pero a vista la evrdad que no. ENtre la a y b, me gusta mas la a, lo siento mas natural , mas facil a la vista, etc etc, mas no se tu que opines,recuerda que ocupo tu opinion, anets que la mia. Enotnces mi decicion ahorita es la 1, mas no la cierres, dime que opinas. Una evz que me digas tu opinion, no cerramos el diseno, me gusatria ahora como entrar a los detalles y ver que cambiamos, ejemplo, ojo diceindo algo exagerado, en vez de una tabla clasica que otra cosa podemos usar? ae algo mas moderno o vaguardista? podemos aplicar un diseno u poco mas original o vaguardista?" Agent view: A fits an owner who edits prices a few times a month; originality should carry information, not decoration. Maintainer chose to draw all four ideas on A (S10) and to defer batch entry: idea #163, cross-referenced on #150.
- L7 (2026-12-20): Second round on A: `05-a-fichas-con-tendencia.html` (cards grouped by kind with a step trend) and `06-a-lista-por-tipo.html` (the A list grouped by kind, a mini trend and the last change). Both carry the timeline history in the drawer with the change in pesos, the price age ("Precio de hace 6 meses · revísalo" for Agua) and a Ctrl+K palette. Open: the 3-month threshold for an old price; whether to keep both the topbar "Buscar" and the list's "Buscar insumo"; Agua's date is 1 jul 2026 in 02 and 3 jun 2026 in 05 and 06; new copy not in mobile `es-MX.json`.
