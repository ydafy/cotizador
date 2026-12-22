import { localIsoDate } from '@cotizador/costs/local-date';
import { useTranslation } from 'react-i18next';

import { useDateLabel } from './use-date-label';

/** "Ves lo que cargaste a las 9:32.", with the day when it was not today. */
export function useStaleLabel() {
  const { t } = useTranslation();
  const { date } = useDateLabel();
  return (loadedAt: Date, today: string): string => {
    const hour = loadedAt.getHours();
    const clock = `${hour}:${String(loadedAt.getMinutes()).padStart(2, '0')}`;
    const time =
      hour === 1
        ? t('materials.stale.atOne', { time: clock })
        : t('materials.stale.at', { time: clock });
    const day = localIsoDate(loadedAt);
    return day === today
      ? t('materials.stale.today', { time })
      : t('materials.stale.earlier', { date: date(day), time });
  };
}
