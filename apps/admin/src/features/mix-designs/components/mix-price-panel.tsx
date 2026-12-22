import type { MixMaterial } from '@cotizador/costs/mix-design-rows';
import {
  materialId as materialIdSchema,
  type NewMaterialPriceInput,
} from '@cotizador/costs/price-form';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  NewPriceForm,
  PRICE_FIRST_FIELD_ID,
} from '@/shared/materials/new-price-form';
import type { SaveResult } from '@/shared/materials/save-materials';
import { CLEAN_FORM, type FormState } from '@/shared/materials/use-form-save';
import { FormFoot } from '@/shared/ui/form-foot';
import { LeaveQuestion } from '@/shared/ui/leave-question';
import { SidePanel } from '@/shared/ui/side-panel';
import { useLeaveForm } from '@/shared/use-leave-form';

const FORM_ID = 'mix-price-form';

/**
 * The new price form of Insumos over a mix design (frame 4), for the material
 * that has none. It closes back to the mix design.
 */
export function MixPricePanel({
  material,
  hasPrice,
  today,
  onClose,
  onSave,
  onSaved,
  returnFocus,
}: {
  /** Null while it is closed. */
  material: MixMaterial | null;
  /** It got one meanwhile, for example on the phone. */
  hasPrice: boolean;
  today: string;
  onClose: () => void;
  onSave: (input: NewMaterialPriceInput) => Promise<SaveResult<MaterialPrice>>;
  onSaved: (material: MixMaterial) => void;
  returnFocus: (materialId: string) => HTMLElement | null;
}) {
  const { t } = useTranslation();
  // A panel that closes keeps its content until it is gone.
  const [lastMaterial, setLastMaterial] = useState(material);
  if (material !== null && material !== lastMaterial) {
    setLastMaterial(material);
  }
  const shown = material ?? lastMaterial;
  const id = materialIdSchema.safeParse(shown?.id);
  const [formState, setFormState] = useState<FormState>(CLEAN_FORM);
  const { mayLeave, asking, answer } = useLeaveForm(formState);
  const requestClose = () => {
    void mayLeave().then((leave) => {
      if (leave) {
        onClose();
      }
    });
  };
  if (!shown || !id.success) {
    return null;
  }
  return (
    <SidePanel
      open={material !== null}
      onClose={requestClose}
      title={t('materials.priceForm.title')}
      description={
        hasPrice
          ? shown.name
          : t('materials.priceForm.noCurrentPrice', { name: shown.name })
      }
      closeLabel={t('materials.detail.close')}
      contentKey={shown.id}
      initialFocus={() => document.getElementById(PRICE_FIRST_FIELD_ID)}
      returnFocus={() => returnFocus(shown.id)}
      footer={
        <FormFoot
          formId={FORM_ID}
          busy={formState.busy}
          submitLabel={t('materials.priceForm.submit')}
          cancelLabel={t('materials.priceForm.cancel')}
          onCancel={requestClose}
        />
      }
    >
      <NewPriceForm
        key={shown.id}
        formId={FORM_ID}
        materialId={id.data}
        today={today}
        onSave={onSave}
        onSaved={() => {
          onSaved(shown);
        }}
        onState={setFormState}
      />
      <LeaveQuestion asking={asking} answer={answer} />
    </SidePanel>
  );
}
