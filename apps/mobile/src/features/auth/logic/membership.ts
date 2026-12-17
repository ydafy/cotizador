import { Constants, type Database } from '@cotizador/db-types';
import { z } from 'zod';

import { authErrorKey, type AuthErrorKey } from './auth-error';

export type CompanyRole = Database['public']['Enums']['company_role'];

export interface Membership {
  id: string;
  companyId: string;
  userId: string;
  role: CompanyRole;
  displayName: string;
}

/** What supabase-js returns for a query or an RPC call. */
export interface SupabaseResponse {
  data: unknown;
  error: unknown;
  status: number;
}

// The row claim_invitation() returns (public.memberships), only the columns
// the app reads.
const membershipRow = z.object({
  id: z.uuid(),
  company_id: z.uuid(),
  user_id: z.uuid(),
  role: z.enum(Constants.public.Enums.company_role),
  status: z.literal('active'),
  display_name: z.string().min(1),
});

const companyRow = z.object({ name: z.string().min(1) });

// claim_invitation() raises this when the caller has no membership and no
// pending, unexpired invitation (supabase/schemas/10_companies.sql).
const noInvitation = z.object({ message: z.literal('no_pending_invitation') });

export type ClaimResult =
  | { kind: 'claimed'; membership: Membership }
  | { kind: 'no-invitation' }
  | { kind: 'failed'; error: AuthErrorKey };

/** Parses the response of claim_invitation(). */
export const parseClaimResponse = ({
  data,
  error,
  status,
}: SupabaseResponse): ClaimResult => {
  if (error) {
    return noInvitation.safeParse(error).success
      ? { kind: 'no-invitation' }
      : { kind: 'failed', error: authErrorKey('load', error, status) };
  }
  const row = membershipRow.safeParse(data);
  if (!row.success) {
    return { kind: 'failed', error: 'unknown' };
  }
  return {
    kind: 'claimed',
    membership: {
      id: row.data.id,
      companyId: row.data.company_id,
      userId: row.data.user_id,
      role: row.data.role,
      displayName: row.data.display_name,
    },
  };
};

export type CompanyResult =
  { ok: true; name: string } | { ok: false; error: AuthErrorKey };

/** Parses the response of selecting the company's name. */
export const parseCompanyResponse = ({
  data,
  error,
  status,
}: SupabaseResponse): CompanyResult => {
  if (error) {
    return { ok: false, error: authErrorKey('load', error, status) };
  }
  const row = companyRow.safeParse(data);
  return row.success
    ? { ok: true, name: row.data.name }
    : { ok: false, error: 'unknown' };
};
