import { Box, Text, useAppTheme } from '../theme/theme';

/**
 * A small label. `regular` is filled, as the role and the environment pills.
 * `compact` is a row's mark, such as "Nuevo" (S16): caption-size text in
 * the accent, an accent edge and no fill, so it does not outweigh the title.
 */
export function Pill({
  label,
  tone = 'inverse',
  size = 'regular',
}: {
  label: string;
  tone?: 'inverse' | 'warning';
  size?: 'regular' | 'compact';
}) {
  const theme = useAppTheme();
  if (size === 'compact') {
    return (
      <Box
        borderColor="accentBorder"
        borderWidth={theme.borderWidths.default}
        paddingHorizontal="s"
      >
        <Text variant="caption" fontWeight="600" color="accentText">
          {label}
        </Text>
      </Box>
    );
  }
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
