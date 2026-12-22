import type { Material } from '@cotizador/costs/material-rows';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { leavingFirst } from '@/shared/submit-guard';
import { Box } from '@/shared/theme/theme';
import { useToast } from '@/shared/toast';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { useFormGuard } from '@/shared/use-form-guard';

import { MaterialForm } from '../components/material-form';
import { useMaterialActions } from '../hooks/use-materials';

/**
 * Adds a material (S3). Saved without a price; a toast names it (S14) and the
 * next screen offers its price (S15).
 */
export function NewMaterialScreen({
  companyId,
  onSaved,
  onCancel,
}: {
  companyId: string;
  onSaved: (material: Material) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const actions = useMaterialActions(companyId);
  const guard = useFormGuard();
  const toast = useToast();
  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.form.title')}
        onBack={leavingFirst(guard, onCancel)}
      />
      <MaterialForm
        onSave={actions.addMaterial}
        onSaved={(material) => {
          toast.show({
            message: t('materials.saved', { name: material.name }),
            tone: 'success',
          });
          onSaved(material);
        }}
        onCancel={onCancel}
        guard={guard}
      />
    </Box>
  );
}
