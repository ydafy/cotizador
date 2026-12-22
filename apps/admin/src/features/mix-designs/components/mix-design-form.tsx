import {
  mixDesignFieldError,
  mixDesignFormSchema,
  mixDesignFormValues,
  type MixDesignFormValues,
  type MixDesignInput,
} from '@cotizador/costs/mix-design-form';
import type { MixMaterial } from '@cotizador/costs/mix-design-rows';
import {
  sameMixDesign,
  type MixDesignVersion,
} from '@cotizador/costs/mix-design-version';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { mayHaveSaved } from '@/shared/materials/save-materials';
import { useFormSave, type FormState } from '@/shared/materials/use-form-save';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormFoot } from '@/shared/ui/form-foot';
import { Icon } from '@/shared/ui/icon';
import { SaveFailureNotice } from '@/shared/ui/save-failure-notice';
import { TextField } from '@/shared/ui/text-field';

import type {
  MixSaveError,
  MixSaveResult,
  MixSaveTarget,
} from '../lib/save-mix-design';
import { draftLines, firstInvalid, lineAfterRemoval } from '../logic/mix-draft';
import { MaterialPicker, pickMaterialId } from './material-picker';
import { NoPrice } from './no-price';

const FORM_ID = 'mix-design-form';
export const MIX_DESIGN_NAME_ID = 'mix-design-name';
const NUMBERS = ['strength', 'slump', 'maxAggregateSize'] as const;

/** The quantity of a line, by its material. */
export const quantityId = (materialId: string) => `mix-quantity-${materialId}`;

/** The fields of a saved mix design, its lines in the order of the detail. */
export const formValuesOf = (
  { mix, lines }: MixDesignVersion,
  materials: readonly MixMaterial[],
  name?: string,
): MixDesignFormValues =>
  mixDesignFormValues(mix, draftLines(lines, materials), name);

/**
 * The form of a mix design (11-b-editor-con-insumos-al-lado.html, and frames
 * 8 to 11 of 10-a-editor-en-tabla.html), with the rules of the mobile app
 * (@cotizador/costs/mix-design-form): the recipe, and beside it the materials
 * that it does not have. Its quantities are the text as typed (ADR 0004).
 */
export function MixDesignForm({
  opened,
  openedValues,
  latest,
  materials,
  priced,
  onSave,
  onSaved,
  onOpenStored,
  onCancel,
  onAddPrice,
  onAnnounce,
  onState,
}: {
  /** The version that an edit opened with. Null for a new one. */
  opened: MixDesignVersion | null;
  openedValues: MixDesignFormValues;
  /** The same mix design in the last read. */
  latest: MixDesignVersion | null;
  materials: readonly MixMaterial[];
  /** The materials with a price today. */
  priced: ReadonlySet<string>;
  onSave: (
    target: MixSaveTarget,
    input: MixDesignInput,
  ) => Promise<MixSaveResult>;
  onSaved: (saved: MixDesignVersion) => void;
  /** Leaves the form for the version that somebody else saved. */
  onOpenStored: (stored: MixDesignVersion) => void;
  onCancel: () => void;
  onAddPrice: (materialId: string) => void;
  /** Says it to a screen reader. */
  onAnnounce: (words: string) => void;
  onState: (state: FormState) => void;
}) {
  const { t } = useTranslation();
  const materialsById = new Map(materials.map((row) => [row.id, row]));
  const {
    control,
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<MixDesignFormValues, unknown, MixDesignInput>({
    // Each quantity is saved in the unit that its line shows now.
    resolver: zodResolver(
      mixDesignFormSchema((id) => materialsById.get(id)?.quantityUnit),
    ),
    defaultValues: openedValues,
    // By their place on the page, below.
    shouldFocusError: false,
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const chosenIds = fields.map(({ materialId }) => materialId);

  // What a save is judged against (save-mix-design.ts).
  const [base, setBase] = useState(opened);
  const unanswered = useRef<readonly MixDesignInput[]>([]);
  /** What somebody else saved meanwhile, while the question about it is open. */
  const [conflict, setConflict] = useState<MixDesignVersion | null>(null);

  const { busy, error, clearError, submit, send } = useFormSave<
    { input: MixDesignInput; base: MixDesignVersion | null },
    MixDesignVersion,
    MixSaveError | 'changed'
  >({
    dirty: isDirty,
    onSave: async ({ input, base: replaced }) => {
      const result = await onSave(
        { base: replaced, unanswered: unanswered.current },
        input,
      );
      if (!result.ok) {
        if (result.error === 'changed') {
          setConflict(result.stored);
        } else if (mayHaveSaved(result.error)) {
          unanswered.current = [input, ...unanswered.current];
        }
      }
      return result;
    },
    onSaved,
    onState,
  });

  // A form that nobody touched follows the mix design. One with changes keeps
  // them, and its save asks (S5, S7).
  const settled = !isDirty && !busy && conflict === null;
  const [newerValues, setNewerValues] = useState<MixDesignFormValues>();
  if (settled && latest && base && !sameMixDesign(latest, base)) {
    setBase(latest);
    setNewerValues(formValuesOf(latest, materials));
  }
  useEffect(() => {
    if (newerValues) {
      reset(newerValues);
    }
  }, [newerValues, reset]);

  const isNew = opened === null;
  useEffect(() => {
    if (isNew) {
      setFocus('name');
    }
  }, [isNew, setFocus]);

  // The material that takes the focus, once the page shows it where it went: in
  // its line, or back beside the recipe.
  const nextFocusId = useRef<string>(null);
  useEffect(() => {
    const materialId = nextFocusId.current;
    if (materialId === null) {
      return;
    }
    nextFocusId.current = null;
    const line = fields.findIndex((row) => row.materialId === materialId);
    if (line === -1) {
      document.getElementById(pickMaterialId(materialId))?.focus();
    } else {
      setFocus(`lines.${line}.quantity`);
    }
  }, [fields, setFocus]);

  const save = (replaced: MixDesignVersion | null) =>
    handleSubmit(
      async (input) => {
        if ((await send({ input, base: replaced })) === 'duplicateName') {
          setFocus('name');
        }
      },
      (invalid) => {
        const first = firstInvalid(invalid);
        if (first === null) {
          return;
        }
        if ('line' in first) {
          setFocus(`lines.${first.line}.quantity`);
        } else if (first.field === 'lines') {
          // No field has this error: the list beside it is what solves it.
          document.querySelector<HTMLElement>('.mix-pick__item')?.focus();
        } else {
          setFocus(first.field);
        }
      },
    );

  const message = (text: string | undefined) => {
    const key = mixDesignFieldError(text);
    return key ? t(`costs.mixDesigns.formErrors.${key}`) : undefined;
  };
  const linesError = message(
    errors.lines?.root?.message ?? errors.lines?.message,
  );
  const nameOf = (materialId: string) =>
    materialsById.get(materialId)?.name ??
    t('mixDesigns.editor.unknownMaterial');

  return (
    <form
      id={FORM_ID}
      className="mix-form"
      noValidate
      aria-busy={busy || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        submit(save(base));
      }}
    >
      {error === 'unconfirmed' ? (
        <SaveFailureNotice
          title={t('mixDesigns.editor.unconfirmed.title')}
          message={`${t('mixDesigns.editor.unconfirmed.message')} ${t('materials.priceForm.keptHint')}`}
        />
      ) : error && error !== 'duplicateName' && error !== 'changed' ? (
        <SaveFailureNotice
          title={t('mixDesigns.editor.saveFailed')}
          message={`${t(`costs.mixDesigns.errors.${error}`)} ${t('materials.priceForm.keptHint')}`}
        />
      ) : null}
      <div className="mix-split">
        <div className="mix-split__recipe">
          <section className="page-group" aria-labelledby="mix-form-data">
            <h2 id="mix-form-data" className="page-group__title">
              {t('mixDesigns.editor.data')}
            </h2>
            <div className="sillar mix-card">
              <div className="mix-fields">
                <TextField
                  id={MIX_DESIGN_NAME_ID}
                  label={t('mixDesigns.editor.name')}
                  error={
                    message(errors.name?.message) ??
                    (error === 'duplicateName'
                      ? t('costs.mixDesigns.errors.duplicateName')
                      : undefined)
                  }
                  autoComplete="off"
                  readOnly={busy}
                  {...register('name', { onChange: clearError })}
                />
                {NUMBERS.map((field) => (
                  <TextField
                    key={field}
                    id={`mix-design-${field}`}
                    label={t(`mixDesigns.facts.${field}`)}
                    suffix={t(`costs.mixDesigns.units.${field}Unit`)}
                    error={message(errors[field]?.message)}
                    inputMode="decimal"
                    autoComplete="off"
                    readOnly={busy}
                    {...register(field, { onChange: clearError })}
                  />
                ))}
              </div>
              <p className="field__hint">{t('mixDesigns.editor.dataHint')}</p>
            </div>
          </section>
          <section className="page-group" aria-labelledby="mix-form-lines">
            <div className="mix__group-head">
              <h2 id="mix-form-lines" className="page-group__title">
                {t('mixDesigns.detail.lines')}
              </h2>
              <p className="page-caption">{t('mixDesigns.editor.linesHint')}</p>
            </div>
            {fields.length === 0 ? (
              <div className="sillar mix-card">
                <p className="page__text">
                  {t('mixDesigns.editor.linesEmpty')}
                </p>
              </div>
            ) : (
              <div className="sillar row-card">
                <table className="mix-table mix-table--draft">
                  <caption className="visually-hidden">
                    {t('mixDesigns.editor.caption')}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        {t('mixDesigns.detail.columnMaterial')}
                      </th>
                      <th scope="col">
                        {t('mixDesigns.detail.columnQuantity')}
                      </th>
                      <th scope="col">
                        <span className="visually-hidden">
                          {t('mixDesigns.editor.remove')}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map(({ id, materialId }, index) => {
                      const material = materialsById.get(materialId);
                      const name = nameOf(materialId);
                      return (
                        <tr key={id}>
                          <th
                            scope="row"
                            // Its name alone, without the notice under it.
                            aria-labelledby={`${id}-name`}
                          >
                            <div id={`${id}-name`} className="mix-table__name">
                              {name}
                            </div>
                            {material && !priced.has(materialId) ? (
                              <NoPrice
                                material={material}
                                disabled={busy}
                                onAddPrice={onAddPrice}
                              />
                            ) : null}
                          </th>
                          <td>
                            <TextField
                              id={quantityId(materialId)}
                              label={t('mixDesigns.editor.quantityLabel', {
                                name,
                              })}
                              hiddenLabel
                              suffix={
                                material &&
                                t(
                                  `costs.mixDesigns.quantityUnits.${material.quantityUnit}`,
                                )
                              }
                              error={message(
                                errors.lines?.[index]?.quantity?.message,
                              )}
                              inputMode="decimal"
                              autoComplete="off"
                              readOnly={busy}
                              {...register(`lines.${index}.quantity`, {
                                onChange: clearError,
                              })}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={t('mixDesigns.editor.removeLine', {
                                name,
                              })}
                              disabled={busy}
                              onClick={() => {
                                nextFocusId.current =
                                  lineAfterRemoval(chosenIds, index) ??
                                  materialId;
                                remove(index);
                                clearError();
                                onAnnounce(
                                  t('mixDesigns.editor.lineRemoved', { name }),
                                );
                              }}
                            >
                              <Icon name="x" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {linesError ? (
              <p className="field__error" role="alert">
                <Icon name="err" />
                <span>{linesError}</span>
              </p>
            ) : null}
          </section>
        </div>
        <MaterialPicker
          materials={materials}
          chosenIds={chosenIds}
          priced={priced}
          disabled={busy}
          onPick={({ id, name }) => {
            nextFocusId.current = id;
            append({ materialId: id, quantity: '' }, { shouldFocus: false });
            clearError();
            onAnnounce(t('mixDesigns.editor.lineAdded', { name }));
          }}
        />
      </div>
      <div className="mix-form__foot">
        <FormFoot
          formId={FORM_ID}
          busy={busy}
          submitLabel={t('mixDesigns.editor.submit')}
          cancelLabel={t('mixDesigns.editor.cancel')}
          onCancel={onCancel}
        />
      </div>
      <ConfirmDialog
        open={conflict !== null}
        title={t('mixDesigns.editor.changed.title')}
        message={t('mixDesigns.editor.changed.message', {
          name: base?.mix.name,
        })}
        confirmLabel={t('mixDesigns.editor.changed.open')}
        cancelLabel={t('materials.leave.keep')}
        otherAction={{
          label: t('mixDesigns.editor.changed.save'),
          onClick: () => {
            // Over the version it just showed: one more change asks again.
            setBase(conflict);
            setConflict(null);
            submit(save(conflict));
          },
        }}
        onConfirm={() => {
          if (conflict) {
            onOpenStored(conflict);
          }
        }}
        onCancel={() => {
          setConflict(null);
          clearError();
        }}
      />
    </form>
  );
}
