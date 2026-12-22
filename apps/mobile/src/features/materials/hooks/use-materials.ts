import type {
  NewMaterialInput,
  NewMaterialPriceInput,
} from '@cotizador/contracts/materials';
import { useCallback } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useFocusedRead } from '@/shared/use-focused-read';

import {
  addMaterial,
  addMaterialPrice,
  loadMaterial,
  loadMaterials,
  type MaterialFailure,
} from '@cotizador/costs/materials-api';
import { reportMaterialsFailure } from '../lib/report-materials-failure';

/** The company's materials and all their prices, read on focus. */
export function useMaterials(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMaterials(client, companyId),
    [client, companyId],
  );
  return useFocusedRead(read, reportMaterialsFailure);
}

/** One material and its prices, read on focus. */
export function useMaterial(companyId: string, materialId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMaterial(client, companyId, materialId),
    [client, companyId, materialId],
  );
  return useFocusedRead(read, reportMaterialsFailure);
}

const reported = <T extends { ok: true } | MaterialFailure>(result: T): T => {
  if (!result.ok) {
    reportMaterialsFailure(result.report);
  }
  return result;
};

/**
 * Adding a material and a price for the owner's company. An unexpected
 * failure is reported; the caller shows the message.
 */
export function useMaterialActions(companyId: string) {
  const client = useSupabase();
  return {
    addMaterial: async (input: NewMaterialInput) =>
      reported(await addMaterial(client, companyId, input)),
    addPrice: async (input: NewMaterialPriceInput) =>
      reported(await addMaterialPrice(client, companyId, input)),
  };
}
