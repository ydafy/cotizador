import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The top bar: the header color and the panel name. Children sit at its right
 * end, such as the environment badge and, from T3, the user and sign-out.
 */
export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <header className="app-header">
      <p className="app-header__brand">{t('app.name')}</p>
      {children ? <div className="app-header__end">{children}</div> : null}
    </header>
  );
}
