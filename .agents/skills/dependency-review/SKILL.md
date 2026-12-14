---
name: dependency-review
description: 'Trigger: a major version update, a new Expo SDK, or a package that Renovate does not update, before deciding what to update. Read changelogs, search our code, check peer ranges, and return a per-package recommendation without changing anything.'
license: MIT
metadata:
  author: 'cotizador'
  version: '1.0'
---

## Activation Contract

Load when the maintainer asks what to do with a major update, a new Expo SDK, or a package that Renovate excludes. Renovate opens one grouped pull request a month for patch and minor updates. Those need no review beyond CI. This skill decides what is worth updating and why. It does not update anything.

## Hard Rules

- `AGENTS.md` wins over this skill.
- Change nothing until the maintainer decides: no `bun add`, `bun update`, `expo install`, edits to any `package.json` or `bun.lock`, branches, commits, or pull requests. To try a new version, install it in a scratch directory from `mktemp -d`, outside the repository, and report the directory.
- Never recommend an Expo package alone. Renovate excludes Expo packages. They move with the SDK and update with `npx expo install --fix`. Recommend the SDK upgrade instead.
- `bunfig.toml` blocks versions newer than 3 days. Never recommend changing it.
- Cite a source URL for every breaking change you claim. Cite `file:line` for every "affects us: yes". For "no", write the search that found nothing.
- Write "could not verify" when you could not read the changelog, run the check, or find the code. Never fill the gap from memory.

## Steps

1. List the candidates: the majors in Renovate's Dependency Dashboard issue, the Expo SDK, and anything `renovate.json` excludes.
2. Classify each one: runtime (shipped in the mobile app or the admin), dev tooling (lint, hooks, build), types (`@types/*`), or Expo.
3. Read the official changelog or migration guide for every major between the current version and the latest. A dropped Node.js or Bun version counts.
4. Search `apps/`, `packages/`, `tooling/`, and `supabase/` for each breaking change: imported symbols, renamed options, config files.
5. Read the `peerDependencies` of the new version and of every tool that loads the package. If one excludes the new major, the answer is "wait", and the reason names that range.
6. Packages that move together get one table with one shared recommendation.
7. When it is cheap, test instead of guessing. Run `bun run check` in the scratch directory on the new version and on the current one, and report both results.
8. For an Expo SDK, read its release notes, list the Expo packages as its rows, and point to the vendor `expo-upgrade` skill for the mechanics if it is installed.

## Output

One table per package, then a short summary. Use these columns exactly.

| Field          | Content                                                                              |
| -------------- | ------------------------------------------------------------------------------------ |
| from -> to     | Installed version and latest, plus the workspace                                     |
| type           | runtime, dev tooling, types, or Expo                                                 |
| affects us     | yes or no, with evidence: `file:line`, or the search with no hits, and sources       |
| risk           | low, medium, or high, with one sentence                                              |
| recommendation | update now, wait, or replace, with the reason and the condition that would change it |

End with the order you suggest, one major per commit, and the checks from `AGENTS.md`, "Verifying a change". Then stop and wait for the maintainer.
