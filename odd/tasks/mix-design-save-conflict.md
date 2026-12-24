# Mix design save conflicts (#157)

Status: active

A save of a mix design that changed since it was opened is refused by the database, and the app asks the owner what to do. Issue #157, found again by the audit of #269.

## Specs

- S1. `mix_designs` has a `revision` number. It starts at 1 and goes up by one with each save of the recipe, header or lines, through `save_mix_design`. The database sets it: no client can write it. Archiving and restoring do not change it, because a save does not touch them.
- S2. `save_mix_design` takes the revision that the edit started from. When the stored one is another, it changes nothing and raises `mix_design_changed`. The check and the write are one step, so of two saves at the same moment from the same revision only one goes through. A mix design that does not exist, or that the caller cannot see, still raises `mix_design_not_found`.
- S3. The new parameter is optional. A caller that does not send it, such as an app installed before this change, saves as today: the last save wins. There is one `save_mix_design`, not two overloads.
- S4. The phone, when the mix design changed while the owner edited it, warns before anything is written over and lets the owner choose, like the panel (L2). It uses the panel's texts: "Esta mezcla cambió mientras la editabas", "Abrir la guardada", "Guardar la mía", and a way to keep editing. What the owner typed is not lost while the question is open.
- S5. "Guardar la mía" saves over the version that the question was about. One more change in between asks again.
- S6. The panel sends the revision too, so a change between its read and its save is no longer lost, and it shows the same question it shows today. This replaces the last sentence of S5 of `admin-mix-designs.md`.
- S7. A retry after a save with no answer, or with an unclear one, does not blame somebody else for the owner's own save: when the stored version is what the owner sent, the save counts as done.
- S8. Creating and duplicating do not change.
- S9. A harness runs two sessions at once against `save_mix_design` (`docs/conventions.md`, "Tests"): two edits from the same revision, one is saved and the other refused, and the stored recipe is exactly the saved one; an edit and an archive at once, both stay; two creates with the same name, one row.
- Out of scope: the harness for invitations and the text of #270, in the next pull request of #269. Direct writes to `mix_design_lines` through the API, which no app does, do not change the revision.

## Tasks

| ID  | Specs              | What                                                         | Route  | Commit            |
| --- | ------------------ | ------------------------------------------------------------ | ------ | ----------------- |
| T1  | S1, S2, S3, S8, S9 | Schema, migration, types, pgTAP tests and the harness        | worker | this pull request |
| T2  | S2, S5, S7, S8     | `packages/costs`: read the revision, send it, name the error | worker |                   |
| T3  | S6, S7             | The panel sends the revision and handles the refusal         | worker |                   |
| T4  | S4, S5, S7         | The phone asks                                               | worker |                   |

## Log

- L1 (2026-12-24): Maintainer, to the plan of reviewing which saves can lose a change when two people save at once: "si arranca".
- L2 (2026-12-24): The audit found that editing a mix design is the only one, and that one owner with the phone and the panel open is enough. To "Si la mezcla cambió en otro lado mientras la editabas, ¿qué debe pasar al guardar en el teléfono?" the maintainer chose "Avisar y dejarme elegir (recomendado)": "Igual que el panel: ver la versión nueva o guardar la mía encima."
- L3 (2026-12-24): A revision number, not a comparison of contents or a timestamp: the check fits in the `where` of the update, and it needs no agreement on how to compare numbers and lines in SQL.
- L4 (2026-12-24): Two stacked pull requests, because the whole change is too large to review at once. T1 merges first and alone: with the optional parameter (S3), the apps of today keep working. T2 to T4 follow.
