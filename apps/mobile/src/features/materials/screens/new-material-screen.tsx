import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { leavingFirst } from '@/shared/submit-guard';
import { Box } from '@/shared/theme/theme';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { useFormGuard } from '@/shared/use-form-guard';

import { MaterialForm } from '../components/material-form';
import { useMaterialActions } from '../hooks/use-materials';
import type { Material } from '../logic/material-rows';

/** Adds a material (S3). Saved without a price; the next screen offers one. */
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
  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.form.title')}
        onBack={leavingFirst(guard, onCancel)}
      />
      <MaterialForm
        onSave={actions.addMaterial}
        onSaved={onSaved}
        onCancel={onCancel}
        guard={guard}
      />
    </Box>
  );
}
