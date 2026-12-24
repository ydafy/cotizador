import { parseTypedDate, typedDate } from '@cotizador/costs/local-date';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import {
  EARLIEST_PRICE_DATE,
  emptyPriceForm,
  priceFieldError,
  priceFormSchema,
  PURCHASE_UNITS,
  type MaterialId,
  type NewMaterialPriceInput,
  type PriceFormValues,
} from '@cotizador/costs/price-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { ChoiceField } from '@/shared/ui/choice-field';
import { DateField } from '@/shared/ui/date-field';
import { Icon } from '@/shared/ui/icon';
import { SaveFailureNotice } from '@/shared/ui/save-failure-notice';
import { TextField } from '@/shared/ui/text-field';
import { useDateLabel } from '@/shared/use-date-label';

import type { SaveResult } from './save-materials';
import { useFormSave, type FormState } from './use-form-save';

export const PRICE_FIRST_FIELD_ID = 'new-price-price';

// As they are on the page, so the first one with an error takes the focus.
const FIELDS = ['price', 'purchaseUnit', 'bagKg', 'validFrom'] as const;

/**
 * The new price form (02-lista-y-panel-lateral.html, frame 3), with the rules
 * of the mobile app (@cotizador/costs/price-form). The panel holds its
 * buttons, which submit it by `formId`.
 */
export function NewPriceForm({
  formId,
  materialId,
  today,
  onSave,
  onSaved,
  onState,
}: {
  formId: string;
  materialId: MaterialId;
  /** The browser's local date, YYYY-MM-DD. */
  today: string;
  onSave: (input: NewMaterialPriceInput) => Promise<SaveResult<MaterialPrice>>;
  onSaved: (price: MaterialPrice) => void;
  onState: (state: FormState) => void;
}) {
  const { t } = useTranslation();
  const { date } = useDateLabel();
  // Built once: the panel mounts a new form for another material (key).
  const [schema] = useState(() => priceFormSchema(materialId));
  const {
    control,
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<PriceFormValues, unknown, NewMaterialPriceInput>({
    resolver: zodResolver(schema),
    defaultValues: emptyPriceForm(today),
    // By FIELDS below: the kg of a bag register last, wherever they are.
    shouldFocusError: false,
  });
  const { busy, error, clearError, submit, send } = useFormSave({
    dirty: isDirty,
    onSave,
    onSaved,
    onState,
  });
  const isBag = useWatch({ control, name: 'purchaseUnit' }) === 'bag';

  useEffect(() => {
    setFocus('price');
  }, [setFocus]);

  const save = handleSubmit(
    async (input) => {
      if ((await send(input)) === 'duplicateDate') {
        setFocus('validFrom');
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
    const key = priceFieldError(errors[field]?.message);
    return key ? t(`costs.materials.priceFormErrors.${key}`) : undefined;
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
          title={t('materials.priceForm.unconfirmed.title')}
          message={`${t('materials.priceForm.unconfirmed.message')} ${t('materials.priceForm.keptHint')}`}
        />
      ) : error && error !== 'duplicateDate' ? (
        <SaveFailureNotice
          title={t('materials.priceForm.saveFailed')}
          message={`${t(`costs.materials.errors.${error}`)} ${t('materials.priceForm.keptHint')}`}
        />
      ) : null}
      <TextField
        id={PRICE_FIRST_FIELD_ID}
        label={t('materials.priceForm.priceLabel')}
        prefix={t('materials.priceForm.currencySymbol')}
        suffix={t('materials.priceForm.currency')}
        error={fieldMessage('price')}
        inputMode="decimal"
        autoComplete="off"
        readOnly={busy}
        {...register('price', { onChange: clearError })}
      />
      <Controller
        control={control}
        name="purchaseUnit"
        render={({ field }) => (
          <ChoiceField
            ref={field.ref}
            id="new-price-unit"
            label={t('materials.priceForm.unitLabel')}
            error={fieldMessage('purchaseUnit')}
            value={field.value}
            options={PURCHASE_UNITS.map((unit) => ({
              value: unit,
              label: t(`costs.materials.purchaseUnits.${unit}`),
            }))}
            onChange={(unit) => {
              field.onChange(unit);
              clearError();
            }}
            readOnly={busy}
          />
        )}
      />
      {isBag ? (
        <TextField
          id="new-price-bag-kg"
          label={t('materials.priceForm.bagKgLabel')}
          suffix={t('materials.priceForm.bagKgUnit')}
          error={fieldMessage('bagKg')}
          inputMode="decimal"
          autoComplete="off"
          readOnly={busy}
          {...register('bagKg', { onChange: clearError })}
        />
      ) : null}
      <Controller
        control={control}
        name="validFrom"
        render={({ field }) => {
          // The shared form holds the date as the mobile app types it.
          const chosen = parseTypedDate(field.value);
          return (
            <DateField
              ref={field.ref}
              id="new-price-from"
              label={t('materials.priceForm.dateLabel')}
              hint={t('materials.priceForm.dateHint')}
              words={
                chosen
                  ? t('materials.priceForm.dateWords', { date: date(chosen) })
                  : undefined
              }
              error={
                fieldMessage('validFrom') ??
                (error === 'duplicateDate'
                  ? t('costs.materials.errors.duplicateDate')
                  : undefined)
              }
              // For its calendar; the form says it when an earlier day is typed.
              min={EARLIEST_PRICE_DATE}
              value={chosen ?? ''}
              onChange={(iso) => {
                field.onChange(typedDate(iso));
                clearError();
              }}
              onBlur={field.onBlur}
              readOnly={busy}
            />
          );
        }}
      />
      <p className="side-form__note">
        <Icon name="info" />
        {t('materials.priceForm.noEditHint')}
      </p>
    </form>
  );
}
