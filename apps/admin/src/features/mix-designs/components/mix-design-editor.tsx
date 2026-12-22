import { pricedMaterialIds } from '@cotizador/costs/dated-prices';
import type { MaterialPrice } from '@cotizador/costs/material-rows';
import {
  EMPTY_MIX_DESIGN_FORM,
  type MixDesignFormValues,
  type MixDesignInput,
} from '@cotizador/costs/mix-design-form';
import type { MixDesignVersion } from '@cotizador/costs/mix-design-version';
import type { NewMaterialPriceInput } from '@cotizador/costs/price-form';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SaveResult } from '@/shared/materials/save-materials';
import { CLEAN_FORM, type FormState } from '@/shared/materials/use-form-save';
import { LeaveQuestion } from '@/shared/ui/leave-question';
import { useLeaveForm } from '@/shared/use-leave-form';

import type { MixDesignsRead } from '../hooks/use-mix-designs';
import type { MixSaveResult, MixSaveTarget } from '../lib/save-mix-design';
import { sameEditor, type MixPage } from '../logic/mix-design-address';
import { formValuesOf, MixDesignForm, quantityId } from './mix-design-form';
import {
  MIX_DESIGN_TITLE_ID,
  MixDesignNotFound,
  MixPageFrame,
} from './mix-page-frame';
import { MixPricePanel } from './mix-price-panel';
import { NoMaterials } from './no-materials';
import { addPriceId } from './no-price';
import { ReadFailure } from './read-failure';

export type MixEditorPage = Exclude<MixPage, { kind: 'detail' }>;

/** What the form started from, kept whatever a later read says (S7). */
interface Opened {
  /** The mix design it edits or copies. */
  source: MixDesignVersion | null;
  values: MixDesignFormValues;
}

/**
 * The page of a new mix design, of a copy or of an edit, in each state
 * (odd/tasks/admin-mix-designs.md, S4 to S7). It opens with what the list
 * already read, and the form of a price opens over it.
 */
export function MixDesignEditor({
  read,
  page,
  onSave,
  onSaved,
  onOpenStored,
  onClose,
  onAddPrice,
  onClosePrice,
  onSavePrice,
}: {
  read: MixDesignsRead;
  page: MixEditorPage;
  onSave: (
    target: MixSaveTarget,
    input: MixDesignInput,
  ) => Promise<MixSaveResult>;
  onSaved: (saved: MixDesignVersion) => void;
  onOpenStored: (stored: MixDesignVersion) => void;
  onClose: () => void;
  onAddPrice: (materialId: string) => void;
  onClosePrice: () => void;
  onSavePrice: (
    input: NewMaterialPriceInput,
  ) => Promise<SaveResult<MaterialPrice>>;
}) {
  const { t } = useTranslation();
  const value = read.data?.value;
  const edits = page.kind === 'edit';
  const sourceId = page.kind === 'edit' ? page.id : page.copyOf;
  const startsEmpty = page.kind === 'new' && page.copyOf === null;

  const latest = useMemo((): MixDesignVersion | null => {
    const mix = value?.mixes.find(({ id }) => id === sourceId);
    return mix && value
      ? {
          mix,
          lines: value.lines.filter((line) => line.mixDesignId === mix.id),
        }
      : null;
  }, [value, sourceId]);
  const [opened, setOpened] = useState<Opened | null>(null);
  if (!opened && value) {
    if (startsEmpty && value.materials.length > 0) {
      setOpened({ source: null, values: EMPTY_MIX_DESIGN_FORM });
    } else if (latest) {
      setOpened({
        source: latest,
        values: formValuesOf(
          latest,
          value.materials,
          edits
            ? undefined
            : t('mixDesigns.editor.copyName', { name: latest.mix.name }),
        ),
      });
    }
  }

  const priced = useMemo(
    () => pricedMaterialIds(value?.prices ?? [], read.today),
    [value, read.today],
  );
  const [formState, setFormState] = useState<FormState>(CLEAN_FORM);
  const { mayLeave, asking, answer } = useLeaveForm(formState, sameEditor);
  const requestClose = () => {
    void mayLeave().then((leave) => {
      if (leave) {
        onClose();
      }
    });
  };
  const [announcement, setAnnouncement] = useState('');

  const title = edits
    ? t('mixDesigns.editor.editTitle')
    : startsEmpty
      ? t('mixDesigns.add')
      : t('mixDesigns.editor.duplicateTitle');
  const source = latest ?? opened?.source;

  if (!opened || !value) {
    const missing =
      page.kind === 'edit' && page.id === null
        ? true
        : value !== undefined && !startsEmpty;
    const loading = !missing && !value && !read.error;
    return (
      <MixPageFrame
        title={title}
        // To the list, as it says, and not to a mix design that may not exist.
        onBack={startsEmpty ? requestClose : undefined}
        busy={loading}
        caption={
          loading ? (
            <output className="page-caption">
              {startsEmpty
                ? t('materials.loading')
                : t('mixDesigns.detail.loading')}
            </output>
          ) : null
        }
      >
        {missing ? (
          <MixDesignNotFound />
        ) : value ? (
          <>
            <ReadFailure read={read} nextFocusId={MIX_DESIGN_TITLE_ID} />
            <NoMaterials />
          </>
        ) : read.error ? (
          <ReadFailure read={read} nextFocusId={MIX_DESIGN_TITLE_ID} />
        ) : (
          <EditorSkeleton />
        )}
      </MixPageFrame>
    );
  }

  const copied = edits ? null : opened.source;
  const { materials } = value;
  return (
    <>
      <MixPageFrame
        editor
        title={title}
        backTo={source?.mix}
        onBack={requestClose}
        notices={<ReadFailure read={read} nextFocusId={MIX_DESIGN_TITLE_ID} />}
        caption={
          copied ? (
            <p className="page-caption">
              {copied.lines.length === 1
                ? t('mixDesigns.editor.duplicateContextOne', {
                    name: copied.mix.name,
                  })
                : t('mixDesigns.editor.duplicateContextMany', {
                    count: copied.lines.length,
                    name: copied.mix.name,
                  })}
            </p>
          ) : null
        }
      >
        <MixDesignForm
          opened={edits ? opened.source : null}
          openedValues={opened.values}
          latest={edits ? latest : null}
          materials={materials}
          priced={priced}
          onSave={onSave}
          onSaved={onSaved}
          onOpenStored={onOpenStored}
          onCancel={requestClose}
          onAddPrice={onAddPrice}
          onAnnounce={setAnnouncement}
          onState={setFormState}
        />
        {/* Always here: a screen reader announces only what changes inside. */}
        <output className="visually-hidden">{announcement}</output>
        <LeaveQuestion asking={asking} answer={answer} />
      </MixPageFrame>
      <MixPricePanel
        // Any material: the lines of the form are not in the address.
        material={materials.find(({ id }) => id === page.priceOf) ?? null}
        hasPrice={page.priceOf !== null && priced.has(page.priceOf)}
        today={read.today}
        onClose={onClosePrice}
        onSave={onSavePrice}
        onSaved={({ name }) => {
          setAnnouncement(t('materials.priceSaved', { name }));
          onClosePrice();
        }}
        returnFocus={(materialId) =>
          // Its button goes away with the price.
          document.getElementById(addPriceId(materialId)) ??
          document.getElementById(quantityId(materialId))
        }
      />
    </>
  );
}

/** The shape of the form, still and hidden from a screen reader. */
function EditorSkeleton() {
  return (
    <div className="mix-split" aria-hidden="true">
      <div className="mix-split__recipe">
        <div className="sillar mix-card">
          <div className="mix-fields">
            {['name', 'strength', 'slump', 'size'].map((field) => (
              <div key={field} className="field">
                <span className="skeleton-line skeleton-line--short" />
                <span className="skeleton-line skeleton-line--field" />
              </div>
            ))}
          </div>
        </div>
        <div className="sillar row-card">
          {['a', 'b', 'c', 'd'].map((row) => (
            <div key={row} className="mix-skeleton-row">
              <span className="skeleton-line skeleton-line--medium" />
              <span className="skeleton-line skeleton-line--medium" />
            </div>
          ))}
        </div>
      </div>
      <div className="sillar mix-pick__card">
        {['a', 'b', 'c', 'd', 'e', 'f'].map((row) => (
          <div key={row} className="mix-pick__item">
            <span className="skeleton-line skeleton-line--long" />
          </div>
        ))}
      </div>
    </div>
  );
}
