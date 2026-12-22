import {
  PURCHASE_UNITS,
  type MaterialId,
  type NewMaterialPriceInput,
} from '@cotizador/contracts/materials';
import { parseTypedDate } from '@cotizador/costs/local-date';
import type { MaterialErrorKey } from '@cotizador/costs/material-error';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import {
  emptyPriceForm,
  priceFieldError,
  priceFormSchema,
  type PriceFormValues,
} from '@cotizador/costs/price-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import type { SubmitGuard } from '@/shared/submit-guard';
import { Box, Text } from '@/shared/theme/theme';
import { ChoiceGroup } from '@/shared/ui/choice-group';
import { DateField } from '@/shared/ui/date-field';
import { FormFooter } from '@/shared/ui/form-footer';
import { Notice } from '@/shared/ui/notice';
import { UnitField } from '@/shared/ui/unit-field';
import { useDateLabel } from '@/shared/use-date-label';

import type { MaterialFailure } from '@cotizador/costs/materials-api';
import { pickedValidFrom, validFromPickerDate } from '../logic/price-date';

/**
 * The new price form (S4): the price in pesos, the purchase unit (the kg of a
 * bag only for a bag), and the date it applies from, today by default on the
 * device's calendar. Parsed with the shared contract (newMaterialPriceInput):
 * the price becomes exact cents and the bag kg stays exact text. The date
 * comes from the platform date picker (S12) and stays a local calendar date.
 * A price is never edited, so the form says so. A refusal keeps what was
 * typed.
 */
export function PriceForm({
  materialId,
  today,
  context,
  onSave,
  onSaved,
  onCancel,
  cancelLabel,
  cancelTestID,
  guard,
}: {
  materialId: MaterialId;
  /** The device's local date, YYYY-MM-DD. */
  today: string;
  /** A line above the fields, such as the material and its current price. */
  context?: string;
  onSave: (
    input: NewMaterialPriceInput,
  ) => Promise<{ ok: true; price: MaterialPrice } | MaterialFailure>;
  onSaved: (price: MaterialPrice) => void;
  onCancel: () => void;
  /** The secondary action, "Cancelar" unless the screen says otherwise, such as "Ahora no" (S15). */
  cancelLabel?: string;
  cancelTestID?: string;
  /**
   * The screen's guard (useFormGuard): one save at a time, and a save that
   * answers after Back does not move the owner again.
   */
  guard: SubmitGuard;
}) {
  const { t } = useTranslation();
  const dateLabel = useDateLabel();
  const [submitError, setSubmitError] = useState<MaterialErrorKey | null>(null);
  // Built once: the screen mounts a new form for another material (key).
  const [schema] = useState(() => priceFormSchema(materialId));
  const { control, handleSubmit, formState } = useForm<
    PriceFormValues,
    unknown,
    NewMaterialPriceInput
  >({
    resolver: zodResolver(schema),
    defaultValues: emptyPriceForm(today),
  });
  const purchaseUnit = useWatch({ control, name: 'purchaseUnit' });

  const save = handleSubmit(async (input) => {
    setSubmitError(null);
    const result = await onSave(input);
    if (result.ok) {
      if (guard.present()) {
        onSaved(result.price);
      }
    } else {
      setSubmitError(result.error);
    }
  });
  const submit = () => {
    void guard.run(save);
  };

  const fieldMessage = (message: string | undefined) => {
    const key = priceFieldError(message);
    return key ? t(`costs.materials.priceFormErrors.${key}`) : null;
  };
  const edited = () => {
    setSubmitError(null);
  };
  const busy = formState.isSubmitting;

  return (
    <Box flex={1}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Box padding="l" gap="l">
          {context ? <Text variant="caption">{context}</Text> : null}
          {submitError ? (
            <Notice
              title={t('materials.priceForm.saveFailed')}
              message={`${t(`costs.materials.errors.${submitError}`)} ${t('materials.priceForm.keptHint')}`}
            />
          ) : null}
          <Controller
            control={control}
            name="price"
            render={({ field, fieldState }) => (
              <UnitField
                label={t('materials.priceForm.priceLabel')}
                prefix={t('materials.priceForm.currencySymbol')}
                suffix={t('materials.priceForm.currency')}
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
          <Controller
            control={control}
            name="purchaseUnit"
            render={({ field, fieldState }) => (
              <ChoiceGroup
                label={t('materials.priceForm.unitLabel')}
                choices={PURCHASE_UNITS.map((unit) => ({
                  value: unit,
                  label: t(`costs.materials.purchaseUnits.${unit}`),
                }))}
                value={field.value}
                onChange={(unit) => {
                  field.onChange(unit);
                  edited();
                }}
                error={fieldMessage(fieldState.error?.message)}
                disabled={busy}
              />
            )}
          />
          {purchaseUnit === 'bag' ? (
            <Controller
              control={control}
              name="bagKg"
              render={({ field, fieldState }) => (
                <UnitField
                  label={t('materials.priceForm.bagKgLabel')}
                  suffix={t('materials.priceForm.bagKgUnit')}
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
          ) : null}
          <Controller
            control={control}
            name="validFrom"
            render={({ field, fieldState }) => (
              <Box gap="xs">
                <DateField
                  label={t('materials.priceForm.dateLabel')}
                  value={validFromPickerDate(field.value, today)}
                  valueLabel={dateLabel(parseTypedDate(field.value) ?? today)}
                  onChange={(date) => {
                    field.onChange(pickedValidFrom(date));
                    edited();
                  }}
                  error={fieldMessage(fieldState.error?.message)}
                  disabled={busy}
                />
                <Text variant="caption">
                  {t('materials.priceForm.dateHint')}
                </Text>
              </Box>
            )}
          />
          <Text variant="caption">{t('materials.priceForm.noEditHint')}</Text>
        </Box>
      </ScrollView>
      <FormFooter
        cancelLabel={cancelLabel ?? t('materials.priceForm.cancel')}
        submitLabel={
          busy
            ? t('materials.priceForm.saving')
            : t('materials.priceForm.submit')
        }
        onCancel={onCancel}
        onSubmit={submit}
        busy={busy}
        cancelTestID={cancelTestID}
      />
    </Box>
  );
}
