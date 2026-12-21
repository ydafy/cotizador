---
version: alpha
name: Sillar
description: Design system of Cotizador, a quoting app for ready-mix concrete plants. Limestone and Egyptian blue, blocks with 45° chamfered corners, a slab serif for headings and numbers. Mirrors packages/design-tokens/tokens.json, which is the source of truth.
colors:
  light:
    background: '#EAE4D3'
    surface: '#F7F4EC'
    surfaceMuted: '#E6DFCC'
    divider: '#D6CDB6'
    border: '#857C6A'
    textPrimary: '#2A2926'
    textSecondary: '#4F4B43'
    textMuted: '#5F594E'
    action: '#2A2926'
    actionPressed: '#4F4B43'
    onAction: '#F7F4EC'
    accent: '#1034A6'
    accentPressed: '#0B2780'
    onAccent: '#FFFFFF'
    accentText: '#1034A6'
    accentBorder: '#1034A6'
    focus: '#1034A6'
    header: '#1034A6'
    onHeader: '#FFFFFF'
    inverse: '#2A2926'
    onInverse: '#F7F4EC'
    onInverseMuted: '#BDB6A5'
    onInverseEmphasis: '#F7F4EC'
    success: '#1E6B34'
    warning: '#A64B00'
    danger: '#B3261E'
    detail: '#C9A43A'
  dark:
    background: '#171614'
    surface: '#23221E'
    surfaceMuted: '#2E2C27'
    divider: '#3A3832'
    border: '#7D776B'
    textPrimary: '#F2EEE3'
    textSecondary: '#CFC8B8'
    textMuted: '#A8A190'
    action: '#EAE4D3'
    actionPressed: '#CFC8B8'
    onAction: '#171614'
    accent: '#7B9BFF'
    accentPressed: '#A3B9FF'
    onAccent: '#0A1433'
    accentText: '#9DB3FF'
    accentBorder: '#7B9BFF'
    focus: '#9DB3FF'
    header: '#102A7A'
    onHeader: '#FFFFFF'
    inverse: '#EAE4D3'
    onInverse: '#2A2926'
    onInverseMuted: '#5A554B'
    onInverseEmphasis: '#2A2926'
    success: '#6CCB86'
    warning: '#F0A050'
    danger: '#FF8A80'
    detail: '#D9B64C'
typography:
  display:
    fontFamily: Roboto Slab
    fontSize: 34px
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: 0px
  heading:
    fontFamily: Roboto Slab
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: 0px
  title:
    fontFamily: Roboto Slab
    fontSize: 17px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0px
  brand:
    fontFamily: Roboto Slab
    fontSize: 13px
    fontWeight: 700
    lineHeight: 1
    letterSpacing: 0.05em
  total:
    fontFamily: Roboto Slab
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1
    letterSpacing: 0px
  body:
    fontFamily: system-ui
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0px
  input:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0px
  label:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0px
  caption:
    fontFamily: system-ui
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0px
  button:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: 0px
spacing:
  none: 0px
  xs: 4px
  s: 8px
  m: 12px
  l: 16px
  xl: 24px
  xxl: 32px
rounded:
  none: 0px
components:
  button-primary:
    backgroundColor: '{colors.light.action}'
    textColor: '{colors.light.onAction}'
    typography: '{typography.button}'
    padding: '{spacing.l}'
    height: 48px
  button-primary-pressed:
    backgroundColor: '{colors.light.actionPressed}'
    textColor: '{colors.light.onAction}'
  button-secondary:
    backgroundColor: '{colors.light.surface}'
    textColor: '{colors.light.textPrimary}'
    typography: '{typography.button}'
    padding: '{spacing.l}'
    height: 48px
  button-disabled:
    backgroundColor: '{colors.light.surfaceMuted}'
    textColor: '{colors.light.textMuted}'
  card:
    backgroundColor: '{colors.light.surface}'
    textColor: '{colors.light.textPrimary}'
    padding: '{spacing.m}'
  total:
    backgroundColor: '{colors.light.inverse}'
    textColor: '{colors.light.onInverseEmphasis}'
    typography: '{typography.total}'
    padding: '{spacing.l}'
  chip-selected:
    backgroundColor: '{colors.light.accent}'
    textColor: '{colors.light.onAccent}'
    height: 52px
  input:
    backgroundColor: '{colors.light.surface}'
    textColor: '{colors.light.textPrimary}'
    typography: '{typography.input}'
    rounded: '{rounded.none}'
    padding: '{spacing.m}'
    height: 44px
  alert-danger:
    backgroundColor: '{colors.light.surfaceMuted}'
    textColor: '{colors.light.danger}'
    padding: '{spacing.m}'
---

# Sillar

`@packages/design-tokens/tokens.json` is the source of truth for every value in this file. This file mirrors it for agents, and `packages/design-tokens/test/design-md.test.ts` fails when the two differ. To change a value, edit `tokens.json`, run `bun run tokens`, then update this file.

## Overview

Cotizador is a quoting app for ready-mix concrete plants. Its brand comes from the pyramids, because concrete starts where they did:

- The casing stone of the pyramids was Tura limestone, the same rock from which cement is made. It is the background.
- Egyptian blue, made of sand, copper, and lime, was the first synthetic pigment. It is the accent.
- Slab serifs were first sold as "Egyptian" typefaces. Roboto Slab sets the headings and the numbers.
- The royal cubit sets the spacing.

The form language is called Sillar, after the cut stone block. It has two ideas: the block with 45° chamfered corners, and the stone courses of the pyramid for negotiation. The artboard puts it as "Sin adornos; el oro sólo en el logo". The direction is `@design/brand-form-language/01-sillar.html` and the palette is `@design/brand-palette/01-caliza-azul-egipcio.html`.

## Colors

Components read the 27 semantic roles, never a hex value. Each role has a light and a dark value under `colors.light` and `colors.dark`.

- **Background, surface, surfaceMuted:** the screen in limestone, cards and fields in a lighter stone, secondary zones and the slider rail in a darker one.
- **Divider:** decorative separators. It is not held to a contrast minimum.
- **Border:** the edge of controls, at least 3:1 on `surface`.
- **textPrimary, textSecondary, textMuted:** main text and numbers, supporting text, captions.
- **action, actionPressed, onAction:** the primary button in ink, its pressed fill, and the text on it. The accent is the company's brand and each company replaces it (ADR 0006), so the main action does not compete with it (`@design/action-color/03-tinta-y-azul.html`).
- **accent, accentPressed, onAccent, accentText, accentBorder:** Egyptian blue for selections and refresh spinners, the pressed fill of an accent block, the text on the accent, links, and the edge of selected blocks.
- **Focus:** the focus ring, drawn as a thicker edge.
- **Header, onHeader:** the top bar in Egyptian blue with white text.
- **inverse, onInverse, onInverseMuted, onInverseEmphasis:** the quote summary block in dark stone, its text, captions, and large total.
- **success, warning, danger:** status. "Within range", a notice, and "needs the owner's approval". No status is blue, so none of them reads as the brand.
- **Detail:** the gold of the pyramidion. It appears only in the logo.

Dark mode keeps the same roles on a dark stone background. The accent turns a lighter Egyptian blue so it keeps contrast there, and the summary block turns into light limestone.

Text needs 4.5:1 against its background. Borders, focus, and graphics need 3:1. `packages/design-tokens/test/contrast.test.ts` checks the 30 pairs of the artboards in both modes in CI. The components below reference the light roles so `designmd lint` checks their text contrast too.

## Typography

Text uses the system sans: Roboto on Android, San Francisco on iOS, `system-ui` on the web. Headings and numbers use Roboto Slab, with Rockwell and Georgia as fallbacks. Prices, volumes, and totals use tabular lining figures (`font-variant-numeric: tabular-nums lining-nums`) so columns align.

- **display, heading, title:** the large number of a quote, screen headings, card titles.
- **brand:** the company name in the top bar.
- **total:** the total on the summary block.
- **body, input, label, caption, button:** sans text. `input` is 16px so mobile browsers do not zoom into a focused field.

## Layout

Spacing follows the royal cubit: the digit is 4px, the palm is 16px (4 digits), and the cubit is 7 palms. The spacing tokens are digits and palms: 4, 8, 12, 16, 24, and 32px. Touch targets are at least 44px high.

The admin on desktop adds the `breakpoint` and `layout` groups of `tokens.json`, which the mobile theme leaves out. From `breakpoint.wide` (1280px) the side navigation is full (`layout.navWidth`, 232px); below it is an icon rail (`layout.railWidth`, 72px). The top bar is 56px high, the main area stops at 1200px, the side drawer is 480px wide, a dialog 560px, and a table row 52px high. Targets stay at 44px on desktop too. A drawer or dialog has no shadow: a scrim and a strong border raise it, because the chamfer cuts any shadow.

## Shapes

Every block (button, card, chip, total, alert) is a sillar, with its corners cut at 45°. One component draws the chamfer, `<Sillar>` in `@apps/mobile/src/shared/ui/sillar.tsx`, as two react-native-svg paths: the edge and the fill. No screen draws its own path. The pressed state repaints the fill, so there is no Android ripple and no shadow.

The chamfer has four sizes, from the `chamfer` tokens in `tokens.json`:

- `s` 6px for badges and switches.
- `m` 8px by default.
- `l` 10px for buttons.
- `xl` 12px for cards and the total.

The edge has three widths, from the `borderWidth` tokens: `default` 1.5px for fields and cards, `strong` 2px for secondary buttons, and `focus` 3px. Focus thickens the edge, because a clipped block cuts any outside outline.

Text fields are square, with no chamfer and no radius (`rounded.none`). Switches are drawn as `s` blocks in the artboard; a square slot is the cheaper fallback if the chamfer costs too much on a device. Two shapes appear only once: the stone courses for negotiation, where the floor is the minimum price, and the pyramidion in the logo.

## Components

The components live in code. Read them before you build a new one.

- **Block:** `@apps/mobile/src/shared/ui/sillar.tsx` and its geometry, `@apps/mobile/src/shared/ui/sillar-geometry.ts`.
- **Button:** `@apps/mobile/src/shared/ui/button.tsx`, with the roles per variant and state in `@apps/mobile/src/shared/ui/button-look.ts`.
- **Theme:** `@apps/mobile/src/shared/theme/theme.ts` on mobile and the generated `@packages/design-tokens/generated/tokens.css` on the web admin.

The `components` tokens above give the roles of each kit block from the artboard. A disabled button has a `divider` edge. A selected chip has an `accentBorder` edge, and the primary button has an `action` edge. An alert has a `danger` edge 2px wide.

## Do's and Don'ts

- Do use semantic roles only. Later, a company swaps the accent and the logo, and only the roles mapped to the accent change ([ADR 0006](docs/adr/0006-own-the-brand-with-semantic-tokens.md)).
- Do draw every chamfer through `<Sillar>` ([ADR 0008](docs/adr/0008-build-own-components-on-headless-layers.md)).
- Do check a new text and background pair for 4.5:1, or 3:1 for borders, focus, and graphics, in both modes.
- Don't use shadows, elevation, ripples, or rounded corners.
- Don't use gold (`detail`) outside the logo.
- Don't edit the files in `packages/design-tokens/generated/`. Change `tokens.json`, then run `bun run tokens`.
