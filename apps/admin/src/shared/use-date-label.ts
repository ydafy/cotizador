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

/** ISO dates (YYYY-MM-DD) in es-MX words. */
export function useDateLabel() {
  const { t } = useTranslation();
  const words = (iso: string) => {
    const parts = isoDateParts(iso);
    const month = parts ? MONTH_KEYS[parts.month - 1] : undefined;
    return parts && month
      ? {
          day: parts.day,
          month: t(`costs.dates.months.${month}`),
          year: parts.year,
        }
      : null;
  };
  return {
    /** "1 dic 2026". */
    date: (iso: string): string => {
      const label = words(iso);
      return label ? t('costs.dates.short', label) : iso;
    },
    /** "dic 2026". */
    month: (iso: string): string => {
      const label = words(iso);
      return label ? t('dates.month', label) : iso;
    },
  };
}
