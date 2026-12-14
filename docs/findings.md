# Findings and ideas

How to record a bug, gap, idea, or vulnerability that is not part of the task you are doing. `AGENTS.md`, "Findings outside the current work", states the rule: do not fix it, record it and continue. This page is the procedure.

## Before you start an issue or a module

Read the open issues related to the work and say which ones it covers. Related means the issues your issue names and the ones that name the same files or commands:

```bash
gh issue view <N> --comments
gh issue list --search "<file or command>" --limit 200
```

Pass `--limit`. `gh issue list` stops at 30 issues by default and does not say it cut the list. When an open issue changes the same code as your work, propose bundling it with the reason. The maintainer decides.

## Record a finding

A finding is a bug or gap that is not part of the task. Open a GitHub issue without asking first.

1. Search open and closed issues for a duplicate: `gh issue list --state all --search "<words>" --limit 200`. If one covers it, comment there instead.
2. Read the form in `.github/ISSUE_TEMPLATE/finding.yml`.
3. Write the body to a file outside the repository, one `### <label>` heading per field of the form, in form order. A dropdown answer is one option, copied exactly.
4. Open it: `gh issue create --title "[Finding] <short summary>" --label finding --body-file <file>`.
5. Fill "Done when" with the check or behavior that proves the fix.
6. Cite the issue number in the feature's `## Log`.

A bug that a user of the app reports goes in the "Bug" form (`bug.yml`) the same way, with the `bug` label.

## Record an idea

An idea is a feature, tool, or process worth doing later. It is not a defect. Record it when it comes up, so no session loses it.

1. Search open and closed issues for a duplicate.
2. Open it as in "Record a finding", with the form in `.github/ISSUE_TEMPLATE/idea.yml`, the `[Idea] ` title prefix, and the `idea` label.
3. Fill "When to revisit" with the moment or trigger that makes it worth doing, such as "before go-live" or "second company".
4. Tell the maintainer the issue number and cite it in the feature's `## Log`.

Do not keep backlog lists in `odd/tasks/`.

## Report a vulnerability

A vulnerability affects auth, permissions, secrets, company data exposure, or the integrity of prices and quotes. Issues outlive a fix, and the repository may change owner or visibility later, so a vulnerability stays out of every issue while it is unfixed.

1. Never describe an unfixed vulnerability in an issue, a pull request, a commit message, or any repository file.
2. Tell the maintainer in the session, with what is affected and how to reproduce it.
3. The maintainer decides how and where to fix it. `SECURITY.md` is the policy for outside reporters.
4. Once the fix is deployed, the commit message may name the class of problem, never the steps to exploit it.

## Close an issue

A pull request that fixes an issue says `Closes #N`. Close an issue by hand only with the maintainer's decision.
