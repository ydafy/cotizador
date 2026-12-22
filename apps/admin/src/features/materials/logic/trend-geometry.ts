import { wholeDaysBetween } from '@cotizador/costs/local-date';
import type { PriceTrend } from '@cotizador/costs/price-trend';

/**
 * The drawing of design/admin-desktop/05-a-fichas-con-tendencia.html, frame
 * 1d, in the units of its viewBox. Dates go from `left` to `right`; a
 * scheduled price at the last date keeps a short line up to `end`.
 */
export const TREND_BOX = {
  width: 140,
  height: 32,
  left: 3,
  right: 130,
  end: 137,
  top: 4,
  bottom: 28,
} as const;

interface TrendPoint {
  x: number;
  y: number;
}

export interface TrendGeometry {
  /** The path of the step line up to today, or up to the scheduled price. */
  past: string;
  /** Where the current price starts. */
  current: TrendPoint;
  /** The dashed path from the current price to the scheduled one, and its point. */
  scheduled: (TrendPoint & { line: string }) | null;
  todayX: number;
}

const round = (value: number): number => Math.round(value * 10) / 10;
const text = (value: number): string => value.toFixed(1);

/**
 * Where a material's trend goes in the box. `span` is the dates every card
 * shares (trendSpan), so equal distances are equal days in all of them. Pixels
 * only: no amount is read back from here.
 */
export const trendGeometry = (
  { points, scheduled }: PriceTrend,
  span: { from: string; to: string },
  today: string,
): TrendGeometry => {
  const { left, right, end, top, bottom } = TREND_BOX;
  const days = Math.max(1, wholeDaysBetween(span.from, span.to));
  const xOf = (date: string) =>
    round(left + (wholeDaysBetween(span.from, date) / days) * (right - left));

  const cents = [...points, ...(scheduled ? [scheduled] : [])].map(
    (price) => price.priceBeforeIvaCents,
  );
  const highest = Math.max(...cents);
  const lowest = Math.min(...cents);
  const yOf = (value: number) =>
    round(
      highest === lowest
        ? (top + bottom) / 2
        : bottom - ((value - lowest) / (highest - lowest)) * (bottom - top),
    );
  const place = (price: PriceTrend['points'][number]): TrendPoint => ({
    x: xOf(price.validFrom),
    y: yOf(price.priceBeforeIvaCents),
  });

  const [first, ...rest] = points;
  const start = place(first);
  let current = start;
  let past = `M${text(start.x)} ${text(start.y)}`;
  for (const price of rest) {
    current = place(price);
    past += ` H${text(current.x)} V${text(current.y)}`;
  }
  past += ` H${text(xOf(scheduled?.validFrom ?? today))}`;

  const next = scheduled ? place(scheduled) : null;
  return {
    past,
    current,
    scheduled: next
      ? {
          ...next,
          line: `M${text(next.x)} ${text(current.y)} V${text(next.y)} H${text(end)}`,
        }
      : null,
    todayX: xOf(today),
  };
};
