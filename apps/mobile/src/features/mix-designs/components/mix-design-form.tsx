import type { MixDesignInput } from '@cotizador/contracts/mix-designs';
import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import {
  mixDesignFieldError,
  mixDesignFormSchema,
  type MixDesignFormValues,
} from '@cotizador/costs/mix-design-form';
import {
  availableMaterials,
  type MixMaterial,
} from '@cotizador/costs/mix-design-rows';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { ActionMenu } from '@/shared/ui/action-menu';
import { Button } from '@/shared/ui/button';
import { FormFooter } from '@/shared/ui/form-footer';
import { IconButton } from '@/shared/ui/icon-button';
import { LinkButton } from '@/shared/ui/link-button';
import { Notice } from '@/shared/ui/notice';
import { NumberedSection } from '@/shared/ui/numbered-section';
import { Sillar } from '@/shared/ui/sillar';
import { TextField } from '@/shared/ui/text-field';
import { UnitField } from '@/shared/ui/unit-field';
import { WarningLine } from '@/shared/ui/warning-line';
import type { SubmitGuard } from '@/shared/submit-guard';

import { useMixDesignLabels } from '../hooks/use-mix-design-labels';
import type { MixDesignFailure } from '@cotizador/costs/mix-designs-api';

/**
 * The mix design form (S5): name, f'c, slump, TMA and the lines, each a
 * material of the company and its quantity per m³ in that material's unit,
 * one line per material. Parsed with the shared contract (mixDesignInput) and
 * saved through `onSave` in one transaction. A line whose material has no
 * price today says so and opens its price form (S12); what was typed stays.
 * A refusal keeps what was typed. Each line is saved in the unit its
 * material shows here; when the database says a unit changed meanwhile, the
 * form asks for the materials again (`onUnitMismatch`) so the owner reviews
 * the new units before saving again. No cost (S8). The fields sit in two
 * numbered sections, "1 Datos" and "2 Insumos", each line in its own card
 * (S10).
 */
export function MixDesignForm({
  initialValues,
  materials,
  hasPrice,
  context,
  onSave,
  onSaved,
  onCancel,
  onAddPrice,
  onUnitMismatch,
  guard,
}: {
  initialValues: MixDesignFormValues;
  /** Every material of the company, to pick from. */
  materials: readonly MixMaterial[];
  hasPrice: (materialId: string) => boolean;
  /** A line above the fields, such as where a copy came from. */
  context?: string;
  onSave: (
    input: MixDesignInput,
  ) => Promise<{ ok: true; id: string } | MixDesignFailure>;
  onSaved: (mixDesignId: string, name: string) => void;
  onCancel: () => void;
  onAddPrice: (materialId: string) => void;
  /** Reads the materials again after a unit changed while editing. */
  onUnitMismatch: () => void;
  /**
   * The screen's guard (useFormGuard): one save at a time, and a save that
   * answers after Back does not move the owner again.
   */
  guard: SubmitGuard;
}) {
  const { t } = useTranslation();
  const labels = useMixDesignLabels();
  const [submitError, setSubmitError] = useState<MixDesignErrorKey | null>(
    null,
  );
  const [picking, setPicking] = useState(false);
  const materialsById = new Map(materials.map((m) => [m.id, m]));
  const { control, handleSubmit, formState } = useForm<
    MixDesignFormValues,
    unknown,
    MixDesignInput
  >({
    // Each line in the unit its material shows in this render. useForm takes
    // the resolver of the latest render, so reloaded materials apply.
    resolver: zodResolver(
      mixDesignFormSchema(
        (materialId) => materialsById.get(materialId)?.quantityUnit,
      ),
    ),
    defaultValues: initialValues,
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const lines = useWatch({ control, name: 'lines' });

  const save = handleSubmit(async (input) => {
    setSubmitError(null);
    const result = await onSave(input);
    if (result.ok) {
      if (guard.present()) {
        onSaved(result.id, input.name);
      }
    } else {
      setSubmitError(result.error);
      if (result.error === 'unitMismatch') {
        onUnitMismatch();
      }
    }
  });
  const submit = () => {
    void guard.run(save);
  };

  const fieldMessage = (message: string | undefined) => {
    const key = mixDesignFieldError(message);
    return key ? t(`costs.mixDesigns.formErrors.${key}`) : null;
  };
  // A refusal was about the values before this edit.
  const edited = () => {
    setSubmitError(null);
  };
  const busy = formState.isSubmitting;
  const linesError = fieldMessage(
    formState.errors.lines?.root?.message ?? formState.errors.lines?.message,
  );

  const numberField = (
    name: 'strength' | 'slump' | 'maxAggregateSize',
    label: string,
    suffix: string,
  ) => (
    <Box flex={1} minWidth={0}>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <UnitField
            label={label}
            suffix={suffix}
            value={field.value}
            onChangeText={(text) => {
              field.onChange(text);
              edited();
            }}
            onBlur={field.onBlur}
            error={fieldMessage(fieldState.error?.message)}
            keyboardType="decimal-pad"
            editable={!busy}
          />
        )}
      />
    </Box>
  );

  return (
    <Box flex={1}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Box padding="l" gap="l">
          {context ? <Text variant="caption">{context}</Text> : null}
          {submitError ? (
            <Notice
              title={t('mixDesigns.form.saveFailed')}
              message={`${t(`costs.mixDesigns.errors.${submitError}`)} ${t('mixDesigns.form.keptHint')}`}
            />
          ) : null}
          <NumberedSection number={1} title={t('mixDesigns.form.dataTitle')}>
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <TextField
                  label={t('mixDesigns.form.nameLabel')}
                  value={field.value}
                  onChangeText={(text) => {
                    field.onChange(text);
                    edited();
                  }}
                  onBlur={field.onBlur}
                  error={fieldMessage(fieldState.error?.message)}
                  autoCapitalize="sentences"
                  editable={!busy}
                />
              )}
            />
            <Box flexDirection="row" gap="s">
              {numberField(
                'strength',
                t('mixDesigns.form.strengthLabel'),
                t('costs.mixDesigns.units.strengthUnit'),
              )}
              {numberField(
                'slump',
                t('mixDesigns.form.slumpLabel'),
                t('costs.mixDesigns.units.slumpUnit'),
              )}
              {numberField(
                'maxAggregateSize',
                t('mixDesigns.form.maxAggregateSizeLabel'),
                t('costs.mixDesigns.units.maxAggregateSizeUnit'),
              )}
            </Box>
            <Text variant="caption">{t('mixDesigns.form.headerHint')}</Text>
          </NumberedSection>
          <NumberedSection number={2} title={t('mixDesigns.form.linesTitle')}>
            <Text variant="caption">{t('mixDesigns.form.linesHint')}</Text>
            {fields.length === 0 ? (
              <Text variant="body">{t('mixDesigns.form.linesEmpty')}</Text>
            ) : null}
            {fields.map((item, index) => {
              const materialId = lines[index]?.materialId ?? '';
              const material = materialsById.get(materialId);
              const name =
                material?.name ?? t('mixDesigns.form.unknownMaterial');
              return (
                <Sillar
                  key={item.id}
                  chamfer="xl"
                  edge="border"
                  fill="surface"
                  padding="m"
                  gap="s"
                >
                  <Box flexDirection="row" alignItems="center" gap="s">
                    <Box flex={1} minWidth={0} gap="xs">
                      <Text variant="caption" fontWeight="600">
                        {t('mixDesigns.form.lineCaption', {
                          number: index + 1,
                        })}
                      </Text>
                      <Text variant="body" fontWeight="700">
                        {name}
                      </Text>
                      {hasPrice(materialId) ? null : (
                        <WarningLine label={t('costs.mixDesigns.noPrice')} />
                      )}
                    </Box>
                    <IconButton
                      icon="close"
                      label={t('mixDesigns.form.removeLine', { name })}
                      onPress={() => {
                        remove(index);
                        edited();
                      }}
                      disabled={busy}
                    />
                  </Box>
                  {hasPrice(materialId) ? null : (
                    <Box flexDirection="row">
                      <LinkButton
                        label={t('mixDesigns.addPrice')}
                        accessibilityLabel={t('mixDesigns.addPriceFor', {
                          name,
                        })}
                        onPress={() => {
                          onAddPrice(materialId);
                        }}
                        // A save that answers would go Back from the price form.
                        disabled={busy}
                      />
                    </Box>
                  )}
                  <Controller
                    control={control}
                    name={`lines.${index}.quantity`}
                    render={({ field, fieldState }) => (
                      <UnitField
                        label={t('mixDesigns.form.quantityLabel', { name })}
                        suffix={
                          material ? labels.unit(material.quantityUnit) : ''
                        }
                        value={field.value}
                        onChangeText={(text) => {
                          field.onChange(text);
                          edited();
                        }}
                        onBlur={field.onBlur}
                        error={fieldMessage(fieldState.error?.message)}
                        keyboardType="decimal-pad"
                        editable={!busy}
                      />
                    )}
                  />
                </Sillar>
              );
            })}
            {linesError ? (
              <Text
                variant="caption"
                color="danger"
                accessibilityLiveRegion="polite"
              >
                {linesError}
              </Text>
            ) : null}
            <Button
              variant="secondary"
              label={t('mixDesigns.form.addLine')}
              onPress={() => {
                setPicking(true);
              }}
              disabled={busy}
            />
          </NumberedSection>
        </Box>
      </ScrollView>
      <FormFooter
        cancelLabel={t('mixDesigns.form.cancel')}
        submitLabel={
          busy ? t('mixDesigns.form.saving') : t('mixDesigns.form.submit')
        }
        onCancel={onCancel}
        onSubmit={submit}
        busy={busy}
      />
      <ActionMenu
        visible={picking}
        title={t('mixDesigns.form.pickTitle')}
        cancelLabel={t('mixDesigns.form.cancel')}
        emptyMessage={
          materials.length === 0
            ? t('mixDesigns.form.pickNoMaterials')
            : t('mixDesigns.form.pickAllUsed')
        }
        items={availableMaterials(
          materials,
          lines.map((line) => line.materialId),
        ).map((material) => ({
          key: material.id,
          label: material.name,
          caption: hasPrice(material.id)
            ? labels.unit(material.quantityUnit)
            : `${labels.unit(material.quantityUnit)} · ${t('costs.mixDesigns.noPrice')}`,
          onPress: () => {
            append({ materialId: material.id, quantity: '' });
            edited();
          },
        }))}
        onClose={() => {
          setPicking(false);
        }}
      />
    </Box>
  );
}
