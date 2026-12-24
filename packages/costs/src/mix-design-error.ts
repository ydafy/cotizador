import { isRequestTimeout } from '@cotizador/auth/request-timeout';
import { z } from 'zod';

import { isGatewayError } from './gateway-error';

/** The user messages for a failed mix designs call: the keys under mixDesigns.errors in es-MX.json. */
export const MIX_DESIGN_ERROR_KEYS = [
  'duplicateName',
  'duplicateMaterial',
  'unitMismatch',
  'notFound',
  'notAllowed',
  'network',
  'timeout',
  // A save with an answer that does not say whether it was made: a gateway
  // error, or a success that the app cannot read.
  'unclear',
  'unknown',
] as const;
export type MixDesignErrorKey = (typeof MIX_DESIGN_ERROR_KEYS)[number];

/** Listing the mix designs, reading one, saving one, or archiving or restoring one. */
export type MixDesignStep = 'load' | 'loadOne' | 'save' | 'archive';

/** Whether the step writes, so its answer must say whether the change was made. */
export const isMixDesignSave = (step: MixDesignStep): boolean =>
  step === 'save' || step === 'archive';

/** What the app reports to Sentry about an unexpected mix designs failure. */
export interface MixDesignFailureReport {
  step: MixDesignStep;
  status?: number;
  code?: string;
}

const errorShape = z.object({
  name: z.string().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
});

// Postgres refusals: unique_violation, check_violation, insufficient_privilege
// (an RLS policy or a missing grant), invalid_parameter_value and no_data_found
// (raised by public.save_mix_design).
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const INSUFFICIENT_PRIVILEGE = '42501';
const INVALID_PARAMETER = '22023';
const NO_DATA_FOUND = 'P0002';

// The name rules of supabase/schemas/30_costs_mix_designs.sql (S11): a name
// the company has, in any case, and a name with surrounding spaces.
const NAME_CONSTRAINTS = [
  'mix_designs_company_id_lower_name_key',
  'mix_designs_name_trimmed',
];

const isNameRefusal = (code: string | undefined, message = '') =>
  (code === UNIQUE_VIOLATION || code === CHECK_VIOLATION) &&
  NAME_CONSTRAINTS.some((constraint) => message.includes(`"${constraint}"`));

/**
 * Maps a Supabase error to a user message. A status of 0 is a request with no
 * answer: `timeout` when the app gave up waiting (it may have reached the
 * server), `network` when the connection failed. A gateway error on a save or an
 * archive is `unclear`: it may have reached the server too.
 */
export const mixDesignErrorKey = (
  step: MixDesignStep,
  error: unknown,
  httpStatus?: number,
): MixDesignErrorKey => {
  if (isMixDesignSave(step) && isGatewayError(httpStatus)) {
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
  if (step === 'save' && isNameRefusal(code, message)) {
    return 'duplicateName';
  }
  if (
    step === 'save' &&
    code === INVALID_PARAMETER &&
    message === 'mix_design_duplicate_material'
  ) {
    return 'duplicateMaterial';
  }
  // A line's unit is no longer its material's: the materials changed while
  // the owner edited.
  if (
    step === 'save' &&
    code === INVALID_PARAMETER &&
    message === 'mix_design_line_unit_mismatch'
  ) {
    return 'unitMismatch';
  }
  if (code === NO_DATA_FOUND && message === 'mix_design_not_found') {
    return 'notFound';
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
export const describeMixDesignFailure = (
  step: MixDesignStep,
  error: unknown,
  httpStatus?: number,
): MixDesignFailureReport => {
  const parsed = errorShape.safeParse(error);
  const code = parsed.success ? parsed.data.code : undefined;
  return {
    step,
    ...(httpStatus !== undefined ? { status: httpStatus } : {}),
    ...(code ? { code } : {}),
  };
};
