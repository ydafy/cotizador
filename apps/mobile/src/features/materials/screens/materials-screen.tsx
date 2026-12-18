import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { ScreenHeader, ScreenHeaderButton } from '@/shared/ui/screen-header';

import { MaterialsPanel } from './materials-panel';

/**
 * The owner's materials (S3, S12): the header with "Agregar insumo" over the
 * materials list (MaterialsPanel).
 */
export function MaterialsScreen({
  companyId,
  onBack,
  onAdd,
  onOpen,
}: {
  companyId: string;
  onBack: () => void;
  onAdd: () => void;
  onOpen: (materialId: string) => void;
}) {
  const { t } = useTranslation();

  const addButton = (
    <ScreenHeaderButton
      icon="plus"
      label={t('materials.add')}
      onPress={onAdd}
    />
  );

  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.title')}
        onBack={onBack}
        right={addButton}
      />
      <MaterialsPanel companyId={companyId} onAdd={onAdd} onOpen={onOpen} />
    </Box>
  );
}
