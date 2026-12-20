import {
  MATERIAL_KINDS,
  QUANTITY_UNITS,
  type MaterialKind,
  type QuantityUnit,
} from '@cotizador/contracts/materials';
import { z } from 'zod';

import { currentPrice } from '@/shared/dated-prices';
import { sortedCopy } from '@/shared/sorted-copy';

/** A mix design header (S5). Its numbers are exact text, as Postgres stores them. */
export interface MixDesign {
  id: string;
  name: string;
  strengthKgCm2: string;
  slumpCm: string;
  maxAggregateSizeMm: string;
  /** When the owner archived it, or null while it is in use. */
  archivedAt: string | null;
}

/**
 * The read of the mix design a screen opened, or null while the last answer is
 * of another one: a route that changes in place keeps the previous answer
 * until the new read arrives, and a save must never mix one's id with
 * another's name and lines.
 */
export const loadedMixDesign = <Loaded extends { mix: MixDesign }>(
  loaded: Loaded | undefined,
  mixDesignId: string,
): Loaded | null => (loaded?.mix.id === mixDesignId ? loaded : null);

/** One material of a mix design and its quantity per m³, in the material's unit. */
export interface MixDesignLine {
  id: string;
  mixDesignId: string;
  materialId: string;
  quantityPerM3: string;
}

/** What a mix design shows of a material: its name, kind and unit. */
export interface MixMaterial {
  id: string;
  name: string;
  kind: MaterialKind;
  quantityUnit: QuantityUnit;
}

/** The date a material's price takes effect, enough to tell whether it has one today. */
export interface MixMaterialPrice {
  materialId: string;
  validFrom: string;
}

// The numbers are read as text (`::text`) so they never pass through a
// JavaScript float (ADR 0004). PostgREST keeps the column name as the key.
export const MIX_DESIGN_COLUMNS =
  'id, name, strength_kg_cm2::text, slump_cm::text, max_aggregate_size_mm::text, archived_at';
export const MIX_DESIGN_LINE_COLUMNS =
  'id, mix_design_id, material_id, quantity_per_m3::text';
export const MIX_MATERIAL_COLUMNS = 'id, name, kind, quantity_unit';
export const MIX_PRICE_COLUMNS = 'material_id, valid_from';

// Text as the select casts it; a number is kept as the text of that number.
const numericText = z
  .union([z.number().refine(Number.isFinite), z.string().min(1)])
  .transform(String);

const mixDesignRow = z
  .object({
    id: z.uuid(),
    name: z.string().min(1),
    strength_kg_cm2: numericText,
    slump_cm: numericText,
    max_aggregate_size_mm: numericText,
    archived_at: z.string().nullable(),
  })
  .transform((row): MixDesign => ({
    id: row.id,
    name: row.name,
    strengthKgCm2: row.strength_kg_cm2,
    slumpCm: row.slump_cm,
    maxAggregateSizeMm: row.max_aggregate_size_mm,
    archivedAt: row.archived_at,
  }));

const lineRow = z
  .object({
    id: z.uuid(),
    mix_design_id: z.uuid(),
    material_id: z.uuid(),
    quantity_per_m3: numericText,
  })
  .transform((row): MixDesignLine => ({
    id: row.id,
    mixDesignId: row.mix_design_id,
    materialId: row.material_id,
    quantityPerM3: row.quantity_per_m3,
  }));

const materialRow = z
  .object({
    id: z.uuid(),
    name: z.string().min(1),
    kind: z.enum(MATERIAL_KINDS),
    quantity_unit: z.enum(QUANTITY_UNITS),
  })
  .transform((row): MixMaterial => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    quantityUnit: row.quantity_unit,
  }));

const priceRow = z
  .object({ material_id: z.uuid(), valid_from: z.iso.date() })
  .transform((row): MixMaterialPrice => ({
    materialId: row.material_id,
    validFrom: row.valid_from,
  }));

const parseList =
  <T>(schema: z.ZodType<T>) =>
  (data: unknown): T[] | null => {
    const parsed = z.array(schema).safeParse(data);
    return parsed.success ? parsed.data : null;
  };

/** The rows of each select, or null when they are not what the app reads. */
export const parseMixDesignRows = parseList(mixDesignRow);
export const parseMixDesignLineRows = parseList(lineRow);
export const parseMixMaterialRows = parseList(materialRow);
export const parseMixPriceRows = parseList(priceRow);

/** One mix design, as an update returns it, or null. */
export const parseMixDesignRow = (data: unknown): MixDesign | null => {
  const parsed = mixDesignRow.safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** The materials with a price on or before `today` (the device's local date). */
export const pricedMaterialIds = (
  prices: readonly MixMaterialPrice[],
  today: string,
): Set<string> => {
  const byMaterial = new Map<string, MixMaterialPrice[]>();
  for (const price of prices) {
    const list = byMaterial.get(price.materialId) ?? [];
    list.push(price);
    byMaterial.set(price.materialId, list);
  }
  const priced = new Set<string>();
  for (const [materialId, list] of byMaterial) {
    if (currentPrice(list, today)) {
      priced.add(materialId);
    }
  }
  return priced;
};

const KIND_ORDER = new Map<MaterialKind, number>(
  MATERIAL_KINDS.map((kind, index) => [kind, index]),
);

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'es-MX');

/** A line of a recipe with its material and whether it has a price today. */
export interface MixDesignLineItem {
  line: MixDesignLine;
  material: MixMaterial;
  /** False shows "Sin precio" and offers the price form (S12). */
  hasPrice: boolean;
}

/**
 * A recipe's lines in the order a mix sheet lists them: cement, aggregates,
 * water, admixtures, then by name. `today` is the device's local date (S4).
 */
export const mixDesignLines = (
  lines: readonly MixDesignLine[],
  materials: readonly MixMaterial[],
  prices: readonly MixMaterialPrice[],
  today: string,
): MixDesignLineItem[] => {
  const materialsById = new Map(materials.map((m) => [m.id, m]));
  const priced = pricedMaterialIds(prices, today);
  const items = lines.flatMap((line) => {
    const material = materialsById.get(line.materialId);
    return material
      ? [{ line, material, hasPrice: priced.has(material.id) }]
      : [];
  });
  return sortedCopy(
    items,
    (a, b) =>
      (KIND_ORDER.get(a.material.kind) ?? 0) -
        (KIND_ORDER.get(b.material.kind) ?? 0) ||
      byName(a.material, b.material),
  );
};

/** A row of the mix designs list. No cost: it waits for the partners (S8). */
export interface MixDesignListItem {
  mix: MixDesign;
  lineCount: number;
  /** Lines whose material has no current price. */
  missingPrices: number;
}

/** The mix designs in the given order, active ones apart from archived ones. */
export const mixDesignListItems = (
  mixes: readonly MixDesign[],
  lines: readonly MixDesignLine[],
  materials: readonly MixMaterial[],
  prices: readonly MixMaterialPrice[],
  today: string,
): { active: MixDesignListItem[]; archived: MixDesignListItem[] } => {
  const items = mixes.map((mix): MixDesignListItem => {
    const recipe = mixDesignLines(
      lines.filter((line) => line.mixDesignId === mix.id),
      materials,
      prices,
      today,
    );
    return {
      mix,
      lineCount: recipe.length,
      missingPrices: recipe.filter((item) => !item.hasPrice).length,
    };
  });
  return {
    active: items.filter((item) => item.mix.archivedAt === null),
    archived: items.filter((item) => item.mix.archivedAt !== null),
  };
};

/** The materials a recipe can still add (one line per material, S5), by name. */
export const availableMaterials = (
  materials: readonly MixMaterial[],
  chosenIds: readonly string[],
): MixMaterial[] => {
  const chosen = new Set(chosenIds);
  return sortedCopy(
    materials.filter((m) => !chosen.has(m.id)),
    byName,
  );
};
