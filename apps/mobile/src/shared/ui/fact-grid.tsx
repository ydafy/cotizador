import { Box, Text } from '@/shared/theme/theme';

export interface Fact {
  label: string;
  value: string;
}

/**
 * A few facts side by side, each a small label over its value in the slab
 * face (the artboard's `.facts`), such as f'c, revenimiento and TMA. Each fact
 * is read as one line.
 */
export function FactGrid({ facts }: { facts: readonly Fact[] }) {
  return (
    <Box flexDirection="row" gap="s">
      {facts.map((fact) => (
        <Box
          key={fact.label}
          flex={1}
          minWidth={0}
          gap="xs"
          accessible
          accessibilityLabel={`${fact.label}: ${fact.value}`}
        >
          <Text variant="caption">{fact.label}</Text>
          <Text variant="title">{fact.value}</Text>
        </Box>
      ))}
    </Box>
  );
}
