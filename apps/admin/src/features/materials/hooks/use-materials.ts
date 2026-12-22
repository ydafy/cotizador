import type { NewMaterialInput } from '@cotizador/costs/material-form';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import { loadMaterials } from '@cotizador/costs/materials-api';
import type { NewMaterialPriceInput } from '@cotizador/costs/price-form';
import { materialNameKey } from '@cotizador/costs/unanswered-save';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead } from '@/shared/use-live-read';

import { reportMaterialsFailure } from '@/shared/materials/report-materials-failure';
import {
  mayHaveSaved,
  saveMaterial,
  savePrice,
  type SaveResult,
} from '../lib/save-materials';
import { withSavedRows, type MaterialRows } from '../logic/saved-rows';

/**
 * The company's materials and all their prices, read again when the tab is
 * shown, and the saves of a new one. A saved row shows at once and stays
 * while the list is read again.
 */
export function useMaterials(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMaterials(client, companyId),
    [client, companyId],
  );
  const live = useLiveRead(read, reportMaterialsFailure);
  const { data, retry } = live;
  const [saved, setSaved] = useState<MaterialRows>({
    materials: [],
    prices: [],
  });
  const withSaved = useMemo(
    () => data && { ...data, value: withSavedRows(data.value, saved) },
    [data, saved],
  );

  // The saves that ended with no answer, by what the database keeps unique. A
  // later refusal of the same one can be about the row that did arrive (S8).
  const unanswered = useRef(new Set<string>());
  const unsure = useRef(false);

  const settled = <Row>(key: string, result: SaveResult<Row>) => {
    if (result.ok) {
      unanswered.current.delete(key);
      // The rest of the list may have changed on the phone meanwhile.
      retry();
      return;
    }
    if (mayHaveSaved(result.error)) {
      unanswered.current.add(key);
    } else {
      // Refused: often by a row this list does not have yet.
      retry();
    }
    unsure.current = result.error === 'unconfirmed';
  };
  const context = { client, companyId, report: reportMaterialsFailure };

  return {
    read: { ...live, data: withSaved },
    savePrice: async (
      input: NewMaterialPriceInput,
    ): Promise<SaveResult<MaterialPrice>> => {
      const key = `price ${input.material_id} ${input.valid_from}`;
      const result = await savePrice(
        context,
        input,
        unanswered.current.has(key),
      );
      if (result.ok) {
        setSaved((rows) => ({ ...rows, prices: [...rows.prices, result.row] }));
      }
      settled(key, result);
      return result;
    },
    saveMaterial: async (
      input: NewMaterialInput,
    ): Promise<SaveResult<Material>> => {
      const key = `material ${materialNameKey(input.name)}`;
      const result = await saveMaterial(
        context,
        input,
        unanswered.current.has(key),
      );
      if (result.ok) {
        setSaved((rows) => ({
          ...rows,
          materials: [...rows.materials, result.row],
        }));
      }
      settled(key, result);
      return result;
    },
    /** Reads again when nobody knows whether the last save arrived. */
    refreshIfUnsure: useCallback(() => {
      if (unsure.current) {
        unsure.current = false;
        retry();
      }
    }, [retry]),
  };
}
