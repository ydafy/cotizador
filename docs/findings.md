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
5. Comment on the related issues, as "Before you start an issue or a module" says.
6. Cite the issue number in the feature's `## Log`.

A bug that a user of the app reports goes in the Bug form the same way, with `bun run issue:new bug`.

## Record an idea

An idea is a feature, tool, or process worth doing later. It is not a defect. Record it when it comes up, so no session loses it.

1. Search open and closed issues for a duplicate. The `--dry-run` in "Open an issue" lists the closest ones. If one covers it, comment there instead.
2. Search for the open roadmap that owns it, as "Link an issue to its roadmap" says.
3. Open the issue with `bun run issue:new idea`, as "Open an issue" says.
4. Fill "When to revisit" with the moment or trigger that makes it worth doing, such as "before go-live" or "second company".
5. Tell the maintainer the issue number and cite it in the feature's `## Log`.

Do not keep backlog lists in `odd/tasks/`.

## Open an issue

Open Findings, Ideas, and Bugs with `bun run issue:new`, never with `gh issue create` and a body written by hand. A body written by hand drifts from the form.

1. Read the form in `.github/ISSUE_TEMPLATE/<form>.yml`. The forms are `finding`, `idea`, and `bug`.
2. Write the answers to a JSON file outside the repository, keyed by each field's `id`. A dropdown answer is one option, copied exactly. Leave out an optional field you have nothing for.

   ```json
   {
     "what": "The problem in plain words.",
     "where": "supabase/schemas/00_defaults.sql:12",
     "impact": "Who is affected and what breaks.",
     "done-when": "The check that proves the fix.",
     "priority": "Medium (edge case or degraded experience)",
     "area": "Database",
     "found-while": "odd/tasks/<feature>.md"
   }
   ```

3. Check it with `--dry-run`. It prints the title, labels, and body without creating anything, then lists up to five open and closed issues whose titles have the summary's words. If one of them already covers it, comment there instead of opening a new one. GitHub search is fuzzy, so the list only warns. Also search with other words, such as the file or command it names:

   ```bash
   bun run issue:new finding --title "<short summary>" --answers <file> --dry-run
   gh issue list -R ydafy/cotizador --state all --search "<other words>" --limit 200
   ```

4. Run the same command without `--dry-run`. It prints the new issue's URL.

The command adds the form's title prefix (`[Finding] `) and labels, and writes one `### <label>` heading per field, in form order. Before it calls `gh`, it refuses a missing required answer, a field the form does not have, a dropdown answer that is not exactly one option (it lists the valid options), and a free-text line that starts with `###` and a space, which would read as another section. A field the form renders as a code block, such as a Finding's Evidence, keeps such lines. If `gh` fails, check the issue list before you run the command again, so you do not open the issue twice.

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

## Report a vulnerability

A vulnerability affects auth, permissions, secrets, company data exposure, or the integrity of prices and quotes. Issues outlive a fix, and the repository may change owner or visibility later, so a vulnerability stays out of every issue while it is unfixed.

1. Never describe an unfixed vulnerability in an issue, a pull request, a commit message, or any repository file.
2. Tell the maintainer in the session, with what is affected and how to reproduce it.
3. The maintainer decides how and where to fix it. `SECURITY.md` is the policy for outside reporters.
4. Once the fix is deployed, the commit message may name the class of problem, never the steps to exploit it.

## Close an issue

A pull request that fixes an issue says `Closes #N`. Close an issue by hand only with the maintainer's decision.
