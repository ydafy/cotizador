import { Pressable } from 'react-native';

import { Box, Text } from '../theme/theme';

export function Button({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {({ pressed }) => (
        <Box
          backgroundColor={pressed ? 'accentPressed' : 'accent'}
          borderRadius="m"
          paddingVertical="m"
          paddingHorizontal="xl"
          alignItems="center"
        >
          <Text variant="button" color="onAccent">
            {label}
          </Text>
        </Box>
      )}
    </Pressable>
  );
}
