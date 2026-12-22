import type { PriceTrend } from '@cotizador/costs/price-trend';

import { useMaterialLabels } from '../hooks/use-material-labels';
import { TREND_BOX, trendGeometry } from '../logic/trend-geometry';

const diamond = (x: number, y: number, half: number) =>
  `M${x} ${y - half} l${half} ${half} -${half} ${half} -${half} -${half}Z`;

/**
 * The step line of a material's price (S6): the filled diamond is the current
 * price, the dashed end the scheduled one, and the vertical line is today.
 */
export function PriceTrendLine({
  trend,
  span,
  today,
}: {
  trend: PriceTrend;
  /** The dates every card's line shares, so they compare. */
  span: { from: string; to: string };
  today: string;
}) {
  const labels = useMaterialLabels();
  const { past, current, scheduled, todayX } = trendGeometry(
    trend,
    span,
    today,
  );
  return (
    <div className="trend">
      <svg
        viewBox={`0 0 ${TREND_BOX.width} ${TREND_BOX.height}`}
        role="img"
        aria-label={labels.trend(trend)}
      >
        <path className="trend__past" d={past} />
        {scheduled ? (
          <>
            <path
              className="trend__scheduled"
              d={scheduled.line}
              strokeDasharray="4 3"
            />
            <path
              className="trend__scheduled-point"
              d={diamond(scheduled.x, scheduled.y, 4.5)}
            />
          </>
        ) : null}
        <line
          className="trend__today"
          x1={todayX}
          y1={0}
          x2={todayX}
          y2={TREND_BOX.height}
        />
        <path className="trend__current" d={diamond(current.x, current.y, 5)} />
      </svg>
      <div className="trend__axis" aria-hidden="true">
        <span>{labels.month(span.from)}</span>
        <span>{labels.month(span.to)}</span>
      </div>
    </div>
  );
}
