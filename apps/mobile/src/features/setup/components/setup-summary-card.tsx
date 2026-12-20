import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/theme/theme';
import { FactGrid } from '@/shared/ui/fact-grid';
import { Sillar } from '@/shared/ui/sillar';
import { useDateLabel } from '@/shared/use-date-label';

import type { SetupSummary } from '../logic/setup-progress';

/**
 * What the owner has entered (S12): how many materials, how many without a
 * current price, how many active mix designs, and the latest price change.
 * No money (S8).
 */
export function SetupSummaryCard({ summary }: { summary: SetupSummary }) {
  const { t } = useTranslation();
  const date = useDateLabel();
  const latest = summary.latestPriceChange;
  return (
    <Sillar chamfer="xl" edge="divider" fill="surface" padding="m" gap="s">
      <Text variant="label" accessibilityRole="header">
        {t('setup.summary.title')}
      </Text>
      <FactGrid
        facts={[
          {
            label: t('setup.summary.materials'),
            value: String(summary.materialCount),
          },
          {
            label: t('setup.summary.withoutPrice'),
            value: String(summary.withoutPriceCount),
          },
          {
            label: t('setup.summary.mixDesigns'),
            value: String(summary.activeMixDesignCount),
          },
        ]}
      />
      <Text variant="caption">
        {latest
          ? t('setup.summary.latestChange', {
              name: latest.materialName,
              date: date(latest.validFrom),
            })
          : t('setup.summary.noPriceYet')}
      </Text>
    </Sillar>
  );
}
