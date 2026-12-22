import type { PriceStatus } from '@cotizador/costs/dated-prices';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { HistoryTable } from '@/shared/ui/history-table';
import { StatusLabel, type StatusTone } from '@/shared/ui/status-label';

import { useMaterialLabels } from '../hooks/use-material-labels';

const TONE: Record<PriceStatus, StatusTone> = {
  scheduled: 'plain',
  current: 'strong',
  previous: 'muted',
};

/**
 * A material's prices, newest first: a future one "Programado", the current
 * one "Vigente", older ones "Anterior" (S4, S12). No row can be edited or
 * deleted; the note under the table says so.
 */
export function PriceHistory({
  rows,
}: {
  rows: readonly (MaterialPrice & { status: PriceStatus })[];
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <Box gap="s">
      <Text variant="title" accessibilityRole="header">
        {t('materials.detail.history')}
      </Text>
      {rows.length === 0 ? (
        <Text variant="body">{t('materials.detail.historyEmpty')}</Text>
      ) : (
        <HistoryTable
          dateHeader={t('materials.detail.columnFrom')}
          valueHeader={t('materials.detail.columnPrice')}
          statusHeader={t('materials.detail.columnStatus')}
          rows={rows.map((row) => ({
            key: row.id,
            date: labels.date(row.validFrom),
            value: labels.historyPrice(row),
            status: (
              <StatusLabel
                label={t(`costs.materials.status.${row.status}`)}
                tone={TONE[row.status]}
              />
            ),
          }))}
        />
      )}
      <Text variant="caption">{t('materials.detail.historyNote')}</Text>
    </Box>
  );
}
