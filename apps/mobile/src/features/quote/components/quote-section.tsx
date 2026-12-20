import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { CheckIcon } from './quote-icons';

/** The artboard's `.q-n` badge: 28 px. */
const BADGE = 28;

export type SectionState = 'done' | 'pending' | 'optional';

/**
 * A numbered section of the quote (the artboard's `.q-sec`). A finished one
 * swaps its number for a check and says so in success; an unfinished one says
 * "Pendiente" or "Opcional" in muted text, never as an error. `highlighted`
 * marks the section the seller jumped to from the summary.
 */
export function QuoteSection({
  number,
  title,
  state,
  stateLabel,
  highlighted = false,
  onLayout,
  children,
}: {
  number: number;
  title: string;
  state: SectionState;
  stateLabel: string;
  highlighted?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const done = state === 'done';
  // The padding bleeds into the screen margin so the highlight frames the
  // section without moving its content; the edge takes its width from the padding.
  const edge = highlighted ? theme.borderWidths.strong : 0;
  return (
    <Box
      gap="s"
      backgroundColor={highlighted ? 'surface' : undefined}
      borderColor={highlighted ? 'accentBorder' : undefined}
      style={{
        margin: -theme.spacing.s,
        padding: theme.spacing.s - edge,
        borderWidth: edge,
      }}
      onLayout={onLayout}
    >
      <Box
        flexDirection="row"
        alignItems="center"
        gap="s"
        minHeight={BADGE}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${number}. ${title}, ${stateLabel}`}
      >
        <Sillar
          chamfer="s"
          borderWidth="strong"
          edge={done ? 'success' : 'border'}
          fill={done ? 'success' : 'surface'}
          width={BADGE}
          height={BADGE}
          alignItems="center"
          justifyContent="center"
        >
          {done ? (
            <CheckIcon color="onAccent" size={16} />
          ) : (
            <Text variant="label" fontWeight="700" color="textSecondary">
              {number}
            </Text>
          )}
        </Sillar>
        <Box flex={1}>
          <Text variant="title">{title}</Text>
        </Box>
        <Text
          variant="caption"
          fontWeight="600"
          color={done ? 'success' : 'textMuted'}
        >
          {stateLabel}
        </Text>
      </Box>
      {children}
    </Box>
  );
}
