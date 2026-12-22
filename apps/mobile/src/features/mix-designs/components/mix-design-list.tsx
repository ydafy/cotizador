import type { MixDesignListItem } from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { ListRow } from '@/shared/ui/list-row';
import { WarningLine } from '@/shared/ui/warning-line';

import { useMixDesignLabels } from '../hooks/use-mix-design-labels';

/**
 * Mix designs, each with its f'c, slump and TMA, how many materials it uses
 * per m³, and how many of them have no price yet (S12). No cost per m³ (S8).
 * The mix design just saved says "Nueva" (S9). Tapping a row opens it.
 */
export function MixDesignList({
  items,
  newId = null,
  onOpen,
}: {
  items: readonly MixDesignListItem[];
  /** The mix design just saved, marked on its row. */
  newId?: string | null;
  onOpen: (mixDesignId: string) => void;
}) {
  const { t } = useTranslation();
  const labels = useMixDesignLabels();
  return (
    <Box gap="s">
      {items.map(({ mix, lineCount, missingPrices }) => {
        const summary = labels.summary(mix);
        const count =
          lineCount === 1
            ? t('mixDesigns.lineCountOne')
            : t('mixDesigns.lineCountMany', { count: lineCount });
        const missing =
          missingPrices === 0
            ? null
            : missingPrices === 1
              ? t('mixDesigns.missingPricesOne')
              : t('mixDesigns.missingPricesMany', { count: missingPrices });
        const badge = mix.id === newId ? t('mixDesigns.newBadge') : undefined;
        return (
          <ListRow
            key={mix.id}
            title={mix.name}
            caption={summary}
            badge={badge}
            accessibilityLabel={[mix.name, badge, summary, count, missing]
              .filter(Boolean)
              .join(', ')}
            trailing={
              <Box gap="xs">
                <Text variant="caption">{count}</Text>
                {missing ? <WarningLine label={missing} /> : null}
              </Box>
            }
            onPress={() => {
              onOpen(mix.id);
            }}
          />
        );
      })}
    </Box>
  );
}
