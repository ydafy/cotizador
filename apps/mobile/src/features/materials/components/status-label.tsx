import { Box, Text } from '@/shared/theme/theme';
import { Pill } from '@/shared/ui/pill';

import { Icon } from './icons';

/**
 * How a status reads, as in the artboard's history and list: `strong` is the
 * dark pill ("Vigente"), `warning` the orange pill with an icon, so it is not
 * only color ("Sin precio"), `plain` body text ("Programado"), and `muted` a
 * caption ("Anterior").
 */
export type StatusTone = 'strong' | 'warning' | 'plain' | 'muted';

export function StatusLabel({
  label,
  tone,
}: {
  label: string;
  tone: StatusTone;
}) {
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
