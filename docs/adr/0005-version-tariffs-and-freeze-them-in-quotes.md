# 0005. Version tariffs and keep each quote's version and prices

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S16

## Context

The owner changes costs and prices over time. A customer who received a quote last week must see the same numbers when the seller opens it again, and the owner must know which tariff produced it. If a quote only points at live prices, every tariff change rewrites old quotes.

## Decision

- The owner publishes a tariff as a new version. A published version is never edited. A change is a new version.
- Every quote stores the tariff version it used and the exact prices it showed, in cents.
- Publishing a new version changes no existing quote.

## Alternatives considered

- **One live tariff, edited in place.** Old quotes would change silently, and nobody could explain a past price.
- **Quotes that store only a version reference.** Recomputing from the version depends on code that may change. Storing the prices keeps what the customer saw.

## Consequences

- History is appended, never overwritten. A tariff table grows by one version per publication.
- A quote can be audited without the code that computed it.
- Each version records when it was published, and who published it.
- Reports compare versions instead of reconstructing past prices.
