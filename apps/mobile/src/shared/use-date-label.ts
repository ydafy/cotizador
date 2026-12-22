import { isoDateParts } from '@cotizador/costs/local-date';
import { useTranslation } from 'react-i18next';

const MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

/** An ISO date (YYYY-MM-DD) in es-MX words, such as "1 dic 2026". */
export function useDateLabel(): (iso: string) => string {
  const { t } = useTranslation();
  return (iso: string) => {
    const parts = isoDateParts(iso);
    const month = parts ? MONTH_KEYS[parts.month - 1] : undefined;
    return parts && month
      ? t('costs.dates.short', {
          day: parts.day,
          month: t(`costs.dates.months.${month}`),
          year: parts.year,
        })
      : iso;
  };
}
