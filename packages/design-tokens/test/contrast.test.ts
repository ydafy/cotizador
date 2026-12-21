// WCAG 2.2 AA gate: every text and background pair of the Sillar artboard, in
// light and dark, read from the generated module (which the drift test ties to
// tokens.json). 4.5:1 for text, 3:1 for large numbers, borders, focus and
// graphics (WCAG 1.4.3 and 1.4.11).
import { describe, expect, test } from 'bun:test';
import { wcagContrast } from 'culori';

import { colors, type ColorRole } from '../generated/tokens';

type Pair = [
  foreground: ColorRole,
  background: ColorRole,
  minimum: number,
  usage: string,
];

// Verbatim from design/brand-form-language/01-sillar.html, `pairs-data`, plus
// the two ink action pairs of design/action-color/03-tinta-y-azul.html.
const PAIRS: Pair[] = [
  ['textPrimary', 'background', 4.5, 'texto'],
  ['textPrimary', 'surface', 4.5, 'texto'],
  ['textPrimary', 'surfaceMuted', 4.5, 'texto'],
  ['textSecondary', 'surface', 4.5, 'texto'],
  ['textSecondary', 'background', 4.5, 'texto'],
  ['textMuted', 'surface', 4.5, 'texto'],
  ['textMuted', 'background', 4.5, 'texto'],
  ['textMuted', 'surfaceMuted', 4.5, 'texto'],
  ['accentText', 'surface', 4.5, 'texto'],
  ['onAccent', 'accent', 4.5, 'texto'],
  ['onAccent', 'accentPressed', 4.5, 'texto'],
  ['onAction', 'action', 4.5, 'texto'],
  ['onAction', 'actionPressed', 4.5, 'texto'],
  ['onHeader', 'header', 4.5, 'texto'],
  ['onInverse', 'inverse', 4.5, 'texto'],
  ['onInverseMuted', 'inverse', 4.5, 'texto'],
  ['onInverseEmphasis', 'inverse', 4.5, 'texto'],
  ['onAccent', 'danger', 4.5, 'texto: «Tú» en la excavación'],
  ['success', 'surface', 4.5, 'texto'],
  ['warning', 'surface', 4.5, 'texto'],
  ['danger', 'surface', 4.5, 'texto'],
  ['danger', 'surfaceMuted', 4.5, 'texto'],
  ['border', 'surface', 3, 'borde de control'],
  ['border', 'surfaceMuted', 3, 'borde de hilada'],
  ['accentBorder', 'surface', 3, 'borde de control'],
  ['textSecondary', 'surfaceMuted', 3, 'riel del interruptor apagado'],
  ['textPrimary', 'surface', 3, 'línea de suelo'],
  ['focus', 'surface', 3, 'foco'],
  ['focus', 'background', 3, 'foco'],
  ['detail', 'header', 3, 'piramidión'],
];

test('covers the 30 pairs of the artboards', () => {
  expect(PAIRS).toHaveLength(30);
});

describe.each(['light', 'dark'] as const)('%s mode', (mode) => {
  test.each(PAIRS)(
    '%s on %s reaches %d:1 (%s)',
    (foreground, background, minimum, usage) => {
      const fg = colors[mode][foreground];
      const bg = colors[mode][background];
      const ratio = wcagContrast(fg, bg);
      if (ratio < minimum) {
        throw new Error(
          `${mode}: ${foreground} ${fg} on ${background} ${bg} (${usage}) is ${ratio.toFixed(2)}:1, below the ${minimum}:1 minimum`,
        );
      }
    },
  );
});
