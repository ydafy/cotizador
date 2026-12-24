import { createSubmitGuard } from '@cotizador/auth/submit-guard';
import { pricedMaterialIds } from '@cotizador/costs/dated-prices';
import { useEffect, useRef, useState } from 'react';

import { returnFocusId } from '@/shared/return-focus';
import { useLeaveForm } from '@/shared/use-leave-form';

import {
  DUPLICATE_MIX_DESIGN_ID,
  EDIT_MIX_DESIGN_ID,
  MixDesignDetail,
} from '../components/mix-design-detail';
import { MixDesignEditor } from '../components/mix-design-editor';
import { MIX_DESIGN_NAME_ID } from '../components/mix-design-form';
import { mixDesignLinkId } from '../components/mix-designs-table';
import {
  MIX_DESIGNS_TITLE_ID,
  MixDesignsView,
  NEW_MIX_DESIGN_ID,
} from '../components/mix-designs-view';
import { MIX_DESIGN_TITLE_ID } from '../components/mix-page-frame';
import { MixPricePanel } from '../components/mix-price-panel';
import { addPriceId } from '../components/no-price';
import { useMixDesigns } from '../hooks/use-mix-designs';
import {
  mixPageKey,
  type MixFilter,
  type MixPage,
} from '../logic/mix-design-address';
import {
  archiveNews,
  type ArchiveOutcome,
  type MixDesignNews,
} from '../logic/mix-design-news';

/** The last thing the owner did on a mix design. */
type Done = { mixDesignId: string } & (
  | { kind: 'archive'; outcome: ArchiveOutcome }
  | { kind: 'news'; news: MixDesignNews }
);

/**
 * The element that takes the focus on the page that opens: the one that led to
 * the page before it, when it is still there, or the title.
 */
const focusTargetId = (
  page: MixPage | null,
  last: MixPage | null,
  resolved: boolean,
): string => {
  if (page === null) {
    const back =
      last?.kind === 'new'
        ? NEW_MIX_DESIGN_ID
        : mixDesignLinkId(last?.id ?? '');
    return returnFocusId(back, MIX_DESIGNS_TITLE_ID);
  }
  if (page.kind === 'new' && document.getElementById(MIX_DESIGN_NAME_ID)) {
    return MIX_DESIGN_NAME_ID;
  }
  if (page.kind === 'detail' && !resolved) {
    if (last?.kind === 'edit') {
      return EDIT_MIX_DESIGN_ID;
    }
    if (last?.kind === 'new') {
      return DUPLICATE_MIX_DESIGN_ID;
    }
  }
  return MIX_DESIGN_TITLE_ID;
};

/**
 * Mezclas: the list; the page of one mix design with its archive, its restore
 * and the price that a material misses; or the editor
 * (odd/tasks/admin-mix-designs.md, T3 and T4). All show the same read, so each
 * one is there at once on the way back.
 */
export function MixDesignsScreen({
  companyId,
  filter,
  onFilter,
  page,
  onBack,
  onAddPrice,
  onClosePrice,
  onCloseEditor,
  onSaved,
}: {
  companyId: string;
  filter: MixFilter;
  onFilter: (filter: MixFilter) => void;
  /** Null while the list shows. */
  page: MixPage | null;
  /** Undefined when the list did not open it. */
  onBack: (() => void) | undefined;
  onAddPrice: (materialId: string) => void;
  onClosePrice: () => void;
  onCloseEditor: () => void;
  /** Goes from the editor to the mix design it saved. */
  onSaved: (mixDesignId: string) => void;
}) {
  const {
    read,
    savePrice,
    refreshIfUnsure,
    save,
    showStored,
    refreshIfSaveUnsure,
    archive,
  } = useMixDesigns(companyId);
  const keptScroll = useRef(0);
  const [guard] = useState(createSubmitGuard);
  const [archiving, setArchiving] = useState(false);
  // Nothing leaves while it saves, so its result is always seen.
  useLeaveForm({ dirty: false, busy: archiving });

  const pageKey = mixPageKey(page);
  const [done, setDone] = useState<Done | null>(null);
  // What was said stays on its page. A save says it on the page it opens.
  const [shownKey, setShownKey] = useState(pageKey);
  if (shownKey !== pageKey) {
    setShownKey(pageKey);
    if (!(page?.kind === 'detail' && page.id === done?.mixDesignId)) {
      setDone(null);
    }
  }

  // The focus follows the owner: to the page that opens, and back to what
  // opened the last one.
  const lastPage = useRef(page);
  /** The editor closed with a version to look at, saved here or somewhere else. */
  const resolved = useRef(false);
  useEffect(() => {
    const last = lastPage.current;
    lastPage.current = page;
    if (mixPageKey(last) === mixPageKey(page)) {
      return;
    }
    document
      .getElementById(focusTargetId(page, last, resolved.current))
      ?.focus({ preventScroll: true });
    resolved.current = false;
  }, [page]);

  const priceOpen = page !== null && page.priceOf !== null;
  useEffect(() => {
    if (!priceOpen) {
      refreshIfUnsure();
    }
  }, [priceOpen, refreshIfUnsure]);

  const editing = page?.kind === 'new' || page?.kind === 'edit';
  useEffect(() => {
    if (!editing) {
      refreshIfSaveUnsure();
    }
  }, [editing, refreshIfSaveUnsure]);

  if (!page) {
    return (
      <MixDesignsView
        read={read}
        filter={filter}
        onFilter={onFilter}
        keptScroll={keptScroll}
      />
    );
  }

  if (page.kind !== 'detail') {
    return (
      <MixDesignEditor
        key={pageKey}
        read={read}
        page={page}
        onSave={save}
        onSaved={({ mix }) => {
          resolved.current = true;
          setDone({
            mixDesignId: mix.id,
            kind: 'news',
            news: { kind: 'saved' },
          });
          onSaved(mix.id);
        }}
        onOpenStored={(stored) => {
          resolved.current = true;
          showStored(stored);
          onCloseEditor();
        }}
        onClose={onCloseEditor}
        onAddPrice={onAddPrice}
        onClosePrice={onClosePrice}
        onSavePrice={savePrice}
      />
    );
  }

  const { id, priceOf } = page;
  const value = read.data?.value;
  const mix = value?.mixes.find((row) => row.id === id);
  // Only a material of this mix design: the address may carry any other.
  const priced = value?.lines.some(
    (line) => line.mixDesignId === id && line.materialId === priceOf,
  )
    ? value.materials.find((material) => material.id === priceOf)
    : undefined;
  return (
    <>
      <MixDesignDetail
        key={id}
        read={read}
        mixDesignId={id}
        news={
          done?.kind === 'archive'
            ? mix
              ? archiveNews(done.outcome, mix.archivedAt !== null)
              : null
            : (done?.news ?? null)
        }
        archiving={archiving}
        onArchive={(archived) => {
          if (id === null) {
            return;
          }
          void guard.run(async () => {
            setDone(null);
            setArchiving(true);
            const result = await archive(id, archived);
            setArchiving(false);
            setDone({
              mixDesignId: id,
              kind: 'archive',
              outcome: {
                archive: archived,
                error: result.ok ? null : result.error,
              },
            });
          });
        }}
        onAddPrice={(materialId) => {
          if (id !== null) {
            setDone(null);
            onAddPrice(materialId);
          }
        }}
        // The page stays until the result, and so does its way back.
        onBack={archiving ? () => undefined : onBack}
      />
      <MixPricePanel
        material={priced ?? null}
        hasPrice={
          value !== undefined &&
          priceOf !== null &&
          pricedMaterialIds(value.prices, read.today).has(priceOf)
        }
        today={read.today}
        onClose={onClosePrice}
        onSave={savePrice}
        onSaved={({ name }) => {
          if (id !== null) {
            setDone({
              mixDesignId: id,
              kind: 'news',
              news: { kind: 'priceSaved', material: name },
            });
          }
          onClosePrice();
        }}
        returnFocus={(materialId) =>
          // Its button goes away with the price.
          document.getElementById(addPriceId(materialId)) ??
          document.getElementById(MIX_DESIGN_TITLE_ID)
        }
      />
    </>
  );
}
