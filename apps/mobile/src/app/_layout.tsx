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
import {
  SessionProvider,
  useSession,
} from '@/features/auth/hooks/session-provider';
import { AccessCheckFailedScreen } from '@/features/auth/screens/access-check-failed-screen';
import { NoAccessScreen } from '@/features/auth/screens/no-access-screen';
import { SessionLoadingScreen } from '@/features/auth/screens/session-loading-screen';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { canManageMixDesigns } from '@/features/mix-designs/logic/mix-design-rules';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import { canManageTeam } from '@/features/team/logic/team-rules';
import { envResult } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { SupabaseProvider } from '@/shared/supabase/supabase-context';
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
            <SupabaseProvider>
              <SessionProvider>
                <VersionGatedStack />
              </SessionProvider>
            </SupabaseProvider>
          </EnvProvider>
        ) : (
          <ConfigErrorScreen invalidVariables={envResult.invalidVariables} />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function VersionGatedStack() {
  const gate = useMinimumVersion(fetchMinimumVersion);
  if (gate?.status === 'update-required') {
    return <ForceUpdateScreen />;
  }
  return <AuthGatedStack />;
}

/**
 * Signed out, the user reaches only the sign-in routes; a member reaches home,
 * and an owner also the team, the materials, the mix designs and the setup
 * wizard. The states between them are full screens, not routes.
 */
function AuthGatedStack() {
  const theme = useAppTheme();
  const { state } = useSession();
  if (state.status === 'loading' || state.status === 'checking') {
    return <SessionLoadingScreen />;
  }
  if (state.status === 'no-membership') {
    return <NoAccessScreen />;
  }
  if (state.status === 'failed') {
    return <AccessCheckFailedScreen />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Protected guard={state.status === 'member'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="quote/new" />
        <Stack.Protected
          guard={state.status === 'member' && canManageTeam(state.member.role)}
        >
          <Stack.Screen name="team" />
        </Stack.Protected>
        <Stack.Protected
          guard={
            state.status === 'member' && canManageMaterials(state.member.role)
          }
        >
          <Stack.Screen name="materials/index" />
          <Stack.Screen name="materials/new" />
          <Stack.Screen name="materials/[id]/index" />
          <Stack.Screen name="materials/[id]/price" />
        </Stack.Protected>
        <Stack.Protected
          guard={
            state.status === 'member' && canManageMixDesigns(state.member.role)
          }
        >
          <Stack.Screen name="mix-designs/index" />
          <Stack.Screen name="mix-designs/new" />
          <Stack.Screen name="mix-designs/[id]/index" />
          <Stack.Screen name="mix-designs/[id]/edit" />
        </Stack.Protected>
        <Stack.Protected
          guard={state.status === 'member' && canSetUpPlant(state.member.role)}
        >
          <Stack.Screen name="setup" />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signed-out'}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="verify-code" />
      </Stack.Protected>
    </Stack>
  );
}

export default Sentry.wrap(RootLayout);
