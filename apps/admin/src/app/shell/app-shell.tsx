import { Outlet } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { useEnv } from '@/shared/env-context';
import { AppHeader } from '@/shared/ui/app-header';
import { EnvBadge } from '@/shared/ui/env-badge';

import { SideNav } from './side-nav';

/**
 * The panel's frame (design/admin-desktop/05-a-fichas-con-tendencia.html): the
 * top bar, the side navigation and the main area where each route renders.
 * `headerEnd` is the slot at the right of the top bar: T3 puts the user's name
 * and **Cerrar sesión** there, after the environment badge.
 */
export function AppShell({ headerEnd }: { headerEnd?: ReactNode }) {
  const { appEnv } = useEnv();
  return (
    <div className="app-shell">
      <AppHeader>
        <EnvBadge appEnv={appEnv} />
        {headerEnd}
      </AppHeader>
      <div className="app-shell__workspace">
        <SideNav />
        <main className="app-shell__main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
