# Docs

Which question each doc answers. Start at the root [`AGENTS.md`](../AGENTS.md) for the map of the repository and the rules every session follows. What a feature asks lives in [`odd/tasks/`](../odd/tasks/), one document per feature.

`scripts/guards/docs-index.ts` fails when a Markdown file under `docs/` is missing from this page. Single ADRs are listed in their own index.

## How-to

- [`go-live.md`](go-live.md): What does production need before the pilot company uses the app?
- [`maintenance.md`](maintenance.md): What does the weekly routine check, and how is it reported?
- [`findings.md`](findings.md): How do I record a bug, gap, idea, or vulnerability outside the current task, or a question for the partners?
- [`worktrees.md`](worktrees.md): How do I create or remove a parallel worktree?
- [`mobile-e2e.md`](mobile-e2e.md): How do I set up and run the Maestro end-to-end tests of the mobile app?
- [`reviews.md`](reviews.md): When does a pull request need a CodeRabbit review, and how do I request one?
- [`../scripts/ops/README.md`](../scripts/ops/README.md): How do I create a company and the invitation of its first owner?

## Reference

- [`conventions.md`](conventions.md): Which structure, naming, and test rules apply to new code?
- [`glossary.md`](glossary.md): What does a domain term mean, and which name does it take in code?
- [`architecture/c4-containers.md`](architecture/c4-containers.md): Which apps, data stores, and external systems make up the product, and what flows between them?

## Explanation

- [`adr/README.md`](adr/README.md): What was decided before, and why? It lists every architecture decision record.
