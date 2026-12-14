# 0006. Own the product brand with semantic tokens

- Status: Accepted
- Date: 2026-12-13
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), S16

## Context

The app ships under its own product brand, not the pilot company's. Later, each company should see its own logo and accent color. If screens use raw colors, a company theme means editing every screen.

## Decision

- The product has its own brand and theme, defined as semantic tokens (such as `primary`, `background`, `textMuted`), not raw color values.
- Components use tokens only. A review rejects a raw color value outside the theme files.
- Later, a company sets a logo and one accent color. The accent color replaces only the tokens that the theme maps to it.

## Alternatives considered

- **White label per company.** Full theming, app names, and store listings per company are a capacity the pilot does not need.
- **Raw colors in screens.** It is faster for the first screens, but a company accent would mean editing every screen.

## Consequences

- One theme file changes the look of both apps.
- The company logo and accent color are company data, scoped by `company_id` ([0003](0003-scope-every-row-to-a-company.md)).
- The feature that lets a company set its accent color decides how it checks contrast against the product's tokens.
