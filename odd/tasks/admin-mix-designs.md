# Admin mix design screens (#151)

Status: closed

The owner sees, adds, edits, duplicates and archives mix designs on the web. Issue #151, roadmap #145. Web side of #17.

## Specs

- S1. Issue #151: "The mix design editor with its lines and units, through `save_mix_design`."
- S2. The list, the detail and the editor are drawn for the desktop before they are built, because `design/admin-desktop/` draws only the editor of the setup wizard (L1).
- S3. The rules are the ones of the mobile app and the database (`odd/tasks/costs-mix-designs.md`): a name unique in the company, archived ones included; f'c, slump and TMA as stored today; 1 to 50 lines, one per material, in the material's own unit; exact text quantities.
- S4. The editor is a full page, direction B (`design/admin-desktop/11-b-editor-con-insumos-al-lado.html`): the materials that the mix design does not have yet stay visible beside it, and choosing one adds its line and puts the focus in its quantity (L2).
- S5. Before a save of an existing mix design, the panel reads it again. When it changed since the form opened, for example from the phone, the panel says so and asks before it writes over it (L1). No SQL change: a change in the moment between that read and the save is still lost.
- S6. A save that ends with no answer, or with an unclear one, reads the mix design again before the panel reports a failure, as S8 of `admin-costs-screens.md` does for prices.
- S7. A half-typed form is never lost by accident: leaving asks first, and coming back to the tab does not reset it.
- S8. Archiving can be undone. A mix design cannot be deleted.
- S9. No cost per m³ and no place for it: it waits for the partners (#15 question 10, ADR 0007).
- S10. Inicio links the active mix designs to the list, and no longer says that they are entered in the app.
- S11. The mix design calls move to `packages/costs` with no change in behavior.
- Out of scope: the setup wizard, in its own issue (L1).

## Tasks

| ID  | Specs           | What                                              | Route  | Commit            |
| --- | --------------- | ------------------------------------------------- | ------ | ----------------- |
| T1  | S11             | Move the mix design calls to `packages/costs`     | inline | 6dca189           |
| T2  | S2, S4          | Draw the list, the detail and the editor          | worker | 8483fac           |
| T3  | S3, S8, S9, S10 | The list and the detail, with archive and restore | worker | 8d47c31           |
| T4  | S3 to S7        | The editor: new, edit and duplicate               | worker | f395063           |
| T5  | S2              | The list grouped by f'c (L4)                      | worker | this pull request |

One pull request per task. T3 and T4 wait for the maintainer's choice on T2.

## Log

- L1 (2026-12-22): Maintainer, to the plan of drawing first, the editor as a full page, lines added from the missing materials, a warning when the mix design changed somewhere else, and the wizard in its own issue: "somos mvp, digo, queremos dar una buena impresion eso es importantisimo, pero ahorita seria 'entre comillas' perder tiempo en querrer dejar un panel esteticamenet impresionante, en mi caso funciona como esta, y para no perder tiempo mejor empeuza con lo de las mezclas"
- L2 (2026-12-22): Maintainer, to directions A (table with a menu) and B (materials beside the recipe): "sin dudas master me gusta el 11, el b, se ve mas moderno y por lo que dices mas efeiciente asi que arranquemos con ese diseno". The list and the detail follow `09-mezclas-lista-y-detalle.html`: a table ordered by f'c, then slump, then name, and the detail in its own page. The dialogs and the answers of a save are frames 7 to 11 of `10-a-editor-en-tabla.html`, which do not depend on the direction.
- L3 (2026-12-22): T3 built with the drawings of `09`. The drawing's note on frame 5 says that restoring also asks first, so it does. Until T4 two sentences run ahead of the panel: "Crea una nueva o restaura una archivada" in the list without active mix designs, and "para verlas o cambiarlas" on Inicio.
- L4 (2026-12-22): After seeing the built list, the maintainer: "no estoy peleado con la tabla en si, si quieres conservamos el 80% de el disneo de la tabla pero le damos un rework para que se vea un porquito mas moderno". Drawn in `design/admin-desktop/12-mezclas-por-resistencia.html`. Of the blocks that grew with their group: "si se ve mejor [the ones of one size] ... me gusataria que quede centrado ojo que no aumente su tamano". Chosen: frames 5 and 6, still a table with the same order, where each f'c shows once in a block of one size, centered in the height of its group; a line separates the groups; the missing price goes under the name and the Avisos column goes away; each row ends in an arrow. "prfecto, ese es". Built after T4.
- L5 (2026-12-22): T4 built with direction B. An archived mix design also offers Editar and Duplicar, as drawn, and its copy starts active. "Abrir la guardada" opens the detail of the stored version. After a save with no answer, a retry first looks for what the earlier one may have left, so it never makes a second mix design. T4 also carries the follow-ups of #228: a test for an answered archive whose next read fails, and neutral names for the shared CSS blocks.
- L6 (2026-12-22): T5 built as L4 says, and #151 is complete. Left apart: the setup wizard (#212), two rare cases of the editor (#240), the version check in SQL for the panel and the phone (#157), and the cost per m³ (#15 question 10).
