# Cotizador

Quoting app for a concrete business: a mobile app for sellers and the owner, and an admin web app, on Supabase.

This is a Bun workspaces monorepo run with Turborepo:

- `apps/`: the mobile app (Expo) and the admin web app (React + Vite).
- `packages/`: shared code.
- `tooling/`: shared configs, such as `@cotizador/tsconfig`.
- `scripts/`: repository scripts, such as the commit message check.

## Requirements

- [Bun](https://bun.sh) 1.4.5
- Node.js 24 (see `.nvmrc`)

## Getting started

```sh
bun install
bun run check
```

`bun install` also installs the Git hooks. `bun run check` runs lint, typecheck and tests through Turbo, then the format check. It is the same gate CI runs.

Bun refuses package versions published less than 3 days ago (`bunfig.toml`).

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org) (`feat(quotes): add the volume discount`), with a header of 100 characters or fewer and no `Co-Authored-By` or AI attribution lines. The `commit-msg` hook checks this.
