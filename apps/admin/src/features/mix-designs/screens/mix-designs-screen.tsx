import { createSubmitGuard } from '@cotizador/auth/submit-guard';
import { pricedMaterialIds } from '@cotizador/costs/dated-prices';
import { useEffect, useRef, useState } from 'react';

import { useLeaveForm } from '@/shared/use-leave-form';

import {
  addPriceId,
  MIX_DESIGN_TITLE_ID,
  MixDesignDetail,
} from '../components/mix-design-detail';
import { mixDesignLinkId } from '../components/mix-designs-table';
import {
  MIX_DESIGNS_TITLE_ID,
  MixDesignsView,
} from '../components/mix-designs-view';
import { MixPricePanel } from '../components/mix-price-panel';
import { useMixDesigns } from '../hooks/use-mix-designs';
import type { MixFilter } from '../logic/mix-design-address';
import {
  archiveNews,
  type ArchiveOutcome,
  type MixDesignNews,
} from '../logic/mix-design-news';

/** The mix design whose page is open. */
export interface OpenMixDesign {
  /** Null when the address has no id. */
  id: string | null;
  /** The material whose new price form is open over it. */
  priceOf: string | null;
}

/** The last thing the owner did on a mix design. */
type Done = { mixDesignId: string } & (
  | { kind: 'archive'; outcome: ArchiveOutcome }
  | { kind: 'news'; news: MixDesignNews }
);

/**
 * Mezclas: the list, or the page of one mix design with its archive, its
 * restore and the price that a material misses
 * (odd/tasks/admin-mix-designs.md, T3). Both show the same read, so the list
 * is there at once on the way back.
 */
export function MixDesignsScreen({
  companyId,
  filter,
  onFilter,
  open,
  onBack,
  onAddPrice,
  onClosePrice,
}: {
  companyId: string;
  filter: MixFilter;
  onFilter: (filter: MixFilter) => void;
  /** Null while the list shows. */
  open: OpenMixDesign | null;
  /** Undefined when the list did not open it. */
  onBack: (() => void) | undefined;
  onAddPrice: (mixDesignId: string, materialId: string) => void;
  onClosePrice: () => void;
}) {
  const { read, savePrice, refreshIfUnsure, archive } =
    useMixDesigns(companyId);
  const keptScroll = useRef(0);
  const [guard] = useState(createSubmitGuard);
  const [archiving, setArchiving] = useState(false);
  // Nothing leaves while it saves, so its result is always seen.
  useLeaveForm({ dirty: false, busy: archiving });

  const [done, setDone] = useState<Done | null>(null);
  if (done && done.mixDesignId !== open?.id) {
    setDone(null);
  }

  // The focus follows the owner: to the page that opens, and back to its row.
  const openId = open ? (open.id ?? '') : null;
  const lastOpenId = useRef(openId);
  useEffect(() => {
    const last = lastOpenId.current;
    if (openId === last) {
      return;
    }
    lastOpenId.current = openId;
    const target =
      openId === null
        ? (document.getElementById(mixDesignLinkId(last ?? '')) ??
          document.getElementById(MIX_DESIGNS_TITLE_ID))
        : document.getElementById(MIX_DESIGN_TITLE_ID);
    target?.focus({ preventScroll: true });
  }, [openId]);

  const priceOpen = open !== null && open.priceOf !== null;
  useEffect(() => {
    if (!priceOpen) {
      refreshIfUnsure();
    }
  }, [priceOpen, refreshIfUnsure]);

  if (!open) {
    return (
      <MixDesignsView
        read={read}
        filter={filter}
        onFilter={onFilter}
        keptScroll={keptScroll}
      />
    );
  }

  const { id, priceOf } = open;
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
            onAddPrice(id, materialId);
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
