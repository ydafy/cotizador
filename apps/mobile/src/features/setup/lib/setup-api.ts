/**
 * What the setup reads (S12): the company's materials, the dates of their
 * prices, its mix designs, and which material each one uses, for the home's
 * pending items (S5). It takes the client as an argument and imports
 * nothing from React Native, so Bun tests run it. RLS decides who may read
 * (S2). The current price is picked on the device from the dates
 * (@cotizador/costs/dated-prices), never read from current_material_prices,
 * whose current_date is UTC (L6). No amount or cost is read (S8).
 */
import { readAllPages } from '@/shared/supabase/read-all-pages';
import type { AppSupabaseClient } from '@/shared/supabase/types';

import {
  describeSetupFailure,
  setupErrorKey,
  type SetupErrorKey,
  type SetupFailureReport,
} from '../logic/setup-error';
import type { PendingFacts } from '../logic/setup-progress';
import {
  SETUP_LINE_COLUMNS,
  SETUP_MATERIAL_COLUMNS,
  SETUP_MIX_DESIGN_COLUMNS,
  SETUP_PRICE_COLUMNS,
  parseSetupLineRows,
  parseSetupMaterialRows,
  parseSetupMixDesignRows,
  parseSetupPriceRows,
} from '../logic/setup-rows';

export type SetupFailure = {
  ok: false;
  error: SetupErrorKey;
  report?: SetupFailureReport;
};

const failure = (error: unknown, httpStatus?: number): SetupFailure => {
  const key = setupErrorKey(error, httpStatus);
  // An unexpected failure and a timeout are reported; the rest are expected.
  return key === 'unknown' || key === 'timeout'
    ? { ok: false, error: key, report: describeSetupFailure(error, httpStatus) }
    : { ok: false, error: key };
};

interface SelectResponse {
  data: unknown;
  error: unknown;
  status: number;
}

/** A select's rows parsed, or the failure to show. */
const rows = <T>(
  response: SelectResponse,
  parse: (data: unknown) => T[] | null,
): T[] | SetupFailure => {
  if (response.error) {
    return failure(response.error, response.status);
  }
  return (
    parse(response.data) ?? {
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: response.status },
    }
  );
};

const isFailure = (value: unknown): value is SetupFailure =>
  !Array.isArray(value);

/**
 * The company's materials, price dates, mix designs and recipe lines, for the
 * step, the summary and the pending items, page by page past the API's row cap.
 */
export const loadSetupFacts = async (
  client: AppSupabaseClient,
  companyId: string,
): Promise<{ ok: true; facts: PendingFacts } | SetupFailure> => {
  try {
    const [materialsResponse, pricesResponse, mixesResponse, linesResponse] =
      await Promise.all([
        readAllPages((from, to) =>
          client
            .from('materials')
            .select(SETUP_MATERIAL_COLUMNS)
            .eq('company_id', companyId)
            .order('id')
            .range(from, to),
        ),
        readAllPages((from, to) =>
          client
            .from('material_prices')
            .select(SETUP_PRICE_COLUMNS)
            .eq('company_id', companyId)
            .order('id')
            .range(from, to),
        ),
        readAllPages((from, to) =>
          client
            .from('mix_designs')
            .select(SETUP_MIX_DESIGN_COLUMNS)
            .eq('company_id', companyId)
            .order('id')
            .range(from, to),
        ),
        readAllPages((from, to) =>
          client
            .from('mix_design_lines')
            .select(SETUP_LINE_COLUMNS)
            .eq('company_id', companyId)
            .order('id')
            .range(from, to),
        ),
      ]);
    const materials = rows(materialsResponse, parseSetupMaterialRows);
    if (isFailure(materials)) {
      return materials;
    }
    const prices = rows(pricesResponse, parseSetupPriceRows);
    if (isFailure(prices)) {
      return prices;
    }
    const mixDesigns = rows(mixesResponse, parseSetupMixDesignRows);
    if (isFailure(mixDesigns)) {
      return mixDesigns;
    }
    const lines = rows(linesResponse, parseSetupLineRows);
    if (isFailure(lines)) {
      return lines;
    }
    return { ok: true, facts: { materials, prices, mixDesigns, lines } };
  } catch (error) {
    return failure(error);
  }
};
