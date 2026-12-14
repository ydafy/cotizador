# 0007. Negotiate above a margin floor per order volume, with owner approval

- Status: Accepted as a model. The floors and formulas are pending from the owner.
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S16

## Context

Sellers negotiate prices with customers in the field. The owner must protect the plant's margin without approving every quote. The partners know the formulas and the acceptable margins. The repository does not, and a guessed number would sell concrete at a loss.

## Decision

- The owner sets a minimum margin floor per order volume.
- A seller can quote any price whose margin is at or above the floor for that order's volume.
- Below the floor, the seller sends an approval request to the owner in the app. The quote is not valid until the owner approves it.
- The floors, the volume ranges, and the margin formula come from the owner. Code and tests never invent them. Until the owner provides them, no feature computes a floor.

## Alternatives considered

- **Fixed prices with no negotiation.** Sellers lose deals that a small discount would close.
- **Free negotiation with a report afterward.** The owner learns about a loss after the sale.

## Consequences

- The server checks the floor. The app shows the result but is never trusted with it.
- A seller cannot approve their own request. Only an owner of the same company can.
- An approval request and its answer are stored as history, not as a flag overwritten on the quote.
- The first negotiation feature records the owner's numbers in its `odd/tasks` document before any code uses them.
