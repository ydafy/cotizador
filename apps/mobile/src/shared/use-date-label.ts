import { useTranslation } from 'react-i18next';

import { isoDateParts } from './local-date';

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
      ? t('dates.short', {
          day: parts.day,
          month: t(`dates.months.${month}`),
          year: parts.year,
        })
      : iso;
  };
}
