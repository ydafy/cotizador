import { Stack } from 'expo-router';

import { useAppTheme } from '@/shared/theme/theme';

/** The Equipo tab's stack (S6); the tabs layout keeps it from a seller. */
export default function TabStackLayout() {
  const theme = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
