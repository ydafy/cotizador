import { Box, Text } from '../theme/theme';

export function Pill({
  label,
  tone = 'inverse',
}: {
  label: string;
  tone?: 'inverse' | 'warning';
}) {
  return (
    <Box
      backgroundColor={tone}
      borderRadius="pill"
      paddingHorizontal="m"
      paddingVertical="xxs"
    >
      <Text
        variant="label"
        color={tone === 'inverse' ? 'onInverse' : 'onAccent'}
      >
        {label}
      </Text>
    </Box>
  );
}
