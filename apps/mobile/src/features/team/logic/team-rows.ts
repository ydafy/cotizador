import { Constants } from '@cotizador/db-types';
import { z } from 'zod';

import type { CompanyRole, InvitationStatus } from '@/shared/supabase/types';

/** An active member of the owner's company. */
export interface TeamMember {
  /** The membership id. */
  id: string;
  userId: string;
  role: CompanyRole;
  displayName: string;
  phoneE164: string;
}

/** An invitation of the owner's company. Times are milliseconds since the epoch. */
export interface TeamInvitation {
  id: string;
  phoneE164: string;
  displayName: string;
  role: CompanyRole;
  status: InvitationStatus;
  createdAt: number;
  expiresAt: number;
}

/** The columns the team screen reads, for `.select()`. */
export const MEMBER_COLUMNS = 'id, user_id, role, display_name, phone_e164';
export const INVITATION_COLUMNS =
  'id, phone_e164, display_name, role, status, created_at, expires_at';

// A timestamptz as PostgREST returns it: microseconds and an offset. Some
// JavaScript engines read only milliseconds, so the fraction is cut to 3 digits.
const TIMESTAMP =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;

/** Milliseconds since the epoch for a timestamptz, or null. */
export const parseTimestamp = (text: string): number | null => {
  const match = TIMESTAMP.exec(text);
  if (!match) {
    return null;
  }
  const [, date, time, fraction = '', offset] = match;
  const millis = fraction.padEnd(3, '0').slice(0, 3);
  const value = Date.parse(`${date}T${time}.${millis}${offset}`);
  return Number.isNaN(value) ? null : value;
};

const e164 = z.string().regex(/^\+[1-9][0-9]{7,14}$/);
const role = z.enum(Constants.public.Enums.company_role);
const timestamp = z.string().transform((text, context) => {
  const value = parseTimestamp(text);
  if (value === null) {
    context.addIssue({ code: 'custom', message: 'not a timestamptz' });
    return z.NEVER;
  }
  return value;
});

const memberRow = z
  .object({
    id: z.uuid(),
    user_id: z.uuid(),
    role,
    display_name: z.string().min(1),
    phone_e164: e164,
  })
  .transform((row): TeamMember => ({
    id: row.id,
    userId: row.user_id,
    role: row.role,
    displayName: row.display_name,
    phoneE164: row.phone_e164,
  }));

const invitationRow = z
  .object({
    id: z.uuid(),
    phone_e164: e164,
    display_name: z.string().min(1),
    role,
    status: z.enum(Constants.public.Enums.invitation_status),
    created_at: timestamp,
    expires_at: timestamp,
  })
  .transform((row): TeamInvitation => ({
    id: row.id,
    phoneE164: row.phone_e164,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }));

/** The members in a select response, or null when it is not a list of them. */
export const parseMemberRows = (data: unknown): TeamMember[] | null => {
  const parsed = z.array(memberRow).safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** The invitations in a select response, or null when it is not a list of them. */
export const parseInvitationRows = (data: unknown): TeamInvitation[] | null => {
  const parsed = z.array(invitationRow).safeParse(data);
  return parsed.success ? parsed.data : null;
};

/** One invitation row, as an insert returns it, or null. */
export const parseInvitationRow = (data: unknown): TeamInvitation | null => {
  const parsed = invitationRow.safeParse(data);
  return parsed.success ? parsed.data : null;
};
