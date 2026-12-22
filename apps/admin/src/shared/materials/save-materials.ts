/**
 * The panel's saves of a material and of a price (S7, S8). Each one is one
 * plain insert. When it ends with no answer, the rows are read again before
 * anything is told: the insert may have reached the server.
 */
import type { AppSupabaseClient } from '@cotizador/auth/types';
import type {
  MaterialErrorKey,
  MaterialFailureReport,
} from '@cotizador/costs/material-error';
import type { NewMaterialInput } from '@cotizador/costs/material-form';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import {
  addMaterial,
  addMaterialPrice,
  loadMaterial,
  loadMaterials,
  type MaterialFailure,
} from '@cotizador/costs/materials-api';
import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import type { NewMaterialPriceInput } from '@cotizador/costs/price-form';
import {
  unansweredMaterialSave,
  unansweredPriceSave,
  type UnansweredSave,
} from '@cotizador/costs/unanswered-save';

/** `unconfirmed`: neither the insert nor the read after it had an answer. */
export type SaveError = MaterialErrorKey | 'unconfirmed';

export type SaveResult<Row> =
  { ok: true; row: Row } | { ok: false; error: SaveError };

export interface SaveContext {
  client: AppSupabaseClient;
  companyId: string;
  report: (report: MaterialFailureReport | undefined) => void;
}

/** Whether a save that ended like this can still be on the server, or reach it. */
export const mayHaveSaved = (error: SaveError | MixDesignErrorKey): boolean =>
  error === 'network' || error === 'timeout' || error === 'unconfirmed';

const settle = async <Row>(
  { error }: MaterialFailure,
  {
    duplicate,
    mayBeOwn,
    readBack,
  }: {
    /** The refusal of a row whose place is taken. */
    duplicate: MaterialErrorKey;
    /** An earlier attempt had no answer, so the row in its place can be that one. */
    mayBeOwn: boolean;
    readBack: () => Promise<UnansweredSave<Row>>;
  },
): Promise<SaveResult<Row>> => {
  if (!mayHaveSaved(error) && !(error === duplicate && mayBeOwn)) {
    return { ok: false, error };
  }
  const found = await readBack();
  switch (found.kind) {
    case 'saved':
      return { ok: true, row: found.row };
    case 'taken':
      return { ok: false, error: duplicate };
    case 'notSaved':
      return { ok: false, error };
    case 'unknown':
      return { ok: false, error: 'unconfirmed' };
    default: {
      const unhandled: never = found;
      return unhandled;
    }
  }
};

/** `mayBeOwn`: an earlier attempt to save a price of that material and day had no answer. */
export const savePrice = async (
  { client, companyId, report }: SaveContext,
  input: NewMaterialPriceInput,
  mayBeOwn: boolean,
): Promise<SaveResult<MaterialPrice>> => {
  const inserted = await addMaterialPrice(client, companyId, input);
  if (inserted.ok) {
    return { ok: true, row: inserted.price };
  }
  report(inserted.report);
  return settle(inserted, {
    duplicate: 'duplicateDate',
    mayBeOwn,
    readBack: async () => {
      const read = await loadMaterial(client, companyId, input.material_id);
      if (!read.ok) {
        report(read.report);
      }
      return unansweredPriceSave(input, read.ok ? read.prices : null);
    },
  });
};

/** `mayBeOwn`: an earlier attempt to save a material with that name had no answer. */
export const saveMaterial = async (
  { client, companyId, report }: SaveContext,
  input: NewMaterialInput,
  mayBeOwn: boolean,
): Promise<SaveResult<Material>> => {
  const inserted = await addMaterial(client, companyId, input);
  if (inserted.ok) {
    return { ok: true, row: inserted.material };
  }
  report(inserted.report);
  return settle(inserted, {
    duplicate: 'duplicateName',
    mayBeOwn,
    readBack: async () => {
      const read = await loadMaterials(client, companyId);
      if (!read.ok) {
        report(read.report);
      }
      return unansweredMaterialSave(input, read.ok ? read.materials : null);
    },
  });
};
