# 0001. Record decisions as one file each

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S7

## Context

The maintainer's previous project kept every decision in one growing log file. Parallel branches appended to it and collided in merges. A log entry had no status, so a replaced decision read like a current one, and entries never recorded the options that lost. This repository starts with several decisions already taken (S16), and agents must follow them from the first feature.

## Decision

Each decision is an Architecture Decision Record in `docs/adr/`, one numbered file per decision, using [`template.md`](template.md): status, date, source, context, decision, alternatives considered, and consequences. There is no `decision-log.md`. [`README.md`](README.md) lists every record with its status.

## Alternatives considered

- **One decision log file.** It collides across branches, and a status line inside a long log is easy to miss.
- **Decisions in Engram only.** Agent memory is not reviewed in a pull request, not versioned with the code, and invisible to CI and to new contributors.

## Consequences

- Each decision has one link, one status, and its own review diff.
- A record that changes a rule is committed with the change it governs.
- Engram still keeps the discussion. The record keeps only the decision and its reasons.
