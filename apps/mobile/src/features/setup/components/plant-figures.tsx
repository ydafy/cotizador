import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { FactGrid } from '@/shared/ui/fact-grid';
import { Sillar } from '@/shared/ui/sillar';

import type { SetupSummary } from '../logic/setup-progress';

/**
 * "Tu planta" on the set-up home (S1): how many active mix designs and
 * materials the company has. No money (S8).
 */
export function PlantFigures({ summary }: { summary: SetupSummary }) {
  const { t } = useTranslation();
  return (
    <Box gap="s">
      <Text variant="title" accessibilityRole="header">
        {t('setup.summary.title')}
      </Text>
      <Sillar chamfer="xl" edge="divider" fill="surface" padding="m">
        <FactGrid
          facts={[
            {
              label: t('setup.summary.mixDesigns'),
              value: String(summary.activeMixDesignCount),
            },
            {
              label: t('setup.summary.materials'),
              value: String(summary.materialCount),
            },
          ]}
        />
      </Sillar>
    </Box>
  );
}
