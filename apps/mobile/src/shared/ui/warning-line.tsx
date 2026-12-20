import { Box, Text } from '@/shared/theme/theme';

import { Icon } from './icon';

/**
 * A short warning in a row, such as "Sin precio" or "1 insumo sin precio"
 * (the artboard's `.warn-line`): an icon and bold text in the warning color,
 * so it is not only color.
 */
export function WarningLine({ label }: { label: string }) {
  return (
    <Box flexDirection="row" alignItems="center" gap="xs">
      <Icon name="warning" color="warning" size={16} />
      <Text variant="caption" fontWeight="700" color="warning">
        {label}
      </Text>
    </Box>
  );
}
