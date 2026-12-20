import {
  MATERIAL_KINDS,
  QUANTITY_UNITS,
  type NewMaterialInput,
} from '@cotizador/contracts/materials';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { createSubmitGuard } from '@/shared/submit-guard';
import { Box } from '@/shared/theme/theme';
import { ChoiceGroup } from '@/shared/ui/choice-group';
import { FormFooter } from '@/shared/ui/form-footer';
import { Notice } from '@/shared/ui/notice';
import { TextField } from '@/shared/ui/text-field';
import { UnitField } from '@/shared/ui/unit-field';

import type { MaterialFailure } from '../lib/materials-api';
import type { MaterialErrorKey } from '../logic/material-error';
import {
  EMPTY_MATERIAL_FORM,
  materialFieldError,
  materialFormSchema,
  type MaterialFormValues,
} from '../logic/material-form';
import type { Material } from '../logic/material-rows';

/**
 * The new material form (S3): name, kind, the unit in a mix, and an optional
 * density, parsed with the shared contract (newMaterialInput). It saves
 * through `onSave` and hands the material up; a refusal keeps what was typed.
 * The material needs no price to be saved (S12).
 */
export function MaterialForm({
  onSave,
  onSaved,
  onCancel,
}: {
  onSave: (
    input: NewMaterialInput,
  ) => Promise<{ ok: true; material: Material } | MaterialFailure>;
  onSaved: (material: Material) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [submitError, setSubmitError] = useState<MaterialErrorKey | null>(null);
  // The button and Enter can fire together: one save at a time.
  const [guard] = useState(createSubmitGuard);
  // A save that answers after Back must not move the owner again.
  useEffect(() => {
    guard.enter();
    return () => {
      guard.leave();
    };
  }, [guard]);
  const { control, handleSubmit, formState } = useForm<
    MaterialFormValues,
    unknown,
    NewMaterialInput
  >({
    resolver: zodResolver(materialFormSchema),
    defaultValues: EMPTY_MATERIAL_FORM,
  });

  const save = handleSubmit(async (input) => {
    setSubmitError(null);
    const result = await onSave(input);
    if (result.ok) {
      if (guard.present()) {
        onSaved(result.material);
      }
    } else {
      setSubmitError(result.error);
    }
  });
  const submit = () => {
    void guard.run(save);
  };

  const fieldMessage = (message: string | undefined) => {
    const key = materialFieldError(message);
    return key ? t(`materials.form.errors.${key}`) : null;
  };
  // A refusal was about the values before this edit.
  const edited = () => {
    setSubmitError(null);
  };
  const busy = formState.isSubmitting;

  return (
    <Box flex={1}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Box padding="l" gap="l">
          {submitError ? (
            <Notice
              title={t('materials.form.saveFailed')}
              message={t(`materials.errors.${submitError}`)}
            />
          ) : null}
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <TextField
                label={t('materials.form.nameLabel')}
                value={field.value}
                onChangeText={(text) => {
                  field.onChange(text);
                  edited();
                }}
                onBlur={field.onBlur}
                error={fieldMessage(fieldState.error?.message)}
                autoCapitalize="sentences"
                returnKeyType="next"
                editable={!busy}
                testID="material-name"
              />
            )}
          />
          <Controller
            control={control}
            name="kind"
            render={({ field, fieldState }) => (
              <ChoiceGroup
                label={t('materials.form.kindLabel')}
                choices={MATERIAL_KINDS.map((kind) => ({
                  value: kind,
                  label: t(`materials.kinds.${kind}`),
                }))}
                value={field.value}
                onChange={(kind) => {
                  field.onChange(kind);
                  edited();
                }}
                error={fieldMessage(fieldState.error?.message)}
                disabled={busy}
                testID="material-kind"
              />
            )}
          />
          <Controller
            control={control}
            name="quantityUnit"
            render={({ field, fieldState }) => (
              <ChoiceGroup
                label={t('materials.form.unitLabel')}
                choices={QUANTITY_UNITS.map((unit) => ({
                  value: unit,
                  label: t(`materials.quantityUnits.${unit}`),
                }))}
                columns={2}
                value={field.value}
                onChange={(unit) => {
                  field.onChange(unit);
                  edited();
                }}
                hint={t('materials.form.unitHint')}
                error={fieldMessage(fieldState.error?.message)}
                disabled={busy}
                testID="material-unit"
              />
            )}
          />
          <Controller
            control={control}
            name="density"
            render={({ field, fieldState }) => (
              <UnitField
                label={t('materials.form.densityLabel')}
                suffix={t('materials.form.densityUnit')}
                hint={t('materials.form.densityHint')}
                value={field.value}
                onChangeText={(text) => {
                  field.onChange(text);
                  edited();
                }}
                onBlur={field.onBlur}
                error={fieldMessage(fieldState.error?.message)}
                keyboardType="decimal-pad"
                returnKeyType="done"
                onSubmitEditing={submit}
                editable={!busy}
              />
            )}
          />
        </Box>
      </ScrollView>
      <FormFooter
        cancelLabel={t('materials.form.cancel')}
        submitLabel={
          busy ? t('materials.form.saving') : t('materials.form.submit')
        }
        onCancel={onCancel}
        onSubmit={submit}
        busy={busy}
        submitTestID="material-submit"
      />
    </Box>
  );
}
