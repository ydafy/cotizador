import {
  MATERIAL_KINDS,
  PURCHASE_UNITS,
  QUANTITY_UNITS,
  type MaterialKind,
  type PurchaseUnit,
  type QuantityUnit,
} from '@cotizador/contracts/materials';
import { z } from 'zod';

import { currentPrice } from './dated-prices';

/** A material of the owner's company (S3). */
export interface Material {
  id: string;
  name: string;
  kind: MaterialKind;
  quantityUnit: QuantityUnit;
  /** Exact text for display only, such as "1550", or null. */
  densityKgPerM3: string | null;
}

/**
 * The read of the material a screen opened, or null while the last answer is
 * of another one: a route that changes in place keeps the previous answer
 * until the new read arrives, and a price must never go to that material.
 */
export const loadedMaterial = <Loaded extends { material: Material }>(
  loaded: Loaded | undefined,
  materialId: string,
): Loaded | null => (loaded?.material.id === materialId ? loaded : null);

/** One row of a material's price history (S4). */
export interface MaterialPrice {
  id: string;
  materialId: string;
  /** Integer cents the plant pays before IVA. */
  priceBeforeIvaCents: number;
  purchaseUnit: PurchaseUnit;
  /** The kg of one bag as exact text, only for a bag. */
  bagKg: string | null;
  /** The date it takes effect, YYYY-MM-DD. */
  validFrom: string;
}

/**
 * The columns the materials screens read, for `.select()`. The `numeric`
 * columns are read as text (`::text`) so they never pass through a
 * JavaScript float (ADR 0004). PostgREST keeps the column name as the key.
 */
export const MATERIAL_COLUMNS =
  'id, name, kind, quantity_unit, density_kg_per_m3::text';
export const PRICE_COLUMNS =
  'id, material_id, price_before_iva_cents, purchase_unit, bag_kg::text, valid_from';

// Text as the select casts it; a number is kept as the text of that number.
const numericText = z
  .union([z.number().refine(Number.isFinite), z.string().min(1)])
  .transform(String);

const materialRow = z
  .object({
    id: z.uuid(),
    name: z.string().min(1),
    kind: z.enum(MATERIAL_KINDS),
    quantity_unit: z.enum(QUANTITY_UNITS),
    density_kg_per_m3: numericText.nullable(),
  })
  .transform((row): Material => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    quantityUnit: row.quantity_unit,
    densityKgPerM3: row.density_kg_per_m3,
  }));

const priceRow = z
  .object({
    id: z.uuid(),
    material_id: z.uuid(),
    price_before_iva_cents: z.int().nonnegative(),
    purchase_unit: z.enum(PURCHASE_UNITS),
    bag_kg: numericText.nullable(),
    valid_from: z.iso.date(),
  })
  .transform((row): MaterialPrice => ({
    id: row.id,
    materialId: row.material_id,
    priceBeforeIvaCents: row.price_before_iva_cents,
    purchaseUnit: row.purchase_unit,
    bagKg: row.bag_kg,
    validFrom: row.valid_from,
  }));

/** The materials in a select response, or null when it is not a list of them. */
export const parseMaterialRows = (data: unknown): Material[] | null => {
  const parsed = z.array(materialRow).safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** One material, as an insert returns it, or null. */
export const parseMaterialRow = (data: unknown): Material | null => {
  const parsed = materialRow.safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** The prices in a select response, or null when it is not a list of them. */
export const parsePriceRows = (data: unknown): MaterialPrice[] | null => {
  const parsed = z.array(priceRow).safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** One price, as an insert returns it, or null. */
export const parsePriceRow = (data: unknown): MaterialPrice | null => {
  const parsed = priceRow.safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** The prices of each material, in the given order, by material id. */
export const pricesByMaterial = (
  prices: readonly MaterialPrice[],
): Map<string, MaterialPrice[]> => {
  const byMaterial = new Map<string, MaterialPrice[]>();
  for (const price of prices) {
    const list = byMaterial.get(price.materialId) ?? [];
    list.push(price);
    byMaterial.set(price.materialId, list);
  }
  return byMaterial;
};

/** A row of the materials list: the material and its current price, if any. */
export interface MaterialListItem {
  material: Material;
  current: MaterialPrice | null;
}

/**
 * Each material, in the given order, with its current price as of `today`
 * (the device's local date): a material without one shows "Sin precio".
 */
export const materialListItems = (
  materials: readonly Material[],
  prices: readonly MaterialPrice[],
  today: string,
): MaterialListItem[] => {
  const byMaterial = pricesByMaterial(prices);
  return materials.map((material) => ({
    material,
    current: currentPrice(byMaterial.get(material.id) ?? [], today),
  }));
};
