import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';

import { Box, Text } from '../theme/theme';

/** A full screen with a title and a message, for states that block the app. */
export function MessageScreen({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      padding="xl"
      gap="m"
    >
      <StatusBar style="auto" />
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body">{message}</Text>
      {children}
    </Box>
  );
}
