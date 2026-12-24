/**
 * The owner's materials calls, for both apps. They take the client as an
 * argument, so each app builds its own. RLS decides who may do each one; the
 * app sends only the columns the grants allow. The current price is picked on
 * the device from the price rows (dated-prices.ts), never read from
 * current_material_prices, whose current_date is UTC
 * (odd/tasks/costs-mix-designs.md, L6).
 */
import type { AppSupabaseClient } from '@cotizador/auth/types';
import type {
  NewMaterialInput,
  NewMaterialPriceInput,
} from '@cotizador/contracts/materials';
import type { Database } from '@cotizador/db-types';

import {
  describeMaterialFailure,
  isMaterialSave,
  materialErrorKey,
  type MaterialErrorKey,
  type MaterialFailureReport,
  type MaterialStep,
} from './material-error';
import {
  MATERIAL_COLUMNS,
  PRICE_COLUMNS,
  parseMaterialRow,
  parseMaterialRows,
  parsePriceRow,
  parsePriceRows,
  type Material,
  type MaterialPrice,
} from './material-rows';
import { readAllPages } from './read-all-pages';

export type MaterialFailure = {
  ok: false;
  error: MaterialErrorKey;
  report?: MaterialFailureReport;
};

const failure = (
  step: MaterialStep,
  error: unknown,
  httpStatus?: number,
): MaterialFailure => {
  const key = materialErrorKey(step, error, httpStatus);
  // An unexpected failure, a timeout and an unclear answer are reported; the
  // rest are expected.
  return key === 'unknown' || key === 'timeout' || key === 'unclear'
    ? {
        ok: false,
        error: key,
        report: describeMaterialFailure(step, error, httpStatus),
      }
    : { ok: false, error: key };
};

// A response with no error but rows the app cannot read.
const unreadable = (
  step: MaterialStep,
  httpStatus: number,
): MaterialFailure => ({
  ok: false,
  error: isMaterialSave(step) ? 'unclear' : 'unknown',
  report: { step, status: httpStatus },
});

const run = async <T>(
  step: MaterialStep,
  call: () => Promise<T | MaterialFailure>,
): Promise<T | MaterialFailure> => {
  try {
    return await call();
  } catch (error) {
    return failure(step, error);
  }
};

/**
 * The company's materials by name and all their prices, newest first, page by
 * page past the API's row cap (read-all-pages.ts).
 */
export const loadMaterials = (
  client: AppSupabaseClient,
  companyId: string,
): Promise<
  { ok: true; materials: Material[]; prices: MaterialPrice[] } | MaterialFailure
> =>
  run('load', async () => {
    const [materialsResponse, pricesResponse] = await Promise.all([
      readAllPages((from, to) =>
        client
          .from('materials')
          .select(MATERIAL_COLUMNS)
          .eq('company_id', companyId)
          .order('name')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        client
          .from('material_prices')
          .select(PRICE_COLUMNS)
          .eq('company_id', companyId)
          .order('valid_from', { ascending: false })
          .order('id')
          .range(from, to),
      ),
    ]);
    if (materialsResponse.error) {
      return failure('load', materialsResponse.error, materialsResponse.status);
    }
    if (pricesResponse.error) {
      return failure('load', pricesResponse.error, pricesResponse.status);
    }
    const materials = parseMaterialRows(materialsResponse.data);
    if (!materials) {
      return unreadable('load', materialsResponse.status);
    }
    const prices = parsePriceRows(pricesResponse.data);
    if (!prices) {
      return unreadable('load', pricesResponse.status);
    }
    return { ok: true, materials, prices };
  });

/**
 * One material of the company and its prices, newest first, page by page past
 * the API's row cap.
 */
export const loadMaterial = (
  client: AppSupabaseClient,
  companyId: string,
  materialId: string,
): Promise<
  { ok: true; material: Material; prices: MaterialPrice[] } | MaterialFailure
> =>
  run('loadOne', async () => {
    const [materialResponse, pricesResponse] = await Promise.all([
      client
        .from('materials')
        .select(MATERIAL_COLUMNS)
        .eq('company_id', companyId)
        .eq('id', materialId),
      readAllPages((from, to) =>
        client
          .from('material_prices')
          .select(PRICE_COLUMNS)
          .eq('company_id', companyId)
          .eq('material_id', materialId)
          .order('valid_from', { ascending: false })
          .order('id')
          .range(from, to),
      ),
    ]);
    if (materialResponse.error) {
      return failure(
        'loadOne',
        materialResponse.error,
        materialResponse.status,
      );
    }
    if (pricesResponse.error) {
      return failure('loadOne', pricesResponse.error, pricesResponse.status);
    }
    const materials = parseMaterialRows(materialResponse.data);
    if (!materials) {
      return unreadable('loadOne', materialResponse.status);
    }
    const [material] = materials;
    // Another company's material and a missing one look the same under RLS.
    if (!material) {
      return { ok: false, error: 'notFound' };
    }
    const prices = parsePriceRows(pricesResponse.data);
    if (!prices) {
      return unreadable('loadOne', pricesResponse.status);
    }
    return { ok: true, material, prices };
  });

type MaterialInsert = Database['public']['Tables']['materials']['Insert'];
type PriceInsert = Database['public']['Tables']['material_prices']['Insert'];

/**
 * Adds a material. A name the company already has is refused by the database
 * (duplicateName), also when a retry repeats an insert that went through.
 */
export const addMaterial = (
  client: AppSupabaseClient,
  companyId: string,
  input: NewMaterialInput,
): Promise<{ ok: true; material: Material } | MaterialFailure> =>
  run('addMaterial', async () => {
    const body = {
      company_id: companyId,
      name: input.name,
      kind: input.kind,
      quantity_unit: input.quantity_unit,
      density_kg_per_m3: input.density_kg_per_m3,
    };
    const inserted = await client
      .from('materials')
      // The generated types read `numeric` as a number; the contract keeps
      // the density as exact text, which PostgREST casts to numeric (ADR 0004).
      // The body was built from the parsed contract above.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- numeric sent as exact text
      .insert(body as unknown as MaterialInsert)
      .select(MATERIAL_COLUMNS)
      .single();
    if (inserted.error) {
      return failure('addMaterial', inserted.error, inserted.status);
    }
    const material = parseMaterialRow(inserted.data);
    return material
      ? { ok: true, material }
      : unreadable('addMaterial', inserted.status);
  });

/**
 * Appends a price to a material's history (S4). A second price for the same
 * material and day is refused by the database (duplicateDate), also when a
 * retry repeats an insert that went through. Postgres stamps created_by.
 */
export const addMaterialPrice = (
  client: AppSupabaseClient,
  companyId: string,
  input: NewMaterialPriceInput,
): Promise<{ ok: true; price: MaterialPrice } | MaterialFailure> =>
  run('addPrice', async () => {
    const body = {
      company_id: companyId,
      material_id: input.material_id,
      price_before_iva_cents: input.price_before_iva_cents,
      purchase_unit: input.purchase_unit,
      bag_kg: input.bag_kg,
      valid_from: input.valid_from,
    };
    const inserted = await client
      .from('material_prices')
      // The generated Insert type asks for created_by, which no client may
      // send (a trigger stamps it), and reads bag_kg as a number; the body
      // keeps the bag kg as exact text (ADR 0004). The body was built from
      // the parsed contract above.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- created_by is stamped by Postgres
      .insert(body as unknown as PriceInsert)
      .select(PRICE_COLUMNS)
      .single();
    if (inserted.error) {
      return failure('addPrice', inserted.error, inserted.status);
    }
    const price = parsePriceRow(inserted.data);
    return price
      ? { ok: true, price }
      : unreadable('addPrice', inserted.status);
  });
