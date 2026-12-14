# 0008. Build our own components on our tokens and headless layers

- Status: Accepted
- Date: 2026-12-14
- Source: [`odd/tasks/setup.md`](../../odd/tasks/setup.md), L10; [`odd/tasks/design-system.md`](../../odd/tasks/design-system.md)

## Context

The brand has its own form language: blocks with 45° chamfered corners and stone courses for negotiation (`design/brand-form-language/01-sillar.html`). A styled kit brings its own shapes, shadows, and ripples, and overriding them in every component costs more than drawing ours. The apps still need hard controls that we should not build ourselves: date pickers, sheets, alerts, accessible tables.

## Decision

- Components are ours and read only the semantic tokens generated from `packages/design-tokens/tokens.json` ([0006](0006-own-the-brand-with-semantic-tokens.md)).
- Mobile: Restyle for the theme. The chamfer is drawn by one `<Sillar>` component on react-native-svg; no screen draws its own path. Reanimated 4 and Gesture Handler 3 for motion and gestures, FlashList v2 for long lists. `@expo/ui` only for system controls (date picker, sheet, alerts). sonner-native or our own toast. Skia only when profiling shows react-native-svg is too slow.
- Web admin: Base UI as the headless layer, React Aria Components for what Base UI lacks (date picker, table). No Tailwind and no new Radix.
- Forms in both apps: React Hook Form with Zod 4 schemas.
- Each library is added by the first feature that needs it, not ahead of time.

## Alternatives considered

- **A fully styled kit (React Native Paper, Tamagui themes, gluestack, MUI).** Its shapes and elevation fight the chamfer, and every component would need overrides.
- **Skia for every shape.** Faster for heavy drawing, but a native dependency and a second drawing model for a few static polygons.
- **Tailwind on the web.** A second way to style next to the generated CSS variables; the admin is small.
- **Radix for the web.** Base UI is maintained by the same authors and is now shadcn's default headless layer.

## Consequences

- We own accessibility for each component: roles, focus rings, and touch targets of 44 px or more.
- Android ripple and native shadows are not used on chamfered blocks; the pressed state is painted in the fill.
- Later sources to adopt when needed: Legend List, TanStack Query and Table, Motion for the web.
