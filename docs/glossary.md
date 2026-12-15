# Glossary

Reference for the domain terms of a ready-mix concrete plant, as the partners and users say them in Spanish, and the name each one takes in code.

This glossary decides the names before the features of issues #16 to #21 create the tables. Change a code name only in the same commit as this file. Every row is `proposed` until its identifier exists in `apps/`, `packages/`, or `supabase/`. Then set it to `in code`. `scripts/guards/docs-index.ts` fails when an `in code` identifier is missing from the code, or when a term of issue #46 has no row.

Code names follow [ADR 0004](adr/0004-store-exact-numbers-with-their-units.md) and the "Naming" section of [`conventions.md`](conventions.md). Tables and columns are English snake_case. Money ends in `_cents`, basis points in `_bps`, and a quantity in its unit, such as `_m3`. Each pricing feature records the formulas and numbers the partners give in its `odd/tasks` document ([ADR 0007](adr/0007-negotiate-above-a-margin-floor-per-volume.md)). This glossary defines words, not formulas.

A business rule in a meaning cites its source. "Partners, 2026-12-11" marks the answers the partners gave the maintainer that day, before the repository existed; the maintainer confirms them with the partners in the follow-up to this glossary. A rule without a source is an open question at the end, never a row.

## Product terms

| Término           | Meaning                                                                                                                                                                                                   | Code name                          | Status   | Not to be confused with                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------- | ------------------------------------------------------ |
| empresa           | The concrete company that uses the app. Every row of its data carries its id ([ADR 0003](adr/0003-scope-every-row-to-a-company.md)).                                                                      | `companies`, `company_id`          | proposed | The customer who buys the concrete                     |
| dueño             | The company user who enters costs and mix designs, publishes tariffs, sets the margin floors, and answers approval requests.                                                                              | `owner`                            | proposed | The maintainer of this repository                      |
| vendedor          | The company user who quotes to customers from a phone and negotiates prices above the margin floor.                                                                                                       | `seller`                           | proposed | The customer                                           |
| cotización        | A price offer to a customer that keeps the tariff version it used and the exact prices it showed ([ADR 0005](adr/0005-version-tariffs-and-freeze-them-in-quotes.md)).                                     | `quotes`                           | proposed | tarifa publicada, the prices a quote starts from       |
| vigencia          | How long a quote's prices hold. The quote shows "Vigencia de 7 días. Sujeto a disponibilidad" (partners, 2026-12-11).                                                                                     | `valid_until`                      | proposed | The date a tariff version was published                |
| autorización      | A seller's request to the owner, in the app, to approve a quote below the margin floor, and the owner's answer, both kept as history ([ADR 0007](adr/0007-negotiate-above-a-margin-floor-per-volume.md)). | `approval_requests`                | proposed | Sign-in and permissions (Supabase Auth, RLS)           |
| olla              | The mixer truck that delivers the concrete. Every truck carries 7 m³ (partners, 2026-12-11).                                                                                                              | `truck_capacity_m3`                | proposed | vacío de olla, a charge and not a truck                |
| diseño de mezcla  | The recipe of materials that gives a concrete its strength and properties. The owner enters it.                                                                                                           | `mix_designs`                      | proposed | tarifa publicada, which holds prices and not materials |
| f'c               | The specified compressive strength of the concrete, in kg/cm² in Mexico.                                                                                                                                  | `strength_kg_cm2`                  | proposed | A strength in MPa, the unit other countries use        |
| bombeo            | Placing the concrete with a pump.                                                                                                                                                                         | `pumping`                          | proposed | The mixer truck (olla), which delivers the concrete    |
| fibra             | Fiber added to the concrete, charged per m³ (partners, 2026-12-11).                                                                                                                                       | `fiber_price_per_m3_cents`         | proposed | impermeabilizante, another add-on                      |
| impermeabilizante | Waterproofing added to the concrete. How it is charged is open question 8.                                                                                                                                | `waterproofing_price_per_m3_cents` | proposed | fibra, another add-on                                  |

## Pricing terms

| Término          | Meaning                                                                                                                                                                                                      | Code name                         | Status   | Not to be confused with                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | -------- | ------------------------------------------------------------ |
| tarifa publicada | A version of the company's prices that the owner published. Nobody edits it. Each publish creates a new version, and quotes keep theirs ([ADR 0005](adr/0005-version-tariffs-and-freeze-them-in-quotes.md)). | `tariff_versions`                 | proposed | The costs the owner is still editing before a publish        |
| piso de margen   | The minimum margin the owner sets for a range of order volume. A seller quotes any price at or above it without approval ([ADR 0007](adr/0007-negotiate-above-a-margin-floor-per-volume.md)).                | `margin_floors`, `min_margin_bps` | proposed | A maximum discount, which does not exist                     |
| descuento        | A price reduction a seller gives while negotiating. No fixed maximum exists. The margin floor limits it ([ADR 0007](adr/0007-negotiate-above-a-margin-floor-per-volume.md)).                                 | `discount_cents`                  | proposed | piso de margen, the limit that decides if approval is needed |
| IVA              | Mexico's value-added tax. Every price shown to the customer includes it (partners, 2026-12-11).                                                                                                              | `iva_cents`                       | proposed | A price stored without IVA, which its column name must say   |
| flete            | The delivery charge, which depends on the distance in km to the site (partners, 2026-12-11).                                                                                                                 | `freight_cents`, `distance_km`    | proposed | vacío de olla                                                |
| pedido mínimo    | The smallest volume a quote bills, 7 m³. A smaller order pays vacío de olla for the rest (partners, 2026-12-11).                                                                                             | `min_order_m3`                    | proposed | vacío de olla, the charge below that volume                  |
| vacío de olla    | A charge for the empty space in the truck. It applies only when the whole order is below 7 m³, never to the last partial truck of a larger order (partners, 2026-12-11).                                     | `empty_truck_charge_cents`        | proposed | flete, the delivery charge                                   |

## Units

| Término     | Meaning                                                                                                  | Code name         | Status   | Not to be confused with          |
| ----------- | -------------------------------------------------------------------------------------------------------- | ----------------- | -------- | -------------------------------- |
| m³          | Cubic meter, the unit of every concrete volume. Quantities go in steps of 0.5 m³ (partners, 2026-12-11). | `volume_m3`       | proposed | m², the area of a slab           |
| kg/cm²      | Kilograms-force per square centimeter, the unit of f'c.                                                  | `strength_kg_cm2` | proposed | MPa                              |
| centavos    | Money is stored as integer cents and shown in pesos.                                                     | `price_cents`     | proposed | Pesos with decimals              |
| puntos base | A percentage stored as integer basis points. 1% is 100 bps.                                              | `margin_bps`      | proposed | A percentage stored as a decimal |

## Open questions for the partners

1. Is the smallest volume a seller can quote 0.5 m³, with vacío de olla billing the rest up to 7 m³, or is there a smaller limit below which the plant refuses the order?
2. How is vacío de olla computed: a fixed amount per order, or an amount per missing m³?
3. How is bombeo charged: per m³, per service, or both? Are there several pump types?
4. How is flete computed from km: per truck, per order, or per m³, and from which point is the distance measured?
5. Is descuento an amount or a percentage, and does it apply to the m³ price or to the quote total?
6. Do the 7 days of vigencia count from the day the quote is created, in calendar days?
7. Which IVA rate does the plant apply?
8. Is impermeabilizante charged per m³, like fibra? Are fibra and impermeabilizante one product each, or several products with different prices?
9. Which order-volume ranges does the piso de margen use, and is the margin computed on cost before or after IVA?
