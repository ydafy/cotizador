import type { AppSupabaseClient } from '@cotizador/auth/types';
import {
  describeMixDesignFailure,
  mixDesignErrorKey,
  type MixDesignErrorKey,
  type MixDesignFailureReport,
} from '@cotizador/costs/mix-design-error';
import {
  MIX_DESIGN_COLUMNS,
  parseMixDesignRows,
} from '@cotizador/costs/mix-design-rows';
import { readAllPages } from '@cotizador/costs/read-all-pages';

export type ActiveMixDesigns =
  | { ok: true; count: number }
  | { ok: false; error: MixDesignErrorKey; report?: MixDesignFailureReport };

const failure = (error: unknown, httpStatus?: number): ActiveMixDesigns => {
  const key = mixDesignErrorKey('load', error, httpStatus);
  // An unexpected failure and a timeout are reported; the rest are expected.
  return key === 'unknown' || key === 'timeout'
    ? {
        ok: false,
        error: key,
        report: describeMixDesignFailure('load', error, httpStatus),
      }
    : { ok: false, error: key };
};

/**
 * How many mix designs the company has in use. It reads their headers and
 * never a line. RLS lets only an owner read them.
 */
export const loadActiveMixDesigns = async (
  client: AppSupabaseClient,
  companyId: string,
): Promise<ActiveMixDesigns> => {
  try {
    const response = await readAllPages((from, to) =>
      client
        .from('mix_designs')
        .select(MIX_DESIGN_COLUMNS)
        .eq('company_id', companyId)
        .is('archived_at', null)
        .order('id')
        .range(from, to),
    );
    if (response.error) {
      return failure(response.error, response.status);
    }
    const mixDesigns = parseMixDesignRows(response.data);
    return mixDesigns
      ? { ok: true, count: mixDesigns.length }
      : {
          ok: false,
          error: 'unknown',
          report: { step: 'load', status: response.status },
        };
  } catch (error) {
    return failure(error);
  }
};
