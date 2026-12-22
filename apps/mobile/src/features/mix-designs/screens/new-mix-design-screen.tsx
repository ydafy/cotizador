import { pricedMaterialIds } from '@cotizador/costs/dated-prices';
import { EMPTY_MIX_DESIGN_FORM } from '@cotizador/costs/mix-design-form';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { leavingFirst } from '@/shared/submit-guard';
import { Box } from '@/shared/theme/theme';
import { useToast } from '@/shared/toast';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { useFormGuard } from '@/shared/use-form-guard';

import { MixDesignForm } from '../components/mix-design-form';
import { MixDesignFormSkeleton } from '../components/mix-design-form-skeleton';
import { ReadFailure } from '../components/read-failure';
import { useMixDesignActions, useMixMaterials } from '../hooks/use-mix-designs';

/**
 * A new mix design (S5), with nothing typed. The form waits for the
 * company's materials, which its lines pick from, with its shape and its dock
 * on screen (S13). A toast names it once saved (S14). A failed refresh shows
 * its notice above the form, which keeps what was typed.
 */
export function NewMixDesignScreen({
  companyId,
  onSaved,
  onCancel,
  onAddPrice,
}: {
  companyId: string;
  onSaved: (mixDesignId: string, name: string) => void;
  onCancel: () => void;
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const { data, error, refresh } = useMixMaterials(companyId);
  const actions = useMixDesignActions(companyId);
  const guard = useFormGuard();
  const toast = useToast();
  const priced = data
    ? pricedMaterialIds(data.value.prices, data.today)
    : new Set<string>();

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('mixDesigns.form.newTitle')}
        onBack={leavingFirst(guard, onCancel)}
      />
      {data && error ? (
        <Box paddingHorizontal="l" paddingTop="l">
          <ReadFailure error={error} onRetry={refresh} />
        </Box>
      ) : null}
      {data ? (
        <MixDesignForm
          initialValues={EMPTY_MIX_DESIGN_FORM}
          materials={data.value.materials}
          hasPrice={(materialId) => priced.has(materialId)}
          onSave={(input) => actions.save(null, input)}
          onSaved={(mixDesignId, name) => {
            toast.show({
              message: t('mixDesigns.saved', { name }),
              tone: 'success',
            });
            onSaved(mixDesignId, name);
          }}
          onCancel={onCancel}
          onAddPrice={onAddPrice}
          onUnitMismatch={refresh}
          guard={guard}
        />
      ) : error ? (
        <Box padding="l">
          <ReadFailure error={error} onRetry={refresh} />
        </Box>
      ) : (
        <MixDesignFormSkeleton onCancel={onCancel} />
      )}
    </Box>
  );
}
