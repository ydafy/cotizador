import { currentPrice } from '@cotizador/costs/dated-prices';
import type { NewMaterialInput } from '@cotizador/costs/material-form';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import {
  materialId as materialIdSchema,
  type NewMaterialPriceInput,
} from '@cotizador/costs/price-form';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Notice } from '@/shared/ui/notice';
import { SidePanel } from '@/shared/ui/side-panel';

import { CLEAN_FORM, type FormState } from '../hooks/use-form-save';
import { useLeaveForm } from '../hooks/use-leave-form';
import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import type { SaveResult } from '../lib/save-materials';
import type { MaterialsPanel } from '../logic/material-filter';
import { materialLinkId } from './material-card';
import {
  ADD_PRICE_ID,
  MaterialDetail,
  MaterialNotFound,
} from './material-detail';
import {
  ADD_MATERIAL_ID,
  MATERIALS_TITLE_ID,
  type MaterialsRead,
} from './materials-view';
import { MATERIAL_FIRST_FIELD_ID, NewMaterialForm } from './new-material-form';
import { NewPriceForm, PRICE_FIRST_FIELD_ID } from './new-price-form';
import { ReadFailureNotice } from './read-failure-notice';

const TITLE_ID = 'material-drawer-title';
const FORM_ID = 'material-drawer-form';

const samePanel = (a: MaterialsPanel, b: MaterialsPanel | null): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The side panel of Insumos: one material with its history (05-a, frames 2,
 * 2b and 2c), a new price of it, or a new material (02, frames 3 and 4). Its
 * content changes in place. It shows what the page already read, so it
 * follows each new read and reads nothing itself.
 */
export function MaterialDrawer({
  read,
  panel,
  confirmation,
  onClose,
  onCloseForm,
  onAddPrice,
  onSavePrice,
  onPriceSaved,
  onSaveMaterial,
  onMaterialSaved,
}: {
  read: MaterialsRead;
  /** Null while it is closed. */
  panel: MaterialsPanel | null;
  /** What was just saved. */
  confirmation: string | null;
  /** Back to the list. */
  onClose: () => void;
  /** From a new price, back to its material. */
  onCloseForm: () => void;
  onAddPrice: () => void;
  onSavePrice: (
    input: NewMaterialPriceInput,
  ) => Promise<SaveResult<MaterialPrice>>;
  onPriceSaved: (price: MaterialPrice, material: Material) => void;
  onSaveMaterial: (input: NewMaterialInput) => Promise<SaveResult<Material>>;
  onMaterialSaved: (material: Material) => void;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  // The last one opened: a panel that closes keeps its content until it is
  // gone, and gives the focus back to its card.
  const [lastPanel, setLastPanel] = useState(panel);
  if (panel !== null && !samePanel(panel, lastPanel)) {
    setLastPanel(panel);
  }
  const shown = panel ?? lastPanel;
  const shownId =
    shown === null || shown.kind === 'material' ? null : shown.materialId;
  const material = read.data?.value.materials.find(({ id }) => id === shownId);

  const [formState, setFormState] = useState<FormState>(CLEAN_FORM);
  const { mayLeave, asking, answer } = useLeaveForm(formState);
  // With no such material there is no drawer to go back to.
  const close =
    shown?.kind === 'price' && (material || !read.data) ? onCloseForm : onClose;
  const requestClose = () => {
    void mayLeave().then((leave) => {
      if (leave) {
        close();
      }
    });
  };

  // Out of its form, the focus goes back to the button that opened it.
  const kind = shown?.kind;
  const lastKind = useRef(kind);
  useEffect(() => {
    if (kind === 'detail' && lastKind.current === 'price') {
      (
        document.getElementById(ADD_PRICE_ID) ??
        document.getElementById(TITLE_ID)
      )?.focus();
    }
    lastKind.current = kind;
  }, [kind]);

  const content = ((): {
    title: string;
    description?: string | undefined;
    body: ReactNode;
    form?: { firstFieldId: string; submit: string; cancel: string };
  } => {
    switch (shown?.kind) {
      case 'material':
        return {
          title: t('materials.form.title'),
          body: (
            <NewMaterialForm
              formId={FORM_ID}
              onSave={onSaveMaterial}
              onSaved={onMaterialSaved}
              onState={setFormState}
            />
          ),
          form: {
            firstFieldId: MATERIAL_FIRST_FIELD_ID,
            submit: t('materials.form.submit'),
            cancel: t('materials.form.cancel'),
          },
        };
      case 'price': {
        const title = t('materials.priceForm.title');
        const id = materialIdSchema.safeParse(material?.id);
        if (!read.data || !material || !id.success) {
          return {
            title,
            description:
              read.data || read.error
                ? undefined
                : t('materials.detail.loading'),
            body: read.data ? (
              <MaterialNotFound />
            ) : read.error ? (
              <ReadFailureNotice
                read={read}
                nextFocusId={TITLE_ID}
                role="alert"
              />
            ) : (
              <PriceFormSkeleton />
            ),
          };
        }
        const current = currentPrice(
          read.data.value.prices.filter(
            ({ materialId }) => materialId === material.id,
          ),
          read.today,
        );
        return {
          title,
          description: current
            ? t('materials.priceForm.currentPrice', {
                name: material.name,
                price: labels.priceWithUnit(current),
              })
            : t('materials.priceForm.noCurrentPrice', { name: material.name }),
          body: (
            <NewPriceForm
              key={material.id}
              formId={FORM_ID}
              materialId={id.data}
              today={read.today}
              onSave={onSavePrice}
              onSaved={(price) => {
                onPriceSaved(price, material);
              }}
              onState={setFormState}
            />
          ),
          form: {
            firstFieldId: PRICE_FIRST_FIELD_ID,
            submit: t('materials.priceForm.submit'),
            cancel: shown.afterNewMaterial
              ? t('materials.priceForm.skip')
              : t('materials.priceForm.cancel'),
          },
        };
      }
      case 'detail':
      case undefined:
        return {
          title: material?.name ?? t('materials.detail.title'),
          description: material
            ? t('materials.detail.mixesIn', {
                kind: t(`costs.materials.kinds.${material.kind}`),
                unit: t(
                  `costs.materials.quantityUnits.${material.quantityUnit}`,
                ),
              })
            : read.data || read.error
              ? undefined
              : t('materials.detail.loading'),
          body: (
            <MaterialDetail
              key={shownId}
              read={read}
              materialId={shownId ?? ''}
              focusOnRetry={TITLE_ID}
              onAddPrice={onAddPrice}
            />
          ),
        };
      default: {
        const unhandled: never = shown;
        return unhandled;
      }
    }
  })();
  const { form } = content;

  return (
    <SidePanel
      open={panel !== null}
      onClose={requestClose}
      title={content.title}
      titleId={TITLE_ID}
      description={content.description}
      closeLabel={t('materials.detail.close')}
      contentKey={`${shown?.kind} ${shownId}`}
      back={
        shown?.kind === 'price' && material
          ? { label: material.name, onClick: requestClose }
          : undefined
      }
      status={
        <>
          {confirmation ? <Notice tone="success" title={confirmation} /> : null}
          {/* The page behind says it too, but nobody can reach it now. */}
          {read.data ? (
            <ReadFailureNotice read={read} nextFocusId={TITLE_ID} />
          ) : null}
        </>
      }
      initialFocus={() =>
        form ? document.getElementById(form.firstFieldId) : null
      }
      returnFocus={() =>
        // No card for it: the filter hides it, or it does not exist.
        document.getElementById(
          shownId === null ? ADD_MATERIAL_ID : materialLinkId(shownId),
        ) ?? document.getElementById(MATERIALS_TITLE_ID)
      }
      footer={
        form ? (
          <>
            <Button
              onClick={requestClose}
              disabled={formState.busy}
              focusableWhenDisabled
            >
              {form.cancel}
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              variant="primary"
              disabled={formState.busy}
              focusableWhenDisabled
            >
              {formState.busy ? t('materials.form.saving') : form.submit}
            </Button>
          </>
        ) : undefined
      }
    >
      {content.body}
      <ConfirmDialog
        open={asking}
        title={t('materials.leave.title')}
        message={t('materials.leave.message')}
        confirmLabel={t('materials.leave.discard')}
        cancelLabel={t('materials.leave.keep')}
        onConfirm={() => {
          answer(true);
        }}
        onCancel={() => {
          answer(false);
        }}
      />
    </SidePanel>
  );
}

/** Still and hidden from a screen reader: the head says that it is loading. */
function PriceFormSkeleton() {
  return (
    <div className="side-form" aria-hidden="true">
      {['price', 'unit', 'date'].map((field) => (
        <div key={field} className="field">
          <span className="skeleton-line skeleton-line--short" />
          <span className="skeleton-line skeleton-line--field" />
        </div>
      ))}
    </div>
  );
}
