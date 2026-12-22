/**
 * What happened to a save that ended with no answer: a connection error or a
 * timeout may come after the row reached the server
 * (odd/tasks/admin-costs-screens.md, S8). The app reads the rows again, and
 * these functions compare them with what it sent. They only decide; the app
 * makes the calls.
 */
import type {
  NewMaterialInput,
  NewMaterialPriceInput,
} from '@cotizador/contracts/materials';
import type { MixDesignInput } from '@cotizador/contracts/mix-designs';

import { sameDecimalText } from './amounts';
import type { Material, MaterialPrice } from './material-rows';
import type { MixDesign, MixDesignLine } from './mix-design-rows';
import {
  sameMixDesign,
  sentMixDesign,
  type MixDesignVersion,
} from './mix-design-version';
import { comparablePrices } from './price-change';

export type UnansweredSave<Row> =
  /** The row is there exactly as it was sent. */
  | { kind: 'saved'; row: Row }
  /** Another row has its place: the database would refuse this one. */
  | { kind: 'taken' }
  /** Nothing is there. The request can still arrive after this read. */
  | { kind: 'notSaved' }
  /** The read failed too. */
  | { kind: 'unknown' };

const decide = <Row>(
  row: Row | undefined,
  same: (row: Row) => boolean,
): UnansweredSave<Row> => {
  if (row === undefined) {
    return { kind: 'notSaved' };
  }
  return same(row) ? { kind: 'saved', row } : { kind: 'taken' };
};

/** `prices` are the material's prices read after the save, or null when that read failed. */
export const unansweredPriceSave = (
  sent: NewMaterialPriceInput,
  prices: readonly MaterialPrice[] | null,
): UnansweredSave<MaterialPrice> =>
  prices === null
    ? { kind: 'unknown' }
    : decide(
        prices.find(
          ({ materialId, validFrom }) =>
            materialId === sent.material_id && validFrom === sent.valid_from,
        ),
        (price) =>
          price.priceBeforeIvaCents === sent.price_before_iva_cents &&
          comparablePrices(price, {
            purchaseUnit: sent.purchase_unit,
            bagKg: sent.bag_kg,
          }),
      );

/**
 * Two names the database takes as the same one: it ignores the case and the
 * outer spaces (supabase/schemas/30_costs_mix_designs.sql).
 */
export const materialNameKey = (name: string): string =>
  name.trim().toLowerCase();

const sameDensity = (a: string | null, b: string | null): boolean =>
  a === null || b === null ? a === b : sameDecimalText(a, b);

/** `materials` are the company's materials read after the save, or null when that read failed. */
export const unansweredMaterialSave = (
  sent: NewMaterialInput,
  materials: readonly Material[] | null,
): UnansweredSave<Material> =>
  materials === null
    ? { kind: 'unknown' }
    : decide(
        materials.find(
          ({ name }) => materialNameKey(name) === materialNameKey(sent.name),
        ),
        (material) =>
          material.name === sent.name &&
          material.kind === sent.kind &&
          material.quantityUnit === sent.quantity_unit &&
          sameDensity(material.densityKgPerM3, sent.density_kg_per_m3),
      );

/**
 * An archive (`archived`) or a restore. `mix` is the mix design read after it,
 * or null when that read failed. No other row can have its place, and to
 * archive an archived one changes nothing, so only its state matters
 * (odd/tasks/admin-mix-designs.md, S8).
 */
export const unansweredArchive = (
  archived: boolean,
  mix: MixDesign | null,
): UnansweredSave<MixDesign> => {
  if (mix === null) {
    return { kind: 'unknown' };
  }
  return (mix.archivedAt !== null) === archived
    ? { kind: 'saved', row: mix }
    : { kind: 'notSaved' };
};

/**
 * A new mix design (no `mixDesignId`) or an edit of one. `stored` are the mix
 * designs read after it with their lines, or null when that read failed. A new
 * one is found by its name, which is unique: with the same content it is ours,
 * and with another the name belongs to a different one. Nothing else can have
 * the place of an edit, so one that is not stored as sent is not saved
 * (odd/tasks/admin-mix-designs.md, S6).
 */
export const unansweredMixDesignSave = (
  sent: MixDesignInput,
  mixDesignId: string | null,
  stored: {
    mixes: readonly MixDesign[];
    lines: readonly MixDesignLine[];
  } | null,
): UnansweredSave<MixDesignVersion> => {
  if (stored === null) {
    return { kind: 'unknown' };
  }
  const mix = stored.mixes.find(({ id, name }) =>
    mixDesignId === null
      ? materialNameKey(name) === materialNameKey(sent.name)
      : id === mixDesignId,
  );
  if (!mix) {
    return { kind: 'notSaved' };
  }
  const row: MixDesignVersion = {
    mix,
    lines: stored.lines.filter((line) => line.mixDesignId === mix.id),
  };
  // A new one is never archived.
  const archivedAt = mixDesignId === null ? null : mix.archivedAt;
  if (sameMixDesign(row, sentMixDesign({ id: mix.id, archivedAt }, sent))) {
    return { kind: 'saved', row };
  }
  return { kind: mixDesignId === null ? 'taken' : 'notSaved' };
};
