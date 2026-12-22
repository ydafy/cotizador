import { useSegments } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMember } from '@/features/auth/hooks/session-provider';
import { SetupModeReporter } from '@/features/navigation/hooks/setup-mode-context';
import {
  isFirstTab,
  isFormRoute,
  showsTabBar,
  tabsFor,
  type ReportedSetupMode,
} from '@/features/navigation/logic/tab-rules';
import { useAppTheme } from '@/shared/theme/theme';
import { TabBar, tabIcon } from '@/shared/ui/tab-bar';

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;
const HOME_ICON = tabIcon('home');
const QUOTE_ICON = tabIcon('quote');
const CATALOG_ICON = tabIcon('catalog');
const TEAM_ICON = tabIcon('team');
const ACCOUNT_ICON = tabIcon('account');

/**
 * The bottom tabs, each with its own stack (S6, L7): an owner has Inicio,
 * Catálogo, Equipo and Perfil; a seller Cotizar and Perfil. Inicio and Cotizar
 * are the same first tab, the `(home)` stack, whose root the role picks. While the owner sets up the
 * plant, the home reports it and the tab bar hides (S4); a form hides it too
 * (S11).
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const session = useMember();
  const [setupMode, setSetupMode] = useState<ReportedSetupMode>('checking');
  const segments = useSegments();
  const onForm = isFormRoute(segments);
  if (!session) {
    return null;
  }
  const { role } = session.member;
  const tabs = tabsFor(role);
  // The `(home)` stack: Inicio for an owner, Cotizar for a seller.
  const first = tabs.includes('quote') ? 'quote' : 'home';
  return (
    <SetupModeReporter report={setSetupMode} mode={setupMode}>
      <Tabs
        tabBar={renderTabBar}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.background },
          tabBarStyle:
            showsTabBar(role, setupMode, isFirstTab(segments)) && !onForm
              ? undefined
              : { display: 'none' },
        }}
      >
        <Tabs.Screen
          name="(home)"
          options={{
            title: t(`tabs.${first}`),
            tabBarIcon: first === 'quote' ? QUOTE_ICON : HOME_ICON,
            tabBarButtonTestID: `tab-${first}`,
          }}
        />
        <Tabs.Protected guard={tabs.includes('catalog')}>
          <Tabs.Screen
            name="(catalog)"
            options={{
              title: t('tabs.catalog'),
              tabBarIcon: CATALOG_ICON,
              tabBarButtonTestID: 'tab-catalog',
            }}
          />
        </Tabs.Protected>
        <Tabs.Protected guard={tabs.includes('team')}>
          <Tabs.Screen
            name="(team)"
            options={{
              title: t('tabs.team'),
              tabBarIcon: TEAM_ICON,
              tabBarButtonTestID: 'tab-team',
            }}
          />
        </Tabs.Protected>
        <Tabs.Screen
          name="(account)"
          options={{
            title: t('tabs.account'),
            tabBarIcon: ACCOUNT_ICON,
            tabBarButtonTestID: 'tab-account',
          }}
        />
      </Tabs>
    </SetupModeReporter>
  );
}
