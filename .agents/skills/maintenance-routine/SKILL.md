---
name: maintenance-routine
description: 'Trigger: rutina del lunes, weekly routine, "Hoy es lunes, hagamos la rutina". Run the weekly checks in docs/maintenance.md and report what needs a decision.'
license: MIT
metadata:
  author: 'cotizador'
  version: '1.0'
---

## Activation Contract

Load when the maintainer asks for the weekly routine, for example "Hoy es lunes, hagamos la rutina". `docs/maintenance.md` owns the checks and the report format. This skill runs the checks and writes the report.

## Hard Rules

- `AGENTS.md` wins over this skill.
- Change nothing until the maintainer decides: no dependency updates, no issue edits or closes, no branches, commits, or pull requests. The one exception: open Finding or Idea issues, as `AGENTS.md`, "Findings outside the current work", allows.
- Read remote Supabase projects only through the Dashboard or read-only tools. Never run SQL or a data-changing `supabase` command against a remote project.
- Vulnerability details never leave the session.
- Give every long command a timeout.
- A check that cannot run is "Could not check" with the exact blocker. Never skip it and never fill it from memory.

## Steps

1. Read `docs/maintenance.md` once.
2. Check which tools the session has: `gh`, `bun`, and the read-only Supabase and Sentry MCP servers. Load deferred MCP tools with the harness's tool search before you call one missing. Tell the maintainer about a missing tool before you collect.
3. Run the weekly checks in the page's order.
4. Send majors and Expo SDK updates to the `dependency-review` skill instead of judging them here.
5. Write the report in the page's format, decisions first.
6. Stop and wait for the maintainer.
