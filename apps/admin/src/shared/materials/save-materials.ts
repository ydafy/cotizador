/**
 * The panel's saves of a material and of a price (S7, S8). Each one is one
 * plain insert. When it ends with no answer, or with one that does not say
 * whether it was saved, the rows are read again before anything is told: the
 * insert may have reached the server.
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
} from '@cotizador/costs/materials-api';
import type { NewMaterialPriceInput } from '@cotizador/costs/price-form';
import {
  unansweredMaterialSave,
  unansweredPriceSave,
  type UnansweredSave,
} from '@cotizador/costs/unanswered-save';

/** `unconfirmed`: neither the insert nor the read after it had an answer. */
export type SaveError = MaterialErrorKey | 'unconfirmed';

export type SaveResult<Row, ErrorKey = SaveError> =
  { ok: true; row: Row } | { ok: false; error: ErrorKey };

export interface SaveContext {
  client: AppSupabaseClient;
  companyId: string;
  report: (report: MaterialFailureReport | undefined) => void;
}

/** Whether a save that ended like this can still be on the server, or reach it. */
export const mayHaveSaved = (error: string): boolean =>
  error === 'network' ||
  error === 'timeout' ||
  error === 'unclear' ||
  error === 'unconfirmed';

/**
 * How a save that failed with `error` ended. When it can be on the server the
 * rows are read back first. Any save of the panel that can be refused as a
 * duplicate goes through here.
 */
export const settleSave = async <Row, ErrorKey extends string>(
  error: ErrorKey,
  {
    duplicate,
    mayBeOwn,
    readBack,
  }: {
    /** The refusal of a row whose place is taken. */
    duplicate: ErrorKey;
    /** An earlier attempt had no answer, so the row in its place can be that one. */
    mayBeOwn: boolean;
    readBack: () => Promise<UnansweredSave<Row>>;
  },
): Promise<SaveResult<Row, ErrorKey | 'unconfirmed'>> => {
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
  return settleSave(inserted.error, {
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
  return settleSave(inserted.error, {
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
