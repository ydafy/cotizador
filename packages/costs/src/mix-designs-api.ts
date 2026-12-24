/**
 * The owner's mix designs calls, for both apps. They take the client as an
 * argument, so each app builds its own. The specs and the log named here are
 * the ones of odd/tasks/costs-mix-designs.md.
 * RLS decides who may do each one. A save writes the header and its lines in
 * one transaction through public.save_mix_design, which runs as the caller.
 * The current price of a material is picked on the device from the price
 * dates (dated-prices.ts), never read from
 * current_material_prices, whose current_date is UTC (L6). No cost is read or shown (S8).
 */
import type { AppSupabaseClient } from '@cotizador/auth/types';
import type { MixDesignInput } from '@cotizador/contracts/mix-designs';
import type { Database } from '@cotizador/db-types';
import { z } from 'zod';

import {
  describeMixDesignFailure,
  isMixDesignSave,
  mixDesignErrorKey,
  type MixDesignErrorKey,
  type MixDesignFailureReport,
  type MixDesignStep,
} from './mix-design-error';
import {
  MIX_DESIGN_COLUMNS,
  MIX_DESIGN_LINE_COLUMNS,
  MIX_MATERIAL_COLUMNS,
  MIX_PRICE_COLUMNS,
  parseMixDesignLineRows,
  parseMixDesignRows,
  parseMixMaterialRows,
  parseMixPriceRows,
  type MixDesign,
  type MixDesignLine,
  type MixMaterial,
  type MixMaterialPrice,
} from './mix-design-rows';
import { readAllPages } from './read-all-pages';

export type MixDesignFailure = {
  ok: false;
  error: MixDesignErrorKey;
  report?: MixDesignFailureReport;
};

const failure = (
  step: MixDesignStep,
  error: unknown,
  httpStatus?: number,
): MixDesignFailure => {
  const key = mixDesignErrorKey(step, error, httpStatus);
  // An unexpected failure, a timeout and an unclear answer are reported; the
  // rest are expected.
  return key === 'unknown' || key === 'timeout' || key === 'unclear'
    ? {
        ok: false,
        error: key,
        report: describeMixDesignFailure(step, error, httpStatus),
      }
    : { ok: false, error: key };
};

// A response with no error but data the app cannot read.
const unreadable = (
  step: MixDesignStep,
  httpStatus: number,
): MixDesignFailure => ({
  ok: false,
  error: isMixDesignSave(step) ? 'unclear' : 'unknown',
  report: { step, status: httpStatus },
});

const run = async <T>(
  step: MixDesignStep,
  call: () => Promise<T | MixDesignFailure>,
): Promise<T | MixDesignFailure> => {
  try {
    return await call();
  } catch (error) {
    return failure(step, error);
  }
};

interface SelectResponse {
  data: unknown;
  error: unknown;
  status: number;
}

/** A select's rows parsed, or the failure to show. */
const rows = <T>(
  step: MixDesignStep,
  response: SelectResponse,
  parse: (data: unknown) => T[] | null,
): T[] | MixDesignFailure => {
  if (response.error) {
    return failure(step, response.error, response.status);
  }
  return parse(response.data) ?? unreadable(step, response.status);
};

const isFailure = (value: unknown): value is MixDesignFailure =>
  !Array.isArray(value);

/**
 * The company's materials and the dates of their prices, page by page past
 * the API's row cap (read-all-pages.ts).
 */
const readMaterials = async (
  client: AppSupabaseClient,
  companyId: string,
  step: MixDesignStep,
): Promise<
  { materials: MixMaterial[]; prices: MixMaterialPrice[] } | MixDesignFailure
> => {
  const [materialsResponse, pricesResponse] = await Promise.all([
    readAllPages((from, to) =>
      client
        .from('materials')
        .select(MIX_MATERIAL_COLUMNS)
        .eq('company_id', companyId)
        .order('name')
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      client
        .from('material_prices')
        .select(MIX_PRICE_COLUMNS)
        .eq('company_id', companyId)
        .order('id')
        .range(from, to),
    ),
  ]);
  const materials = rows(step, materialsResponse, parseMixMaterialRows);
  if (isFailure(materials)) {
    return materials;
  }
  const prices = rows(step, pricesResponse, parseMixPriceRows);
  if (isFailure(prices)) {
    return prices;
  }
  return { materials, prices };
};

/** The materials and price dates a new mix design picks from. */
export const loadMixMaterials = (
  client: AppSupabaseClient,
  companyId: string,
): Promise<
  | { ok: true; materials: MixMaterial[]; prices: MixMaterialPrice[] }
  | MixDesignFailure
> =>
  run('load', async () => {
    const read = await readMaterials(client, companyId, 'load');
    return 'ok' in read ? read : { ok: true, ...read };
  });

/**
 * The company's mix designs by name, all their lines, and the materials they
 * use, page by page past the API's row cap.
 */
export const loadMixDesigns = (
  client: AppSupabaseClient,
  companyId: string,
): Promise<
  | {
      ok: true;
      mixes: MixDesign[];
      lines: MixDesignLine[];
      materials: MixMaterial[];
      prices: MixMaterialPrice[];
    }
  | MixDesignFailure
> =>
  run('load', async () => {
    const [mixesResponse, linesResponse, read] = await Promise.all([
      readAllPages((from, to) =>
        client
          .from('mix_designs')
          .select(MIX_DESIGN_COLUMNS)
          .eq('company_id', companyId)
          .order('name')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        client
          .from('mix_design_lines')
          .select(MIX_DESIGN_LINE_COLUMNS)
          .eq('company_id', companyId)
          .order('id')
          .range(from, to),
      ),
      readMaterials(client, companyId, 'load'),
    ]);
    const mixes = rows('load', mixesResponse, parseMixDesignRows);
    if (isFailure(mixes)) {
      return mixes;
    }
    const lines = rows('load', linesResponse, parseMixDesignLineRows);
    if (isFailure(lines)) {
      return lines;
    }
    if ('ok' in read) {
      return read;
    }
    return { ok: true, mixes, lines, ...read };
  });

const countSchema = z.int().nonnegative();

/**
 * How many mix designs the company has in use, counted by the server. It asks
 * for no row with `limit(0)`, not with a HEAD request: the answer to a HEAD
 * has no body, so a refusal would lose the code that names it.
 */
export const countActiveMixDesigns = (
  client: AppSupabaseClient,
  companyId: string,
): Promise<{ ok: true; count: number } | MixDesignFailure> =>
  run('load', async () => {
    const response = await client
      .from('mix_designs')
      .select('id', { count: 'exact' })
      .eq('company_id', companyId)
      .is('archived_at', null)
      .limit(0);
    if (response.error) {
      return failure('load', response.error, response.status);
    }
    // An answer without the count is a failure, never a zero.
    const count = countSchema.safeParse(response.count);
    return count.success
      ? { ok: true, count: count.data }
      : unreadable('load', response.status);
  });

/**
 * One mix design, its lines, and every material of the company to add. A
 * line always comes with its material: the form saves only the lines it
 * shows, so a line left out would be deleted. The reads run together, so a
 * line added meanwhile can name a material the first materials read missed;
 * materials are never deleted, so a second read has it. A line still without
 * its material is refused.
 */
export const loadMixDesign = (
  client: AppSupabaseClient,
  companyId: string,
  mixDesignId: string,
): Promise<
  | {
      ok: true;
      mix: MixDesign;
      lines: MixDesignLine[];
      materials: MixMaterial[];
      prices: MixMaterialPrice[];
    }
  | MixDesignFailure
> =>
  run('loadOne', async () => {
    const [mixResponse, linesResponse, read] = await Promise.all([
      client
        .from('mix_designs')
        .select(MIX_DESIGN_COLUMNS)
        .eq('company_id', companyId)
        .eq('id', mixDesignId),
      client
        .from('mix_design_lines')
        .select(MIX_DESIGN_LINE_COLUMNS)
        .eq('company_id', companyId)
        .eq('mix_design_id', mixDesignId),
      readMaterials(client, companyId, 'loadOne'),
    ]);
    const mixes = rows('loadOne', mixResponse, parseMixDesignRows);
    if (isFailure(mixes)) {
      return mixes;
    }
    const [mix] = mixes;
    // Another company's mix design and a missing one look the same under RLS.
    if (!mix) {
      return { ok: false, error: 'notFound' };
    }
    const lines = rows('loadOne', linesResponse, parseMixDesignLineRows);
    if (isFailure(lines)) {
      return lines;
    }
    if ('ok' in read) {
      return read;
    }
    const complete = lacksMaterial(lines, read.materials)
      ? await readMaterials(client, companyId, 'loadOne')
      : read;
    if ('ok' in complete) {
      return complete;
    }
    if (lacksMaterial(lines, complete.materials)) {
      return { ok: false, error: 'unknown', report: { step: 'loadOne' } };
    }
    return { ok: true, mix, lines, ...complete };
  });

const lacksMaterial = (
  lines: readonly MixDesignLine[],
  materials: readonly MixMaterial[],
): boolean => {
  const ids = new Set(materials.map((material) => material.id));
  return lines.some((line) => !ids.has(line.materialId));
};

type SaveArgs = Database['public']['Functions']['save_mix_design']['Args'];

const savedId = z.uuid();

/**
 * Creates a mix design (no id) or edits one in place, header and lines in one
 * transaction (S5). A duplicate is a create with the lines of another one. A
 * name the company already has is refused (duplicateName), also when a retry
 * repeats a create that went through.
 */
export const saveMixDesign = (
  client: AppSupabaseClient,
  companyId: string,
  mixDesignId: string | null,
  input: MixDesignInput,
): Promise<{ ok: true; id: string } | MixDesignFailure> =>
  run('save', async () => {
    const args = {
      company_id: companyId,
      mix_design_id: mixDesignId,
      name: input.name,
      strength_kg_cm2: input.strength_kg_cm2,
      slump_cm: input.slump_cm,
      max_aggregate_size_mm: input.max_aggregate_size_mm,
      lines: input.lines.map((line) => ({
        material_id: line.material_id,
        quantity_per_m3: line.quantity_per_m3,
        quantity_unit: line.quantity_unit,
      })),
    };
    const saved = await client.rpc(
      'save_mix_design',
      // The generated Args read `numeric` and `bigint` as numbers and the id
      // as required; the args keep the numbers as exact text, which Postgres
      // casts (ADR 0004), and a null id creates. Built from the parsed
      // contract above.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- numbers sent as exact text
      args as unknown as SaveArgs,
    );
    if (saved.error) {
      return failure('save', saved.error, saved.status);
    }
    const id = savedId.safeParse(saved.data);
    return id.success
      ? { ok: true, id: id.data }
      : unreadable('save', saved.status);
  });

/**
 * Archives a mix design or restores it, with a plain update (S5). The
 * database stamps the archive time (stamp_mix_design_archive), so the value
 * sent only says "archived".
 */
export const setMixDesignArchived = (
  client: AppSupabaseClient,
  companyId: string,
  mixDesignId: string,
  archived: boolean,
): Promise<{ ok: true; mix: MixDesign } | MixDesignFailure> =>
  run('archive', async () => {
    const updated = await client
      .from('mix_designs')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('company_id', companyId)
      .eq('id', mixDesignId)
      .select(MIX_DESIGN_COLUMNS);
    if (updated.error) {
      return failure('archive', updated.error, updated.status);
    }
    const mixes = parseMixDesignRows(updated.data);
    if (!mixes) {
      return unreadable('archive', updated.status);
    }
    const [mix] = mixes;
    return mix ? { ok: true, mix } : { ok: false, error: 'notFound' };
  });
