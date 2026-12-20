import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { ScreenHeader, ScreenHeaderButton } from '@/shared/ui/screen-header';

import { MixDesignsPanel } from './mix-designs-panel';

/**
 * The owner's mix designs (S5, S12): the header with "Nueva mezcla" over the
 * mix designs list (MixDesignsPanel). No cost per m³ (S8).
 */
export function MixDesignsScreen({
  companyId,
  onBack,
  onAdd,
  onOpen,
}: {
  companyId: string;
  onBack: () => void;
  onAdd: () => void;
  onOpen: (mixDesignId: string) => void;
}) {
  const { t } = useTranslation();

  const addButton = (
    <ScreenHeaderButton
      icon="plus"
      label={t('mixDesigns.add')}
      onPress={onAdd}
    />
  );

  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader
        title={t('mixDesigns.title')}
        onBack={onBack}
        right={addButton}
      />
      <MixDesignsPanel companyId={companyId} onAdd={onAdd} onOpen={onOpen} />
    </Box>
  );
}
