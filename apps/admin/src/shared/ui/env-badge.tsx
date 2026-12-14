import { useTranslation } from 'react-i18next';

import type { AppEnv } from '../env';

/** The build's environment, so nobody mistakes staging for production. */
export function EnvBadge({ appEnv }: { appEnv: AppEnv }) {
  const { t } = useTranslation();
  return (
    <span className={`env-badge env-badge--${appEnv}`} title={t('env.label')}>
      {t(`env.${appEnv}`)}
    </span>
  );
}
