# Owner home and bottom tabs (issue #169)

Status: active

The maintainer's UI/UX feedback on the owner's home, 2026-12-20. Branch `feat/owner-home-tabs` in worktree `cotizador-worktrees/costs-mix-designs`. Read `## Specs` and `## Log` before work. Design: `design/owner-home/`.

## Specs

- S1. Home order. The maintainer: "la patal;la dodne aterriza el dueno, la siento desrodenada [...] los botones, auqi es done me refiero a desordenado, siento que visualmente no ae una guia." The set-up home follows `design/owner-home/02-accion-primero.html`: a short greeting with role and company, one large "Nueva cotización" block, "Necesita tu atención", and "Tu planta" figures (active mix designs, materials, sellers).
- S2. Profile card. The maintainer: "lo del 'hola, {nombre}..' siento que peude tener un diseno mas bonito, en un contenedor estilo profile". Agreed "me gusta tu idea del 1-2": the profile card of `01-tarjeta-de-perfil.html` (initials in a chamfered block, name, company, role) sits at the top of the Cuenta tab, with "Cerrar sesión" there.
- S3. Two-tone description. The maintainer: "el etxto que dice ' Antes de cotizar, caprura..' esto, si mal no estoy cunado ae textos largos, la mejor manera de rep[perensarlos es usando dos colores". The setup description shows its key phrase in `textPrimary` bold and the rest in `textMuted`.
- S4. Isolated setup. The maintainer: "el setup deve solo aparecer el componente de configiurar planta". While the owner sets up the plant, the home shows only the setup card (its steps and one button for the next step), with no tabs and no other entries; the account stays reachable from the header initials.
- S5. When setup ends. Agreed rule (L3): setup mode lasts while the company has no active mix design. After that it never returns: a material without a current price, or an active mix design that uses one, shows as an item in "Necesita tu atención" that opens the fix.
- S6. Bottom tabs. The maintainer: "porque no usamos el bottom tab navegator, siento que estamos como queriando meter todo nomas en una pantalla, creoq ue es hora de implementar eso y los stacks". Each tab has its own stack. Owner tabs: Inicio, Catálogo, Equipo, Cuenta. Seller tabs: Inicio, Cuenta. Cotizaciones becomes a tab when a quote list exists (L4).
- S7. Catálogo. Materials and mix designs share one tab with a "Mezclas | Insumos" selector at the top that opens on Mezclas (L2).
- S8. The blue accent marks the active tab; the primary action stays ink (#165).

## Tasks

| ID  | Specs  | What                                                                                     | Route  | Commit  |
| --- | ------ | ---------------------------------------------------------------------------------------- | ------ | ------- |
| T1  | S5     | Setup mode from "no active mix design"; pending items from missing prices (logic, tests) | worker | a7c8073 |
| T2  | S6, S7 | Tabs and per-tab stacks for owner and seller; Catálogo with Mezclas and Insumos          | worker |         |
| T3  | S1, S4 | Home: setup-only state and the set-up home                                               |        |         |
| T4  | S2     | Cuenta tab with the profile card and sign out                                            |        |         |
| T5  | S3     | Setup card description in two tones                                                      |        |         |
| T6  | all    | Maestro flows and docs updated to the new navigation                                     |        |         |

## Log

- L1 (2026-12-20): The maintainer's request, verbatim: "va ire tirando lo que voy viendo por partes. Primero que nada, la patal;la dodne aterriza el dueno, la siento desrodenada, sin diseno bonito vaguarduista, lo del 'hola, {nombre}..' siento que peude tener un diseno mas bonito, en un contenedor estilo profile que usan muchas apps como el profile de tiktok etc etc. Otra, en la misma panatlla, los botones, auqi es done me refiero a desordenado, siento que visualmente no ae una guia. Lo se 'configura tu planata' el disneome gusta eso no cabe duda, antes de commentar como el core, quiero que cmabies el tema de la descripcion, el etxto que dice ' Antes de cotizar, caprura..' esto, si mal no estoy cunado ae textos largos, la mejor manera de rep[perensarlos es usando dos colores, asi el suario lee mejor las cosas. Bueno dicho eso, siento que este componente deve de ir aisaldo, osea, porque va estar este componente donde estan todos los demas botones? osea en la misma panatlla esta el boton de 'Inusmos' y 'mezclas' a mi ojo no deverian de estar aqui, ojo, obvio, si el dueno ta tinee configurado esto, pues ahi si esta bien mostrar los botones, pero me refiero a que el setup deve solo aparecer el componente de configiurar planta. AQUI ACabaria como mi feedback de la screen, hoome si es que se puede llamar asi, otra duda es porque no usamos el bottom tab navegator, siento que estamos como queriando meter todo nomas en una pantalla, creoq ue es hora de implementar eso y los stacks etc etc no se que opines."
- L2 (2026-12-20): Materials and mix designs: the parent recommended one Catálogo tab, because they are edited rather rarely, a mix design is made of materials, and tabs are few. The maintainer accepted ("cual prefeires tu master ?").
- L3 (2026-12-20): Design `design/owner-home/` with `01-tarjeta-de-perfil.html`, `02-accion-primero.html`, and `03-panel-de-planta.html`. The maintainer chose "me gusta tu idea del 1-2": the home of 02 and the profile card of 01 in Cuenta. Found while explaining the flow: today `setupProgress` derives the step from the data, so a new material without a price would send a set-up owner back to step 2 (and, with S4, hide the tabs). The parent proposed S5; the maintainer: "me late, dale".
- L4 (2026-12-20): The artboards show a Cotizaciones tab, but no quote list exists yet, so the tab would only repeat the home's "Nueva cotización". The parent leaves it out until a quote list exists.
