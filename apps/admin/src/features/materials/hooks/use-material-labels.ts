import { formatCents, formatDecimalText } from '@cotizador/costs/amounts';
import { localIsoDate, wholeDaysBetween } from '@cotizador/costs/local-date';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import { priceChange, type PriceChange } from '@cotizador/costs/price-change';
import { priceAge } from '@cotizador/costs/price-review';
import type { PriceTrend } from '@cotizador/costs/price-trend';
import { useTranslation } from 'react-i18next';

import { useDateLabel } from '@/shared/use-date-label';

const bagKg = (price: MaterialPrice) =>
  price.bagKg === null ? '' : formatDecimalText(price.bagKg);

/** The es-MX words of a material's card, its history and the list's notices. */
export function useMaterialLabels() {
  const { t } = useTranslation();
  const { date, month } = useDateLabel();

  const perUnit = (price: MaterialPrice) =>
    t(`costs.materials.perUnit.${price.purchaseUnit}`, {
      bagKg: bagKg(price),
    });

  const age = (current: MaterialPrice, today: string) => {
    const { unit, count } = priceAge(current.validFrom, today);
    if (unit === 'months') {
      return count === 1
        ? t('materials.card.age.monthOne')
        : t('materials.card.age.monthMany', { count });
    }
    if (count === 0) {
      return t('materials.card.age.today');
    }
    return count === 1
      ? t('materials.card.age.dayOne')
      : t('materials.card.age.dayMany', { count });
  };

  /** "Programado: $3,590.00 desde el 1 ene 2027". */
  const scheduled = (price: MaterialPrice) =>
    t('materials.card.scheduled', {
      price: formatCents(price.priceBeforeIvaCents),
      date: date(price.validFrom),
    });

  /** From the first price of the line to the current one. */
  const movement = ({ points }: PriceTrend) => {
    const [first] = points;
    const current = points.at(-1) ?? first;
    const change = priceChange(current, first);
    // The points of a trend always compare, so any other change is none.
    const cents = change.kind === 'changed' ? change.differenceCents : 0;
    const words = {
      from: formatCents(first.priceBeforeIvaCents),
      to: formatCents(current.priceBeforeIvaCents),
      month: month(first.validFrom),
    };
    if (cents === 0) {
      return t('materials.trend.same', words);
    }
    return cents > 0
      ? t('materials.trend.rose', words)
      : t('materials.trend.fell', words);
  };

  return {
    date,
    month,
    /** "por tonelada · desde el 1 dic 2026". */
    since: (price: MaterialPrice) =>
      t('materials.detail.since', {
        per: perUnit(price),
        date: date(price.validFrom),
      }),
    /** "$3,450.00 / t". */
    historyPrice: (price: MaterialPrice) =>
      t('materials.detail.historyPrice', {
        price: formatCents(price.priceBeforeIvaCents),
        unit: t(`costs.materials.unitShort.${price.purchaseUnit}`, {
          bagKg: bagKg(price),
        }),
      }),
    /** "+$140.00 sobre el anterior": pesos, never a percentage (S4). */
    change: (change: PriceChange) => {
      if (change.kind === 'first') {
        return t('materials.detail.first');
      }
      if (change.kind === 'unitChanged') {
        return t('materials.trend.unitChanged');
      }
      const amount = formatCents(Math.abs(change.differenceCents));
      if (change.differenceCents === 0) {
        return t('materials.detail.same');
      }
      return change.differenceCents > 0
        ? t('materials.detail.rose', { amount })
        : t('materials.detail.fell', { amount });
    },
    /** "Entra en 12 días", for a scheduled price. */
    startsIn: (price: MaterialPrice, today: string) => {
      const count = wholeDaysBetween(today, price.validFrom);
      return count === 1
        ? t('materials.detail.startsInOne')
        : t('materials.detail.startsInMany', { count });
    },
    /** "$3,450.00 por tonelada sin IVA". */
    priceWithUnit: (price: MaterialPrice) =>
      t('costs.materials.priceWithUnit', {
        price: formatCents(price.priceBeforeIvaCents),
        per: perUnit(price),
      }),
    perUnit: (price: MaterialPrice) =>
      t('materials.card.perUnit', { per: perUnit(price) }),
    /** "Precio de hace 19 días", with "· revísalo" when it needs review. */
    age: (current: MaterialPrice, today: string, needsReview: boolean) =>
      needsReview
        ? t('materials.card.review', { age: age(current, today) })
        : age(current, today),
    scheduled,
    /** The same with its unit, when the card shows no price in that unit. */
    scheduledWithUnit: (price: MaterialPrice) =>
      t('materials.card.scheduledWithUnit', {
        price: formatCents(price.priceBeforeIvaCents),
        per: perUnit(price),
        date: date(price.validFrom),
      }),
    /** The text alternative of the line (S6). */
    trend: (trend: PriceTrend) =>
      trend.scheduled
        ? t('materials.trend.withScheduled', {
            trend: movement(trend),
            scheduled: scheduled(trend.scheduled),
          })
        : movement(trend),
    /** "Ves lo que cargaste a las 9:32.", with the day when it was not today. */
    stale: (loadedAt: Date, today: string) => {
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
    },
  };
}
