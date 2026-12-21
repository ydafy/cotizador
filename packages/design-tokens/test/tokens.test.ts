// The generated module carries the artboard's values: the 24 color roles of
// design/brand-form-language/01-sillar.html (light) and
// design/brand-palette/01-caliza-azul-egipcio.html (dark), the 3 ink action
// roles of design/action-color/03-tinta-y-azul.html, and the royal-cubit
// spacing.
import { expect, test } from 'bun:test';

import { chamfer, colors, space, type ColorRole } from '../generated/tokens';

const ARTBOARD_LIGHT: Record<ColorRole, string> = {
  background: '#EAE4D3',
  surface: '#F7F4EC',
  surfaceMuted: '#E6DFCC',
  divider: '#D6CDB6',
  border: '#857C6A',
  textPrimary: '#2A2926',
  textSecondary: '#4F4B43',
  textMuted: '#5F594E',
  action: '#2A2926',
  actionPressed: '#4F4B43',
  onAction: '#F7F4EC',
  accent: '#1034A6',
  accentPressed: '#0B2780',
  onAccent: '#FFFFFF',
  accentText: '#1034A6',
  accentBorder: '#1034A6',
  focus: '#1034A6',
  header: '#1034A6',
  onHeader: '#FFFFFF',
  inverse: '#2A2926',
  onInverse: '#F7F4EC',
  onInverseMuted: '#BDB6A5',
  onInverseEmphasis: '#F7F4EC',
  success: '#1E6B34',
  warning: '#A64B00',
  danger: '#B3261E',
  detail: '#C9A43A',
};

const PALETTE_DARK: Record<ColorRole, string> = {
  background: '#171614',
  surface: '#23221E',
  surfaceMuted: '#2E2C27',
  divider: '#3A3832',
  border: '#7D776B',
  textPrimary: '#F2EEE3',
  textSecondary: '#CFC8B8',
  textMuted: '#A8A190',
  action: '#EAE4D3',
  actionPressed: '#CFC8B8',
  onAction: '#171614',
  accent: '#7B9BFF',
  accentPressed: '#A3B9FF',
  onAccent: '#0A1433',
  accentText: '#9DB3FF',
  accentBorder: '#7B9BFF',
  focus: '#9DB3FF',
  header: '#102A7A',
  onHeader: '#FFFFFF',
  inverse: '#EAE4D3',
  onInverse: '#2A2926',
  onInverseMuted: '#5A554B',
  onInverseEmphasis: '#2A2926',
  success: '#6CCB86',
  warning: '#F0A050',
  danger: '#FF8A80',
  detail: '#D9B64C',
};

test('light colors equal the artboard :root for all 27 roles', () => {
  const light: Record<ColorRole, string> = colors.light;
  expect(light).toEqual(ARTBOARD_LIGHT);
});

test('dark colors equal palette 01 for all 27 roles', () => {
  const dark: Record<ColorRole, string> = colors.dark;
  expect(dark).toEqual(PALETTE_DARK);
});

test('space follows the royal cubit: 0, 4, 8, 12, 16, 24, 32 px', () => {
  expect(space).toEqual({
    none: 0,
    xs: 4,
    s: 8,
    m: 12,
    l: 16,
    xl: 24,
    xxl: 32,
  });
});

test('chamfer sizes are 6, 8, 10 and 12 px', () => {
  expect(chamfer).toEqual({ s: 6, m: 8, l: 10, xl: 12 });
});
