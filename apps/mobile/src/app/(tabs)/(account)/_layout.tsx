import { Stack } from 'expo-router';

import { useAppTheme } from '@/shared/theme/theme';

/** The Perfil tab's stack (S6, L7). */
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
