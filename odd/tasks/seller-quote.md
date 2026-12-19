# Seller quote (issue #19)

Status: active

Issue #19 of roadmap #14: the seller builds a quote on the phone. This branch (`feat/seller-quote`, worktree `cotizador-worktrees/seller-quote`) runs in parallel with #17 (costs and mix designs). Read `docs/glossary.md`, ADR 0004, ADR 0005, ADR 0007 and `odd/tasks/setup.md` L15 before working here.

## Specs

- S1. Issue #19, scope agreed on 2026-12-18:
  1. "**Design first:** two variants with gentle-design, on the phone: one screen with a sticky total, and three short steps. Show them to the maintainer before any screen code. They are what we test with the pilot sellers."
  2. "**Then, test first:** the volume calculator. Direct m³, and a slab from length × width × thickness, with exact numbers and units as ADR 0004 asks. After that, the form: mix design, services and distance."
  3. "**No invented prices:** the total shows "precio pendiente" until the partners' formulas (#15) and tariffs (#18) exist."
  4. "**No new tables:** #17 creates the mix designs. Use sample data behind an interface until #17 merges, then connect the real data and regenerate the types."
- S2. Maintainer, 2026-12-18: "no inventes ninguna fórmula ni precio (#15 está bloqueado); el total muestra "precio pendiente" hasta que existan #18 y las fórmulas. No crees tablas: los diseños de mezcla los crea #17; usá datos de ejemplo detrás de una interfaz y conectalos cuando #17 se mergee."
- S3. Artboards show only "precio pendiente" where the total goes, never an example price (maintainer, 2026-12-18).
- S4. The slab calculator shows the exact volume and lets the seller choose the 0.5 m³ step below or above it; code never rounds on its own (maintainer, 2026-12-18; ADR 0004: code never picks a rounding rule).
- S5. No waste percentage until the partners answer question 17 in #15 (maintainer, 2026-12-18).
- S6. No truck count (olla) on screen while the truck capacity is in dispute (7 m³ in `docs/glossary.md`, up to 8 m³ in #99; see #15).
- S7. Verification for `apps/mobile`: `bun test` for the touched behavior, then `bun run check`.

## Tasks

| ID  | Specs         | Work                                                                                                                           | Route  | Commit |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ |
| T1  | S1.1, S3-S6   | This document; `design/seller-quote/` with the two variants (sticky total, three steps); show them to the maintainer           | inline |        |
| T2  | S1.2, S4, S7  | Volume calculator, test first: direct m³ and slab (length × width × thickness), exact numbers, choice of the 0.5 m³ step       | inline |        |
| T3  | S1.2-S1.4, S7 | Quote form (mix design, services, distance, volume) on a mix-design interface with sample data; total shows "precio pendiente" | inline |        |
| T4  | S1.4, S7      | After #17 merges: connect the real mix designs, regenerate the types, drop the sample data                                     | inline |        |
| T5  | S5            | Question 17 in #15; issues for out-of-scope ideas (several elements in one order, offline use on site)                         | inline |        |

## Log

- L1 (2026-12-18): Maintainer: "Vamos a trabajar el issue #19 (cotización del vendedor) del roadmap #14, en paralelo con #17 (costos y diseños de mezcla del dueño), que lleva otra sesión. Leé #19 con sus comentarios (el último tiene el alcance acordado), #14, #15 (lo que falta de los socios y sus preguntas), docs/glossary.md, ADR 0004 y ADR 0005, y setup L15 en odd/tasks/setup.md. Reglas: no inventes ninguna fórmula ni precio (#15 está bloqueado); el total muestra "precio pendiente" hasta que existan #18 y las fórmulas. No crees tablas: los diseños de mezcla los crea #17; usá datos de ejemplo detrás de una interfaz y conectalos cuando #17 se mergee. Empezá por el diseño con gentle-design: las dos variantes que pide el issue (una pantalla con total fijo contra tres pasos cortos), en el teléfono, y mostrámelas antes de codear. Después, test primero, la calculadora de volumen (m³ directo y losa con largo, ancho y espesor, con números exactos según ADR 0004) y el formulario. Creá el documento ODD en odd/tasks/. Verificación según AGENTS.md para apps/mobile: bun test del comportamiento tocado y bun run check" Then: "aNTES DE mepsar, dime masomenos que pienas, invetoga en intereet otras app si es que ae parecidad y ver si podemos inspirarnos en algo o no se. En conclucio echale un sgundo ojo a lo que haremos y me rpesentas tu conclucion, ya que no quiero que tengas tunel vision y decir, 'a, lo que dice el issue es asi'"
- L2 (2026-12-18): Research on similar tools. Command Alkon Sales & Quoting is the closest (central rates, mobile quoting, quotes become dispatch jobs); its screens are not public. Cemex Mexico's calculator ends in a contact form with no price, which a seller in front of a customer cannot use. Concrete calculators enter length and width in m and thickness in cm, recalculate live, add a waste % (one ties it to the placement method) and round up to the supplier's step. Jobber shows services as line items that toggle the total. Agent view: one screen with a live summary fits a seller negotiating; a sticky bar that only ever says "precio pendiente" weakens the comparison, so the bar also shows what is known (m³, mix design, services); rounding to 0.5 m³ is itself a rounding rule; the waste % and the truck count need the partners. Maintainer decisions: S3, S4, S5.
- L3 (2026-12-18): `design/system.md` and `design/system.html` copied unchanged from `feat/costs-mix-designs` (df52d21) so both branches carry identical files and merge without conflict. The artboards reuse the phone frame and shared CSS of `design/costs-mix-designs/` (#17).
- L4 (2026-12-18): Design `design/seller-quote/`: `01-una-pantalla.html` (one scrolling screen, sticky summary with "Precio pendiente") and `02-tres-pasos.html` (mix and volume, services and distance, summary; a strip with "Precio pendiente" on every step). Both have a working slab calculator that computes in integer mm³ and offers the 0.5 m³ step below and above (one option when exact or below 0.5 m³), plus empty-catalog, load-error and input-error states. Question 17 (waste %) added to #15. Waiting for the maintainer's review before T2.
- L5 (2026-12-18): Maintainer: "si avientate ese diseno nuevo para verlo, dale, me gusto todo lo que comebatste". Added `design/seller-quote/03-una-pantalla-guiada.html` ("03 · Una pantalla guiada") and its entry in `design.json`: the one screen of 01 with the guidance of 02. Four numbered sections (mix design, volume, services, distance) get a check when complete; services are optional, never count as missing, and get a check once one is on. The sticky summary keeps "Precio pendiente", lists what is missing ("Falta: distancia") and jumps to and focuses the first missing field when tapped, or says "Todo listo"; tapping the summary opens a customer summary sheet that is not a required step. Question 18 (how sellers quote today) added to #15.
