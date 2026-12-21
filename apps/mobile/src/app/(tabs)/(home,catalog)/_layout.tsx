import { Stack } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { canManageMixDesigns } from '@/features/mix-designs/logic/mix-design-rules';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import { JustSavedProvider } from '@/shared/just-saved';
import { useAppTheme } from '@/shared/theme/theme';

// Inicio opens on the home, Catálogo on its "Mezclas | Insumos" screen.
export const unstable_settings = {
  home: { anchor: 'index' },
  catalog: { anchor: 'catalog' },
};

/**
 * The Inicio and Catálogo stacks (S6). Both hold the materials and mix designs
 * routes, so the setup wizard in Inicio opens its forms in its own stack and
 * comes back to it. A seller reaches only the home and a new quote; the
 * Catálogo tab is the owner's only. Each stack holds what its new forms just
 * saved, for the list they go back to (S9).
 */
export default function HomeAndCatalogLayout({ segment }: { segment: string }) {
  const theme = useAppTheme();
  const session = useMember();
  const role = session?.member.role;
  return (
    <JustSavedProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        {/* An array, not a fragment: the layout reads only screens and guards. */}
        {segment === '(catalog)'
          ? [<Stack.Screen key="catalog" name="catalog" />]
          : [
              <Stack.Screen key="index" name="index" />,
              <Stack.Screen key="quote" name="quote/new" />,
              <Stack.Protected
                key="setup"
                guard={role !== undefined && canSetUpPlant(role)}
              >
                <Stack.Screen name="setup" />
              </Stack.Protected>,
            ]}
        <Stack.Protected guard={role !== undefined && canManageMaterials(role)}>
          <Stack.Screen name="materials/index" />
          <Stack.Screen name="materials/new" />
          <Stack.Screen name="materials/[id]/index" />
          <Stack.Screen name="materials/[id]/price" />
        </Stack.Protected>
        <Stack.Protected
          guard={role !== undefined && canManageMixDesigns(role)}
        >
          <Stack.Screen name="mix-designs/index" />
          <Stack.Screen name="mix-designs/new" />
          <Stack.Screen name="mix-designs/[id]/index" />
          <Stack.Screen name="mix-designs/[id]/edit" />
        </Stack.Protected>
      </Stack>
    </JustSavedProvider>
  );
}
