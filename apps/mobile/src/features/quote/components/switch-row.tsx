import type { ReactNode } from 'react';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { ToggleSwitch } from '@/shared/ui/toggle-switch';

/** The artboard's `.sw-row` min-height. */
const MIN_HEIGHT = 56;

/**
 * One service with its switch (the artboard's `.sw-row`). Rows sit in one
 * block, split by a divider; the last one has none. An optional decorative
 * icon goes first (T8); the switch keeps the label for screen readers.
 */
export function SwitchRow({
  label,
  value,
  onValueChange,
  icon,
  last = false,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  icon?: ReactNode;
  last?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <Box
      flexDirection="row"
      alignItems="center"
      gap="m"
      minHeight={MIN_HEIGHT}
      paddingHorizontal="m"
      borderBottomColor="divider"
      borderBottomWidth={last ? 0 : theme.borderWidths.default}
    >
      {icon}
      <Box flex={1}>
        <Text variant="input" accessible={false}>
          {label}
        </Text>
      </Box>
      <ToggleSwitch label={label} value={value} onValueChange={onValueChange} />
    </Box>
  );
}
