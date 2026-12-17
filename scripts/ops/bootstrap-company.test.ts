import { describe, expect, test } from 'bun:test';

import {
  bootstrapCompany,
  dataApi,
  DataApiError,
  maskPhone,
  parseArgs,
  resolveConnection,
  runBootstrap,
  USAGE,
} from './bootstrap-company';
import type { DataApi, Input, Row } from './bootstrap-company';

const PHONE = '+525512345678';
const OTHER_PHONE = '+525587654321';
const MASKED = '*********5678';
const NOW = new Date('2026-12-16T12:00:00Z');
const LATER = '2026-12-23T12:00:00+00:00';
const EARLIER = '2026-12-10T12:00:00+00:00';
const SECRET = 'sb_secret_mustnotbeprinted';
const INPUT: Input = {
  companyName: 'Concretos Piloto',
  ownerPhone: PHONE,
  ownerName: 'Dueña Piloto',
};
const ARGS = [
  '--company-name',
  INPUT.companyName,
  '--owner-phone',
  PHONE,
  '--owner-name',
  INPUT.ownerName,
];

describe('parsing the arguments', () => {
  test('reads the three inputs, trimming the names', () => {
    expect(
      parseArgs([
        '--company-name',
        '  Concretos Piloto ',
        '--owner-phone',
        PHONE,
        '--owner-name',
        ' Dueña Piloto',
      ]),
    ).toEqual({ kind: 'run', input: INPUT });
  });

  test('accepts --name=value', () => {
    expect(
      parseArgs([
        `--company-name=${INPUT.companyName}`,
        `--owner-phone=${PHONE}`,
        `--owner-name=${INPUT.ownerName}`,
      ]),
    ).toEqual({ kind: 'run', input: INPUT });
  });

  // .github/workflows/bootstrap-company.yml passes every input in this form.
  test('reads a --name=value value that looks like a flag as the value', () => {
    expect(
      parseArgs([
        '--company-name=--help',
        `--owner-phone=${PHONE}`,
        '--owner-name=--owner-phone',
      ]),
    ).toEqual({
      kind: 'run',
      input: {
        companyName: '--help',
        ownerPhone: PHONE,
        ownerName: '--owner-phone',
      },
    });
  });

  test('--help wins over everything else', () => {
    expect(parseArgs(['--help'])).toEqual({ kind: 'help' });
    expect(parseArgs(['--owner-phone', 'bad', '--help'])).toEqual({
      kind: 'help',
    });
  });

  test.each([
    [[], 'Missing --company-name.'],
    [['--owner-phone', PHONE, '--owner-name', 'X'], 'Missing --company-name.'],
    [['--company-name', 'X', '--owner-name', 'X'], 'Missing --owner-phone.'],
    [['--company-name', 'X', '--owner-phone', PHONE], 'Missing --owner-name.'],
    [[...ARGS, '--extra', 'x'], 'Unknown argument: --extra.'],
    [[...ARGS, 'stray'], 'Unknown argument: stray.'],
    [
      [...ARGS, `--owner_phone=${PHONE}`],
      'Unknown argument: --owner_phone=[value hidden].',
    ],
    [
      [
        '--company-name',
        'A\n::warning::x',
        '--owner-phone',
        PHONE,
        '--owner-name',
        'X',
      ],
      '--company-name has a control character, such as a line break.',
    ],
    [
      ['--company-name', 'A', '--owner-phone', PHONE, '--owner-name', 'X\ty'],
      '--owner-name has a control character, such as a line break.',
    ],
    [[...ARGS, '--owner-name', 'Y'], '--owner-name was given twice.'],
    [['--company-name'], '--company-name needs a value.'],
    [
      ['--company-name', '--owner-phone', PHONE],
      '--company-name needs a value.',
    ],
    [
      ['--company-name', '   ', '--owner-phone', PHONE, '--owner-name', 'X'],
      '--company-name is empty.',
    ],
    [
      ['--company-name', 'X', '--owner-phone', PHONE, '--owner-name', ' '],
      '--owner-name is empty.',
    ],
  ])('refuses %j', (argv, message) => {
    expect(parseArgs(argv)).toEqual({ kind: 'error', message });
  });

  // The pattern of invitations.phone_e164: ^\+[1-9][0-9]{7,14}$.
  test.each([
    '5512345678',
    '+05512345678',
    '+1234567',
    '+1234567890123456',
    '+52 55 1234 5678',
    ' +525512345678',
    '+52551234567a',
  ])('refuses the phone %j', (phone) => {
    const argv = ['--company-name', 'X', '--owner-phone', phone];
    expect(parseArgs([...argv, '--owner-name', 'X'])).toEqual({
      kind: 'error',
      message:
        '--owner-phone is not an E.164 number: a plus, then 8 to 15 digits, the first not 0, e.g. +525512345678.',
    });
  });

  // The app turns the 10 digits the owner types into +52 and those digits, and
  // claim_invitation() compares that exactly, so another +52 form never matches.
  test.each([
    ['the old mobile 1', '+5219876543210'],
    ['9 digits', '+52987654321'],
    ['11 digits', '+52987654321012'],
  ])('refuses a +52 phone with %s', (_, phone) => {
    const argv = ['--company-name', 'X', '--owner-phone', phone];
    const parsed = parseArgs([...argv, '--owner-name', 'X']);
    expect(parsed).toEqual({
      kind: 'error',
      message:
        '--owner-phone for Mexico is +52 and the 10 digits the owner signs in with, without the old 1 of mobile numbers, e.g. +525512345678.',
    });
    expect(JSON.stringify(parsed)).not.toContain(phone.slice(3));
  });

  test('accepts a +52 phone with 10 digits', () => {
    const argv = ['--company-name', 'X', '--owner-phone', PHONE];
    expect(parseArgs([...argv, '--owner-name', 'X'])).toEqual({
      kind: 'run',
      input: { companyName: 'X', ownerPhone: PHONE, ownerName: 'X' },
    });
  });

  test.each(['+12345678', '+123456789012345'])(
    'accepts the boundary phone %j',
    (phone) => {
      const argv = ['--company-name', 'X', '--owner-phone', phone];
      expect(parseArgs([...argv, '--owner-name', 'X'])).toEqual({
        kind: 'run',
        input: { companyName: 'X', ownerPhone: phone, ownerName: 'X' },
      });
    },
  );
});

describe('masking the phone', () => {
  test('keeps only the last 4 digits', () => {
    expect(maskPhone(PHONE)).toBe(MASKED);
    expect(maskPhone('+12345678')).toBe('*****5678');
  });
});

const LOCAL_STATUS = JSON.stringify({
  API_URL: 'http://127.0.0.1:24321',
  SECRET_KEY: 'sb_secret_local',
  PUBLISHABLE_KEY: 'sb_publishable_local',
});

const status =
  (stdout = LOCAL_STATUS, exitCode = 0) =>
  () => ({
    exitCode,
    stdout,
    stderr: exitCode === 0 ? '' : 'stack is down',
  });

// runStatus (scripts/dev/database-env.ts) killed the CLI after its time limit.
const timedOutStatus = () => ({
  exitCode: 1,
  stdout: '',
  stderr: '',
  timedOut: true,
});

describe('choosing the project', () => {
  test('uses SUPABASE_URL and SUPABASE_SECRET_KEY when both are set', () => {
    expect(
      resolveConnection(
        {
          SUPABASE_URL: 'https://abc.supabase.co/',
          SUPABASE_SECRET_KEY: SECRET,
        },
        status('', 1),
      ),
    ).toEqual({
      ok: true,
      connection: {
        url: 'https://abc.supabase.co',
        secretKey: SECRET,
        local: false,
      },
    });
  });

  test('uses the local stack when neither is set', () => {
    expect(resolveConnection({}, status())).toEqual({
      ok: true,
      connection: {
        url: 'http://127.0.0.1:24321',
        secretKey: 'sb_secret_local',
        local: true,
      },
    });
  });

  test.each([
    [{ SUPABASE_URL: 'https://abc.supabase.co' }],
    [{ SUPABASE_SECRET_KEY: SECRET }],
  ])('refuses only one of the two: %j', (env) => {
    expect(resolveConnection(env, status())).toEqual({
      ok: false,
      message:
        'Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or neither to use the local stack of this worktree.',
    });
  });

  test('refuses a key that is not a secret key', () => {
    expect(
      resolveConnection(
        {
          SUPABASE_URL: 'https://abc.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_publishable_x',
        },
        status(),
      ),
    ).toEqual({
      ok: false,
      message:
        'SUPABASE_SECRET_KEY is not a Supabase secret key (sb_secret_...).',
    });
  });

  test('refuses a remote URL without https', () => {
    expect(
      resolveConnection(
        { SUPABASE_URL: 'http://abc.supabase.co', SUPABASE_SECRET_KEY: SECRET },
        status(),
      ),
    ).toEqual({
      ok: false,
      message: 'SUPABASE_URL is not an https URL or a local address.',
    });
  });

  test('refuses when the local stack is not running', () => {
    const result = resolveConnection({}, status('', 1));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toStartWith(
      'supabase status failed (exit 1). Start the stack first: bun run db:start',
    );
  });

  test('refuses when supabase status does not answer in time', () => {
    expect(resolveConnection({}, timedOutStatus)).toEqual({
      ok: false,
      message:
        'supabase status did not answer within 60 seconds. Is Docker running? Start it and run the command again.',
    });
  });

  test('refuses a local status without a secret key', () => {
    expect(
      resolveConnection(
        {},
        status(JSON.stringify({ API_URL: 'http://127.0.0.1:1' })),
      ),
    ).toEqual({ ok: false, message: 'supabase status printed no SECRET_KEY.' });
  });

  test('refuses a local status whose API_URL is not local', () => {
    expect(
      resolveConnection(
        {},
        status(
          JSON.stringify({
            API_URL: 'https://abc.supabase.co',
            SECRET_KEY: 'sb_secret_x',
          }),
        ),
      ),
    ).toEqual({
      ok: false,
      message: 'API_URL of supabase status is not a local address.',
    });
  });
});

// An in-memory Data API with the defaults and the expire-stale trigger of
// supabase/schemas/10_companies.sql that the script relies on.
// `maxRows` models the Data API's max_rows (supabase/config.jsonc): a select returns at
// most that many rows, and which ones is not defined.
function fakeApi(
  seed: Partial<
    Record<'companies' | 'invitations' | 'memberships', Row[]>
  > = {},
  maxRows = Infinity,
) {
  const tables: Record<string, Row[]> = {
    companies: [...(seed.companies ?? [])],
    invitations: [...(seed.invitations ?? [])],
    memberships: [...(seed.memberships ?? [])],
  };
  const failures: Record<string, Error[]> = {};
  let ids = 0;
  const api: DataApi = {
    select(table, filters) {
      return Promise.resolve(
        (tables[table] ?? [])
          .filter((row) =>
            Object.entries(filters).every(
              ([column, value]) => row[column] === value,
            ),
          )
          .slice(0, maxRows),
      );
    },
    insert(table, row) {
      const failure = failures[table]?.shift();
      if (failure) return Promise.reject(failure);
      const created: Row = { id: `${table}-${++ids}`, ...row };
      if (table === 'invitations') {
        for (const old of tables.invitations ?? []) {
          if (
            old.company_id === row.company_id &&
            old.phone_e164 === row.phone_e164 &&
            old.status === 'pending' &&
            String(old.expires_at) <= NOW.toISOString()
          ) {
            old.status = 'expired';
          }
        }
        Object.assign(created, { status: 'pending', expires_at: LATER });
      }
      tables[table]?.push(created);
      return Promise.resolve(created);
    },
  };
  return { api, tables, failures };
}

const company = { id: 'c1', name: INPUT.companyName };
const invitation = (fields: Row): Row => ({
  id: 'i1',
  company_id: 'c1',
  phone_e164: PHONE,
  display_name: INPUT.ownerName,
  role: 'owner',
  status: 'pending',
  expires_at: LATER,
  ...fields,
});

// A 4xx from PostgREST refused the write; a 5xx, a gateway error or a lost
// response leaves it unknown.
const refused = (message: string) => new DataApiError(message, true);
const unknown = (message: string) => new DataApiError(message, false);
const UNKNOWN_COMPANY =
  'Unknown outcome: creating the company failed: companies: 503 upstream timeout. The company may exist now. Running the same command again is safe: it reuses a company with this name and creates only what is missing.\n';
const UNKNOWN_INVITATION =
  'Unknown outcome: creating the owner invitation failed: invitations: 503 upstream timeout. The invitation may exist now. Running the same command again is safe: it does nothing when the invitation exists and creates it when it does not.\n';

const run = (api: DataApi) => bootstrapCompany(INPUT, api, () => NOW);

describe('bootstrapping a company', () => {
  test('creates the company and a pending owner invitation without an inviter', async () => {
    const { api, tables } = fakeApi();
    expect(await run(api)).toEqual({
      exitCode: 0,
      stdout: `Created the company "Concretos Piloto" (companies-1).\nCreated a pending owner invitation for ${MASKED} (Dueña Piloto), which expires at ${LATER}. The owner signs in with that phone and claims it.\n`,
      stderr: '',
    });
    expect(tables.companies).toEqual([
      { id: 'companies-1', name: 'Concretos Piloto' },
    ]);
    expect(tables.invitations).toEqual([
      {
        id: 'invitations-2',
        company_id: 'companies-1',
        phone_e164: PHONE,
        display_name: 'Dueña Piloto',
        role: 'owner',
        status: 'pending',
        expires_at: LATER,
      },
    ]);
    expect(tables.invitations?.[0]).not.toHaveProperty('invited_by');
  });

  test('a second run changes nothing', async () => {
    const { api, tables } = fakeApi();
    await run(api);
    const before = structuredClone(tables);
    expect(await run(api)).toEqual({
      exitCode: 0,
      stdout: `Nothing to do: the company "Concretos Piloto" (companies-1) already has a pending owner invitation for ${MASKED}, which expires at ${LATER}.\n`,
      stderr: '',
    });
    expect(tables).toEqual(before);
  });

  test('does nothing when the phone is already an active owner of the company', async () => {
    const seed = {
      companies: [company],
      invitations: [invitation({ status: 'accepted' })],
      memberships: [
        {
          company_id: 'c1',
          phone_e164: PHONE,
          role: 'owner',
          status: 'active',
        },
      ],
    };
    const { api, tables } = fakeApi(seed);
    const before = structuredClone(tables);
    expect(await run(api)).toEqual({
      exitCode: 0,
      stdout: `Nothing to do: ${MASKED} is already an active owner of the company "Concretos Piloto" (c1).\n`,
      stderr: '',
    });
    expect(tables).toEqual(before);
  });

  test.each([
    ['revoked', invitation({ status: 'revoked' })],
    ['expired', invitation({ status: 'expired' })],
    ['pending past its expiry', invitation({ expires_at: EARLIER })],
  ])(
    'creates a new owner invitation when the last one is %s',
    async (_, old) => {
      const { api, tables } = fakeApi({
        companies: [company],
        invitations: [old],
      });
      expect(await run(api)).toEqual({
        exitCode: 0,
        stdout: `The company "Concretos Piloto" (c1) already exists.\nCreated a pending owner invitation for ${MASKED} (Dueña Piloto), which expires at ${LATER}. The owner signs in with that phone and claims it.\n`,
        stderr: '',
      });
      expect(tables.companies).toEqual([company]);
      expect(tables.invitations?.map((row) => [row.id, row.status])).toEqual([
        ['i1', old.status === 'revoked' ? 'revoked' : 'expired'],
        ['invitations-1', 'pending'],
      ]);
    },
  );

  test('a first run that stopped after the company finishes on the next run', async () => {
    const { api, tables, failures } = fakeApi();
    failures.invitations = [refused('invitations: 409 conflict')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: 'Created the company "Concretos Piloto" (companies-1).\n',
      stderr:
        'The owner invitation was not created: invitations: 409 conflict\nThe company "Concretos Piloto" (companies-1) exists without it. Run the same command again: it reuses the company and creates the invitation.\n',
    });
    expect(tables.companies).toHaveLength(1);
    expect(tables.invitations).toEqual([]);

    expect(await run(api)).toEqual({
      exitCode: 0,
      stdout: `The company "Concretos Piloto" (companies-1) already exists.\nCreated a pending owner invitation for ${MASKED} (Dueña Piloto), which expires at ${LATER}. The owner signs in with that phone and claims it.\n`,
      stderr: '',
    });
    expect(tables.companies).toHaveLength(1);
    expect(tables.invitations?.map((row) => row.company_id)).toEqual([
      'companies-1',
    ]);
  });

  test('refuses when two companies have the name, and creates nothing', async () => {
    const { api, tables } = fakeApi({
      companies: [company, { id: 'c2', name: INPUT.companyName }],
    });
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'Refused: 2 companies are named "Concretos Piloto" (c1, c2). Nothing was changed.\n',
    });
    expect(tables.invitations).toEqual([]);
  });

  test('refuses a phone that is active in another company, before creating anything', async () => {
    const { api, tables } = fakeApi({
      memberships: [
        {
          company_id: 'other',
          phone_e164: PHONE,
          role: 'seller',
          status: 'active',
        },
      ],
    });
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Refused: ${MASKED} already has an active membership in another company (other), and a user belongs to one company in v1. Nothing was changed.\n`,
    });
    expect(tables.companies).toEqual([]);
    expect(tables.invitations).toEqual([]);
  });

  test('refuses a phone that is a seller of the company', async () => {
    const { api, tables } = fakeApi({
      companies: [company],
      memberships: [
        {
          company_id: 'c1',
          phone_e164: PHONE,
          role: 'seller',
          status: 'active',
        },
      ],
    });
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Refused: ${MASKED} is already an active seller of the company "Concretos Piloto" (c1). Nothing was changed.\n`,
    });
    expect(tables.invitations).toEqual([]);
  });

  test('refuses when the phone has a pending seller invitation in the company', async () => {
    const { api, tables } = fakeApi({
      companies: [company],
      invitations: [invitation({ role: 'seller' })],
    });
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Refused: ${MASKED} has a pending seller invitation in the company "Concretos Piloto" (c1) until ${LATER}. The owner revokes it first. Nothing was changed.\n`,
    });
    expect(tables.invitations).toHaveLength(1);
  });

  test('reports a failed read as refused', async () => {
    const { api } = fakeApi();
    api.select = () =>
      Promise.reject(new Error('memberships: 401 Invalid API key'));
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'Refused: the Data API failed: memberships: 401 Invalid API key. Nothing was changed.\n',
    });
  });

  test('a refused company insert says nothing was changed', async () => {
    const { api, tables, failures } = fakeApi();
    failures.companies = [refused('companies: 400 bad request')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'Refused: the Data API failed: companies: 400 bad request. Nothing was changed.\n',
    });
    expect(tables.companies).toEqual([]);
  });

  test('a company insert with an unknown outcome says so, and a rerun is safe', async () => {
    const { api, tables, failures } = fakeApi();
    failures.companies = [unknown('companies: 503 upstream timeout')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: UNKNOWN_COMPANY,
    });
    expect(tables.companies).toEqual([]);
  });

  test('an error that is not a DataApiError counts as an unknown outcome', async () => {
    const { api, failures } = fakeApi();
    failures.companies = [new Error('companies: 503 upstream timeout')];
    expect((await run(api)).stderr).toBe(UNKNOWN_COMPANY);
  });

  test('an owner invitation with an unknown outcome after a new company says so', async () => {
    const { api, tables, failures } = fakeApi();
    failures.invitations = [unknown('invitations: 503 upstream timeout')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: 'Created the company "Concretos Piloto" (companies-1).\n',
      stderr: UNKNOWN_INVITATION,
    });
    expect(tables.companies).toHaveLength(1);
  });

  test('an owner invitation with an unknown outcome in an existing company says so', async () => {
    const { api, failures } = fakeApi({ companies: [company] });
    failures.invitations = [unknown('invitations: 503 upstream timeout')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: 'The company "Concretos Piloto" (c1) already exists.\n',
      stderr: UNKNOWN_INVITATION,
    });
  });

  test('a refused owner invitation in an existing company says nothing was changed', async () => {
    const { api, tables, failures } = fakeApi({ companies: [company] });
    failures.invitations = [refused('invitations: 409 conflict')];
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: 'The company "Concretos Piloto" (c1) already exists.\n',
      stderr:
        'Refused: the Data API failed: invitations: 409 conflict. Nothing was changed.\n',
    });
    expect(tables.invitations).toEqual([]);
  });
});

describe('a company that already has an owner with another phone', () => {
  const otherOwner = {
    company_id: 'c1',
    phone_e164: OTHER_PHONE,
    role: 'owner',
    status: 'active',
  };

  test('refuses when another phone claims its owner invitation between the owner reads', async () => {
    const pending = invitation({ id: 'i9', phone_e164: OTHER_PHONE });
    const { api, tables } = fakeApi({
      companies: [company],
      invitations: [pending],
    });
    // The claim commits right after the first read filtered by the owner role.
    let ownerReads = 0;
    const racing: DataApi = {
      ...api,
      async select(table, filters) {
        const rows = await api.select(table, filters);
        if (filters.role === 'owner' && ++ownerReads === 1) {
          pending.status = 'accepted';
          tables.memberships?.push(otherOwner);
        }
        return rows;
      },
    };
    const outcome = await run(racing);
    expect(outcome.exitCode).toBe(1);
    expect(outcome.stderr).toContain(
      'Adding another owner is not supported yet.',
    );
    expect(tables.invitations).toEqual([pending]);
  });

  test('refuses when the company has an active owner', async () => {
    const { api, tables } = fakeApi({
      companies: [company],
      memberships: [otherOwner],
    });
    const before = structuredClone(tables);
    const outcome = await run(api);
    expect(outcome).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'Refused: the company "Concretos Piloto" (c1) already has an active owner. Adding another owner is not supported yet. Nothing was changed.\n',
    });
    expect(outcome.stderr).not.toContain(OTHER_PHONE.slice(1));
    expect(tables).toEqual(before);
  });

  test('refuses when the company has a pending, unexpired owner invitation', async () => {
    const { api, tables } = fakeApi({
      companies: [company],
      invitations: [invitation({ phone_e164: OTHER_PHONE })],
    });
    const before = structuredClone(tables);
    const outcome = await run(api);
    expect(outcome).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Refused: the company "Concretos Piloto" (c1) already has a pending owner invitation for another phone, which expires at ${LATER}. Adding another owner is not supported yet. Nothing was changed.\n`,
    });
    expect(outcome.stderr).not.toContain(OTHER_PHONE.slice(1));
    expect(tables).toEqual(before);
  });

  test.each([
    ['revoked', invitation({ phone_e164: OTHER_PHONE, status: 'revoked' })],
    ['expired', invitation({ phone_e164: OTHER_PHONE, status: 'expired' })],
    [
      'pending past its expiry',
      invitation({ phone_e164: OTHER_PHONE, expires_at: EARLIER }),
    ],
    [
      'a removed owner membership',
      { ...otherOwner, status: 'removed', id: 'm1' },
    ],
  ])(
    'does not count another phone whose owner access is %s',
    async (_, row) => {
      const seed =
        'role' in row && !('display_name' in row)
          ? { companies: [company], memberships: [row] }
          : { companies: [company], invitations: [row] };
      const { api, tables } = fakeApi(seed);
      expect((await run(api)).exitCode).toBe(0);
      expect(
        tables.invitations?.filter(
          (r) => r.phone_e164 === PHONE && r.status === 'pending',
        ),
      ).toHaveLength(1);
    },
  );

  // Pending seller invitations past their expiry stay pending until the same phone
  // is invited again, so they can fill a capped page.
  const staleSellers = [1, 2, 3].map((n) =>
    invitation({
      id: `s${n}`,
      phone_e164: `+52550000000${n}`,
      role: 'seller',
      expires_at: EARLIER,
    }),
  );

  test('refuses when stale seller rows would push the live owner invitation out of a capped page', async () => {
    const { api, tables } = fakeApi(
      {
        companies: [company],
        invitations: [
          ...staleSellers,
          invitation({ id: 'i9', phone_e164: OTHER_PHONE }),
        ],
      },
      2,
    );
    const before = structuredClone(tables);
    expect(await run(api)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Refused: the company "Concretos Piloto" (c1) already has a pending owner invitation for another phone, which expires at ${LATER}. Adding another owner is not supported yet. Nothing was changed.\n`,
    });
    expect(tables).toEqual(before);
  });

  test("finds the phone's own pending owner invitation behind stale seller rows", async () => {
    const { api, tables } = fakeApi(
      {
        companies: [company],
        invitations: [...staleSellers, invitation({ id: 'i9' })],
      },
      2,
    );
    const before = structuredClone(tables);
    expect(await run(api)).toEqual({
      exitCode: 0,
      stdout: `Nothing to do: the company "Concretos Piloto" (c1) already has a pending owner invitation for ${MASKED}, which expires at ${LATER}.\n`,
      stderr: '',
    });
    expect(tables).toEqual(before);
  });

  // The database refuses a second owner itself (invitations_check_target in
  // supabase/schemas/10_companies.sql) when another run or a claim commits after
  // this run's reads; the script gives that refusal its own message.
  test.each([
    [
      'company_has_owner',
      'Refused: the company "Concretos Piloto" (c1) already has an active owner. Adding another owner is not supported yet. Nothing was changed.\n',
    ],
    [
      'company_has_pending_owner_invitation',
      'Refused: the company "Concretos Piloto" (c1) already has a pending owner invitation for another phone. Adding another owner is not supported yet. Nothing was changed.\n',
    ],
  ])(
    'maps the database refusal %s to the refusal of its own check',
    async (reason, stderr) => {
      const { api, tables, failures } = fakeApi({ companies: [company] });
      failures.invitations = [
        new DataApiError(`invitations: 400 ${reason}`, true, { reason }),
      ];
      expect(await run(api)).toEqual({
        exitCode: 1,
        stdout: 'The company "Concretos Piloto" (c1) already exists.\n',
        stderr,
      });
      expect(tables.invitations).toEqual([]);
    },
  );

  test('still does nothing for the same phone, which owns the company', async () => {
    const { api, tables } = fakeApi({
      companies: [company],
      invitations: [invitation({})],
    });
    const before = structuredClone(tables);
    expect((await run(api)).exitCode).toBe(0);
    expect(tables).toEqual(before);
  });
});

const throwingFetch = () => Promise.reject(new TypeError('fetch failed'));

type Request = { url: string; method: string; headers: Headers; body?: string };

function recordingFetch(responses: { status: number; body: unknown }[]) {
  const requests: Request[] = [];
  const fetchImpl = (input: string, init: RequestInit = {}) => {
    requests.push({
      url: input,
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: typeof init.body === 'string' ? init.body : undefined,
    });
    const next = responses.shift() ?? {
      status: 500,
      body: { message: 'no response' },
    };
    return Promise.resolve(
      new Response(JSON.stringify(next.body), { status: next.status }),
    );
  };
  return { fetchImpl, requests };
}

describe('the Data API client', () => {
  const connection = {
    url: 'https://abc.supabase.co',
    secretKey: SECRET,
    local: false,
  };

  test('selects with eq filters and the secret key as apikey only', async () => {
    const { fetchImpl, requests } = recordingFetch([
      { status: 200, body: [{ id: 'c1' }] },
    ]);
    const rows = await dataApi(connection, fetchImpl).select('companies', {
      name: 'A, B (c)',
    });
    expect(rows).toEqual([{ id: 'c1' }]);
    expect(requests).toHaveLength(1);
    const [request] = requests;
    const url = new URL(request?.url ?? '');
    expect(url.origin + url.pathname).toBe(
      'https://abc.supabase.co/rest/v1/companies',
    );
    expect(url.searchParams.get('name')).toBe('eq.A, B (c)');
    expect(url.searchParams.get('select')).toBe('*');
    expect(request?.method).toBe('GET');
    expect(request?.headers.get('apikey')).toBe(SECRET);
    expect(request?.headers.get('authorization')).toBeNull();
  });

  test('inserts one row and returns it', async () => {
    const { fetchImpl, requests } = recordingFetch([
      { status: 201, body: [{ id: 'c1', name: 'A' }] },
    ]);
    const row = await dataApi(connection, fetchImpl).insert('companies', {
      name: 'A',
    });
    expect(row).toEqual({ id: 'c1', name: 'A' });
    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.body).toBe('{"name":"A"}');
    expect(requests[0]?.headers.get('prefer')).toBe('return=representation');
    expect(requests[0]?.headers.get('content-type')).toBe('application/json');
  });

  test('turns an error response into an error with its status and message', async () => {
    const { fetchImpl } = recordingFetch([
      { status: 401, body: { message: 'Invalid API key' } },
    ]);
    // Awaited, so a changed message fails this test instead of going unnoticed.
    const error: unknown = await dataApi(connection, fetchImpl)
      .select('companies', {})
      .then(
        () => undefined,
        (caught: unknown) => caught,
      );
    expect(error).toBeInstanceOf(DataApiError);
    expect(error instanceof Error && error.message).toBe(
      'companies: 401 Invalid API key',
    );
  });

  test("keeps the database's own refusal message as the reason", async () => {
    const { fetchImpl } = recordingFetch([
      { status: 400, body: { code: 'P0001', message: 'company_has_owner' } },
    ]);
    const error: unknown = await dataApi(connection, fetchImpl)
      .insert('invitations', { role: 'owner' })
      .then(
        () => 'resolved',
        (caught: unknown) => caught,
      );
    expect(error).toBeInstanceOf(DataApiError);
    expect(error).toMatchObject({
      definite: true,
      reason: 'company_has_owner',
      message: 'invitations: 400 company_has_owner',
    });
  });

  test.each([
    [409, { message: 'duplicate key' }, true],
    [400, { message: 'bad request' }, true],
    [401, { message: 'Invalid API key' }, true],
    [408, 'Request Timeout', false],
    [499, 'Client Closed Request', false],
    [500, { message: 'boom' }, false],
    [502, 'Bad Gateway', false],
    [504, 'Gateway Timeout', false],
  ])(
    'an insert answered %d with %j has definite %p',
    async (code, body, definite) => {
      const { fetchImpl } = recordingFetch([{ status: code, body }]);
      const error: unknown = await dataApi(connection, fetchImpl)
        .insert('companies', { name: 'A' })
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(DataApiError);
      expect(error instanceof DataApiError && error.definite).toBe(definite);
    },
  );

  test('an insert whose fetch throws has an unknown outcome', async () => {
    const error: unknown = await dataApi(connection, throwingFetch)
      .insert('companies', { name: 'A' })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DataApiError);
    expect(error instanceof DataApiError && error.definite).toBe(false);
    expect(error instanceof Error && error.message).toBe(
      'companies: fetch failed',
    );
  });

  test('a 2xx insert without a row has an unknown outcome', async () => {
    const { fetchImpl } = recordingFetch([{ status: 201, body: [] }]);
    // A resolved insert yields 'resolved', which fails the instance check.
    const error: unknown = await dataApi(connection, fetchImpl)
      .insert('companies', { name: 'A' })
      .then(
        () => 'resolved',
        (caught: unknown) => caught,
      );
    expect(error).toBeInstanceOf(DataApiError);
    expect(error).toMatchObject({
      definite: false,
      message: 'companies: the Data API returned no inserted row.',
    });
  });
});

const deps = (fetchImpl: ReturnType<typeof recordingFetch>['fetchImpl']) => ({
  status: status(),
  fetch: fetchImpl,
  now: () => NOW,
});

describe('running the command', () => {
  const env = {
    SUPABASE_URL: 'https://abc.supabase.co',
    SUPABASE_SECRET_KEY: SECRET,
  };

  test('--help prints the usage and exits 0 without a request', async () => {
    const { fetchImpl, requests } = recordingFetch([]);
    expect(await runBootstrap(['--help'], env, deps(fetchImpl))).toEqual({
      exitCode: 0,
      stdout: USAGE,
      stderr: '',
    });
    expect(USAGE).toContain('--company-name');
    expect(USAGE).toContain('--owner-phone');
    expect(USAGE).toContain('--owner-name');
    expect(USAGE).toContain('SUPABASE_SECRET_KEY');
    expect(requests).toEqual([]);
  });

  test('bad input exits 1 with the usage and no request', async () => {
    const { fetchImpl, requests } = recordingFetch([]);
    expect(
      await runBootstrap(['--company-name', 'X'], env, deps(fetchImpl)),
    ).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `Missing --owner-phone.\n${USAGE}`,
    });
    expect(requests).toEqual([]);
  });

  test('says which project it uses, never prints the key, and masks the phone in remote errors', async () => {
    const { fetchImpl } = recordingFetch([
      {
        status: 400,
        body: {
          message: `bad ${PHONE} ${PHONE.slice(1)} key ${SECRET}`,
        },
      },
    ]);
    const outcome = await runBootstrap(ARGS, env, deps(fetchImpl));
    expect(outcome.exitCode).toBe(1);
    expect(outcome.stdout).toBe(
      'Using SUPABASE_URL https://abc.supabase.co.\n',
    );
    expect(outcome.stderr).toBe(
      `Refused: the Data API failed: memberships: 400 bad ${MASKED} ${MASKED} key [secret key]. Nothing was changed.\n`,
    );
  });

  test('says when it uses the local stack', async () => {
    const { fetchImpl, requests } = recordingFetch([
      { status: 200, body: [] },
      { status: 200, body: [] },
      { status: 201, body: [{ id: 'c1', name: INPUT.companyName }] },
      { status: 201, body: [{ id: 'i1', expires_at: LATER }] },
    ]);
    const outcome = await runBootstrap(ARGS, {}, deps(fetchImpl));
    expect(outcome).toEqual({
      exitCode: 0,
      stdout: `Using the local stack of this worktree at http://127.0.0.1:24321, because SUPABASE_URL and SUPABASE_SECRET_KEY are not set.\nCreated the company "Concretos Piloto" (c1).\nCreated a pending owner invitation for ${MASKED} (Dueña Piloto), which expires at ${LATER}. The owner signs in with that phone and claims it.\n`,
      stderr: '',
    });
    expect(
      requests.every((r) =>
        r.url.startsWith('http://127.0.0.1:24321/rest/v1/'),
      ),
    ).toBe(true);
    expect(
      requests.every((r) => r.headers.get('apikey') === 'sb_secret_local'),
    ).toBe(true);
    expect(JSON.parse(requests[3]?.body ?? '{}')).toEqual({
      company_id: 'c1',
      phone_e164: PHONE,
      display_name: 'Dueña Piloto',
      role: 'owner',
    });
  });

  test('a 503 on the company insert reports an unknown outcome', async () => {
    const { fetchImpl } = recordingFetch([
      { status: 200, body: [] },
      { status: 200, body: [] },
      { status: 503, body: 'upstream timeout' },
    ]);
    const outcome = await runBootstrap(ARGS, env, deps(fetchImpl));
    expect(outcome).toEqual({
      exitCode: 1,
      stdout: 'Using SUPABASE_URL https://abc.supabase.co.\n',
      stderr: UNKNOWN_COMPANY.replace(
        'companies: 503 upstream timeout',
        'companies: 503 "upstream timeout"',
      ),
    });
  });

  test('a fetch that throws exits 1', async () => {
    const outcome = await runBootstrap(ARGS, env, {
      status: status(),
      fetch: throwingFetch,
      now: () => NOW,
    });
    expect(outcome.exitCode).toBe(1);
    expect(outcome.stderr).toBe(
      'Refused: the Data API failed: memberships: fetch failed. Nothing was changed.\n',
    );
  });
});
