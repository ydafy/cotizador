import { typography } from '@cotizador/design-tokens';
import type { ReactNode } from 'react';

import { Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

/**
 * A card with one figure to read at a glance (the artboard's "Precio
 * vigente"): a small label, the figure in the heading size, and a line that
 * says what it is. Children go below, such as a message when there is no
 * figure yet.
 */
export function FigureCard({
  label,
  figure,
  caption,
  children,
}: {
  label: string;
  figure?: string;
  caption?: string;
  children?: ReactNode;
}) {
  return (
    <Sillar chamfer="xl" edge="divider" fill="surface" padding="m" gap="s">
      <Text variant="label" accessibilityRole="header">
        {label}
      </Text>
      {figure ? (
        // The theme has no heading variant; display in the heading token's size.
        <Text
          variant="display"
          fontSize={typography.heading.fontSize}
          lineHeight={typography.heading.lineHeight}
        >
          {figure}
        </Text>
      ) : null}
      {caption ? <Text variant="body">{caption}</Text> : null}
      {children}
    </Sillar>
  );
}
