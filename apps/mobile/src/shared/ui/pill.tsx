import { Box, Text } from '../theme/theme';

export function Pill({
  label,
  tone = 'inverse',
}: {
  label: string;
  tone?: 'inverse' | 'warning';
}) {
  return (
    <Box backgroundColor={tone} paddingHorizontal="m" paddingVertical="xs">
      <Text
        variant="label"
        color={tone === 'inverse' ? 'onInverse' : 'onAccent'}
      >
        {label}
      </Text>
    </Box>
  );
}
