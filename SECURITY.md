# Security policy

This app stores each company's costs, mix designs, tariffs, quotes, and customer data. One company must never see another company's data, and nobody may change a price or an approval they are not allowed to. Vulnerabilities are handled in private until they are fixed and deployed.

## Reporting a vulnerability

Report it privately through GitHub: the repository's Security tab, "Report a vulnerability" (private vulnerability reporting is on). Do not open an issue, a pull request, or a discussion about it, and do not test against the production project or real accounts.

Include what is affected, how to reproduce it, and what an attacker could do. This is a single-maintainer project, so there is no fixed response time.

Agents and contributors follow [`docs/findings.md`](docs/findings.md), "Report a vulnerability".

## What counts as a vulnerability

Anything that lets someone read or change data they should not, see another company's data, change a price, a tariff, or an approval without permission, skip authentication or authorization, or reach secrets. Ordinary bugs go through the "Finding" or "Bug" issue forms.

## Disclosure

A fix is deployed first. The details stay private after the fix. This is an application, not a package anyone installs, so publishing them protects nobody.
