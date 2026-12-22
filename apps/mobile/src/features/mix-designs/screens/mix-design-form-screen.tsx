import { pricedMaterialIds } from '@cotizador/costs/dated-prices';
import { mixDesignFormValues } from '@cotizador/costs/mix-design-form';
import {
  loadedMixDesign,
  mixDesignLines,
} from '@cotizador/costs/mix-design-rows';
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
import { useMixDesign, useMixDesignActions } from '../hooks/use-mix-designs';

/**
 * A saved mix design in the form (S5). `edit` changes it in place; `duplicate`
 * opens a copy named "<nombre> (copia)", which the owner can rename, and
 * saves it as a new mix design, which a toast names (S14). The form waits for
 * the mix design and the company's materials, with its shape and its dock on
 * screen (S13), and shows only the mix design it was opened for: a route that
 * changes in place (`[id]/edit` or `new?from=`) mounts a new form
 * for the new one. A failed refresh shows its notice above the form, which
 * keeps what was typed.
 */
export function MixDesignFormScreen({
  mode,
  companyId,
  mixDesignId,
  onSaved,
  onCancel,
  onAddPrice,
}: {
  mode: 'edit' | 'duplicate';
  companyId: string;
  /** The mix design to edit, or the one to copy. */
  mixDesignId: string;
  onSaved: (mixDesignId: string, name: string) => void;
  onCancel: () => void;
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const { data, error, refresh } = useMixDesign(companyId, mixDesignId);
  const actions = useMixDesignActions(companyId);
  const guard = useFormGuard();
  const toast = useToast();
  const source = loadedMixDesign(data?.value, mixDesignId);
  const priced = data
    ? pricedMaterialIds(data.value.prices, data.today)
    : new Set<string>();
  const duplicate = mode === 'duplicate';

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={
          duplicate
            ? t('mixDesigns.form.duplicateTitle')
            : t('mixDesigns.form.editTitle')
        }
        onBack={leavingFirst(guard, onCancel)}
      />
      {data && source && error ? (
        <Box paddingHorizontal="l" paddingTop="l">
          <ReadFailure error={error} onRetry={refresh} />
        </Box>
      ) : null}
      {data && source ? (
        <MixDesignForm
          key={mixDesignId}
          initialValues={mixDesignFormValues(
            source.mix,
            // In the order the detail lists them.
            mixDesignLines(
              source.lines,
              source.materials,
              source.prices,
              data.today,
            ).map((item) => item.line),
            duplicate
              ? t('mixDesigns.copyName', { name: source.mix.name })
              : source.mix.name,
          )}
          materials={source.materials}
          hasPrice={(materialId) => priced.has(materialId)}
          context={
            duplicate
              ? t('mixDesigns.form.duplicateContext', {
                  count: source.lines.length,
                  name: source.mix.name,
                })
              : undefined
          }
          onSave={(input) =>
            actions.save(duplicate ? null : source.mix.id, input)
          }
          onSaved={(savedId, name) => {
            if (duplicate) {
              toast.show({
                message: t('mixDesigns.saved', { name }),
                tone: 'success',
              });
            }
            onSaved(savedId, name);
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
        <MixDesignFormSkeleton
          withLines
          withContext={duplicate}
          onCancel={onCancel}
        />
      )}
    </Box>
  );
}
