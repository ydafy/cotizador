import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { AppHeader } from '@/shared/ui/app-header';

/** The sign-in screens: the brand header, a title, a message and the form. */
export function AuthLayout({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children: ReactNode;
}) {
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView keyboardShouldPersistTaps="handled">
        <Box padding="l" gap="m">
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="body">{message}</Text>
          {children}
        </Box>
      </ScrollView>
    </Box>
  );
}
