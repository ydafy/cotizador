# 0002. Build a Bun and Turborepo monorepo with Oxlint and Prettier

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S2, S3, and L2

## Context

The product has two apps (`apps/mobile`, `apps/admin`) that share contracts and pricing logic, plus a Supabase project. One developer maintains all of it. The maintainer's previous project started without a solid base and was fixed while it grew (S1). The tooling must give one command that proves a change, from the first commit.

## Decision

- One repository with Bun workspaces: `apps/*`, `packages/*`, and `tooling/*` for shared configs.
- Turborepo runs tasks across workspaces with caching, from day one.
- Oxlint lints every workspace. The mobile app uses Expo's `oxlint-config-universe`.
- Prettier formats every file.
- TypeScript runs in strict mode with `noUncheckedIndexedAccess`.
- `bun run check` runs lint, the format check, typecheck, and tests through Turbo.

## Alternatives considered

- **pnpm workspaces.** Bun already is the runtime, the test runner, and the package manager, so pnpm would add a second tool. The maintainer works with Bun in the previous project.
- **Nx.** It does more than this repository needs. Turborepo covers task ordering and caching with less configuration.
- **ESLint.** Oxlint's type-aware linting is stable since July 2026, and Expo ships `oxlint-config-universe` for it.
- **Biome.** Expo's lint config targets Oxlint, so Biome would need hand-written rules for the mobile app.
- **oxfmt.** It was at 0.82 on 2026-12-07. Prettier stays until oxfmt reaches 1.0.

## Consequences

- One `bun run check` proves lint, format, types, and tests for every workspace.
- Turborepo's cache and `--affected` keep hooks and CI fast as workspaces grow.
- Moving from Prettier to oxfmt is a later, formatting-only change. Record it in a new ADR that supersedes this one.
- A rule that Oxlint lacks has no ESLint fallback. Ask the maintainer before adding a second linter.
