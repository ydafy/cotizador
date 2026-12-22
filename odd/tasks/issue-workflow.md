# Issue workflow

Status: closed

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

| ID  | Specs          | Route                                                                                                                                        | Commit                                               |
| --- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| T1  | S2, S3, S4, S9 | worker: `scripts/dev/issue-new.ts` + tests, `package.json` script, `docs/findings.md`, `AGENTS.md`; PR 1 (critical only through `AGENTS.md`) | e02c354, 144bbcc (PR #63)                            |
| T2  | S5, S6, S8     | worker after T1: forms, `issue-labels.yml`, docs; PR 2 (critical: `.github/`)                                                                | 61363c9, 26af92a, d1e56a8, 6b7d647, 7d8bdde (PR #71) |
| T3  | S7             | parent: create the `Go-live` milestone and the `area:*`/`priority:*` labels with `gh`                                                        | no commit: milestone 1 and labels created with gh    |

## Log

- L1 (2026-12-15): Request in S1. Context: issue #53 was opened without a duplicate search; #43 and #35 were related.
- L2 (2026-12-15): Maintainer chose all five pieces (script, related-issue rules, roadmap link, area and priority labels, Go-live milestone and agent-mistake form) and the area list in S5.
- L3 (2026-12-15): T1 is one slice of about 1,085 lines (script, tests ported with it, docs). review:local round 1 found an unclosed code fence hiding later sections, fixed in 144bbcc; round 2 minor findings filed as #62 (round cap).
- L4 (2026-12-15): T2 ported Selene's `label-finding.sh` as `scripts/ci/issue-labels.ts` with tests, so it runs on Findings, Ideas, and Bugs from one table that a test checks against the forms. The Finding, Idea, and Bug forms ask for the S5 Priority and Area options, and the Finding's Critical option now reads "money" instead of "wrong prices". The workflow runs on `opened` and `edited` only, since every form adds its label at creation. Selene's `agent-mistake` form has no Priority or Area, so ours has none and the workflow skips it. The parent created the `agent-mistake` label with `gh`. `docs/findings.md` gained "Pick the priority and area", "Go-live", and "Record a repeated agent mistake".
- L5 (2026-12-15): Independent verify of T2 (risk item 5): S5, S6, S7 (docs half), S8 met, no blocking defect; 23 hostile bodies add no label outside the tables. Its regression tests were added. `gh issue view --json comments` reports the workflow bot as `github-actions` (checked on a Selene issue), so the once-only comment holds. The first-heading-wins note was later fixed in 7d8bdde: a repeated `### Priority` or `### Area` heading leaves that group unchanged.
- L6 (2026-12-15): PR #63 (T1) merged as 8e5fe67 after a `pr-reviewer` "merge" verdict, launched by this session as #69 allows. Its minor findings: S5 against the old form options is reconciled here (T2 replaces them); the docs now name the unclosed-fence refusal; the search-qualifier and closed-fence `###` notes went to #62. After #65, `.github/workflows/**` is a critical path, so PR 2 gets `review:local` and one CodeRabbit PR review on request.
- L7 (2026-12-15): PR #71 (T2) merged as 4eaa7f2 after a CodeRabbit review (one minor finding declined for the quota, in #67), a second native review after the rebase (approved), and a `pr-reviewer` "merge" verdict. Live check: editing #67 ran `issue-labels.yml` on main and added `area:ci` and `priority:low`. Feature closed; follow-ups #62 and #67.
- L8 (2026-12-22): Maintainer: "a mi me gusta mucho lo de los roadmaps, y no solo por mi si no para que los agenets no se peidan tanto, ejemplo, cunado abrimos muchos issues puede ser que agregemos uno nuevo cunado ya uno decia lo mimso o tenian relacion entre los dos, entonces el chiste es que todo se relacione y si no que este bien explisito eso, asi los agentes tienen un mapa mas claro y no se pierden las cosas". This replaces S4 and the comment rule of S3. The roadmap search filtered on `[Idea] Roadmap:`, but the titles here start with `Roadmap:`, so it returned nothing. `docs/findings.md` now lists roadmaps by label, attaches Findings and Ideas as sub-issues (as #14 and #94 already did), and records connections as GitHub relationships.
