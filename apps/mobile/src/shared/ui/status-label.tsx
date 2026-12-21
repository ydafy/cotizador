import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Pill } from '@/shared/ui/pill';

import { Icon } from './icon';

/**
 * How a status reads, as in the artboard's history and list: `strong` is the
 * dark pill ("Vigente"), `warning` the orange pill with an icon, so it is not
 * only color ("Sin precio"), `plain` body text ("Programado"), and `muted` a
 * caption ("Anterior"). A `compact` warning is a list row's mark ("Sin
 * precio", S16): caption-size text, the icon and the edge in the warning
 * color, and no fill.
 */
export type StatusTone = 'strong' | 'warning' | 'plain' | 'muted';

export function StatusLabel({
  label,
  tone,
  size = 'regular',
}: {
  label: string;
  tone: StatusTone;
  /** Only the warning tone has a compact size. */
  size?: 'regular' | 'compact';
}) {
  const theme = useAppTheme();
  if (tone === 'warning' && size === 'compact') {
    return (
      <Box flexDirection="row">
        <Box
          borderColor="warning"
          borderWidth={theme.borderWidths.default}
          paddingHorizontal="s"
          flexDirection="row"
          alignItems="center"
          gap="xs"
        >
          <Icon name="warning" color="warning" size={12} />
          {/* textSecondary, not warning: warning text is under 4.5:1 on a pressed row. */}
          <Text variant="caption" fontWeight="600" color="textSecondary">
            {label}
          </Text>
        </Box>
      </Box>
    );
  }
  if (tone === 'strong') {
    return (
      <Box flexDirection="row">
        <Pill label={label} tone="inverse" />
      </Box>
    );
  }
  if (tone === 'warning') {
    return (
      <Box flexDirection="row">
        <Box
          backgroundColor="warning"
          paddingHorizontal="m"
          paddingVertical="xs"
          flexDirection="row"
          alignItems="center"
          gap="xs"
        >
          <Icon name="warning" color="onAccent" size={14} />
          <Text variant="label" color="onAccent">
            {label}
          </Text>
        </Box>
      </Box>
    );
  }
  return <Text variant={tone === 'plain' ? 'body' : 'caption'}>{label}</Text>;
}
