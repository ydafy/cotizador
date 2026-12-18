# 0003. Scope every row to a company with `company_id` and RLS

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S6 and S16

## Context

The pilot runs with one concrete company. The product is meant for more plants later. Costs, mix designs, tariffs, and quotes are a company's private data, and a competitor must never see them. Adding a tenant column to tables that already hold live data means a migration of every table, every policy, and every query.

## Decision

- Every table that holds company data has a non-null `company_id` that references the companies table.
- Row Level Security is on for every table. Policies grant access by the user's company and role.
- Roles start with owner and seller.
- Every table arrives with pgTAP tests per role: owner, seller, a user of another company, and anonymous.
- The pilot company is one row in the companies table, not a special case in code.

## Alternatives considered

- **A single-company schema, multi-company later.** It is cheaper for the pilot, but adding `company_id` and policies to tables with live quotes is a data migration under load.
- **One database or schema per company.** It multiplies migrations, deploys, and costs per company. One developer cannot run that.

## Consequences

- A query that forgets the company returns nothing instead of another company's rows, because RLS filters it.
- Every new table costs one column, its policies, and four role tests in the same commit.
- Unique constraints and indexes on company data include `company_id`.
- Adding a second company needs no schema change.
- Exception: `public.app_versions` holds global platform configuration with no company data, the minimum supported app version per platform. It has no `company_id`, because the store build is the same for every company and the version gate runs before sign-in ([`odd/tasks/min-app-version.md`](../../odd/tasks/min-app-version.md), S2).
