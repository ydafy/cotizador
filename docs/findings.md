# Findings and ideas

How to record a bug, gap, idea, or vulnerability that is not part of the task you are doing. `AGENTS.md`, "Findings outside the current work", states the rule: do not fix it, record it and continue. This page is the procedure.

## Before you start an issue or a module

Read the open issues related to the work and say which ones it covers. Related means any of:

- the issues the body of your issue names, and the ones that name it (its timeline);
- the open issues with the same `area:*` label;
- the open issues that name the same files, scripts, or commands, found by searching for each of them.

```bash
gh issue view <N> -R ydafy/cotizador --comments
gh api --paginate repos/ydafy/cotizador/issues/<N>/timeline --jq '.[] | select(.event == "cross-referenced") | .source.issue.html_url'
gh issue list -R ydafy/cotizador --label area:<area> --limit 200
gh issue list -R ydafy/cotizador --search "<file, script, or command>" --limit 200
```

Pass `-R ydafy/cotizador`. Without it, `gh` can resolve another repository and return its issues. Pass `--limit`. `gh issue list` stops at 30 issues by default and does not say it cut the list.

When an open issue changes the same code as your work, propose bundling it with the reason. The maintainer decides.

When two issues are connected, leave at least a comment on each one that names the other, such as `Related to #<N>: <one line on how>`. Without that cross-reference, a fix can close one issue while a connected one stays open for months, and the next session loses the context.

## Record a finding

A finding is a bug or gap that is not part of the task. Open a GitHub issue without asking first.

1. Search open and closed issues for a duplicate. The `--dry-run` in "Open an issue" lists the closest ones. If one covers it, comment there instead.
2. Search for the open roadmap that owns it, as "Link an issue to its roadmap" says.
3. Open the issue with `bun run issue:new finding`, as "Open an issue" says.
4. Fill "Done when" with the check or behavior that proves the fix.
5. Pick the priority and the area, as "Pick the priority and area" says.
6. Decide whether it blocks the launch, as "Go-live" says.
7. Comment on the related issues, as "Before you start an issue or a module" says.
8. Cite the issue number in the feature's `## Log`.

A bug that a user of the app reports goes in the Bug form the same way, with `bun run issue:new bug`.

## Pick the priority and area

The Finding, Idea, and Bug forms ask for one priority and one area. `.github/workflows/issue-labels.yml` sets the `priority:*` and `area:*` labels from the `### Priority` and `### Area` headings of the body. To change a priority or an area, edit the body, not the label. The next edit sets the label from the body again.

The priority is the first word of the option:

- `Critical (money, data loss, or production broken)`: a wrong price or margin, lost or leaked data, or a broken production app. It sets `priority:critical`.
- `High (wrong behavior users will hit)`: an owner or seller hits it in normal use. It sets `priority:high`.
- `Medium (edge case or degraded experience)`: a rare case, or a workaround exists. It sets `priority:medium`.
- `Low (cleanup, tooling, docs)`: no user sees it. It sets `priority:low`.

The area is the part of the repository the fix changes. The option is the label name after `area:`:

- `mobile`: `apps/mobile/`.
- `admin`: `apps/admin/`.
- `db`: `supabase/`, the schema, migrations, RLS, and grants.
- `pricing`: the pricing logic, tariffs, margin floors, and approval requests.
- `ci`: `.github/` and `scripts/ci/`.
- `docs`: `docs/`, `odd/`, `AGENTS.md`, and skills.
- `tooling`: `tooling/`, `scripts/dev/`, dependencies, and Git hooks.

When a fix spans two areas, pick the one where the defect is.

## Go-live

The GitHub milestone `Go-live` holds the issues the pilot must not launch with. Every other open issue is real and stays open, but it ships and gets fixed after launch. Decide once, when you open the issue. Change the decision only when new evidence arrives.

An issue blocks the launch when it is a money, data loss, security, or privacy defect, however rare. Otherwise, answer three questions:

1. What happens if a real user hits it: lost money or trust, or an annoyance?
2. Can it change after launch with a deploy, or does it get expensive once real users and data exist, such as the data model, the money format, or how a company is onboarded?
3. Would you see it in Sentry, an alert, or the admin, and fix it fast, or would it fail silently?

It blocks when the answer is serious harm, expensive to change later, or silent. A broken main journey also blocks: the owner publishes a tariff, a seller quotes and negotiates, and the owner approves a request below the floor. A legal or app store requirement blocks too. Never add an issue to the milestone to get it noticed.

An unfixed vulnerability never goes in an issue or the milestone, as "Report a vulnerability" says. It blocks the launch until it is fixed.

When any other issue blocks, set the milestone and comment `Go-live: blocks launch.` with the rule and a one-line reason:

```bash
gh issue edit <N> -R ydafy/cotizador --milestone Go-live
```

When it does not block, say so in your report to the maintainer.

## Record an idea

An idea is a feature, tool, or process worth doing later. It is not a defect. Record it when it comes up, so no session loses it.

1. Search open and closed issues for a duplicate. The `--dry-run` in "Open an issue" lists the closest ones. If one covers it, comment there instead.
2. Search for the open roadmap that owns it, as "Link an issue to its roadmap" says.
3. Open the issue with `bun run issue:new idea`, as "Open an issue" says.
4. Fill "When to revisit" with the moment or trigger that makes it worth doing, such as "before go-live" or "second company".
5. Pick the priority and the area, as "Pick the priority and area" says.
6. Tell the maintainer the issue number and cite it in the feature's `## Log`.

An idea blocks the launch only when it fixes something that meets the "Go-live" rule. Decide it the same way.

Do not keep backlog lists in `odd/tasks/`.

## Record a question for the partners or the maintainer

A question that only the partners or the maintainer can answer goes to [issue #15](https://github.com/ydafy/cotizador/issues/15), so no session loses it. Do not leave it only in Engram, a feature document, or a comment. A technical question that you can settle from the code or its docs does not go there.

1. Read the list. When the question is already there, add only what is new.
2. Read the current body right before you change it, because other sessions edit it too: `gh issue view 15 -R ydafy/cotizador --json body -q .body`.
3. Add the question to the section it belongs to, in Spanish and in plain words, with the next free number, what it blocks or what the app does meanwhile, and the issue it came from. Raise the next free number. Never reuse or change a number, because documents cite them.
4. Save it with `gh issue edit 15 -R ydafy/cotizador --body-file <file>`, and cite the number where the question came up, such as "#15 question 10".

When an answer arrives, check its box and write the answer and its date there. Say when it is provisional. Then update what it decides: [`glossary.md`](glossary.md) for a business rule, and the issue it was blocking.

## Open an issue

Open Findings, Ideas, Bugs, and agent mistakes with `bun run issue:new`, never with `gh issue create` and a body written by hand. A body written by hand drifts from the form, and the labeler may not find its `### Priority` and `### Area` answers.

1. Read the form in `.github/ISSUE_TEMPLATE/<form>.yml`. The forms are `finding`, `idea`, `bug`, and `agent-mistake`.
2. Write the answers to a JSON file outside the repository, keyed by each field's `id`. A dropdown answer is one option, copied exactly. Leave out an optional field you have nothing for.

   ```json
   {
     "what": "The problem in plain words.",
     "where": "supabase/schemas/00_defaults.sql:12",
     "impact": "Who is affected and what breaks.",
     "done-when": "The check that proves the fix.",
     "priority": "Medium (edge case or degraded experience)",
     "area": "db",
     "found-while": "odd/tasks/<feature>.md"
   }
   ```

3. Check it with `--dry-run`. It prints the title, labels, and body without creating anything, then lists up to five open and closed issues whose titles have the summary's words. If one of them already covers it, comment there instead of opening a new one. GitHub search is fuzzy, so the list only warns. Also search with other words, such as the file or command it names:

   ```bash
   bun run issue:new finding --title "<short summary>" --answers <file> --dry-run
   gh issue list -R ydafy/cotizador --state all --search "<other words>" --limit 200
   ```

4. Run the same command without `--dry-run`. It prints the new issue's URL.

The command adds the form's title prefix (`[Finding]` and a space) and labels, and writes one `### <label>` heading per field, in form order. Before it calls `gh`, it refuses:

- A missing required answer.
- A field the form does not have.
- A dropdown answer that is not exactly one option. It lists the valid options.
- A free-text line that starts with `###` and a space, which would read as another section.
- A free-text answer that opens a code fence without closing it, which would hide the next sections.

A field the form renders as a code block, such as a Finding's Evidence, keeps `###` lines. If `gh` fails, check the issue list before you run the command again, so you do not open the issue twice.

If the body of a Finding, Idea, or Bug loses its `### Priority` or `### Area` answer, the labeler leaves that label group unchanged. This happens after an edit by hand, or on an issue opened from an older form. When the issue has no label in that group yet, it comments once with the valid options. Fix the body, and the labeler runs again on the edit. When the issue already has a label in that group, the label stands and the labeler does not comment. A `### ` line inside a code block, such as in Evidence, is not a heading.

## Link an issue to its roadmap

A Finding or an Idea that belongs to an open roadmap and does not name it gets fixed alone, or stays loose in the backlog.

1. List the open roadmaps. Their parent issues have the `roadmap` label and titles that start with `[Idea] Roadmap:`:

   ```bash
   gh issue list -R ydafy/cotizador --state open --label roadmap --limit 200 --json number,title \
     --jq '.[] | select(.title | startswith("[Idea] Roadmap:")) | "\(.number) \(.title)"'
   ```

2. For a roadmap whose goal covers the issue, read its items and find the one whose rule the issue breaks or whose work would fix it:

   ```bash
   gh api --paginate repos/ydafy/cotizador/issues/<parent>/sub_issues --jq '.[] | "\(.number) \(.state) \(.title)"'
   ```

3. If a roadmap owns the issue, add a line to its body: `Belongs to #<parent>, item #<item>`, or `Belongs to #<parent>` when no item owns it.
4. After you open the issue, comment on the item that owns it, or on the parent when no item does, with the issue number and the rule it breaks.

Never attach a Finding or an Idea as a sub-issue of the roadmap. It is not a roadmap item, and it would count in the parent's progress.

## Record a repeated agent mistake

An agent mistake is something the maintainer corrected that no check, test, or type catches. Record it without asking first. The record is how the `engineering-principles` skill knows that a mistake happened twice ("An agent repeats a corrected mistake"). Record only mistakes the maintainer corrected, not what you noticed and fixed yourself.

1. Search the open issues for the same mistake:

   ```bash
   gh issue list -R ydafy/cotizador --label agent-mistake --search "<topic>" --limit 200
   ```

2. If none matches, open one with `bun run issue:new agent-mistake`, as "Open an issue" says. Give what the agent did, what the maintainer expected, and the evidence: a commit, a feature's `## Log` entry, or the session date.
3. If one matches, the mistake happened twice. Comment on that issue with the new evidence. Then propose a fix to the maintainer at the highest level that works: architecture, types, a guard or lint, a behavior test, and a rule in `AGENTS.md` or a skill only last.
4. The pull request that adds the fix says `Closes #N`.

The issue is the only record of the occurrences. Do not copy it to Engram. When the fix lands, Engram records the decision like any other decision.

## Report a vulnerability

A vulnerability affects auth, permissions, secrets, company data exposure, or the integrity of prices and quotes. Issues outlive a fix, and the repository may change owner or visibility later, so a vulnerability stays out of every issue while it is unfixed.

1. Never describe an unfixed vulnerability in an issue, a pull request, a commit message, or any repository file.
2. Tell the maintainer in the session, with what is affected and how to reproduce it.
3. The maintainer decides how and where to fix it. `SECURITY.md` is the policy for outside reporters.
4. Once the fix is deployed, the commit message may name the class of problem, never the steps to exploit it.

## Close an issue

A pull request that fixes an issue says `Closes #N`. Close an issue by hand only with the maintainer's decision.
