import { useSegments } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMember } from '@/features/auth/hooks/session-provider';
import { SetupModeReporter } from '@/features/navigation/hooks/setup-mode-context';
import {
  isFormRoute,
  showsTabBar,
  tabsFor,
  type ReportedSetupMode,
} from '@/features/navigation/logic/tab-rules';
import { useAppTheme } from '@/shared/theme/theme';
import { TabBar, tabIcon } from '@/shared/ui/tab-bar';

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;
const HOME_ICON = tabIcon('home');
const CATALOG_ICON = tabIcon('catalog');
const TEAM_ICON = tabIcon('team');
const ACCOUNT_ICON = tabIcon('account');

/**
 * The bottom tabs, each with its own stack (S6): Inicio and Cuenta for every
 * member, Catálogo and Equipo for an owner only. While the owner sets up the
 * plant, the home reports it and the tab bar hides (S4); a form hides it too
 * (S11).
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const session = useMember();
  const [setupMode, setSetupMode] = useState<ReportedSetupMode>('checking');
  const onForm = isFormRoute(useSegments());
  if (!session) {
    return null;
  }
  const { role } = session.member;
  const tabs = tabsFor(role);
  return (
    <SetupModeReporter report={setSetupMode} mode={setupMode}>
      <Tabs
        tabBar={renderTabBar}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.background },
          tabBarStyle:
            showsTabBar(role, setupMode) && !onForm
              ? undefined
              : { display: 'none' },
        }}
      >
        <Tabs.Screen
          name="(home)"
          options={{
            title: t('tabs.home'),
            tabBarIcon: HOME_ICON,
            tabBarButtonTestID: 'tab-home',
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
