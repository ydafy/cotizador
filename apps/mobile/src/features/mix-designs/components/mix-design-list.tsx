import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { ListRow } from '@/shared/ui/list-row';
import { WarningLine } from '@/shared/ui/warning-line';

import { useMixDesignLabels } from '../hooks/use-mix-design-labels';
import type { MixDesignListItem } from '../logic/mix-design-rows';

/**
 * Mix designs, each with its f'c, slump and TMA, how many materials it uses
 * per m³, and how many of them have no price yet (S12). No cost per m³ (S8).
 * Tapping a row opens it.
 */
export function MixDesignList({
  items,
  onOpen,
}: {
  items: readonly MixDesignListItem[];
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
        return (
          <ListRow
            key={mix.id}
            title={mix.name}
            caption={summary}
            accessibilityLabel={[mix.name, summary, count, missing]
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
