// `bun run ops:bootstrap-company` creates a company and a pending owner invitation
// for its first owner (odd/tasks/companies-roles-invitations.md, S5). The owner then
// signs in with that phone and claim_invitation() gives them the owner membership.
// It writes through the Supabase Data API with the secret key, as service_role,
// never through the database directly. On staging and production it runs from
// .github/workflows/bootstrap-company.yml; usage in README.md next to this file.
//
// Safe to run again. A company with exactly the given name is reused, never created
// twice. When the phone already has a pending, unexpired owner invitation or an
// active owner membership in it, nothing changes. When its owner invitation was
// revoked or expired, a new pending one is created. A first run that created the
// company and then failed is finished by the next run, which finds the company
// without the invitation.
//
// It never prints the secret key, and prints the phone masked except its last 4
// digits, even inside an error that the Data API returns.
import { join } from 'node:path';
import { runStatus, STATUS_TIMEOUT_MS } from '../dev/database-env';
import type { StatusRun } from '../dev/database-env';

// The check of invitations.phone_e164 in supabase/schemas/10_companies.sql.
const PHONE_PATTERN = /^\+[1-9][0-9]{7,14}$/;
// The app reads the 10 digits a Mexican owner types as +52 and those digits
// (apps/mobile/src/shared/phone.ts), Auth stores that number, and claim_invitation()
// compares it exactly. Any other +52 form, such as the old 1 of mobile numbers
// (+521...), would leave the invitation unclaimable.
const MEXICO_PREFIX = '+52';
const MEXICO_PHONE_PATTERN = /^\+52[0-9]{10}$/;
const SECRET_PREFIX = 'sb_secret_';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const FLAGS = {
  '--company-name': 'companyName',
  '--owner-phone': 'ownerPhone',
  '--owner-name': 'ownerName',
} as const;
type Flag = keyof typeof FLAGS;

export const USAGE = `Usage: bun run ops:bootstrap-company --company-name <name> --owner-phone <E.164> --owner-name <name>
Creates a company and a pending owner invitation for its first owner, through the
Supabase Data API. The owner signs in with that phone and claims it. Safe to run
again: a company with exactly this name is reused, and nothing changes while the
phone has a pending owner invitation or is an active owner of it.
  --company-name  The company's name, e.g. "Concretos del Norte".
  --owner-phone   The owner's phone in E.164, e.g. +525512345678. A Mexican
                  number is +52 and its 10 digits, without the old 1 of mobiles.
  --owner-name    The owner's name as the team list shows it.
  --help          Print this help.
Environment: SUPABASE_URL and SUPABASE_SECRET_KEY (sb_secret_...) of the target
project. With neither set, it uses the local stack of this worktree.
`;

export type Input = {
  companyName: string;
  ownerPhone: string;
  ownerName: string;
};

export type Parsed =
  | { kind: 'help' }
  | { kind: 'run'; input: Input }
  | { kind: 'error'; message: string };

export type Outcome = { exitCode: 0 | 1; stdout: string; stderr: string };

export type Connection = { url: string; secretKey: string; local: boolean };

export type Row = Record<string, unknown>;

// The two Data API calls the script makes. `filters` are equality filters.
export interface DataApi {
  select(table: string, filters: Record<string, string>): Promise<Row[]>;
  insert(table: string, row: Row): Promise<Row>;
}

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

// A failed Data API call. `definite` is true when PostgREST answered 4xx, so a write
// was refused and nothing changed. A 5xx, a gateway error, a lost response or a 2xx
// without the row leave a write's outcome unknown: the row may exist. `reason` is
// the message of the answer's body, such as a refusal the database raised.
export class DataApiError extends Error {
  readonly reason: string | undefined;

  constructor(
    message: string,
    readonly definite: boolean,
    options?: ErrorOptions & { reason?: string },
  ) {
    super(message, options);
    this.name = 'DataApiError';
    this.reason = options?.reason;
  }
}

const FLAG_NAMES: Flag[] = ['--company-name', '--owner-phone', '--owner-name'];

function isFlag(name: string): name is Flag {
  return name in FLAGS;
}

function isRow(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRowList(value: unknown): value is Row[] {
  return Array.isArray(value) && value.every(isRow);
}

// eslint-disable-next-line no-control-regex -- matching control characters is the point.
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f]/;

export function parseArgs(argv: string[]): Parsed {
  if (argv.includes('--help')) return { kind: 'help' };
  const values: Partial<Record<Flag, string>> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const equals = arg.indexOf('=');
    const name = equals === -1 ? arg : arg.slice(0, equals);
    if (!isFlag(name)) {
      // The value of an unknown flag can hold the phone, so only its name is echoed.
      const shown = equals === -1 ? arg : `${name}=[value hidden]`;
      return { kind: 'error', message: `Unknown argument: ${shown}.` };
    }
    const flag = name;
    let value: string | undefined;
    if (equals !== -1) {
      value = arg.slice(equals + 1);
    } else {
      value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        return { kind: 'error', message: `${flag} needs a value.` };
      }
      i++;
    }
    if (values[flag] !== undefined) {
      return { kind: 'error', message: `${flag} was given twice.` };
    }
    values[flag] = value;
  }

  for (const flag of FLAG_NAMES) {
    if (values[flag] === undefined) {
      return { kind: 'error', message: `Missing ${flag}.` };
    }
  }
  const companyName = (values['--company-name'] ?? '').trim();
  const ownerPhone = values['--owner-phone'] ?? '';
  const ownerName = (values['--owner-name'] ?? '').trim();
  if (companyName === '') {
    return { kind: 'error', message: '--company-name is empty.' };
  }
  // A line break in a name would let a printed line start a GitHub Actions
  // workflow command, so names with control characters are refused.
  if (CONTROL_CHARACTER.test(companyName)) {
    return {
      kind: 'error',
      message: '--company-name has a control character, such as a line break.',
    };
  }
  if (!PHONE_PATTERN.test(ownerPhone)) {
    return {
      kind: 'error',
      message:
        '--owner-phone is not an E.164 number: a plus, then 8 to 15 digits, the first not 0, e.g. +525512345678.',
    };
  }
  if (
    ownerPhone.startsWith(MEXICO_PREFIX) &&
    !MEXICO_PHONE_PATTERN.test(ownerPhone)
  ) {
    return {
      kind: 'error',
      message:
        '--owner-phone for Mexico is +52 and the 10 digits the owner signs in with, without the old 1 of mobile numbers, e.g. +525512345678.',
    };
  }
  if (ownerName === '') {
    return { kind: 'error', message: '--owner-name is empty.' };
  }
  if (CONTROL_CHARACTER.test(ownerName)) {
    return {
      kind: 'error',
      message: '--owner-name has a control character, such as a line break.',
    };
  }
  return { kind: 'run', input: { companyName, ownerPhone, ownerName } };
}

export function maskPhone(phone: string): string {
  return '*'.repeat(Math.max(0, phone.length - 4)) + phone.slice(-4);
}

function isLocalUrl(value: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

type Resolved =
  { ok: true; connection: Connection } | { ok: false; message: string };

export function resolveConnection(
  env: Record<string, string | undefined>,
  status: () => StatusRun,
): Resolved {
  const url = env.SUPABASE_URL ?? '';
  const secretKey = env.SUPABASE_SECRET_KEY ?? '';
  if (url !== '' || secretKey !== '') {
    if (url === '' || secretKey === '') {
      return {
        ok: false,
        message:
          'Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or neither to use the local stack of this worktree.',
      };
    }
    if (!secretKey.startsWith(SECRET_PREFIX)) {
      return {
        ok: false,
        message: `SUPABASE_SECRET_KEY is not a Supabase secret key (${SECRET_PREFIX}...).`,
      };
    }
    if (!isHttpsUrl(url) && !isLocalUrl(url)) {
      return {
        ok: false,
        message: 'SUPABASE_URL is not an https URL or a local address.',
      };
    }
    return {
      ok: true,
      connection: { url: url.replace(/\/+$/, ''), secretKey, local: false },
    };
  }

  let run: StatusRun;
  try {
    run = status();
  } catch (error) {
    // Bun.spawnSync throws when `supabase` is not on PATH.
    return {
      ok: false,
      message: `supabase status failed (could not start supabase). Is the Supabase CLI installed?\n${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (run.timedOut) {
    return {
      ok: false,
      message: `supabase status did not answer within ${STATUS_TIMEOUT_MS / 1000} seconds. Is Docker running? Start it and run the command again.`,
    };
  }
  if (run.exitCode !== 0) {
    return {
      ok: false,
      message: `supabase status failed (exit ${run.exitCode}). Start the stack first: bun run db:start\n${run.stderr.trim()}`,
    };
  }
  let values: Row = {};
  try {
    const parsed: unknown = JSON.parse(run.stdout);
    if (isRow(parsed)) values = parsed;
  } catch {
    values = {};
  }
  const apiUrl = typeof values.API_URL === 'string' ? values.API_URL : '';
  const localKey =
    typeof values.SECRET_KEY === 'string' ? values.SECRET_KEY : '';
  if (apiUrl === '') {
    return { ok: false, message: 'supabase status printed no API_URL.' };
  }
  if (localKey === '') {
    return { ok: false, message: 'supabase status printed no SECRET_KEY.' };
  }
  if (!isLocalUrl(apiUrl)) {
    return {
      ok: false,
      message: 'API_URL of supabase status is not a local address.',
    };
  }
  return {
    ok: true,
    connection: {
      url: apiUrl.replace(/\/+$/, ''),
      secretKey: localKey,
      local: true,
    },
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The secret key goes only in the `apikey` header: the API gateway maps an
// sb_secret_ key to service_role, and an `authorization` header would override it.
export function dataApi(connection: Connection, fetchImpl: Fetch): DataApi {
  const headers = { apikey: connection.secretKey };
  const request = async (
    table: string,
    url: string,
    init: RequestInit,
  ): Promise<unknown> => {
    let response: Response;
    try {
      response = await fetchImpl(url, init);
    } catch (error) {
      throw new DataApiError(`${table}: ${errorText(error)}`, false, {
        cause: error,
      });
    }
    const raw = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      body = raw;
    }
    if (!response.ok) {
      const reason =
        isRow(body) && typeof body.message === 'string'
          ? body.message
          : undefined;
      // PostgREST answers 4xx before it writes. A 5xx or a gateway error may come
      // after the write committed.
      throw new DataApiError(
        `${table}: ${response.status} ${reason ?? raw}`.trim(),
        // A proxy answers 408 or 499 after it may have forwarded the write.
        response.status < 500 &&
          response.status !== 408 &&
          response.status !== 499,
        { reason },
      );
    }
    return body;
  };
  return {
    async select(table, filters) {
      const params = new URLSearchParams({ select: '*' });
      for (const [column, value] of Object.entries(filters)) {
        params.set(column, `eq.${value}`);
      }
      const body = await request(
        table,
        `${connection.url}/rest/v1/${table}?${params.toString()}`,
        { method: 'GET', headers },
      );
      if (!isRowList(body)) {
        throw new DataApiError(
          `${table}: the Data API did not return a list.`,
          true,
        );
      }
      return body;
    },
    async insert(table, row) {
      const body = await request(table, `${connection.url}/rest/v1/${table}`, {
        method: 'POST',
        headers: {
          ...headers,
          'content-type': 'application/json',
          prefer: 'return=representation',
        },
        body: JSON.stringify(row),
      });
      const created: unknown = Array.isArray(body) ? body[0] : undefined;
      if (!isRow(created)) {
        throw new DataApiError(
          `${table}: the Data API returned no inserted row.`,
          false,
        );
      }
      return created;
    },
  };
}

// Only a DataApiError says a write was refused; any other error leaves it unknown.
function isDefinite(error: unknown): boolean {
  return error instanceof DataApiError && error.definite;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

// The refusals invitations_check_target raises (supabase/schemas/10_companies.sql)
// when another run or a claim commits after this run's reads, with the end of the
// message this script's own check gives.
const OWNER_REFUSALS: Record<string, string> = {
  company_has_owner: 'already has an active owner.',
  company_has_pending_owner_invitation:
    'already has a pending owner invitation for another phone.',
};

function ownerRefusal(error: unknown): string | undefined {
  return error instanceof DataApiError && error.definite && error.reason
    ? OWNER_REFUSALS[error.reason]
    : undefined;
}

export async function bootstrapCompany(
  input: Input,
  api: DataApi,
  now: () => Date,
): Promise<Outcome> {
  const { companyName, ownerPhone, ownerName } = input;
  const masked = maskPhone(ownerPhone);
  const out: string[] = [];
  const refuse = (message: string): Outcome => ({
    exitCode: 1,
    stdout: out.join(''),
    stderr: `Refused: ${message} Nothing was changed.\n`,
  });
  const done = (): Outcome => ({
    exitCode: 0,
    stdout: out.join(''),
    stderr: '',
  });
  // A write that failed after it may have committed: the row may exist.
  const unknownOutcome = (what: string, error: unknown, rerun: string) => ({
    exitCode: 1 as const,
    stdout: out.join(''),
    stderr: `Unknown outcome: creating ${what} failed: ${errorText(error)}. ${rerun}\n`,
  });
  const companyUnknown = (error: unknown) =>
    unknownOutcome(
      'the company',
      error,
      'The company may exist now. Running the same command again is safe: it reuses a company with this name and creates only what is missing.',
    );
  const invitationUnknown = (error: unknown) =>
    unknownOutcome(
      'the owner invitation',
      error,
      'The invitation may exist now. Running the same command again is safe: it does nothing when the invitation exists and creates it when it does not.',
    );
  const isLive = (row: Row) =>
    new Date(text(row.expires_at)).getTime() > now().getTime();

  let company: Row | undefined;
  try {
    const memberships = await api.select('memberships', {
      phone_e164: ownerPhone,
      status: 'active',
    });
    const companies = await api.select('companies', { name: companyName });
    if (companies.length > 1) {
      const ids = companies.map((row) => text(row.id)).join(', ');
      return refuse(
        `${companies.length} companies are named "${companyName}" (${ids}).`,
      );
    }
    company = companies[0];
    const label = () => `the company "${companyName}" (${text(company?.id)})`;

    const membership = memberships[0];
    if (membership) {
      if (company && membership.company_id === company.id) {
        if (membership.role === 'owner') {
          out.push(
            `Nothing to do: ${masked} is already an active owner of ${label()}.\n`,
          );
          return done();
        }
        return refuse(
          `${masked} is already an active ${text(membership.role)} of ${label()}.`,
        );
      }
      return refuse(
        `${masked} already has an active membership in another company (${text(membership.company_id)}), and a user belongs to one company in v1.`,
      );
    }

    if (company) {
      // A pending invitation past expires_at no longer counts: the insert below makes
      // the database mark it expired (invitations_expire_stale_pending).
      // The Data API caps a select at max_rows, and pending seller rows past their
      // expiry pile up, so each lookup filters down to the rows it needs: the
      // phone's own pending row (at most one, by the pending unique index) and the
      // company's pending owner invitations.
      const ownPending = await api.select('invitations', {
        company_id: text(company.id),
        phone_e164: ownerPhone,
        status: 'pending',
      });
      const live = ownPending.find(isLive);
      if (live?.role === 'owner') {
        out.push(
          `Nothing to do: ${label()} already has a pending owner invitation for ${masked}, which expires at ${text(live.expires_at)}.\n`,
        );
        return done();
      }
      if (live) {
        return refuse(
          `${masked} has a pending ${text(live.role)} invitation in ${label()} until ${text(live.expires_at)}. The owner revokes it first.`,
        );
      }
      // One owner per company for now: adding another owner is a later product
      // decision, so another phone's live owner invitation or active owner refuses.
      // Invitations are read before memberships: a claim turns a pending owner
      // invitation into an active owner in one transaction, so a claim that commits
      // between the two reads shows up in the second one.
      const pendingOwners = await api.select('invitations', {
        company_id: text(company.id),
        role: 'owner',
        status: 'pending',
      });
      const otherInvitation = pendingOwners.find(isLive);
      if (otherInvitation) {
        return refuse(
          `${label()} already has a pending owner invitation for another phone, which expires at ${text(otherInvitation.expires_at)}. Adding another owner is not supported yet.`,
        );
      }
      const owners = await api.select('memberships', {
        company_id: text(company.id),
        role: 'owner',
        status: 'active',
      });
      if (owners.length > 0) {
        return refuse(
          `${label()} already has an active owner. Adding another owner is not supported yet.`,
        );
      }
      out.push(
        `The company "${companyName}" (${text(company.id)}) already exists.\n`,
      );
    } else {
      try {
        company = await api.insert('companies', { name: companyName });
      } catch (error) {
        if (isDefinite(error)) throw error;
        return companyUnknown(error);
      }
      out.push(`Created the company "${companyName}" (${text(company.id)}).\n`);
      try {
        return await invite(company);
      } catch (error) {
        if (!isDefinite(error)) return invitationUnknown(error);
        return {
          exitCode: 1,
          stdout: out.join(''),
          stderr: `The owner invitation was not created: ${errorText(error)}\n${label().replace(/^the/, 'The')} exists without it. Run the same command again: it reuses the company and creates the invitation.\n`,
        };
      }
    }
  } catch (error) {
    return refuse(`the Data API failed: ${errorText(error)}.`);
  }

  try {
    return await invite(company);
  } catch (error) {
    if (!isDefinite(error)) return invitationUnknown(error);
    const owner = ownerRefusal(error);
    if (owner) {
      return refuse(
        `the company "${companyName}" (${text(company.id)}) ${owner} Adding another owner is not supported yet.`,
      );
    }
    return refuse(`the Data API failed: ${errorText(error)}.`);
  }

  // `invited_by` stays null: service_role has no user (L5).
  async function invite(target: Row): Promise<Outcome> {
    const invitation = await api.insert('invitations', {
      company_id: target.id,
      phone_e164: ownerPhone,
      display_name: ownerName,
      role: 'owner',
    });
    out.push(
      `Created a pending owner invitation for ${masked} (${ownerName}), which expires at ${text(invitation.expires_at)}. The owner signs in with that phone and claims it.\n`,
    );
    return done();
  }
}

// Removes the secret key and the full phone, with or without its plus, from any
// text the script prints, including errors that the Data API returns.
function scrub(textToPrint: string, secretKey: string, phone?: string): string {
  let result = secretKey
    ? textToPrint.replaceAll(secretKey, '[secret key]')
    : textToPrint;
  if (phone) {
    result = result
      .replaceAll(phone, maskPhone(phone))
      .replaceAll(phone.slice(1), maskPhone(phone));
  }
  return result;
}

export async function runBootstrap(
  argv: string[],
  env: Record<string, string | undefined>,
  deps: { status: () => StatusRun; fetch: Fetch; now: () => Date },
): Promise<Outcome> {
  const parsed = parseArgs(argv);
  if (parsed.kind === 'help') return { exitCode: 0, stdout: USAGE, stderr: '' };
  if (parsed.kind === 'error') {
    return { exitCode: 1, stdout: '', stderr: `${parsed.message}\n${USAGE}` };
  }
  const resolved = resolveConnection(env, deps.status);
  if (!resolved.ok) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: scrub(`${resolved.message}\n`, env.SUPABASE_SECRET_KEY ?? ''),
    };
  }
  const { connection } = resolved;
  const intro = connection.local
    ? `Using the local stack of this worktree at ${connection.url}, because SUPABASE_URL and SUPABASE_SECRET_KEY are not set.\n`
    : `Using SUPABASE_URL ${connection.url}.\n`;
  const outcome = await bootstrapCompany(
    parsed.input,
    dataApi(connection, deps.fetch),
    deps.now,
  );
  const phone = parsed.input.ownerPhone;
  return {
    exitCode: outcome.exitCode,
    stdout: scrub(intro + outcome.stdout, connection.secretKey, phone),
    stderr: scrub(outcome.stderr, connection.secretKey, phone),
  };
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..', '..');
  const outcome = await runBootstrap(process.argv.slice(2), process.env, {
    status: () => runStatus(root),
    fetch: (url, init) => fetch(url, init),
    now: () => new Date(),
  });
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exit(outcome.exitCode);
}
