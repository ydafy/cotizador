import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** The brand header: the top bar color and the panel name. Children sit right of the name. */
export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <header className="app-header">
      <div className="app-header__row">
        <h1 className="app-header__brand">{t('app.name')}</h1>
        {children}
      </div>
    </header>
  );
}
