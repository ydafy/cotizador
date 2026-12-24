import { isRequestTimeout } from '@cotizador/auth/request-timeout';
import { z } from 'zod';

import { isGatewayError } from './gateway-error';

/** The user messages for a failed materials call: the keys under materials.errors in es-MX.json. */
export const MATERIAL_ERROR_KEYS = [
  'duplicateName',
  'duplicateDate',
  'notFound',
  'notAllowed',
  'network',
  'timeout',
  // A save with an answer that does not say whether it was made: a gateway
  // error, or a success that the app cannot read.
  'unclear',
  'unknown',
] as const;
export type MaterialErrorKey = (typeof MATERIAL_ERROR_KEYS)[number];

/** Listing the materials, reading one, adding a material, or adding a price. */
export type MaterialStep = 'load' | 'loadOne' | 'addMaterial' | 'addPrice';

/** Whether the step writes, so its answer must say whether the row was saved. */
export const isMaterialSave = (step: MaterialStep): boolean =>
  step === 'addMaterial' || step === 'addPrice';

/** What the app reports to Sentry about an unexpected materials failure. */
export interface MaterialFailureReport {
  step: MaterialStep;
  status?: number;
  code?: string;
}

// PostgrestError has code and message, with the HTTP status on the response;
// a thrown fetch error has a name and a message.
const errorShape = z.object({
  name: z.string().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
});

// Postgres refusals: unique_violation and insufficient_privilege (an RLS
// policy or a missing grant).
const UNIQUE_VIOLATION = '23505';
const INSUFFICIENT_PRIVILEGE = '42501';

/**
 * Maps a Supabase error to a user message. A unique violation is a material
 * name the company already has, or a second price for the same material and
 * day (supabase/schemas/30_costs_mix_designs.sql). A status of 0 is a request
 * with no answer: `timeout` when the app gave up waiting (it may have reached
 * the server), `network` when the connection failed. A gateway error on a save
 * is `unclear`: it may have reached the server too.
 */
export const materialErrorKey = (
  step: MaterialStep,
  error: unknown,
  httpStatus?: number,
): MaterialErrorKey => {
  if (isMaterialSave(step) && isGatewayError(httpStatus)) {
    return 'unclear';
  }
  const parsed = errorShape.safeParse(error);
  if (!parsed.success) {
    return 'unknown';
  }
  const { name, code, message } = parsed.data;
  if (httpStatus === 0 && isRequestTimeout(message)) {
    return 'timeout';
  }
  if (
    httpStatus === 0 ||
    (name === 'TypeError' && message === 'Network request failed')
  ) {
    return 'network';
  }
  if (step === 'addMaterial' && code === UNIQUE_VIOLATION) {
    return 'duplicateName';
  }
  if (step === 'addPrice' && code === UNIQUE_VIOLATION) {
    return 'duplicateDate';
  }
  if (code === INSUFFICIENT_PRIVILEGE) {
    return 'notAllowed';
  }
  return 'unknown';
};

/**
 * The safe parts of a failure: the step, the HTTP status and the error code.
 * The message and details are dropped, because a constraint error repeats the
 * name it refused.
 */
export const describeMaterialFailure = (
  step: MaterialStep,
  error: unknown,
  httpStatus?: number,
): MaterialFailureReport => {
  const parsed = errorShape.safeParse(error);
  const code = parsed.success ? parsed.data.code : undefined;
  return {
    step,
    ...(httpStatus !== undefined ? { status: httpStatus } : {}),
    ...(code ? { code } : {}),
  };
};
