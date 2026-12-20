import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { ToggleSwitch } from '@/shared/ui/toggle-switch';

/** The artboard's `.sw-row` min-height. */
const MIN_HEIGHT = 56;

/**
 * One service with its switch (the artboard's `.sw-row`). Rows sit in one
 * block, split by a divider; the last one has none.
 */
export function SwitchRow({
  label,
  value,
  onValueChange,
  last = false,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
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
      <Box flex={1}>
        <Text variant="input" accessible={false}>
          {label}
        </Text>
      </Box>
      <ToggleSwitch label={label} value={value} onValueChange={onValueChange} />
    </Box>
  );
}
