# 0004. Store money in cents, percentages in basis points, and units in names

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S16

## Context

A quote multiplies costs, mix quantities, and volumes, then applies margins and IVA. Floating-point numbers round in ways nobody can audit, and a cent lost per line becomes a dispute with a customer. A column such as `quantity` does not say whether it holds cubic meters or kilograms, and a wrong unit is silent.

## Decision

- Money is an integer number of cents (`bigint`) in the database and an integer in TypeScript. Its name ends in `_cents`, such as `price_cents`.
- A percentage is an integer number of basis points. Its name ends in `_bps`, such as `margin_bps`. 1% is 100 bps.
- A physical quantity is an exact `numeric` with its unit in the column name, such as `volume_m3` or `cement_kg`.
- No `real`, `double precision`, or floating-point money anywhere. Code converts cents to pesos only to display them.
- Rounding rules come from the partners with the pricing formulas. Code never picks one on its own.

## Alternatives considered

- **`numeric` money in pesos.** It is exact, but it mixes with plain numbers in TypeScript and drifts into floats at the boundary. Integer cents keep the same type end to end.
- **Floats.** Rejected for any money, percentage, or quantity.

## Consequences

- A column name tells its unit, so a review catches a mix of `kg` and `m3`.
- Every price shown in the app includes IVA. Each pricing feature states in its column names whether a stored amount includes IVA.
- Shared Zod contracts check that money and basis points are integers.
- A formula that needs a fractional intermediate value keeps it exact and rounds once, at the step the partners name.
