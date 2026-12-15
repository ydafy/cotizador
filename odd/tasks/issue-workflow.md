# Issue workflow

Bring Selene's issue workflow to this repository: a script that opens issues from the forms and lists similar issues first, rules for related issues and roadmaps, area and priority labels set by a workflow, a `Go-live` milestone, and an `agent-mistake` form.

Reference implementation: ydafy/Selene-project `scripts/dev/issue-new.ts`, `scripts/dev/issue-new.test.ts`, `.github/workflows/issue-labels.yml`, `.github/ISSUE_TEMPLATE/*.yml`, `docs/findings.md`, `odd/tasks/issue-new.md`. Read them with `gh api repos/ydafy/Selene-project/contents/<path> -q .content | base64 -d`. Port what the specs ask, adapted to this repository; do not port unrelated Selene features.

## Specs

- S1. The maintainer's request, verbatim: "en selene, teneiamos como una regla o algo no se, que era , que cada vez que el agnete queria abrir un issue, primero cehcaba si no ecxistia uno igual o relacionado, sobre todo para no abirr 5 issues que esten interconectados y no pase lo de resolver un issue y que unod e meses atras se quede abierto, o por si esta interconectados de alguna manera, dejar minimo un comentario de alfo para que no se pierda el conetxto" and "me gusatariaa implentar eso que tiene selene".
- S2. `bun run issue:new <form>` opens Findings, Ideas, and agent mistakes from the forms in `.github/ISSUE_TEMPLATE/`, never from a body written by hand. `--dry-run` prints the title, labels, and body without creating anything, then lists up to five open and closed issues similar to the summary, as Selene's does.
- S3. `docs/findings.md`: before opening an issue, search for duplicates (the `--dry-run` list plus other words); when one covers it, comment there. Before starting work on an issue, read the related ones: the issues it names and the ones that name it (its timeline), the open issues with the same `area:*` label, and the ones that name the same files or commands. When issues are connected, leave at least a cross-reference comment so the context is not lost.
- S4. `docs/findings.md`: a Finding or Idea that belongs to an open roadmap (label `roadmap`, title starting with `[Idea] Roadmap:` as in Selene) names it, as Selene's "Link an issue to its roadmap" says.
- S5. The forms ask for Priority and Area. Priority options as Selene's finding form: "Critical (money, data loss, or production broken)", "High (wrong behavior users will hit)", "Medium (edge case or degraded experience)", "Low (cleanup, tooling, docs)". Area options: `mobile`, `admin`, `db`, `pricing`, `ci`, `docs`, `tooling` (maintainer's choice, 2026-12-15).
- S6. `.github/workflows/issue-labels.yml` sets the `priority:*` and `area:*` labels from the `### Priority` and `### Area` headings of the issue body, as Selene's does.
- S7. A `Go-live` milestone holds the issues the pilot must not launch with; `docs/findings.md` states when an issue blocks the launch, adapted from Selene's "Go-live" section.
- S8. An `agent-mistake` form for repeated agent mistakes, as Selene's.
- S9. `AGENTS.md` "Findings outside the current work" and `docs/findings.md` point to `bun run issue:new`. Existing behavior of other scripts and checks holds.

## Tasks

| ID  | Specs          | Route                                                                                                                                        | Commit |
| --- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| T1  | S2, S3, S4, S9 | worker: `scripts/dev/issue-new.ts` + tests, `package.json` script, `docs/findings.md`, `AGENTS.md`; PR 1 (critical only through `AGENTS.md`) |        |
| T2  | S5, S6, S8     | worker after T1: forms, `issue-labels.yml`, docs; PR 2 (critical: `.github/`)                                                                |        |
| T3  | S7             | parent: create the `Go-live` milestone and the `area:*`/`priority:*` labels with `gh`                                                        |        |

## Log

- L1 (2026-12-15): Request in S1. Context: issue #53 was opened without a duplicate search; #43 and #35 were related.
- L2 (2026-12-15): Maintainer chose all five pieces (script, related-issue rules, roadmap link, area and priority labels, Go-live milestone and agent-mistake form) and the area list in S5.
