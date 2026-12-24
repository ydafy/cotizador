# Findings and ideas

How to record a bug, gap, idea, or vulnerability that is not part of the task you are doing. `AGENTS.md`, "Findings outside the current work", states the rule: do not fix it, record it and continue. This page is the procedure.

## Before you start an issue or a module

Read the open issues related to the work and say which ones it covers. Related means any of:

- its parent roadmap, the other sub-issues of that roadmap, and its relationships ("Relate two issues" has the command that reads them);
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

When two issues are connected, relate them as "Relate two issues" says. Without that link, a fix can close one issue while a connected one stays open for months, and the next session loses the context.

## Relate two issues

Record every connection as a GitHub relationship, not only as text. Both issues show it in **Relationships**, and an agent can read them with one query. Use every row that fits, because a roadmap item can also be blocked by or relate to another issue:

| Connection                                                  | Record it as                                      |
| ----------------------------------------------------------- | ------------------------------------------------- |
| Both describe the same problem                              | Do not open the second one. Comment on the first. |
| The issue is part of a roadmap's goal                       | Sub-issue of the roadmap (`addSubIssue`)          |
| One cannot start or finish until the other closes           | Blocked by (`addBlockedBy`)                       |
| They share code, a cause, or a decision                     | Relates to (`addRelatesTo`)                       |
| It waits on someone outside the repository, not on an issue | The `blocked` label                               |

If two open issues already describe the same problem, tell the maintainer which one to keep.

`bun run issue:new` makes these links when it opens an issue, as "Open an issue" says. For an issue that already exists, run the mutation for each row that fits. They do not need the relationship flags of newer `gh` versions:

```bash
id() { gh issue view "$1" -R ydafy/cotizador --json id --jq .id; }

# <N> is a sub-issue of roadmap <parent>
gh api graphql -f a="$(id <parent>)" -f b="$(id <N>)" -f query='mutation($a:ID!,$b:ID!){addSubIssue(input:{issueId:$a,subIssueId:$b}){issue{number}}}'
# <N> is blocked by <M>
gh api graphql -f a="$(id <N>)" -f b="$(id <M>)" -f query='mutation($a:ID!,$b:ID!){addBlockedBy(input:{issueId:$a,blockingIssueId:$b}){issue{number}}}'
# <N> relates to <M>
gh api graphql -f a="$(id <N>)" -f b="$(id <M>)" -f query='mutation($a:ID!,$b:ID!){addRelatesTo(input:{issueId:$a,relatedIssueId:$b}){issue{number}}}'
```

To undo one, use `removeSubIssue`, `removeBlockedBy`, or `removeRelatesTo` with the same input. For "Blocked by" and "Relates to", also comment on `<N>` with one line on how they connect, such as `Relates to #<M>: both change the price date field`. The relationship does not store a reason.

Read the relationships of an issue:

```bash
gh api graphql -F n=<N> -f query='query($n:Int!){repository(owner:"ydafy",name:"cotizador"){issue(number:$n){
  parent{number title} subIssues(first:100){nodes{number state title}}
  blockedBy(first:50){nodes{number state title}} blocking(first:50){nodes{number state title}}
  relatesTo(first:50){nodes{number state title}}}}}' --jq .data.repository.issue
```

"Relates to" is a GitHub preview. If its mutation fails, comment on both issues with the number of the other and say so in your report.

## Record a finding or an idea

A finding is a bug or gap that is not part of the task. An idea is a feature, tool, or process worth doing later, not a defect. Open a GitHub issue for either one when it comes up, without asking first, so no session loses it.

1. Open the issue with `bun run issue:new finding` or `bun run issue:new idea`, as "Open an issue" says.
2. In a finding, always fill "Done when", which the form leaves optional, with the check or behavior that proves the fix.
3. Decide whether it blocks the launch, as "Go-live" says. An idea blocks only when it fixes something that meets that rule.
4. Cite the issue number in the feature's `## Log`. For an idea, also tell the maintainer the number.

A bug that a user of the app reports goes in the Bug form the same way, with `bun run issue:new bug`.

Do not keep backlog lists in `odd/tasks/`.

## Pick the priority and area

The Finding, Idea, and Bug forms ask for one priority and one area, and a workflow sets the `priority:*` and `area:*` labels from the body. To change a priority or an area, edit the body, not the label. The next edit sets the label from the body again.

The priority options say what each one means. Leaked data is Critical too, and a problem with a workaround is Medium.

The area is the part of the repository the fix changes. When a fix spans two areas, pick the one where the defect is. The names that need an explanation:

- `db`: `supabase/`, the schema, migrations, RLS, and grants.
- `pricing`: the pricing logic, tariffs, margin floors, and approval requests.
- `ci`: `.github/` and `scripts/ci/`.
- `docs`: `docs/`, `odd/`, `AGENTS.md`, and skills.
- `tooling`: `tooling/`, `scripts/dev/`, dependencies, and Git hooks.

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

## Record a question for the partners or the maintainer

A question that only the partners or the maintainer can answer goes to [issue #15](https://github.com/ydafy/cotizador/issues/15), so no session loses it. Do not leave it only in Engram, a feature document, or a comment. A technical question that you can settle from the code or its docs does not go there.

1. Read the list. When the question is already there, add only what is new.
2. Read the current body right before you change it, because other sessions edit it too: `gh issue view 15 -R ydafy/cotizador --json body -q .body`.
3. Add the question to the section it belongs to, in Spanish and in plain words, with the next free number, what it blocks or what the app does meanwhile, and the issue it came from. Raise the next free number. Never reuse or change a number, because documents cite them.
4. Save it with `gh issue edit 15 -R ydafy/cotizador --body-file <file>`, and cite the number where the question came up, such as "#15 question 10".

When an issue cannot start without the answer, also mark it as blocked by #15, as "Relate two issues" says, and name the questions in the comment. #15 stays open for new questions, so its state never unblocks an issue.

When an answer arrives, check its box and write the answer and its date there. Say when it is provisional. Then update what it decides: [`glossary.md`](glossary.md) for a business rule, and the issue it was blocking. When that issue waits for no other question on #15, remove its blocked by with `removeBlockedBy`.

## Open an issue

Open Findings, Ideas, Bugs, and agent mistakes with `bun run issue:new`, never with `gh issue create` and a body written by hand, which drifts from the form that the labeler reads.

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

3. Pick the roadmap, as "Link an issue to its roadmap" says, and the other links, by the table in "Relate two issues". `bun run issue:new --help` lists their options.
4. Check it with `--dry-run`, which lists issues that may be duplicates. The list can miss one, so also search for the file or command the issue names. If an issue already covers yours, comment there instead of opening a new one.

   ```bash
   bun run issue:new finding --title "<short summary>" --answers <file> --parent <N> --relates-to "<M>: <reason>" --dry-run
   gh issue list -R ydafy/cotizador --state all --search "<file or command>" --limit 200
   ```

5. Run the same command without `--dry-run`. If it reports a problem, do what its message says instead of running it again, because the issue may already exist.

If you edit the body of a Finding, Idea, or Bug by hand, keep its `### Priority` and `### Area` headings, each with one option of the form. The labeler comments on an answer it cannot read only when the issue has no label in that group yet. Otherwise the old label stays without a message.

## Link an issue to its roadmap

The roadmaps are the map of the work. An issue outside them gets fixed alone, or stays loose in the backlog.

1. List the open roadmaps. Their parent issues have the `roadmap` label:

   ```bash
   gh issue list -R ydafy/cotizador --state open --label roadmap --limit 200
   ```

   If the list is empty, check `--state closed` before you conclude that no roadmap is open.

2. For a roadmap whose goal covers the issue, read its items. One of them may already cover the issue, or connect with it:

   ```bash
   gh api --paginate repos/ydafy/cotizador/issues/<parent>/sub_issues --jq '.[] | "\(.number) \(.state) \(.title)"'
   ```

3. Attach the issue to the most specific roadmap that covers it, with `--parent` when you open it, or as "Relate two issues" says when it already exists. An issue has one parent. For example, an issue about the panel goes under the panel's roadmap, not under the pilot's.
4. If an item of the roadmap connects with the issue, relate the two.
5. If no roadmap covers it, open it with `--no-parent "<reason>"`, which comments the reason, and tell the maintainer. On an issue that already exists, comment `No roadmap: <reason>` yourself. Do not open a roadmap without the maintainer's decision.

List the open issues without a parent, which include the top-level roadmaps:

```bash
gh issue list -R ydafy/cotizador --state open --search "no:parent-issue" --limit 200
```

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
