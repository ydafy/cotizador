import { useTranslation } from 'react-i18next';

import type { EnvVariable } from '../env';
import { AppHeader } from './app-header';

/**
 * Shown instead of the panel when the build's variables are invalid (S12). It
 * names the variables, never their values, and renders nothing else, so the
 * panel stops here instead of failing later with a half-configured client.
 */
export function ConfigErrorScreen({
  invalidVariables,
}: {
  invalidVariables: EnvVariable[];
}) {
  const { t } = useTranslation();
  return (
    <>
      <AppHeader />
      <main className="config-error" role="alert">
        <h1 className="page__title">{t('configError.title')}</h1>
        <p className="page__text">{t('configError.message')}</p>
        <p className="config-error__variables">
          {t('configError.variables', {
            variables: invalidVariables.join(', '),
          })}
        </p>
      </main>
    </>
  );
}
