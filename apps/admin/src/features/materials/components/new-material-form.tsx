import {
  EMPTY_MATERIAL_FORM,
  MATERIAL_KINDS,
  materialFieldError,
  materialFormSchema,
  QUANTITY_UNITS,
  type MaterialFormValues,
  type NewMaterialInput,
} from '@cotizador/costs/material-form';
import type { Material } from '@cotizador/costs/material-rows';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { SaveResult } from '@/shared/materials/save-materials';
import { useFormSave, type FormState } from '@/shared/materials/use-form-save';
import { ChoiceField } from '@/shared/ui/choice-field';
import { SaveFailureNotice } from '@/shared/ui/save-failure-notice';
import { TextField } from '@/shared/ui/text-field';

export const MATERIAL_FIRST_FIELD_ID = 'new-material-name';

// As they are on the page, so the first one with an error takes the focus.
const FIELDS = ['name', 'kind', 'quantityUnit', 'density'] as const;

/**
 * The new material form (02-lista-y-panel-lateral.html, frame 4), with the
 * rules of the mobile app (@cotizador/costs/material-form). The panel holds
 * its buttons, which submit it by `formId`.
 */
export function NewMaterialForm({
  formId,
  onSave,
  onSaved,
  onState,
}: {
  formId: string;
  onSave: (input: NewMaterialInput) => Promise<SaveResult<Material>>;
  onSaved: (material: Material) => void;
  onState: (state: FormState) => void;
}) {
  const { t } = useTranslation();
  const {
    control,
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<MaterialFormValues, unknown, NewMaterialInput>({
    resolver: zodResolver(materialFormSchema),
    defaultValues: EMPTY_MATERIAL_FORM,
    shouldFocusError: false,
  });
  const { busy, error, clearError, submit, send } = useFormSave({
    dirty: isDirty,
    onSave,
    onSaved,
    onState,
  });

  useEffect(() => {
    setFocus('name');
  }, [setFocus]);

  const save = handleSubmit(
    async (input) => {
      if ((await send(input)) === 'duplicateName') {
        setFocus('name');
      }
    },
    (invalid) => {
      const first = FIELDS.find((field) => invalid[field]);
      if (first) {
        setFocus(first);
      }
    },
  );
  const fieldMessage = (field: (typeof FIELDS)[number]) => {
    const key = materialFieldError(errors[field]?.message);
    return key ? t(`costs.materials.formErrors.${key}`) : undefined;
  };

  return (
    <form
      id={formId}
      className="side-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit(save);
      }}
    >
      {error === 'unconfirmed' ? (
        <SaveFailureNotice
          title={t('materials.form.unconfirmed.title')}
          message={t('materials.form.unconfirmed.message')}
        />
      ) : error && error !== 'duplicateName' ? (
        <SaveFailureNotice
          title={t('materials.form.saveFailed')}
          message={t(`costs.materials.errors.${error}`)}
        />
      ) : null}
      <TextField
        id={MATERIAL_FIRST_FIELD_ID}
        label={t('materials.form.nameLabel')}
        error={
          fieldMessage('name') ??
          (error === 'duplicateName'
            ? t('costs.materials.errors.duplicateName')
            : undefined)
        }
        autoComplete="off"
        readOnly={busy}
        {...register('name', { onChange: clearError })}
      />
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <ChoiceField
            ref={field.ref}
            id="new-material-kind"
            label={t('materials.form.kindLabel')}
            error={fieldMessage('kind')}
            value={field.value}
            options={MATERIAL_KINDS.map((kind) => ({
              value: kind,
              label: t(`costs.materials.kinds.${kind}`),
            }))}
            onChange={(kind) => {
              field.onChange(kind);
              clearError();
            }}
            readOnly={busy}
          />
        )}
      />
      <Controller
        control={control}
        name="quantityUnit"
        render={({ field }) => (
          <ChoiceField
            ref={field.ref}
            id="new-material-unit"
            label={t('materials.form.unitLabel')}
            hint={t('materials.form.unitHint')}
            error={fieldMessage('quantityUnit')}
            value={field.value}
            options={QUANTITY_UNITS.map((unit) => ({
              value: unit,
              label: t(`costs.materials.quantityUnits.${unit}`),
            }))}
            onChange={(unit) => {
              field.onChange(unit);
              clearError();
            }}
            readOnly={busy}
          />
        )}
      />
      <TextField
        id="new-material-density"
        label={t('materials.form.densityLabel')}
        suffix={t('materials.form.densityUnit')}
        hint={t('materials.form.densityHint')}
        error={fieldMessage('density')}
        inputMode="decimal"
        autoComplete="off"
        readOnly={busy}
        {...register('density', { onChange: clearError })}
      />
    </form>
  );
}
