import type { ColorRole } from '../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary';

/** Theme keys of a Button's Sillar block and label. */
export interface ButtonLook {
  chamfer: 'l';
  borderWidth: 'default' | 'strong';
  edge: ColorRole;
  fill: ColorRole;
  text: ColorRole;
}

/**
 * How a Button looks per variant and state, from the artboard's `.btn`.
 * A press repaints the fill (ADR 0008: no Android ripple on chamfered blocks).
 * Disabled follows `.step:disabled`: divider edge, muted text, no press.
 */
export function buttonLook(
  variant: ButtonVariant,
  { pressed, disabled }: { pressed: boolean; disabled: boolean },
): ButtonLook {
  const borderWidth = variant === 'primary' ? 'default' : 'strong';
  if (disabled) {
    return {
      chamfer: 'l',
      borderWidth,
      edge: 'divider',
      fill: 'surfaceMuted',
      text: 'textMuted',
    };
  }
  if (variant === 'primary') {
    return {
      chamfer: 'l',
      borderWidth,
      edge: 'accentBorder',
      fill: pressed ? 'accentPressed' : 'accent',
      text: 'onAccent',
    };
  }
  return {
    chamfer: 'l',
    borderWidth,
    edge: 'border',
    fill: pressed ? 'surfaceMuted' : 'surface',
    text: 'textPrimary',
  };
}
