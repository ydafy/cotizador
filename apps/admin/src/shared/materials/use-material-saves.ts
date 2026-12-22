import type { NewMaterialInput } from '@cotizador/costs/material-form';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import type { NewMaterialPriceInput } from '@cotizador/costs/price-form';
import { materialNameKey } from '@cotizador/costs/unanswered-save';
import { useCallback, useRef, useState } from 'react';

import { useSupabase } from '../supabase/supabase-context';
import { reportMaterialsFailure } from './report-materials-failure';
import {
  mayHaveSaved,
  saveMaterial,
  savePrice,
  type SaveResult,
} from './save-materials';
import type { MaterialRows } from './saved-rows';

/**
 * The saves of a new material and of a new price from any page of the panel.
 * `saved` holds their rows, for the page to show at once while its read, which
 * `retry` runs again, is on its way.
 */
export function useMaterialSaves(companyId: string, retry: () => void) {
  const client = useSupabase();
  const [saved, setSaved] = useState<MaterialRows>({
    materials: [],
    prices: [],
  });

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
    saved,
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
