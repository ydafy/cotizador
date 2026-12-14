// First import: starts Sentry before every other module loads.
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/sentry/sentry-init';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/i18n/i18n';

import * as Sentry from '@sentry/react-native';
import { ThemeProvider } from '@shopify/restyle';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchMinimumVersion } from '@/features/app-version/lib/fetch-minimum-version';
import { useMinimumVersion } from '@/features/app-version/hooks/use-minimum-version';
import { ForceUpdateScreen } from '@/features/app-version/screens/force-update-screen';
import { envResult } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { fontAssets } from '@/shared/theme/fonts';
import { darkTheme, lightTheme, useAppTheme } from '@/shared/theme/theme';
import { ConfigErrorScreen } from '@/shared/ui/config-error-screen';

void SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const theme = useColorScheme() === 'dark' ? darkTheme : lightTheme;
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // A font that fails to load falls back to the system font instead of blocking the app.
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (fontError) {
      Sentry.captureException(fontError);
    }
  }, [fontError]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider theme={theme}>
        {envResult.ok ? (
          <EnvProvider env={envResult.env}>
            <VersionGatedStack />
          </EnvProvider>
        ) : (
          <ConfigErrorScreen invalidVariables={envResult.invalidVariables} />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function VersionGatedStack() {
  const theme = useAppTheme();
  const gate = useMinimumVersion(fetchMinimumVersion);
  if (gate?.status === 'update-required') {
    return <ForceUpdateScreen />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}

export default Sentry.wrap(RootLayout);
