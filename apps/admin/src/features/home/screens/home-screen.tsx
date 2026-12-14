import { useTranslation } from 'react-i18next';

import { useEnv } from '@/shared/env-context';
import { AppHeader } from '@/shared/ui/app-header';
import { EnvBadge } from '@/shared/ui/env-badge';

/** Placeholder home: the brand header and the build's environment. No product feature yet. */
export function HomeScreen() {
  const { t } = useTranslation();
  const { appEnv } = useEnv();
  return (
    <>
      <AppHeader>
        <EnvBadge appEnv={appEnv} />
      </AppHeader>
      <main className="page">
        <h2 className="page__title">{t('home.title')}</h2>
        <p className="page__text">{t('home.placeholder')}</p>
      </main>
    </>
  );
}
