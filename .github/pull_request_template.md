## Summary

What changed and why, in a few lines.

## Issue

Closes #

## Verification

Tick what applies and paste the results.

- [ ] `bun run check` passes
- [ ] SQL, migrations, RLS, grants: `supabase test db`, with a test per role (owner, seller, another company, anonymous)
- [ ] Generated Supabase types committed with the migration that produced them
- [ ] Pricing logic: unit tests with the exact expected cents from the partners' cases
- [ ] Mobile or admin screen: tests for the touched behavior, plus what to check by hand on a device, if anything
- [ ] Dependencies: `bun audit --audit-level=high`

## Risk

Money, pricing, tariffs, negotiation, RLS, or auth touched? Say which and how it was proven.

New table? Say whether it has `company_id` and RLS, how it grows, and whether any write overwrites history (`docs/conventions.md`, "Design target").
